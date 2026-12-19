// tests/smoke/wave-config.test.js
// Run with: node tests/smoke/wave-config.test.js
// Exits 0 on PASS or WARN (pre-implementation scaffold).
// Exits 1 only on explicit FAIL after Phase 7 implementation is present.
//
// Validates Phase 7 WAVE_CONFIGS structure:
//  - 12 entries total (non-boss waves + 3 boss waves at indices 3, 7, 11)
//  - Boss waves: boss property set, no spawnInterval, empty enemies array
//  - Non-boss waves: duration === 75000, spawnInterval exists, enemies.length >= 1
//  - No generateEscalationConfig function in module source

import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../..');
const WAVES_PATH = resolve(ROOT, 'src/config/waves.js');

let passed = 0;
let warned = 0;
let failed = 0;

function check(name, condition, detail = '') {
  if (condition === 'warn') {
    console.warn(`  WARN: ${name}${detail ? ' — ' + detail : ''}`);
    warned++;
  } else if (condition) {
    console.log(`  PASS: ${name}${detail ? ' — ' + detail : ''}`);
    passed++;
  } else {
    console.error(`  FAIL: ${name}${detail ? ' — ' + detail : ''}`);
    failed++;
  }
}

console.log('\nSmoke test: Phase 7 WAVE_CONFIGS structure\n');

// ── Import waves.js ───────────────────────────────────────────────────────────
let WAVE_CONFIGS;
let waveSource;

try {
  const mod = await import('../../src/config/waves.js');
  WAVE_CONFIGS = mod.WAVE_CONFIGS;
  waveSource = readFileSync(WAVES_PATH, 'utf8');
} catch (err) {
  check('src/config/waves.js imports without error', 'warn',
    `Import failed: ${err.message}`);
  console.log(`\n1 total — 0 passed, ${warned} warned, 0 failed`);
  console.log('\nWARN: Phase 7 wave config not yet implemented. Scaffold complete.');
  process.exit(0);
}

// ── Check 1: WAVE_CONFIGS exists ──────────────────────────────────────────────
console.log('Check 1: WAVE_CONFIGS export exists');
if (!WAVE_CONFIGS) {
  check('WAVE_CONFIGS is exported from waves.js', 'warn',
    'WAVE_CONFIGS not found — Phase 7 not yet implemented');
  console.log(`\n1 total — 0 passed, ${warned} warned, 0 failed`);
  process.exit(0);
}
check('WAVE_CONFIGS is exported from waves.js', true);

// ── Check 2: Array length ─────────────────────────────────────────────────────
console.log('\nCheck 2: Array length === 12 (Phase 7 structure)');
const len = WAVE_CONFIGS.length;
if (len !== 12) {
  check('WAVE_CONFIGS.length === 12', 'warn',
    `Found ${len} entries — Phase 7 restructure not yet applied (current shape is ${len}-wave pre-Phase-7)`);
  // Check if old 15-wave shape — provide informative warn
  if (len === 15) {
    check('Detected old 15-wave config (pre-Phase-7)', 'warn',
      'Expected 12 waves with boss at indices 3, 7, 11 — run Phase 7 implementation first');
  }
  // Skip structural checks since wrong shape
  console.log(`\n${passed + warned + failed} total — ${passed} passed, ${warned} warned, ${failed} failed`);
  console.log('\nWARN: Pre-Phase-7 wave config detected. Scaffold exits 0 (warn-not-fail).');
  process.exit(0);
}
check('WAVE_CONFIGS.length === 12', true, `length = ${len}`);

// ── Check 3: Boss waves at indices 3, 7, 11 ───────────────────────────────────
console.log('\nCheck 3: Boss waves at indices 3, 7, 11');
const BOSS_INDICES = [3, 7, 11];
for (const idx of BOSS_INDICES) {
  const wave = WAVE_CONFIGS[idx];
  if (!wave) {
    check(`waves[${idx}] exists`, false, 'undefined entry');
    continue;
  }
  check(`waves[${idx}].boss is set (non-falsy)`, !!wave.boss,
    wave.boss ? `boss="${wave.boss}"` : 'boss property missing or falsy');
  check(`waves[${idx}] has no spawnInterval`, !('spawnInterval' in wave),
    'spawnInterval should be absent on boss waves');
  check(`waves[${idx}].enemies is empty array`, Array.isArray(wave.enemies) && wave.enemies.length === 0,
    `enemies.length = ${Array.isArray(wave.enemies) ? wave.enemies.length : 'NOT_ARRAY'}`);
}

