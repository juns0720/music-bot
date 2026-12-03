import { REST, Routes } from 'discord.js';
import { commands } from './commands.js';
import { config, requireCredentials } from './config.js';

requireCredentials(true);
try {
  await new REST({ version: '10' }).setToken(config.token).put(
    Routes.applicationGuildCommands(config.clientId, config.guildId), { body: commands });
  console.log('서버에 음악 명령어를 등록했습니다.');
} catch (error) {
  console.error(`명령어 등록 실패 (코드: ${error.code || 'unknown'}). 토큰·앱 ID·서버 ID를 확인하세요.`);
  process.exitCode = 1;
}
