import { createAudioResource, StreamType } from '@discordjs/voice';
import { resolveTrack, audioPipeline } from '../src/media.js';

// Public short video; consume at most two seconds of Opus. No Discord login required.
const query = process.argv[2] || 'https://www.youtube.com/watch?v=jNQXAC9IVRw';
let pipeline;
let timer;
try {
  const track = await resolveTrack(query, 'smoke-test');
  console.log(`YouTube resolved: ${track.title}`);
  pipeline = audioPipeline(track, 128000);
  const resource = createAudioResource(pipeline.stream, { inputType: StreamType.OggOpus });
  pipeline.stream.on('error', error => resource.playStream.destroy(error));
  timer = setTimeout(() => resource.playStream.destroy(new Error('Smoke test timed out')), 60000);
  let packets = 0;
  for await (const packet of resource.playStream) {
    if (packet.length) packets++;
    if (packets >= 100) break;
  }
  if (!packets) throw new Error('No Opus packets received');
  console.log(`YouTube → FFmpeg → Discord Opus: ${packets} packets received`);
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally { clearTimeout(timer); pipeline?.dispose(); }
