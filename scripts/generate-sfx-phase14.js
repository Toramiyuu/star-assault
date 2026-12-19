#!/usr/bin/env node
/**
 * generate-sfx-phase14.js
 *
 * Generates Phase 14 SFX via ElevenLabs Sound Generation API:
 *   - 10 weapon fire sounds  → assets/audio/sfx/
 *   - 5 weapon hit variants  → assets/audio/sfx/
 *   - 7 boss attack SFX      → assets/audio/sfx/
 *   - 4 boss state SFX       → assets/audio/sfx/
 *   - 1 scrapyard purchase   → assets/audio/sfx/
 *
 * Usage:
 *   node scripts/generate-sfx-phase14.js           # full run
 *   node scripts/generate-sfx-phase14.js --dry-run # list files, no API calls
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
  // ── Weapon Fire Sounds (10 weapons) ─────────────────────────────────────
  { file: 'weapon_pulse_ring.mp3',    prompt: 'Short burst energy pulse ring expanding outward, sci-fi omnidirectional wave, bright electric whoosh', duration: 0.6 },
  { file: 'weapon_tracker_bolts.mp3', prompt: 'Rapid homing dart launch, sci-fi tracking missile lock-on beep followed by whoosh, sharp and aggressive', duration: 0.7 },
  { file: 'weapon_railgun.mp3',       prompt: 'Heavy magnetic railgun charge-up whine then powerful piercing shot, deep electromagnetic crack, sci-fi', duration: 0.8 },
  { file: 'weapon_plasma_whip.mp3',   prompt: 'Plasma energy whip crack slash, melee sci-fi weapon swing, electric sizzle arc, sharp snap', duration: 0.5 },
  { file: 'weapon_ricochet.mp3',      prompt: 'Metallic ricochet bullet bounce ping, sharp metallic ting with reverb, ricocheting off metal walls', duration: 0.5 },
  { file: 'weapon_arc_discharge.mp3', prompt: 'Electric chain lightning arc discharge crackle, multiple zapping hops, Tesla coil burst, sci-fi', duration: 0.8 },
  { file: 'weapon_orbital_drone.mp3', prompt: 'Small drone energy shot, quick robotic pew blaster fire, sci-fi automated turret, compact burst', duration: 0.5 },
  { file: 'weapon_nova_bomb.mp3',     prompt: 'Heavy bomb throw whoosh followed by massive fiery explosion, ground-shaking detonation with fire crackle', duration: 1.5 },
  { file: 'weapon_frost_cross.mp3',   prompt: 'Icy crystalline frost projectile launch, cold whooshing ice shard, freezing crackle, winter magic', duration: 0.6 },
  { file: 'weapon_inferno_trail.mp3', prompt: 'Fire ignition burst, flames erupting from ground, crackling fire trail spreading, intense heat', duration: 0.8 },

  // ── Weapon Hit Variants (5 elemental types) ─────────────────────────────
  { file: 'hit_energy.mp3',     prompt: 'Energy projectile impact on metal armor, bright sci-fi ping spark, short satisfying hit feedback', duration: 0.5 },
  { file: 'hit_electric.mp3',   prompt: 'Electric shock zap impact on enemy, sparking crackling discharge on contact, short sharp', duration: 0.5 },
  { file: 'hit_ice.mp3',        prompt: 'Ice crystal impact shatter on contact, cold frozen crack sound, icy tinkling debris', duration: 0.5 },
  { file: 'hit_fire.mp3',       prompt: 'Fire damage impact, small flame burst on contact, sizzling burn hit, short', duration: 0.5 },
  { file: 'hit_melee.mp3',      prompt: 'Plasma melee slash impact, energy blade cutting through metal, satisfying sci-fi slice', duration: 0.5 },

  // ── Boss Attack SFX ─────────────────────────────────────────────────────
  { file: 'boss_jaw_cannon.mp3',    prompt: 'Massive jaw cannon firing spread of heavy plasma bolts, deep thunderous multi-shot blast, intimidating boss weapon', duration: 1.0 },
  { file: 'boss_strafe.mp3',        prompt: 'Fast strafing run with rapid automatic gunfire, whooshing flyby with repeating blaster shots, military attack run', duration: 1.2 },
  { file: 'boss_laser.mp3',         prompt: 'Intense continuous laser beam charging then firing, high-energy sustained beam with building whine, sci-fi boss laser', duration: 1.0 },
  { file: 'boss_missile_salvo.mp3', prompt: 'Multiple homing missiles launching in rapid sequence, rocket ignition whoosh whoosh whoosh, military missile barrage', duration: 1.5 },
  { file: 'boss_bombardment.mp3',   prompt: 'Massive circular bombardment ring explosion, omnidirectional shockwave blast with debris, enormous destructive pulse', duration: 1.5 },
  { file: 'boss_scream.mp3',        prompt: 'Terrifying alien boss scream roar with energy shockwave, monstrous otherworldly howl releasing destructive force', duration: 1.5 },
  { file: 'boss_horn_beam.mp3',     prompt: 'Dark purple horn energy beam charging with demonic resonance, dual converging dark energy streams, ominous power', duration: 1.0 },

  // ── Boss State SFX ──────────────────────────────────────────────────────
  { file: 'boss_phase_transition.mp3', prompt: 'Epic boss phase transition power surge, massive energy buildup with dramatic rising tone then explosive release, orchestral hit impact', duration: 2.0 },
  { file: 'boss_fury.mp3',            prompt: 'Demonic fury mode activation, hellfire eruption with screaming energy surge, terrifying power unleash, dark overwhelming force', duration: 2.0 },
  { file: 'boss_death.mp3',           prompt: 'Colossal boss death explosion, massive multi-stage destruction with metal tearing and fire, final devastating blast with fading echoes', duration: 3.0 },
  { file: 'boss_hit.mp3',             prompt: 'Heavy armored boss taking damage, metallic clang with sparks, dull resonant impact on thick plating, brief', duration: 0.5 },

  // ── Scrapyard ───────────────────────────────────────────────────────────
  { file: 'scrapyard_purchase.mp3', prompt: 'Sci-fi shop purchase confirmation, satisfying cash register ding with electronic processing beep, upgrade acquired chime', duration: 0.7 },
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
  console.log('Star Assault — Phase 14 SFX Generator');
  console.log('======================================\n');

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

  console.log(`\n======================================`);
  console.log(`Done: ${ok}/${SFX_DEFINITIONS.length} files (${skipped} skipped, ${SFX_DEFINITIONS.length - ok} failed)`);
  if (ok < SFX_DEFINITIONS.length) {
    console.log(`Rerun to retry failed files (existing files are skipped).`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
