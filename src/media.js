import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { PassThrough } from 'node:stream';
import ffmpegStatic from 'ffmpeg-static';
import { config } from './config.js';
import { youtubeInput, trackFromInfo } from './youtube.js';

const exec = promisify(execFile);
export const ffmpeg = process.env.FFMPEG_PATH || ffmpegStatic;
export const opusArgs = bitrate => ['-map', '0:a:0', '-vn', '-sn', '-dn', '-ac', '2', '-ar', '48000',
  '-c:a', 'libopus', '-b:a', String(bitrate), '-vbr', 'on', '-compression_level', '10',
  '-application', 'audio', '-frame_duration', '20', '-f', 'opus', 'pipe:1'];
const baseArgs = ['-m', 'yt_dlp', '--ignore-config', '--no-playlist', '--no-warnings',
  '--js-runtimes', `node:${process.execPath}`, '--socket-timeout', '15', '--retries', '2'];

export async function resolveTrack(query, requester, signal) {
  const input = youtubeInput(query);
  try {
    const { stdout } = await exec(config.python, [...baseArgs, '--dump-single-json', '--skip-download', '--', input], {
      windowsHide: true, timeout: 45000, maxBuffer: 8 * 1024 * 1024, signal,
    });
    return trackFromInfo(JSON.parse(stdout), requester);
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('재생 요청이 취소되었습니다.');
    if (error.code === 'ENOENT') throw new Error('yt-dlp가 없습니다. README의 설치 명령을 실행하세요.');
    if (error.killed) throw new Error('유튜브 검색 시간이 초과되었습니다. 다시 시도하세요.');
    if (error.code || error instanceof SyntaxError) {
      throw new Error('유튜브 정보를 가져오지 못했습니다. 공개 영상인지 확인하고 yt-dlp를 업데이트하세요.');
    }
    throw error;
  }
}

export function audioPipeline(track, bitrate) {
  const stream = new PassThrough();
  let disposed = false;
  let startupTimer;
  const downloader = spawn(config.python, [...baseArgs, '-f', 'bestaudio/best', '-o', '-', '--', track.url], {
    windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  });
  const encoder = spawn(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-i', 'pipe:0',
    ...opusArgs(bitrate)], {
    windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'],
  });
  function dispose() {
    if (disposed) return;
    disposed = true;
    clearTimeout(startupTimer);
    downloader.stdout.unpipe();
    encoder.stdout.unpipe();
    downloader.kill();
    encoder.kill();
    encoder.stdin.destroy();
    stream.destroy();
  }
  function fail(message) {
    if (disposed) return;
    stream.destroy(new Error(message));
    dispose();
  }
  // Drain diagnostics without logging expiring media URLs or credentials.
  downloader.stderr.resume();
  encoder.stderr.resume();
  downloader.on('error', () => fail('yt-dlp를 실행하지 못했습니다.'));
  encoder.on('error', () => fail('FFmpeg를 실행하지 못했습니다.'));
  downloader.on('close', code => { if (code !== 0) fail('유튜브 스트림이 중단되었습니다. yt-dlp 업데이트가 필요할 수 있습니다.'); });
  encoder.on('close', code => { if (code !== 0) fail('음원 변환에 실패했습니다.'); });
  encoder.stdin.on('error', () => fail('음원 변환 연결이 끊어졌습니다.'));
  downloader.stdout.on('error', () => fail('유튜브 스트림 읽기에 실패했습니다.'));
  encoder.stdout.on('error', () => fail('변환한 음원을 읽지 못했습니다.'));
  downloader.stdout.pipe(encoder.stdin);
  encoder.stdout.pipe(stream);
  startupTimer = setTimeout(() => fail('음원 로딩 시간이 초과되었습니다.'), 45000);
  encoder.stdout.once('data', () => clearTimeout(startupTimer));
  return { stream, dispose };
}
