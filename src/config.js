import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../', import.meta.url));
function integer(name, fallback, min, max) {
  const value = Number(process.env[name] || fallback);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name}: ${min}~${max} 사이의 정수를 입력하세요.`);
  }
  return value;
}
export const config = {
  token: process.env.DISCORD_TOKEN,
  clientId: process.env.DISCORD_CLIENT_ID,
  guildId: process.env.DISCORD_GUILD_ID,
  allowedGuildId: process.env.ALLOWED_GUILD_ID,
  bitrate: integer('AUDIO_BITRATE_KBPS', 192, 16, 384) * 1000,
  idleMs: integer('IDLE_TIMEOUT_SECONDS', 120, 10, 3600) * 1000,
  maxQueue: integer('MAX_QUEUE_SIZE', 100, 1, 500),
  healthPort: integer('HEALTH_PORT', 0, 0, 65535),
  disconnectTimeoutMs: integer('DISCONNECT_TIMEOUT_SECONDS', 300, 60, 3600) * 1000,
  python: process.env.PYTHON_PATH || path.join(root, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python'),
};
export function requireCredentials(register = false) {
  for (const key of ['token', ...(register ? ['clientId', 'guildId'] : [])]) {
    if (!config[key]) throw new Error(`.env 설정 누락: ${key}. README.md를 확인하세요.`);
  }
}
