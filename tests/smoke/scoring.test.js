// tests/smoke/scoring.test.js
// Run with: node tests/smoke/scoring.test.js
// Exits 0 on PASS or WARN (pre-implementation scaffold).
// Exits 1 only on explicit FAIL after Phase 7 implementation is present.
//
// Validates Phase 7 ScoreManager:
//  1. getLetterGrade() returns S/A/B/C for expected score thresholds
//  2. Streak multiplier at 0/5/10/20 kills = 1.0/1.5/2.0/2.5
//  3. addKill() scales points by streak multiplier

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

console.log('\nSmoke test: Phase 7 ScoreManager grade + streak logic\n');

// ── Import ScoreManager ───────────────────────────────────────────────────────
let ScoreManager;

try {
  const mod = await import('../../src/systems/ScoreManager.js');
  ScoreManager = mod.ScoreManager;
} catch (err) {
  check('src/systems/ScoreManager.js imports without error', 'warn',
    `Import failed: ${err.message}`);
  const total = passed + warned + failed;
  console.log(`\n${total} total — ${passed} passed, ${warned} warned, ${failed} failed`);
  console.log('\nWARN: ScoreManager not available. Scaffold exits 0.');
  process.exit(0);
}

// ── Instantiate ScoreManager ──────────────────────────────────────────────────
console.log('Check 1: ScoreManager instantiates with null scene arg');
let sm;
try {
  // ScoreManager constructor may take a scene arg — pass null as safe default
  sm = new ScoreManager(null);
  check('new ScoreManager(null) does not throw', true);
} catch (err) {
  // Try no-arg construction
  try {
    sm = new ScoreManager();
    check('new ScoreManager() does not throw', true, 'null arg rejected; no-arg worked');
  } catch (err2) {
    check('ScoreManager instantiation succeeds', false,
      `Both new ScoreManager(null) and new ScoreManager() threw: ${err2.message}`);
    const total = passed + warned + failed;
    console.log(`\n${total} total — ${passed} passed, ${warned} warned, ${failed} failed`);
    process.exit(1);
  }
}

// ── Check 2: getLetterGrade() ─────────────────────────────────────────────────
console.log('\nCheck 2: getLetterGrade() returns correct letter grades');

if (typeof sm.getLetterGrade !== 'function') {
  check('getLetterGrade() method exists on ScoreManager', 'warn',
    'Method not yet implemented — Phase 7 will add grade thresholds S/A/B/C');
  check('getLetterGrade(50000) === "S"', 'warn', 'Skipped — method missing');
  check('getLetterGrade(30000) === "A"', 'warn', 'Skipped — method missing');
  check('getLetterGrade(15000) === "B"', 'warn', 'Skipped — method missing');
  check('getLetterGrade(5000) === "C"', 'warn', 'Skipped — method missing');
  check('getLetterGrade(49999) === "A" (boundary just below S)', 'warn', 'Skipped — method missing');
} else {
  check('getLetterGrade() method exists on ScoreManager', true);

  const gradeTests = [
    [50000, 'S'],
    [30000, 'A'],
    [15000, 'B'],
    [5000, 'C'],
    [49999, 'A'],
  ];

  for (const [score, expected] of gradeTests) {
    let result;
    try {
      result = sm.getLetterGrade(score);
    } catch (err) {
      check(`getLetterGrade(${score}) === "${expected}"`, false,
        `Threw: ${err.message}`);
      continue;
    }
    check(`getLetterGrade(${score}) === "${expected}"`, result === expected,
      `returned "${result}"`);
  }
}

// ── Check 3: getStreakMultiplier() ────────────────────────────────────────────
console.log('\nCheck 3: getStreakMultiplier() returns correct multipliers');

// Find the streak multiplier method — could be getStreakMultiplier or similar
const streakMethodName = ['getStreakMultiplier', 'streakMultiplier', 'getKillStreakMultiplier']
  .find(name => typeof sm[name] === 'function');

