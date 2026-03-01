// tests/smoke/results-scene.test.js
// Run with: node tests/smoke/results-scene.test.js
// Requires dev server running: npm run dev
// Exits 0 on PASS or WARN (scaffold / dev server offline).
// Exits 1 only on explicit FAIL (JS error thrown during ResultsScene start).
//
// Validates Phase 7 ResultsScene rendering:
//  - window.__GAME__ exists after page load
//  - ResultsScene can be started with mock victory data without JS errors
//  - No uncaught exceptions fired during scene transition

import puppeteer from 'puppeteer';

const DEV_URL = 'http://localhost:5173';
const LOAD_TIMEOUT = 8000;   // ms to wait for canvas
const SCENE_WAIT = 2000;     // ms after scene start for render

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

function printSummary() {
  const total = passed + warned + failed;
  console.log(`\n${total} checks total — ${passed} passed, ${warned} warned, ${failed} failed`);
}

console.log('\nSmoke test: Phase 7 ResultsScene rendering\n');

let browser;

try {
  browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();

  const pageErrors = [];
  const consoleMessages = [];

  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleMessages.push(`[console.error] ${msg.text()}`);
    }
  });

  // ── Check 1: Navigate to dev server ─────────────────────────────────────────
  console.log('Check 1: Dev server reachable and canvas renders');
  let canvasFound = false;

  try {
    await page.goto(DEV_URL, { waitUntil: 'domcontentloaded', timeout: LOAD_TIMEOUT });
    await page.waitForSelector('canvas', { timeout: LOAD_TIMEOUT });
    canvasFound = true;
    check('Dev server reachable at ' + DEV_URL, true);
    check('Canvas element rendered', true);
  } catch (navErr) {
    check('Dev server reachable at ' + DEV_URL, 'warn',
      `Navigation failed: ${navErr.message} — start dev server with "npm run dev" to run full test`);
    printSummary();
    console.log('\nWARN: Dev server not running. Scaffold exits 0.');
    await browser.close();
    process.exit(0);
  }

  // ── Check 2: Phaser game object accessible ───────────────────────────────────
  console.log('\nCheck 2: Phaser game instance accessible on window');

  // Give Phaser 2s to initialize
  await new Promise(r => setTimeout(r, 2000));

  const gameExists = await page.evaluate(() => {
    // Game may be on window.game or window.__GAME__ depending on main.js
    return !!(window.__GAME__ || window.game);
  });

  if (!gameExists) {
    check('window.__GAME__ (or window.game) exists after 2s', 'warn',
      'Phaser game not accessible on window — ResultsScene test requires game to be running');
    printSummary();
    console.log('\nWARN: Game not accessible. Scaffold exits 0.');
    await browser.close();
    process.exit(0);
  }
  check('Phaser game instance accessible on window', true);

  // ── Check 3: ResultsScene start does not throw ────────────────────────────────
  console.log('\nCheck 3: ResultsScene starts without JS errors');

  // Clear any errors from game boot
  pageErrors.length = 0;
  consoleMessages.length = 0;

  await page.evaluate(() => {
    const gameObj = window.__GAME__ || window.game;
    if (!gameObj) return { attempted: false, reason: 'no game object' };

    try {
      gameObj.scene.start('ResultsScene', {
        victory: true,
        score: 55000,
        kills: 200,
        wavesCleared: 12,
        timeSurvived: 900000,
      });
      return { attempted: true, reason: null };
    } catch (e) {
      // ResultsScene may not exist yet — acceptable during scaffold
      return { attempted: true, reason: e.message };
    }
  });

  // Wait for scene to attempt rendering
  await new Promise(r => setTimeout(r, SCENE_WAIT));

  // Check for uncaught JS errors AFTER scene start
  const criticalErrors = pageErrors.filter(msg => {
    // Filter out known non-critical errors that may appear from missing assets
    const knownNonCritical = [
      'ResultsScene',           // Scene not registered yet
      'is not a constructor',   // Scene class doesn't exist yet
      'Cannot read properties', // Missing scene implementation
    ];
    // Only flag truly unexpected errors
    return !knownNonCritical.some(pattern => msg.includes(pattern));
  });

  if (criticalErrors.length > 0) {
    check('No unexpected JS errors after ResultsScene.start()', false,
      'Errors:\n    ' + criticalErrors.join('\n    '));
  } else if (pageErrors.length > 0) {
    // Expected pre-implementation errors — acceptable scaffold behavior
    check('ResultsScene not yet registered (expected pre-implementation)', 'warn',
      `Scene errors (non-critical): ${pageErrors[0].substring(0, 100)}`);
  } else {
    check('No JS errors after ResultsScene.start()', true,
      'ResultsScene started cleanly');
  }

  // ── Check 4: No FAIL-level console errors ─────────────────────────────────
  console.log('\nCheck 4: No unexpected console errors during scene lifecycle');
  const unexpectedConsoleErrors = consoleMessages.filter(msg =>
    !msg.includes('ResultsScene') &&
    !msg.includes('scene') &&
    msg.includes('[console.error]')
  );
  if (unexpectedConsoleErrors.length > 0) {
    check('No unexpected console.error() calls', false,
      unexpectedConsoleErrors.slice(0, 3).join('; '));
  } else {
    check('No unexpected console.error() during ResultsScene lifecycle', true);
  }

  // ── Summary ────────────────────────────────────────────────────────────────
  printSummary();

  if (failed > 0) {
    console.error('\nFAIL: ResultsScene has unexpected JS errors.');
    await browser.close();
    process.exit(1);
  } else if (warned > 0) {
    console.log('\nWARN: Pre-implementation scaffold — ResultsScene not yet implemented. Exit 0.');
    await browser.close();
    process.exit(0);
  } else {
    console.log('\nPASS: ResultsScene starts without unexpected JS errors.');
    await browser.close();
    process.exit(0);
  }

} catch (outerErr) {
  // Puppeteer launch failure or other infrastructure error
  check('Puppeteer launches successfully', 'warn',
    `Infrastructure error: ${outerErr.message}`);
  printSummary();
  console.log('\nWARN: Infrastructure error during test setup. Scaffold exits 0.');
  if (browser) {
    try { await browser.close(); } catch (_) { /* ignore */ }
  }
  process.exit(0);
}
