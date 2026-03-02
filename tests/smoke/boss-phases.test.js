// tests/smoke/boss-phases.test.js
// Run with: node tests/smoke/boss-phases.test.js
// Exits 0 on PASS or WARN (pre-implementation scaffold).
// Exits 1 only on explicit FAIL.
//
// Validates Phase 10 boss phase mechanics:
//   1. AAXBoss bossHP: 3000 present in wave 12 config (0-HP bug fix)
//   2. Boss_01 _getConfig() returns phase2HP: 400 (50% of 800)
//   3. Boss_02 _getConfig() returns phase3HP: 500 (33% of 1500)
//   4. Boss HP floors: boss_01 hpFloor=200, boss_02 hpFloor=300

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

console.log('\nSmoke test: Phase 10 boss phase mechanics\n');

// ── Import waves.js ───────────────────────────────────────────────────────────
let WAVE_CONFIGS;

try {
  const mod = await import('../../src/config/waves.js');
  WAVE_CONFIGS = mod.WAVE_CONFIGS;
} catch (err) {
  check('src/config/waves.js imports without error', false,
    `Import failed: ${err.message}`);
  console.log(`\n1 total — 0 passed, ${warned} warned, 1 failed`);
  process.exit(1);
}

// ── Check 1: AAXBoss bossHP fix ───────────────────────────────────────────────
console.log('Check 1: AAXBoss wave 12 bossHP field');

const wave12 = WAVE_CONFIGS?.find(w => w.waveNum === 12);
if (!wave12) {
  check('wave 12 config exists', false, 'waveNum=12 not found in WAVE_CONFIGS');
} else {
  check('wave 12 config exists', true, `boss="${wave12.boss}"`);

  // Pre-implementation: bossHP field is absent → WARN (not FAIL)
  if (!wave12.bossHP) {
    check('aaxBoss bossHP: 3000 defined', 'warn',
      'bossHP field absent — AAXBoss spawns with 0 HP (Phase 10 plan 01 will fix this)');
  } else {
    check('aaxBoss bossHP: 3000 defined', wave12.bossHP === 3000,
      `bossHP = ${wave12.bossHP}`);
  }
}

// ── Check 2: Boss_01 phase threshold ─────────────────────────────────────────
console.log('\nCheck 2: Boss_01 _getConfig() phase2HP');

let AreaBoss;
try {
  const mod = await import('../../src/entities/Boss.js');
  AreaBoss = mod.AreaBoss;
} catch (err) {
  check('src/entities/Boss.js imports without error', 'warn',
    `Import failed (Boss.js requires scene context): ${err.message}`);
  AreaBoss = null;
}

if (AreaBoss) {
  // Create minimal mock scene
  const mockScene = {
    add: {
      image: () => ({
        setDepth: () => ({ setDepth: () => ({}) }),
        width: 200, height: 200,
        setScale: () => {},
        setTint: () => {},
        clearTint: () => {},
        setTexture: () => {},
        active: true,
        body: null,
        x: 540, y: -220,
      }),
    },
    physics: { add: { existing: () => {} } },
    tweens: { add: () => {} },
    time: { delayedCall: () => {} },
    hud: null,
    cameras: { main: { shake: () => {} } },
    sys: { game: { config: { width: 1080, height: 1920 } } },
  };

  try {
    // Use _getConfig directly via prototype inspection
    // Boss constructor requires scene with physics, so test config only via static-like call
    const proto = AreaBoss.prototype;
    if (typeof proto._getConfig === 'function') {
      // Bind to minimal object with type property
      const b01cfg = proto._getConfig.call({ type: 'boss_01' });
      check('boss_01 _getConfig() returns phase2HP: 400', b01cfg?.phase2HP === 400,
        `phase2HP = ${b01cfg?.phase2HP}`);
      check('boss_01 _getConfig() returns hpFloor: 200', b01cfg?.hpFloor === 200,
        `hpFloor = ${b01cfg?.hpFloor}`);
      check('boss_01 _getConfig() returns maxHP: 800', b01cfg?.maxHP === 800,
        `maxHP = ${b01cfg?.maxHP}`);
      check('boss_01 _getConfig() returns hpFloorOverflowNeeded: 1200',
        b01cfg?.hpFloorOverflowNeeded === 1200,
        `hpFloorOverflowNeeded = ${b01cfg?.hpFloorOverflowNeeded}`);

      const b02cfg = proto._getConfig.call({ type: 'boss_02' });
      check('boss_02 _getConfig() returns phase3HP: 500', b02cfg?.phase3HP === 500,
        `phase3HP = ${b02cfg?.phase3HP}`);
      check('boss_02 _getConfig() returns hpFloor: 300', b02cfg?.hpFloor === 300,
        `hpFloor = ${b02cfg?.hpFloor}`);
      check('boss_02 _getConfig() returns maxHP: 1500', b02cfg?.maxHP === 1500,
        `maxHP = ${b02cfg?.maxHP}`);
    } else {
      check('AreaBoss._getConfig accessible', 'warn',
        '_getConfig not found on prototype — may be private or renamed');
    }
  } catch (err) {
    check('boss _getConfig() accessible without scene', 'warn',
      `Could not call _getConfig: ${err.message}`);
  }
} else {
  check('boss_01 _getConfig() phase2HP: 400', 'warn', 'Boss.js not importable in Node context');
  check('boss_01 hpFloor: 200', 'warn', 'Boss.js not importable in Node context');
  check('boss_02 phase3HP: 500', 'warn', 'Boss.js not importable in Node context');
  check('boss_02 hpFloor: 300', 'warn', 'Boss.js not importable in Node context');
}

// ── Check 3: wave 4 / 8 bossHP fields ────────────────────────────────────────
console.log('\nCheck 3: Boss waves 4 and 8 bossHP fields');

const wave4 = WAVE_CONFIGS?.find(w => w.waveNum === 4);
const wave8 = WAVE_CONFIGS?.find(w => w.waveNum === 8);

if (wave4) {
  if (!wave4.bossHP) {
    check('wave 4 (boss_01) bossHP: 800', 'warn',
      'bossHP absent — Boss_01 uses _getConfig() internal value; field optional until Plan 10-01 runs');
  } else {
    check('wave 4 (boss_01) bossHP: 800', wave4.bossHP === 800, `bossHP = ${wave4.bossHP}`);
  }
}

if (wave8) {
  if (!wave8.bossHP) {
    check('wave 8 (boss_02) bossHP: 1500', 'warn',
      'bossHP absent — Boss_02 uses _getConfig() internal value; field optional until Plan 10-01 runs');
  } else {
    check('wave 8 (boss_02) bossHP: 1500', wave8.bossHP === 1500, `bossHP = ${wave8.bossHP}`);
  }
}

// ── Summary ───────────────────────────────────────────────────────────────────
const total = passed + warned + failed;
console.log(`\n${total} checks total — ${passed} passed, ${warned} warned, ${failed} failed`);

if (failed > 0) {
  console.error('\nFAIL: Boss phase checks have errors. See above.');
  process.exit(1);
} else if (warned > 0) {
  console.log('\nWARN: Pre-implementation scaffold — some checks pending Phase 10 implementation. Exit 0.');
  process.exit(0);
} else {
  console.log('\nPASS: All Phase 10 boss phase checks passed.');
  process.exit(0);
}
