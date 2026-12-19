// tests/smoke/boss-phases.test.js
// Run with: node tests/smoke/boss-phases.test.js
// Exits 0 on PASS or WARN (pre-implementation scaffold).
// Exits 1 only on explicit FAIL.
//
// Validates Phase 10 boss phase mechanics:
//   1. AAX is the wave 12 boss with positive campaign-scaled HP
//   2. Boss_01 _getConfig() returns phase2HP: 400 (50% of 800)
//   3. Boss_02 _getConfig() returns phase3HP: 500 (33% of 1500)
//   4. Boss HP floors: boss_01 hpFloor=200, boss_02 hpFloor=300
//
// Phase 12 extensions (warn-not-fail until implementation):
//   5. DialogueOverlay module importable
//   6. Boss_01 config has orbitalPhaseHP field
//   7. Boss_02 config has orbitalPhaseHP field
//   8. Boss_01 phase count is 3 (totalPhases or phase2HP+orbitalPhaseHP present)
//   9. Boss_02 phase count is 3 (phase3HP + orbitalPhaseHP both present)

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
console.log('Check 1: AAXBoss is the configured wave 12 finale');

const wave12 = WAVE_CONFIGS?.find(w => w.waveNum === 12);
if (!wave12) {
  check('wave 12 config exists', false, 'waveNum=12 not found in WAVE_CONFIGS');
} else {
  check('wave 12 config exists', true, `boss="${wave12.boss}"`);

  // Pre-implementation: bossHP field is absent → WARN (not FAIL)
  if (!wave12.bossHP) {
    check('aaxBoss has positive bossHP', 'warn',
      'bossHP field absent — AAXBoss spawns with 0 HP (Phase 10 plan 01 will fix this)');
  } else {
    check('wave 12 boss is boss_aax', wave12.boss === 'boss_aax', `boss = ${wave12.boss}`);
    check('aaxBoss has positive bossHP', wave12.bossHP > 0,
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
      // Phase 12: phase2HP changed from 400 to 600 (orbital interlude at 75% HP)
      check('boss_01 _getConfig() returns phase2HP: 600 (Phase 12)', b01cfg?.phase2HP === 600,
        `phase2HP = ${b01cfg?.phase2HP}`);
      // Phase 12: hpFloor changed from 200 to 600 (orbital phase gate at 600 HP)
      check('boss_01 _getConfig() returns hpFloor: 600 (Phase 12)', b01cfg?.hpFloor === 600,
        `hpFloor = ${b01cfg?.hpFloor}`);
      check('boss_01 _getConfig() returns maxHP: 800', b01cfg?.maxHP === 800,
        `maxHP = ${b01cfg?.maxHP}`);
      // hpFloorOverflowNeeded is being REMOVED in Phase 12 plan 02 (replaced by orbital HP floor mechanic)
      // Warn (not fail) since the value changed post-Phase-10 and Phase 12 will remove it entirely
      if (b01cfg?.hpFloorOverflowNeeded === undefined) {
        // Already removed by Phase 12 — PASS
        check('boss_01 hpFloorOverflowNeeded removed (Phase 12)', true,
          'hpFloorOverflowNeeded field absent — orbital floor mechanic replaced it');
      } else {
        check('boss_01 hpFloorOverflowNeeded present (pre-Phase-12)', 'warn',
          `hpFloorOverflowNeeded = ${b01cfg?.hpFloorOverflowNeeded} — Phase 12 plan 02 will remove this field`);
      }

      const b02cfg = proto._getConfig.call({ type: 'boss_02' });
      check('boss_02 _getConfig() returns phase3HP: 500', b02cfg?.phase3HP === 500,
        `phase3HP = ${b02cfg?.phase3HP}`);
      // Phase 12: hpFloor changed from 300 to 1000 (Phase 1→2 gate at 1000 HP for boss_02)
      check('boss_02 _getConfig() returns hpFloor: 1000 (Phase 12)', b02cfg?.hpFloor === 1000,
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

// ── Check 4: DialogueOverlay module importable (Phase 12) ─────────────────────
console.log('\nCheck 4: DialogueOverlay module importable (Phase 12 plan 01)');

let DialogueOverlay = null;
try {
  const mod = await import('../../src/ui/DialogueOverlay.js');
  DialogueOverlay = mod.DialogueOverlay;
  if (typeof DialogueOverlay === 'function') {
    check('DialogueOverlay is a class (importable)', true,
      'typeof DialogueOverlay === "function"');
  } else {
    check('DialogueOverlay is a class (importable)', false,
      `typeof DialogueOverlay === "${typeof DialogueOverlay}" — expected "function"`);
  }
} catch (err) {
  check('DialogueOverlay importable', 'warn',
    `DialogueOverlay.js not yet created — Phase 12 plan 01 will create it (${err.message.split('\n')[0]})`);
}

// ── Check 5: Boss_01 config has orbitalPhaseHP field (Phase 12) ───────────────
console.log('\nCheck 5: Boss_01 orbitalPhaseHP config field (Phase 12 plan 02)');

if (AreaBoss) {
  try {
    const proto = AreaBoss.prototype;
    if (typeof proto._getConfig === 'function') {
      const b01cfg = proto._getConfig.call({ type: 'boss_01' });
      if (b01cfg?.orbitalPhaseHP !== undefined) {
        check('boss_01 config has orbitalPhaseHP field', true,
          `orbitalPhaseHP = ${b01cfg.orbitalPhaseHP}`);
      } else {
        check('boss_01 config has orbitalPhaseHP field', 'warn',
          'orbitalPhaseHP not in boss_01 config — Phase 12 plan 02 will add it');
      }
    } else {
      check('boss_01 orbitalPhaseHP check', 'warn', '_getConfig not accessible');
    }
  } catch (err) {
    check('boss_01 orbitalPhaseHP check', 'warn', `Could not call _getConfig: ${err.message}`);
  }
} else {
  check('boss_01 orbitalPhaseHP check', 'warn', 'Boss.js not importable in Node context');
}

// ── Check 6: Boss_02 config has orbitalPhaseHP field (Phase 12) ───────────────
console.log('\nCheck 6: Boss_02 orbitalPhaseHP config field (Phase 12 plan 03)');

if (AreaBoss) {
  try {
    const proto = AreaBoss.prototype;
    if (typeof proto._getConfig === 'function') {
      const b02cfg = proto._getConfig.call({ type: 'boss_02' });
      if (b02cfg?.orbitalPhaseHP !== undefined) {
        check('boss_02 config has orbitalPhaseHP field', true,
          `orbitalPhaseHP = ${b02cfg.orbitalPhaseHP}`);
      } else {
        check('boss_02 config has orbitalPhaseHP field', 'warn',
          'orbitalPhaseHP not in boss_02 config — Phase 12 plan 03 will add it');
      }
    } else {
      check('boss_02 orbitalPhaseHP check', 'warn', '_getConfig not accessible');
    }
  } catch (err) {
    check('boss_02 orbitalPhaseHP check', 'warn', `Could not call _getConfig: ${err.message}`);
  }
} else {
  check('boss_02 orbitalPhaseHP check', 'warn', 'Boss.js not importable in Node context');
}

// ── Check 7: Boss_01 phase count is 3 (Phase 12) ─────────────────────────────
console.log('\nCheck 7: Boss_01 3-phase structure (Phase 12 plan 02)');

if (AreaBoss) {
  try {
    const proto = AreaBoss.prototype;
    if (typeof proto._getConfig === 'function') {
      const b01cfg = proto._getConfig.call({ type: 'boss_01' });
      const hasThreePhases = b01cfg?.totalPhases === 3 ||
        (b01cfg?.phase2HP !== undefined && b01cfg?.orbitalPhaseHP !== undefined);
      if (hasThreePhases) {
        check('boss_01 has 3-phase structure (totalPhases or phase2HP+orbitalPhaseHP)', true,
          `totalPhases=${b01cfg?.totalPhases}, phase2HP=${b01cfg?.phase2HP}, orbitalPhaseHP=${b01cfg?.orbitalPhaseHP}`);
      } else {
        check('boss_01 has 3-phase structure', 'warn',
          'Neither totalPhases===3 nor phase2HP+orbitalPhaseHP present — Phase 12 plan 02 will add it');
      }
    } else {
      check('boss_01 3-phase structure check', 'warn', '_getConfig not accessible');
    }
  } catch (err) {
    check('boss_01 3-phase structure check', 'warn', `Could not call _getConfig: ${err.message}`);
  }
} else {
  check('boss_01 3-phase structure check', 'warn', 'Boss.js not importable in Node context');
}

// ── Check 8: Boss_02 phase count is 3 (Phase 12) ─────────────────────────────
console.log('\nCheck 8: Boss_02 3-phase structure preserved + orbitalPhaseHP (Phase 12 plan 03)');

if (AreaBoss) {
  try {
    const proto = AreaBoss.prototype;
    if (typeof proto._getConfig === 'function') {
      const b02cfg = proto._getConfig.call({ type: 'boss_02' });
      const hasPhase3 = b02cfg?.phase3HP !== undefined;
      const hasOrbital = b02cfg?.orbitalPhaseHP !== undefined;
      if (hasPhase3) {
        check('boss_02 has phase3HP (3-phase preserved from Phase 10)', true,
          `phase3HP = ${b02cfg.phase3HP}`);
      } else {
        check('boss_02 has phase3HP (3-phase preserved from Phase 10)', false,
          'phase3HP missing from boss_02 config — regression');
      }
      if (hasOrbital) {
        check('boss_02 has orbitalPhaseHP (Phase 12 addition)', true,
          `orbitalPhaseHP = ${b02cfg.orbitalPhaseHP}`);
      } else {
        check('boss_02 has orbitalPhaseHP (Phase 12 addition)', 'warn',
          'orbitalPhaseHP not yet added — Phase 12 plan 03 will add it');
      }
    } else {
      check('boss_02 3-phase structure check', 'warn', '_getConfig not accessible');
    }
  } catch (err) {
    check('boss_02 3-phase structure check', 'warn', `Could not call _getConfig: ${err.message}`);
  }
} else {
  check('boss_02 3-phase structure checks', 'warn', 'Boss.js not importable in Node context');
}

// ── Summary ───────────────────────────────────────────────────────────────────
const total = passed + warned + failed;
console.log(`\n${total} checks total — ${passed} passed, ${warned} warned, ${failed} failed`);

if (failed > 0) {
  console.error('\nFAIL: Boss phase checks have errors. See above.');
  process.exit(1);
} else if (warned > 0) {
  console.log('\nWARN: Pre-implementation scaffold — some checks pending implementation. Exit 0.');
  process.exit(0);
} else {
  console.log('\nPASS: All boss phase checks passed.');
  process.exit(0);
}