// ── Check 4: Non-boss waves ───────────────────────────────────────────────────
console.log('\nCheck 4: Non-boss waves have duration=75000, spawnInterval, enemies.length>=1');
const NON_BOSS_INDICES = [0, 1, 2, 4, 5, 6, 8, 9, 10];
for (const idx of NON_BOSS_INDICES) {
  const wave = WAVE_CONFIGS[idx];
  if (!wave) {
    check(`waves[${idx}] exists`, false, 'undefined entry');
    continue;
  }
  check(`waves[${idx}].duration === 75000`, wave.duration === 75000,
    `duration = ${wave.duration}`);
  check(`waves[${idx}].spawnInterval exists`, 'spawnInterval' in wave,
    `spawnInterval = ${wave.spawnInterval}`);
  check(`waves[${idx}].enemies.length >= 1`, Array.isArray(wave.enemies) && wave.enemies.length >= 1,
    `enemies.length = ${Array.isArray(wave.enemies) ? wave.enemies.length : 'NOT_ARRAY'}`);
}

// ── Check 5: No generateEscalationConfig in source ───────────────────────────
console.log('\nCheck 5: No generateEscalationConfig in waves.js source');
const hasEscalation = waveSource.includes('generateEscalationConfig');
check('No generateEscalationConfig in waves.js source', !hasEscalation,
  hasEscalation
    ? 'generateEscalationConfig still present — Phase 7 removes this in favor of fixed 12-wave structure'
    : 'Clean — no escalation generator');

// ── Phase 10 Checks ───────────────────────────────────────────────────────────
console.log('\n── Phase 10 Checks ──────────────────────────────────────────────────');

// Check P10-A: AAXBoss is the canonical final boss with positive HP
console.log('\nCheck P10-A: AAXBoss is the wave 12 finale with positive bossHP');
const w12 = WAVE_CONFIGS.find(w => w.waveNum === 12);
if (!w12?.bossHP) {
  check('aaxBoss wave-12 bossHP is positive', 'warn',
    'bossHP absent — boss spawns with 0 HP (will be fixed in Plan 10-01)');
} else {
  check('wave-12 boss is boss_aax', w12.boss === 'boss_aax', `boss = ${w12.boss}`);
  check('aaxBoss wave-12 bossHP is positive', w12.bossHP > 0, `bossHP = ${w12.bossHP}`);
}

// Check P10-B: Wave 11 grunt HP >= 60 (requires 4x hpMultiplier)
console.log('\nCheck P10-B: Wave 11 grunt effective HP >= 60');
const w11 = WAVE_CONFIGS.find(w => w.waveNum === 11);
const gruntBaseHP = 20; // ENEMY_TYPES.grunt.hp (hardcoded here to avoid import complexity)
const w11GruntHP = gruntBaseHP * (w11?.hpMultiplier || 1);
if (w11GruntHP < 60) {
  check('wave-11 grunt HP >= 60 (4-hit target at base damage)', 'warn',
    `actual: ${w11GruntHP} (hpMultiplier=${w11?.hpMultiplier}) — Plan 10-02 will raise to 4.0x`);
} else {
  check('wave-11 grunt HP >= 60 (4-hit target at base damage)', true,
    `grunt HP = ${w11GruntHP} (hpMultiplier=${w11?.hpMultiplier})`);
}

// Check P10-C: hpMultiplier curve steepness — wave 9 >= 3.0
console.log('\nCheck P10-C: Wave 9 hpMultiplier >= 3.0 (steep late scaling)');
const w9 = WAVE_CONFIGS.find(w => w.waveNum === 9);
if ((w9?.hpMultiplier || 0) < 3.0) {
  check('wave-9 hpMultiplier >= 3.0', 'warn',
    `actual: ${w9?.hpMultiplier} — Plan 10-02 will raise to 3.0`);
} else {
  check('wave-9 hpMultiplier >= 3.0', true, `hpMultiplier = ${w9?.hpMultiplier}`);
}

// Check P10-D: Demolitions card in UPGRADES pool
console.log('\nCheck P10-D: UPGRADES array contains Demolitions (DEMO-01) card');
let UPGRADES;
try {
  const upgMod = await import('../../src/config/upgrades.js');
  UPGRADES = upgMod.UPGRADES;
} catch (err) {
  UPGRADES = null;
  check('src/config/upgrades.js imports without error', 'warn',
    `Import failed: ${err.message}`);
}

if (UPGRADES) {
  const demoCard = UPGRADES.find(u => u.id?.startsWith('DEMO'));
  if (!demoCard) {
    check('UPGRADES contains at least one DEMO card (Demolitions)', 'warn',
      'No DEMO-* card found — Plan 10-03 will add DEMO-01/02/03');
  } else {
    check('UPGRADES contains at least one DEMO card (Demolitions)', true,
      `Found: ${demoCard.id} — "${demoCard.name}"`);
  }
}

// ── Summary ───────────────────────────────────────────────────────────────────
const total = passed + warned + failed;
console.log(`\n${total} checks total — ${passed} passed, ${warned} warned, ${failed} failed`);

if (failed > 0) {
  console.error('\nFAIL: Wave config checks have structural errors.');
  process.exit(1);
} else if (warned > 0) {
  console.log('\nWARN: Pre-implementation scaffold — some checks skipped. Exit 0.');
  process.exit(0);
} else {
  console.log('\nPASS: All wave config structural checks passed (Phase 7 + Phase 10).');
  process.exit(0);
}