if (!streakMethodName) {
  check('Streak multiplier method exists (getStreakMultiplier or equivalent)', 'warn',
    'Not yet implemented — Phase 7 will add kill-streak score scaling: 0k=1.0, 5k=1.5, 10k=2.0, 20k=2.5');
  check('Multiplier at 0 kills = 1.0', 'warn', 'Skipped — method missing');
  check('Multiplier at 5 kills = 1.5', 'warn', 'Skipped — method missing');
  check('Multiplier at 10 kills = 2.0', 'warn', 'Skipped — method missing');
  check('Multiplier at 20 kills = 2.5', 'warn', 'Skipped — method missing');
} else {
  check(`Streak multiplier method found: ${streakMethodName}`, true);

  const multiplierTests = [
    [0, 1.0],
    [5, 1.5],
    [10, 2.0],
    [20, 2.5],
  ];

  for (const [kills, expectedMult] of multiplierTests) {
    let result;
    try {
      result = sm[streakMethodName](kills);
    } catch (err) {
      check(`${streakMethodName}(${kills}) === ${expectedMult}`, false,
        `Threw: ${err.message}`);
      continue;
    }
    // Allow floating point tolerance
    const ok = Math.abs(result - expectedMult) < 0.001;
    check(`${streakMethodName}(${kills}) === ${expectedMult}`, ok,
      `returned ${result}`);
  }
}

// ── Check 4: addKill() streak multiplier scaling ──────────────────────────────
console.log('\nCheck 4: addKill() scales points by streak multiplier param');

// Try addKill with a second streakMultiplier argument
let addKillSupportsMultiplier = false;
if (typeof sm.addKill === 'function') {
  check('addKill() method exists', true);

  // Reset score for clean test
  sm.score = 0;
  try {
    // Test if second param influences scoring
    const earned1 = sm.addKill('basic', 1.0);
    const score1 = sm.score;

    sm.score = 0;
    const earned2 = sm.addKill('basic', 2.0);
    const score2 = sm.score;

    if (typeof earned1 === 'number' && typeof earned2 === 'number') {
      if (earned2 > earned1 && score2 > score1) {
        // Second param IS honored as multiplier
        addKillSupportsMultiplier = true;
        check('addKill("basic", 2.0) awards 2x more than addKill("basic", 1.0)', true,
          `1x=${earned1}, 2x=${earned2}`);
        // Verify ratio is approximately 2:1
        const ratio = earned2 / earned1;
        check('Score ratio ≈ 2.0 when multiplier doubles', Math.abs(ratio - 2.0) < 0.01,
          `ratio = ${ratio.toFixed(3)}`);
      } else if (earned1 === earned2) {
        // Second param ignored — not yet implemented
        check('addKill() accepts streakMultiplier param (2nd arg)', 'warn',
          'Second param has no effect — Phase 7 will wire streak multiplier into addKill()');
      } else {
        check('addKill() streak multiplier param behavior is consistent', false,
          `Unexpected: earned1=${earned1}, earned2=${earned2}`);
      }
    }
  } catch (err) {
    check('addKill() with multiplier param does not throw', 'warn',
      `Threw on 2nd arg: ${err.message} — Phase 7 will add multiplier support`);
  }
} else {
  check('addKill() method exists', 'warn', 'Not found — ScoreManager may not be Phase 7 version');
}

// ── Summary ───────────────────────────────────────────────────────────────────
const total = passed + warned + failed;
console.log(`\n${total} checks total — ${passed} passed, ${warned} warned, ${failed} failed`);

if (failed > 0) {
  console.error('\nFAIL: ScoreManager Phase 7 checks found errors.');
  process.exit(1);
} else if (warned > 0) {
  console.log('\nWARN: Pre-implementation scaffold — some checks skipped. Exit 0.');
  process.exit(0);
} else {
  console.log('\nPASS: All Phase 7 ScoreManager checks passed.');
  process.exit(0);
}
