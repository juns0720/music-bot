import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { Readable } from 'node:stream';
import { createAudioResource, StreamType } from '@discordjs/voice';
import { ffmpeg, opusArgs } from '../src/media.js';

test('FFmpeg output contains 48 kHz stereo Opus usable by Discord without another encoder', async () => {
  const { stdout } = await promisify(execFile)(ffmpeg, ['-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=0.2', ...opusArgs(128000)],
  { encoding: 'buffer', windowsHide: true, timeout: 10000 });
  assert.equal(stdout.subarray(0, 4).toString(), 'OggS');
  const header = stdout.indexOf('OpusHead');
  assert.ok(header >= 0);
  assert.equal(stdout[header + 9], 2);
  assert.equal(stdout.readUInt32LE(header + 12), 48000);
  const resource = createAudioResource(Readable.from([stdout]), { inputType: StreamType.OggOpus });
  assert.equal(resource.encoder, undefined);
  let packets = 0;
  for await (const packet of resource.playStream) { assert.ok(packet.length); packets++; }
  assert.ok(packets >= 10, `Expected at least 10 Opus packets, got ${packets}`);
});
