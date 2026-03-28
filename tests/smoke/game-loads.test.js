// Run with: node tests/smoke/game-loads.test.js
// Requires dev server running: npm run dev
// Exits 0 on pass, 1 on failure (CI-compatible)

import puppeteer from 'puppeteer';

const DEV_URL = 'http://localhost:5181';
const TIMEOUT = 8000; // ms to wait for canvas

(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));

  try {
    await page.goto(DEV_URL, { waitUntil: 'domcontentloaded', timeout: TIMEOUT });
    await page.waitForSelector('canvas', { timeout: TIMEOUT });

    // Give Phaser 2s to initialize and surface any startup errors
    await new Promise(r => setTimeout(r, 2000));

    if (errors.length > 0) {
      console.error('FAIL: JS errors detected:\n' + errors.join('\n'));
      process.exit(1);
    }

    // Validate canvas dimensions are 1920x1080 (landscape)
    const canvasSize = await page.evaluate(() => {
      const canvas = document.querySelector('canvas');
      return { width: canvas.width, height: canvas.height };
    });
    if (canvasSize.width !== 1920 || canvasSize.height !== 1080) {
      console.error(`FAIL: Canvas is ${canvasSize.width}x${canvasSize.height}, expected 1920x1080`);
      process.exit(1);
    }

    console.log('PASS: Game loads, canvas renders at 1920x1080, no JS errors');
    process.exit(0);
  } catch (err) {
    console.error('FAIL:', err.message);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
