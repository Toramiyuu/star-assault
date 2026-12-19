#!/usr/bin/env node
/**
 * generate-sfx-ux.js
 *
 * Generates UX SFX via ElevenLabs Sound Generation API:
 *   - level_up.mp3    (1.0s)
 *   - card_appear.mp3  (0.6s)
 *   - ship_evolve.mp3  (1.5s)
 *
 * Usage:
 *   node scripts/generate-sfx-ux.js           # full run
 *   node scripts/generate-sfx-ux.js --dry-run # list files, no API calls
 *
 * Requires: ELEVENLABS_API_KEY env var (or in .env file)
 */

import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const SFX_DIR = resolve(ROOT, 'assets/audio/sfx');

const DRY_RUN = process.argv.includes('--dry-run');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── Load API key from env or .env file ──────────────────────────────────────
let API_KEY = process.env.ELEVENLABS_API_KEY;
if (!API_KEY && !DRY_RUN) {
  try {
    const envFile = await readFile(resolve(ROOT, '.env'), 'utf8');
    const match = envFile.match(/ELEVENLABS_API_KEY=(.+)/);
    if (match) API_KEY = match[1].trim();
  } catch { /* no .env */ }
}
if (!API_KEY && !DRY_RUN) {
  console.error('ERROR: ELEVENLABS_API_KEY not found in env or .env file.');
  process.exit(1);
}

// ── SFX Definitions ─────────────────────────────────────────────────────────

const SFX_DEFINITIONS = [
  { file: 'level_up.mp3',    prompt: 'Bright triumphant ascending chime, golden power-up achievement sound, magical sparkle rising, video game level up fanfare', duration: 1.0 },
  { file: 'card_appear.mp3', prompt: 'Card sliding into view with a soft magical whoosh, menu reveal sound, smooth UI transition with light shimmer', duration: 0.6 },
  { file: 'ship_evolve.mp3', prompt: 'Epic mechanical transformation, metallic shifting and clicking, sci-fi mech upgrade power surge, ascending energy hum', duration: 1.5 },
];

// ── API helper ──────────────────────────────────────────────────────────────
async function generateSFX({ file, prompt, duration }) {
  const outPath = resolve(SFX_DIR, file);
  if (existsSync(outPath)) {
    console.log(`  (skipped — already exists) ${file}`);
    return { ok: true, skipped: true };
  }
  try {
    const url = 'https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128';
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'xi-api-key': API_KEY },
      body: JSON.stringify({ text: prompt, duration_seconds: duration, prompt_influence: 0.5 }),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`HTTP ${res.status}: ${body}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    await writeFile(outPath, buf);
    console.log(`  ✓ ${file} (${(buf.length / 1024).toFixed(1)} KB)`);
    return { ok: true };
  } catch (err) {
    console.error(`  ✗ ${file}: ${err.message}`);
    return { ok: false };
  }
}

// ── Main ────────────────────────────────────────────────────────────────────
async function main() {
  console.log('Star Assault — UX SFX Generator');
  console.log('================================\n');

  if (DRY_RUN) {
    console.log('DRY RUN — no API calls will be made.\n');
    for (const sfx of SFX_DEFINITIONS) {
      const exists = existsSync(resolve(SFX_DIR, sfx.file));
      console.log(`  ${exists ? '✓' : '○'} ${sfx.file} (${sfx.duration}s)`);
      console.log(`    "${sfx.prompt}"`);
    }
    console.log(`\nTotal: ${SFX_DEFINITIONS.length} files`);
    return;
  }

  await mkdir(SFX_DIR, { recursive: true });

  console.log(`Generating ${SFX_DEFINITIONS.length} SFX files -> assets/audio/sfx/\n`);
  let ok = 0, skipped = 0;
  for (const sfx of SFX_DEFINITIONS) {
    const result = await generateSFX(sfx);
    if (result.ok) ok++;
    if (result.skipped) skipped++;
    if (!result.skipped) await sleep(300); // rate limit
  }

  console.log(`\n================================`);
  console.log(`Done: ${ok}/${SFX_DEFINITIONS.length} files (${skipped} skipped, ${SFX_DEFINITIONS.length - ok} failed)`);
  if (ok < SFX_DEFINITIONS.length) {
    console.log(`Rerun to retry failed files (existing files are skipped).`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
