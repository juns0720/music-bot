import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { MusicSession } from '../src/session.js';

function fixture() {
  const player = new EventEmitter();
  player.play = () => { player.active = true; };
  player.stop = () => { if (!player.active) return false; player.active = false; player.emit('idle'); return true; };
  const pipelines = [];
  let closed = 0;
  const session = new MusicSession({ bitrate: 128000, idleMs: 10000, maxQueue: 2, player,
    makeResource: stream => stream, notify: () => {}, onClose: () => closed++,
    makePipeline: () => {
      const p = { stream: new PassThrough(), disposed: false, dispose() { this.disposed = true; } };
      pipelines.push(p); return p;
    },
  });
  return { session, player, pipelines, closed: () => closed };
}
test('skip advances exactly once and closes the prior pipeline', () => {
  const f = fixture();
  try {
    for (const title of ['a', 'b', 'c']) f.session.enqueue({ title });
    f.session.skip();
    assert.equal(f.session.current.title, 'b');
    assert.equal(f.session.queue[0].title, 'c');
    assert.equal(f.pipelines[0].disposed, true);
    f.player.emit('idle');
    assert.equal(f.session.current.title, 'c');
  } finally { f.session.close(); }
});
test('stop cancels remaining tracks and ignores late errors', () => {
  const f = fixture();
  f.session.enqueue({ title: 'a' }); f.session.enqueue({ title: 'b' });
  f.session.close(); f.session.close();
  f.pipelines[0].stream.emit('error', new Error('late'));
  assert.equal(f.closed(), 1);
  assert.equal(f.session.abortController.signal.aborted, true);
  assert.equal(f.session.current, null);
  assert.deepEqual(f.session.queue, []);
  assert.throws(() => f.session.enqueue({ title: 'c' }));
});
test('stream failure skips once and ignores a stale stream failure', () => {
  const f = fixture();
  try {
    for (const title of ['a', 'b', 'c']) f.session.enqueue({ title });
    f.pipelines[0].stream.emit('error', new Error('failed'));
    assert.equal(f.session.current.title, 'b');
    f.pipelines[0].stream.emit('error', new Error('stale'));
    assert.equal(f.session.current.title, 'b');
  } finally { f.session.close(); }
});
test('limits the queue without losing already queued tracks', () => {
  const f = fixture();
  try {
    for (const title of ['a', 'b', 'c']) f.session.enqueue({ title });
    assert.throws(() => f.session.enqueue({ title: 'd' }));
    assert.deepEqual(f.session.queue.map(t => t.title), ['b', 'c']);
  } finally { f.session.close(); }
});
