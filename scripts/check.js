import { readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
for (const directory of ['src', 'scripts', 'test']) {
  for (const file of readdirSync(directory).filter(name => name.endsWith('.js'))) {
    execFileSync(process.execPath, ['--check', `${directory}/${file}`], { stdio: 'inherit', windowsHide: true });
  }
}
console.log('모든 JavaScript 파일의 문법 검사가 통과했습니다.');
