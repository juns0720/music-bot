import { execFileSync } from 'node:child_process';
import { generateDependencyReport } from '@discordjs/voice';
import { config } from './config.js';
import { ffmpeg } from './media.js';

console.log(`Node.js ${process.version}`);
console.log(generateDependencyReport());
for (const [name, command, args] of [
  ['yt-dlp', config.python, ['-m', 'yt_dlp', '--version']],
  ['yt-dlp-ejs', config.python, ['-c', 'import yt_dlp_ejs; print("installed")']],
  ['FFmpeg', ffmpeg, ['-version']],
]) {
  try { console.log(`${name}: ${execFileSync(command, args, { encoding: 'utf8', windowsHide: true }).split('\n')[0]}`); }
  catch { console.error(`${name}: 설치를 확인하세요.`); process.exitCode = 1; }
}
console.log(`토큰: ${config.token ? '설정됨 (값은 표시하지 않음)' : '미설정'}`);
