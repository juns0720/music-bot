import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createHealthServer, ConnectionWatchdog } from '../src/health.js';

test('readiness follows Discord state while liveness stays available', async () => {
  let ready = false;
  const server = createHealthServer(() => ready);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.equal((await fetch(`${base}/live`)).status, 200);
    const disconnected = await fetch(`${base}/ready`);
    assert.equal(disconnected.status, 503);
    assert.deepEqual(await disconnected.json(), { status: 'disconnected' });
    ready = true;
    const connected = await fetch(`${base}/ready`);
    assert.equal(connected.status, 200);
    assert.deepEqual(await connected.json(), { status: 'ready' });
    assert.equal((await fetch(`${base}/unknown`)).status, 404);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});

test('watchdog tolerates short outages and triggers once after a continuous outage', () => {
  const watchdog = new ConnectionWatchdog(300000, 0);
  assert.equal(watchdog.tick(false, 299999), false);
  assert.equal(watchdog.tick(true, 299999), false);
  assert.equal(watchdog.tick(false, 300000), false);
  assert.equal(watchdog.tick(false, 599999), true);
  assert.equal(watchdog.tick(false, 600000), false);
  assert.equal(watchdog.tick(true, 600001), false);
  assert.equal(watchdog.tick(false, 900001), true);
});
