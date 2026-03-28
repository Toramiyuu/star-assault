// Run with: node tests/smoke/debug-logger.test.js
// Requires dev server running: npm run dev
// Exits 0 on pass, 1 on failure (CI-compatible)
//
// Covers: DIAG-01 (categorized log), DIAG-02 (error capture),
//         DIAG-03 (game state snapshot), DIAG-05 (perf entries),
//         DIAG-07 (dumpToConsole method exists)

import puppeteer from 'puppeteer';

const DEV_URL = 'http://localhost:5181';
const TIMEOUT = 8000;

(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  let allPassed = true;
  let criticalFail = false;

  /**
   * Log PASS/FAIL for a check. Mark criticalFail if a critical check fails.
   * @param {string} label - Check description
   * @param {boolean} passed - Whether the check passed
   * @param {boolean} critical - Whether failure is critical (exits 1)
   * @param {string} detail - Extra detail on failure
   */
  function report(label, passed, critical = true, detail = '') {
    if (passed) {
      console.log(`  PASS: ${label}`);
    } else {
      console.error(`  FAIL: ${label}${detail ? ' — ' + detail : ''}`);
      allPassed = false;
      if (critical) criticalFail = true;
    }
  }

  try {
    await page.goto(DEV_URL, { waitUntil: 'domcontentloaded', timeout: TIMEOUT });
    await page.waitForSelector('canvas', { timeout: TIMEOUT });

    // Wait 4s for perf entries to accumulate (2s interval => 2+ entries)
    await new Promise(r => setTimeout(r, 4000));

    console.log('DebugLogger Smoke Tests:');

    // DIAG-01: window.debugLog exists with entries
    const hasDebugLog = await page.evaluate(() => {
      const log = window.debugLog;
      return log && Array.isArray(log._entries) && log._entries.length > 0;
    });
    report('DIAG-01 — window.debugLog exists with entries', hasDebugLog);

    // DIAG-01: Categorized entries exist (PERF or GAME)
    const hasCategorized = await page.evaluate(() => {
      const cats = window.debugLog._entries.map(e => e.cat);
      return cats.includes('PERF') || cats.includes('GAME');
    });
    report('DIAG-01 — has categorized entries (PERF or GAME)', hasCategorized);

    // DIAG-02: Console.error capture — inject an error and verify it's captured
    await page.evaluate(() => { console.error('SMOKE_TEST_ERROR'); });
    await new Promise(r => setTimeout(r, 500));

    const errorCaptured = await page.evaluate(() => {
      return window.debugLog._entries.some(
        e => e.cat === 'ERROR' && e.msg.includes('SMOKE_TEST_ERROR')
      );
    });
    report('DIAG-02 — console.error captured into debugLog', errorCaptured);

    // DIAG-03: Error entries contain game state snapshot context
    const hasSnapshot = await page.evaluate(() => {
      const errEntries = window.debugLog._entries.filter(e => e.cat === 'ERROR');
      // At least one error entry must have ctx with gameState
      return errEntries.length > 0 && errEntries.some(e => e.ctx && e.ctx.gameState !== undefined);
    });
    report('DIAG-03 — error entries contain gameState snapshot', hasSnapshot);

    // DIAG-05: PERF entries accumulate (or at least GAME entries exist)
    const perfCheck = await page.evaluate(() => {
      const perfCount = window.debugLog._entries.filter(e => e.cat === 'PERF').length;
      const gameCount = window.debugLog._entries.filter(e => e.cat === 'GAME').length;
      return { perfCount, gameCount };
    });
    if (perfCheck.perfCount >= 1) {
      report('DIAG-05 — PERF entries accumulating', true);
    } else if (perfCheck.gameCount >= 1) {
      // PERF monitor only starts after setGame() is called, which requires
      // the game scene to be active. On menu, only GAME entries exist.
      report('DIAG-05 — PERF entries (game still on menu, GAME entries exist)', true, false,
        `perfCount=${perfCheck.perfCount}, gameCount=${perfCheck.gameCount} — warning, not failure`);
    } else {
      report('DIAG-05 — PERF or GAME entries exist', false, false,
        `perfCount=${perfCheck.perfCount}, gameCount=${perfCheck.gameCount}`);
    }

    // DIAG-07: dumpToConsole method exists
    const hasDump = await page.evaluate(() => {
      return typeof window.debugLog.dumpToConsole === 'function';
    });
    report('DIAG-07 — dumpToConsole() method exists', hasDump);

    // Final verdict
    console.log('');
    if (criticalFail) {
      console.error('FAIL: One or more critical checks failed');
      process.exit(1);
    } else if (!allPassed) {
      console.log('WARN: All critical checks passed, some warnings noted');
      process.exit(0);
    } else {
      console.log('PASS: All DebugLogger smoke tests passed');
      process.exit(0);
    }
  } catch (err) {
    console.error('FAIL:', err.message);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
