import { AudioPlayerStatus, NoSubscriberBehavior, StreamType, createAudioPlayer, createAudioResource } from '@discordjs/voice';
import { audioPipeline } from './media.js';

export class MusicSession {
  constructor({ bitrate, idleMs, maxQueue, notify, onClose, makePipeline = audioPipeline,
    player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Pause } }),
    makeResource = stream => createAudioResource(stream, { inputType: StreamType.OggOpus }) }) {
    Object.assign(this, { bitrate, idleMs, maxQueue, notify, onClose, makePipeline, player, makeResource });
    this.queue = [];
    this.current = null;
    this.closed = false;
    this.abortController = new AbortController();
    this.pending = 0;
    this.epoch = 0;
    player.on(AudioPlayerStatus.Idle, () => this.advance());
    player.on('error', () => {
      this.notify('재생 중 오류가 발생해 다음 곡으로 넘어갑니다.');
      this.advance();
    });
    this.armIdle();
  }
  armIdle() {
    clearTimeout(this.idleTimer);
    if (!this.closed && !this.current && !this.pending && !this.queue.length) {
      this.idleTimer = setTimeout(() => this.close(), this.idleMs);
      this.idleTimer.unref?.();
    }
  }
  enqueue(track) {
    if (this.closed) throw new Error('연결이 종료되었습니다. /play를 다시 실행하세요.');
    if (this.queue.length >= this.maxQueue) throw new Error('대기열이 가득 찼습니다.');
    clearTimeout(this.idleTimer);
    this.queue.push(track);
    if (!this.current) this.advance();
  }
  advance() {
    if (this.closed) return;
    this.pipeline?.dispose();
    this.pipeline = null;
    this.current = this.queue.shift() || null;
    const epoch = ++this.epoch;
    if (!this.current) { this.armIdle(); return; }
    try {
      this.pipeline = this.makePipeline(this.current, this.bitrate);
      this.pipeline.stream.on('error', () => {
        if (this.epoch !== epoch || this.closed) return;
        this.notify('음원을 읽지 못해 다음 곡으로 넘어갑니다. yt-dlp 업데이트를 확인하세요.');
        this.skip();
      });
      this.player.play(this.makeResource(this.pipeline.stream));
      this.notify(`재생 준비: ${this.current.title}`);
    } catch {
      this.notify('음원을 준비하지 못해 다음 곡으로 넘어갑니다.');
      queueMicrotask(() => { if (this.epoch === epoch && !this.closed) this.advance(); });
    }
  }
  skip() {
    if (!this.current) return false;
    const epoch = this.epoch;
    this.player.stop(true);
    // stop normally emits Idle synchronously; also handle an already idle player.
    if (epoch === this.epoch) this.advance();
    return true;
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    this.abortController.abort();
    this.epoch++;
    clearTimeout(this.idleTimer);
    this.queue.length = 0;
    this.current = null;
    this.pipeline?.dispose();
    this.player.stop(true);
    this.onClose();
  }
}
