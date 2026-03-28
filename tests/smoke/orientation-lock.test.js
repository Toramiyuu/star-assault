// Run with: node tests/smoke/orientation-lock.test.js
// Requires dev server running: npm run dev
// Exits 0 on pass, 1 on failure (CI-compatible)

import puppeteer from 'puppeteer';

const DEV_URL = 'http://localhost:5181';
const TIMEOUT = 8000; // ms to wait for page load

(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));

  try {
    // ── Portrait mode: overlay should be visible ──────────────────────────
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await page.goto(DEV_URL, { waitUntil: 'domcontentloaded', timeout: TIMEOUT });
    await page.waitForSelector('canvas', { timeout: TIMEOUT });

    // Give CSS a moment to apply media queries
    await new Promise(r => setTimeout(r, 500));

    const overlayVisible = await page.evaluate(() => {
      const overlay = document.getElementById('rotate-overlay');
      if (!overlay) return false;
      return window.getComputedStyle(overlay).display !== 'none';
    });
    if (!overlayVisible) {
      console.error('FAIL: rotate overlay not shown in portrait');
      process.exit(1);
    }

    // ── Landscape mode: overlay should be hidden ──────────────────────────
    await page.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true });

    // Wait for CSS to recalculate after viewport change
    await new Promise(r => setTimeout(r, 500));

    const overlayHidden = await page.evaluate(() => {
      const overlay = document.getElementById('rotate-overlay');
      if (!overlay) return true; // No overlay = hidden
      return window.getComputedStyle(overlay).display === 'none';
    });
    if (!overlayHidden) {
      console.error('FAIL: rotate overlay still shown in landscape');
      process.exit(1);
    }

    // ── Check for JS errors ──────────────────────────────────────────────
    if (errors.length > 0) {
      console.error('FAIL: JS errors detected:\n' + errors.join('\n'));
      process.exit(1);
    }

    console.log('PASS: Orientation overlay shows in portrait, hides in landscape');
    process.exit(0);
  } catch (err) {
    console.error('FAIL:', err.message);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
