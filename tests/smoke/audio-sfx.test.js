// tests/smoke/audio-sfx.test.js
// Run with: node tests/smoke/audio-sfx.test.js
// Exits 0 on pass, 1 on failure.
//
// Validates Phase 5 audio generation scripts:
//  1. scripts/generate-sfx-phase5.js exists
//  2. scripts/apply-radio-filter.js exists
//  3. --dry-run outputs voice script for all 14 categories without API calls
//  4. Missing API key triggers clear error (not a crash)
//  5. apply-radio-filter.js handles missing voice directory gracefully

import { execSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../..');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  PASS: ${message}`);
    passed++;
  } else {
    console.error(`  FAIL: ${message}`);
    failed++;
  }
}

function run(cmd, opts = {}) {
  try {
    const out = execSync(cmd, { cwd: ROOT, encoding: 'utf8', timeout: 10000, stdio: 'pipe', ...opts });
    return { ok: true, stdout: out, stderr: '' };
  } catch (err) {
    return { ok: false, stdout: err.stdout || '', stderr: err.stderr || '', code: err.status };
  }
}

console.log('\nSmoke test: Phase 5 audio scripts\n');

// ── Test 1: generate-sfx-phase5.js exists ────────────────────────────────────
console.log('Test 1: generate-sfx-phase5.js exists');
const genScript = resolve(ROOT, 'scripts/generate-sfx-phase5.js');
assert(existsSync(genScript), 'scripts/generate-sfx-phase5.js exists on disk');

// ── Test 2: apply-radio-filter.js exists ─────────────────────────────────────
console.log('\nTest 2: apply-radio-filter.js exists');
const radioScript = resolve(ROOT, 'scripts/apply-radio-filter.js');
assert(existsSync(radioScript), 'scripts/apply-radio-filter.js exists on disk');

// ── Test 3: --dry-run prints voice script for all categories ─────────────────
console.log('\nTest 3: --dry-run output covers all 14 voice categories');
const dryRun = run('node scripts/generate-sfx-phase5.js --dry-run');
assert(dryRun.ok, '--dry-run exits 0');

const dryOut = dryRun.stdout;

// All 14 categories must appear
const requiredCategories = [
  'WAVE_START',
  'BOMBER_SPAWN',
  'PLAYER_HIT',
  'ENEMY_DEATH',
  'WAVE_CLEAR',
  'PLAYER_KILLED',
  'KILL_STREAK',
  'BOSS_ENTRY',
  'BOSS_75',
  'BOSS_50',
  'BOSS_PHASE1_REGEN',
  'BOSS_PHASE2_ENTRY',
  'BOSS_PHASE2_25',
  'BOSS_DEATH',
];
for (const cat of requiredCategories) {
  assert(dryOut.includes(cat), `--dry-run includes category: ${cat}`);
}
assert(dryOut.includes('SHIP_COMPUTER'), '--dry-run includes SHIP_COMPUTER lines');

// Output directory references
assert(dryOut.includes('assets/audio/sfx/'), '--dry-run shows assets/audio/sfx/ path');
assert(dryOut.includes('assets/audio/voice/'), '--dry-run shows assets/audio/voice/ path');

// Music slots documented
assert(dryOut.includes('menu.mp3'), '--dry-run documents music slot: menu.mp3');
assert(dryOut.includes('boss_battle.mp3'), '--dry-run documents music slot: boss_battle.mp3');
assert(dryOut.includes('victory.mp3'), '--dry-run documents music slot: victory.mp3');

// Minimum file counts
const sfxMatches = (dryOut.match(/assets\/audio\/sfx\//g) || []).length;
assert(sfxMatches >= 24, `--dry-run lists at least 24 SFX files (found ${sfxMatches})`);

const chatterMatches = (dryOut.match(/chatter_/g) || []).length;
assert(chatterMatches >= 50, `--dry-run lists at least 50 chatter lines (found ${chatterMatches})`);

const computerMatches = (dryOut.match(/computer_/g) || []).length;
assert(computerMatches >= 30, `--dry-run lists at least 30 ship computer lines (found ${computerMatches})`);

// No API calls (dry run must not require API key)
assert(!dryOut.includes('ERROR: ELEVENLABS_API_KEY'), '--dry-run does not require API key');

// ── Test 4: missing API key exits with clear error ────────────────────────────
console.log('\nTest 4: missing API key produces clear error (not a crash)');
const noKey = run('node scripts/generate-sfx-phase5.js', {
  env: { ...process.env, ELEVENLABS_API_KEY: '' },
});
assert(!noKey.ok, 'exits non-zero when ELEVENLABS_API_KEY is missing');
const noKeyOut = (noKey.stderr || '') + (noKey.stdout || '');
assert(
  noKeyOut.includes('ELEVENLABS_API_KEY'),
  'error message mentions ELEVENLABS_API_KEY',
);
const hasUnhandledGen = noKeyOut.includes('UnhandledPromiseRejection') || noKeyOut.includes('at Object.<anonymous>');
assert(!hasUnhandledGen, 'no unhandled exception — clean exit');

// ── Test 5: apply-radio-filter.js handles missing voice directory ─────────────
console.log('\nTest 5: apply-radio-filter.js handles missing voice directory gracefully');
const radioTestRoot = mkdtempSync(join(tmpdir(), 'star-assault-audio-sfx-'));
const missingVoiceDir = resolve(radioTestRoot, 'missing-voice');
try {
const radioMissing = run(`node scripts/apply-radio-filter.js --voice-dir "${missingVoiceDir}"`);
// Script may exit 0 or 1 — what matters is no unhandled crash
const radioOut = (radioMissing.stdout || '') + (radioMissing.stderr || '');
const hasUnhandledRadio = radioOut.includes('UnhandledPromiseRejection') || radioOut.toLowerCase().includes('typeerror');
assert(!hasUnhandledRadio, 'apply-radio-filter.js does not throw unhandled exception');
// Should print something meaningful (not just blank)
assert(radioOut.length > 0, 'apply-radio-filter.js prints some output');
} finally {
  rmSync(radioTestRoot, { recursive: true, force: true });
}

// ── Summary ───────────────────────────────────────────────────────────────────
console.log(`\n${passed + failed} checks total — ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
} else {
  console.log('\nPASS: All Phase 5 audio-sfx smoke checks passed.');
  process.exit(0);
}
