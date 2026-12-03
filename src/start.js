import { requireCredentials } from './config.js';

// Cloud hosts inject environment variables; a local .env file is optional.
try {
  const register = process.env.AUTO_REGISTER_COMMANDS === 'true';
  requireCredentials(register);
  if (register) await import('./register.js');
  if (!process.exitCode) await import('./index.js');
} catch {
  console.error('시작 실패: 토큰·앱 ID·서버 ID와 환경 설정을 확인하세요.');
  process.exitCode = 1;
}
