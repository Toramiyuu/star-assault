// Run with: node tests/smoke/debug-metrics.test.js
// Requires dev server running: npm run dev
// Exits 0 on pass, 1 on failure (CI-compatible)
//
// Covers: DIAG-04 (localStorage metrics export)

import puppeteer from 'puppeteer';

const DEV_URL = 'http://localhost:5181';
const TIMEOUT = 8000;

(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  let allPassed = true;

  function report(label, passed, detail = '') {
    if (passed) {
      console.log(`  PASS: ${label}`);
    } else {
      console.error(`  FAIL: ${label}${detail ? ' — ' + detail : ''}`);
      allPassed = false;
    }
  }

  try {
    await page.goto(DEV_URL, { waitUntil: 'domcontentloaded', timeout: TIMEOUT });
    await page.waitForSelector('canvas', { timeout: TIMEOUT });

    // Wait for game to initialize and DebugLogger to be ready
    await new Promise(r => setTimeout(r, 3000));

    console.log('DebugLogger Metrics Smoke Tests:');

    // Trigger metrics export manually via page context
    await page.evaluate(() => {
      window.debugLog.exportMetrics('smoke-test');
    });

    // Small delay to ensure localStorage write completes
    await new Promise(r => setTimeout(r, 200));

    // DIAG-04: Verify localStorage contains sa_debug_log with correct structure
    const metricsCheck = await page.evaluate(() => {
      const data = localStorage.getItem('sa_debug_log');
      if (!data) return { exists: false };

      try {
        const parsed = JSON.parse(data);
        return {
          exists: true,
          hasTrigger: parsed.trigger === 'smoke-test',
          hasEntries: Array.isArray(parsed.entries),
          hasSummary: parsed.summary !== undefined,
          hasVersion: parsed.version === '1.0',
          hasExportedAt: typeof parsed.exportedAt === 'string',
          hasSessionDuration: typeof parsed.sessionDuration === 'number',
          entryCount: Array.isArray(parsed.entries) ? parsed.entries.length : 0,
        };
      } catch (e) {
        return { exists: true, parseError: e.message };
      }
    });

    report('DIAG-04 — sa_debug_log exists in localStorage', metricsCheck.exists);

    if (metricsCheck.parseError) {
      report('DIAG-04 — sa_debug_log is valid JSON', false, metricsCheck.parseError);
    } else if (metricsCheck.exists) {
      report('DIAG-04 — trigger is "smoke-test"', metricsCheck.hasTrigger);
      report('DIAG-04 — entries is an array', metricsCheck.hasEntries);
      report('DIAG-04 — summary is present', metricsCheck.hasSummary);
      report('DIAG-04 — version is "1.0"', metricsCheck.hasVersion);
      report('DIAG-04 — exportedAt is a string', metricsCheck.hasExportedAt);
      report('DIAG-04 — sessionDuration is a number', metricsCheck.hasSessionDuration);
      console.log(`  INFO: ${metricsCheck.entryCount} entries exported`);
    }

    // Final verdict
    console.log('');
    if (allPassed) {
      console.log('PASS: All DebugLogger metrics smoke tests passed');
      process.exit(0);
    } else {
      console.error('FAIL: One or more checks failed');
      process.exit(1);
    }
  } catch (err) {
    console.error('FAIL:', err.message);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
