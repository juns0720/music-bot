import { createServer } from 'node:http';

// Liveness measures whether the process can respond, readiness measures Discord.
// No user, guild, token, or environment values are exposed by either endpoint.
export function createHealthServer(isReady) {
  return createServer((request, response) => {
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.setHeader('Cache-Control', 'no-store');
    if (request.url === '/live') {
      response.writeHead(200).end(JSON.stringify({ status: 'alive' }));
    } else if (request.url === '/ready') {
      const ready = isReady();
      response.writeHead(ready ? 200 : 503).end(JSON.stringify({ status: ready ? 'ready' : 'disconnected' }));
    } else response.writeHead(404).end(JSON.stringify({ status: 'not_found' }));
  });
}

export class ConnectionWatchdog {
  constructor(timeoutMs, now = Date.now()) {
    this.timeoutMs = timeoutMs;
    this.lastReady = now;
    this.triggered = false;
  }
  tick(ready, now = Date.now()) {
    if (ready) { this.lastReady = now; this.triggered = false; return false; }
    if (!this.triggered && now - this.lastReady >= this.timeoutMs) {
      this.triggered = true;
      return true;
    }
    return false;
  }
}
