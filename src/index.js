import { ChannelType, Client, Events, GatewayIntentBits, MessageFlags, PermissionFlagsBits } from 'discord.js';
import { VoiceConnectionStatus, entersState, joinVoiceChannel } from '@discordjs/voice';
import { config, requireCredentials } from './config.js';
import { resolveTrack } from './media.js';
import { MusicSession } from './session.js';
import { outputBitrate } from './youtube.js';
import { createHealthServer, ConnectionWatchdog } from './health.js';

requireCredentials();
const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
  allowedMentions: { parse: [] } });
const sessions = new Map();
const healthServer = config.healthPort ? createHealthServer(() => client.isReady()) : null;
if (healthServer) {
  // The platform uses an internal port; no public endpoint is needed.
  await new Promise((resolve, reject) => {
    healthServer.once('error', reject);
    healthServer.listen(config.healthPort, '0.0.0.0', resolve);
  });
}
const watchdog = new ConnectionWatchdog(config.disconnectTimeoutMs);
const watchdogTimer = setInterval(() => {
  if (watchdog.tick(client.isReady())) {
    console.error('디스코드 연결이 장시간 복구되지 않아 재시작을 요청합니다.');
    process.exitCode = 1;
    shutdown();
  }
}, 15000);
watchdogTimer.unref();
const text = value => String(value).replace(/([\\`*_~|>])/g, '\\$1');

function newSession(interaction, channel) {
  const connection = joinVoiceChannel({ channelId: channel.id, guildId: interaction.guildId,
    adapterCreator: interaction.guild.voiceAdapterCreator, selfDeaf: true, selfMute: false });
  const session = new MusicSession({ bitrate: outputBitrate(config.bitrate, channel.bitrate),
    idleMs: config.idleMs, maxQueue: config.maxQueue,
    notify: message => { void interaction.channel?.send({ content: text(message), allowedMentions: { parse: [] } }).catch(() => {}); },
    onClose: () => {
      if (connection.state.status !== VoiceConnectionStatus.Destroyed) connection.destroy();
      if (sessions.get(interaction.guildId) === session) sessions.delete(interaction.guildId);
    },
  });
  session.channelId = channel.id;
  session.connection = connection;
  connection.subscribe(session.player);
  connection.on('error', () => session.close());
  connection.on(VoiceConnectionStatus.Destroyed, () => session.close());
  connection.on(VoiceConnectionStatus.Disconnected, async () => {
    try {
      await Promise.race([
        entersState(connection, VoiceConnectionStatus.Signalling, 5000),
        entersState(connection, VoiceConnectionStatus.Connecting, 5000),
      ]);
      await entersState(connection, VoiceConnectionStatus.Ready, 20000);
    } catch { session.close(); }
  });
  sessions.set(interaction.guildId, session);
  return session;
}

client.on(Events.InteractionCreate, async interaction => {
  if (!interaction.isChatInputCommand()) return;
  try {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    if (!interaction.inCachedGuild()) throw new Error('서버에서 명령어를 사용하세요.');
    if (config.allowedGuildId && config.allowedGuildId !== interaction.guildId) throw new Error('허용된 서버가 아닙니다.');
    let session = sessions.get(interaction.guildId);
    const name = interaction.commandName;
    if (name === 'queue') {
      const lines = session?.queue.slice(0, 15).map((t, i) => `${i + 1}. ${text(t.title)}`) || [];
      await interaction.editReply((`현재: ${session?.current ? text(session.current.title) : '없음'}\n대기: ${session?.queue.length || 0}곡\n${lines.join('\n')}`).slice(0, 1900));
      return;
    }
    if (name === 'quality') {
      await interaction.editReply(session
        ? `48 kHz · 스테레오 · Opus VBR 목표 ${session.bitrate / 1000} kbps\n원본 음질보다 향상되지는 않습니다. 채널 비트레이트 변경 후 /stop → /play로 다시 연결하세요.`
        : '재생을 시작하면 출력 설정을 확인할 수 있습니다.');
      return;
    }
    const member = await interaction.guild.members.fetch(interaction.user.id);
    const channel = member.voice.channel;
    if (!channel || channel.type !== ChannelType.GuildVoice) throw new Error('일반 음성 채널에 먼저 입장하세요.');
    if (session && session.channelId !== channel.id) throw new Error('봇과 같은 음성 채널에서 조작하세요.');
    if (name === 'play') {
      const me = interaction.guild.members.me || await interaction.guild.members.fetchMe();
      if (!channel.permissionsFor(me)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak])) {
        throw new Error('봇에 채널 보기·연결·말하기 권한을 주세요.');
      }
      session ||= newSession(interaction, channel);
      if (session.pending >= 3) throw new Error('검색 요청을 처리 중입니다. 잠시 후 다시 시도하세요.');
      if (session.pending + session.queue.length >= config.maxQueue) throw new Error('대기열이 가득 찼습니다.');
      session.pending++;
      clearTimeout(session.idleTimer);
      // Serialize searches per guild to preserve the order of simultaneous /play requests.
      const previous = session.searchTail || Promise.resolve();
      const job = previous.catch(() => {}).then(async () => {
        if (session.closed) throw new Error('재생 요청이 취소되었습니다.');
        try { await entersState(session.connection, VoiceConnectionStatus.Ready, 20000); }
        catch { session.close(); throw new Error('음성 채널 연결에 실패했습니다. 연결 권한과 UDP 네트워크를 확인하세요.'); }
        const track = await resolveTrack(interaction.options.getString('query', true), interaction.user.id, session.abortController.signal);
        if (session.closed || member.voice.channelId !== channel.id) throw new Error('연결이 종료되었거나 음성 채널을 나갔습니다.');
        await entersState(session.connection, VoiceConnectionStatus.Ready, 20000);
        session.enqueue(track);
        return track;
      });
      session.searchTail = job;
      try {
        const track = await job;
        await interaction.editReply(`추가했습니다: ${text(track.title)}\n${track.url}`);
      } finally { session.pending--; session.armIdle(); }
      return;
    }
    if (!session) throw new Error('재생 중인 음악이 없습니다. /play로 시작하세요.');
    let response;
    switch (name) {
      case 'pause': response = session.player.pause() ? '일시정지했습니다.' : '일시정지할 곡이 없습니다.'; break;
      case 'resume': response = session.player.unpause() ? '재생을 재개했습니다.' : '일시정지된 곡이 없습니다.'; break;
      case 'skip': response = session.skip() ? '다음 곡으로 넘어갑니다.' : '건너뛸 곡이 없습니다.'; break;
      case 'stop': session.close(); response = '대기열을 지우고 퇴장했습니다.'; break;
      default: response = '지원하지 않는 명령어입니다.';
    }
    await interaction.editReply(response);
  } catch (error) {
    // External API errors may contain request details; send only known user messages.
    const message = error.code ? `요청 처리 실패 (코드: ${error.code}). 권한과 연결을 확인하세요.` : error.message;
    const payload = { content: text(message).slice(0, 1900), allowedMentions: { parse: [] } };
    if (interaction.deferred || interaction.replied) await interaction.editReply(payload).catch(() => {});
    else await interaction.reply({ ...payload, flags: MessageFlags.Ephemeral }).catch(() => {});
  }
});

client.on(Events.VoiceStateUpdate, (oldState, newState) => {
  const session = sessions.get(oldState.guild.id);
  if (!session) return;
  if (newState.id === client.user?.id && newState.channelId !== session.channelId) { session.close(); return; }
  const channel = oldState.guild.channels.cache.get(session.channelId);
  if (channel && !channel.members.some(member => !member.user.bot) && session.connection.state.status === VoiceConnectionStatus.Ready) session.close();
});
client.once(Events.ClientReady, ready => console.log(`${ready.user.tag}: 음악 봇 준비 완료`));
client.on(Events.Error, () => console.error('디스코드 연결 오류가 발생했습니다.'));
let shuttingDown = false;
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  clearInterval(watchdogTimer);
  healthServer?.close();
  healthServer?.closeAllConnections();
  for (const session of sessions.values()) session.close();
  void client.destroy();
  // A stuck network or child process must not block the host's restart forever.
  setTimeout(() => process.exit(process.exitCode || 0), 8000).unref();
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
try { await client.login(config.token); }
catch { console.error('로그인 실패: DISCORD_TOKEN과 인터넷 연결을 확인하세요.'); shutdown(); process.exitCode = 1; }
