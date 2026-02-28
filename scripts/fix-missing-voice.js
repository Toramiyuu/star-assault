#!/usr/bin/env node
/**
 * fix-missing-voice.js
 * Generates the 13 chatter files that failed in generate-sfx-phase5.js
 * because voice IDs GBv7mTt0atIp3Br8iCZy (Thomas), ODq5zmih8GrVes37Dx0d (Patrick),
 * and 29vD33N1ynSGLIVLuDzT (Drew) no longer exist on ElevenLabs.
 * Substitutes with working voices from the same chatter pool.
 */

import { writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const VOICE_DIR = resolve(ROOT, 'assets/audio/voice');

const API_KEY = process.env.ELEVENLABS_API_KEY;
if (!API_KEY) {
  console.error('ERROR: ELEVENLABS_API_KEY not set.');
  process.exit(1);
}

// Substitute voice IDs — all confirmed working in this run
const THOMAS_SUB  = 'ErXwobaYiN019PkySvjV'; // Antoni (replacing GBv7mTt0atIp3Br8iCZy Thomas)
const PATRICK_SUB = 'VR6AewLTigWG4xSOukaG'; // Arnold (replacing ODq5zmih8GrVes37Dx0d Patrick)
const DREW_SUB    = 'onwK4e9ZLuTAKqWW03F9'; // Daniel (replacing 29vD33N1ynSGLIVLuDzT Drew)

const MISSING = [
  // Thomas substitutes
  { file: 'chatter_bomber_01.mp3',      voiceId: THOMAS_SUB,  text: "Bombers on approach! Clear the path!" },
  { file: 'chatter_death_03.mp3',       voiceId: THOMAS_SUB,  text: "Johnson's gone. Nobody panic. I'm panicking, but nobody else." },
  { file: 'chatter_player_killed_04.mp3', voiceId: THOMAS_SUB, text: "Hostile eliminated. Someone update the scoreboard. And the tombstone." },
  { file: 'chatter_streak_03.mp3',      voiceId: THOMAS_SUB,  text: "Wait — he's on a killing spree!" },
  { file: 'chatter_streak_19.mp3',      voiceId: THOMAS_SUB,  text: "Is he laughing?! Is he LAUGHING at us?!" },
  // Patrick substitutes
  { file: 'chatter_death_02.mp3',       voiceId: PATRICK_SUB, text: "Tell my wife I love her! ...Wait, wrong radio channel." },
  { file: 'chatter_player_killed_03.mp3', voiceId: PATRICK_SUB, text: "Got him! And it only took... let's not count." },
  { file: 'chatter_streak_02.mp3',      voiceId: PATRICK_SUB, text: "Dude is rampaging!" },
  { file: 'chatter_streak_18.mp3',      voiceId: PATRICK_SUB, text: "My whole unit gone in like... twelve seconds? Fifteen tops." },
  // Drew substitutes
  { file: 'chatter_bomber_03.mp3',      voiceId: DREW_SUB,    text: "Bomber squadron, you're clear to engage." },
  { file: 'chatter_death_05.mp3',       voiceId: DREW_SUB,    text: "We lost Henderson. Henderson, if you can hear this, you're fired." },
  { file: 'chatter_player_killed_06.mp3', voiceId: DREW_SUB,  text: "Ha! Saw that coming from a mile away!" },
  { file: 'chatter_streak_05.mp3',      voiceId: DREW_SUB,    text: "Somebody PLEASE stop this man." },
];

const delay = ms => new Promise(r => setTimeout(r, ms));

async function generateTTS(voiceId, text) {
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      model_id: 'eleven_turbo_v2_5',
      voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.3 },
    }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  return Buffer.from(await res.arrayBuffer());
}

await mkdir(VOICE_DIR, { recursive: true });

console.log(`Generating ${MISSING.length} missing chatter files...\n`);
let ok = 0;
for (const { file, voiceId, text } of MISSING) {
  const outPath = resolve(VOICE_DIR, file);
  if (existsSync(outPath)) { console.log(`  (skipped) ${file}`); ok++; continue; }
  try {
    const buf = await generateTTS(voiceId, text);
    await writeFile(outPath, buf);
    const kb = (buf.length / 1024).toFixed(1);
    console.log(`  ✓ ${file} (${kb} KB)`);
    ok++;
  } catch (e) {
    console.log(`  ✗ ${file}: ${e.message}`);
  }
  await delay(200);
}

console.log(`\nDone: ${ok}/${MISSING.length} files generated.`);
