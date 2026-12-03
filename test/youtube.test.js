import test from 'node:test';
import assert from 'node:assert/strict';
import { youtubeInput, trackFromInfo, outputBitrate } from '../src/youtube.js';

test('search and supported YouTube links resolve to a single video', () => {
  assert.equal(youtubeInput('  재즈 피아노  '), 'ytsearch1:재즈 피아노');
  for (const link of ['https://youtu.be/abcdefghijk?t=2', 'https://www.youtube.com/watch?v=abcdefghijk&list=xyz',
    'https://music.youtube.com/watch?v=abcdefghijk', 'https://youtube.com/shorts/abcdefghijk']) {
    assert.equal(youtubeInput(link), 'https://www.youtube.com/watch?v=abcdefghijk');
  }
});
test('rejects external hosts, arbitrary protocols, options and playlist-only links', () => {
  for (const input of ['https://localhost/x', 'https://youtube.com.evil.example/watch?v=abcdefghijk',
    'file:///secret', '--exec=command', 'https://youtube.com/playlist?list=123',
    'https://user:password@youtube.com/watch?v=abcdefghijk', '', 'x'.repeat(301)]) {
    assert.throws(() => youtubeInput(input));
  }
});
test('metadata selects the result and rejects live or missing videos', () => {
  assert.equal(trackFromInfo({ entries: [{ id: 'abcdefghijk', title: 'song', duration: 123 }] }, 'user').duration, 123);
  assert.throws(() => trackFromInfo({ entries: [] }));
  assert.throws(() => trackFromInfo({ id: 'abcdefghijk', is_live: true }));
});
test('output bitrate respects channel and application limits', () => {
  assert.equal(outputBitrate(192000, 64000), 64000);
  assert.equal(outputBitrate(192000, 384000), 192000);
  assert.equal(outputBitrate(512000, 512000), 384000);
});
