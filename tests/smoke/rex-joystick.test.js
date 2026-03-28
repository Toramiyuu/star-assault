// Run with: node tests/smoke/rex-joystick.test.js
// Requires dev server running: npm run dev (port 5181)
// Exits 0 on pass, 1 on failure (CI-compatible)
//
// Verifies that the rexrainbow VirtualJoystick plugin instantiates
// successfully on Phaser 3.90 by checking for the console log message
// emitted by BootScene's smoke test.

import puppeteer from 'puppeteer';

const DEV_URL = 'http://localhost:5181';
const TIMEOUT = 8000;

(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();

  let passed = false;
  let failed = false;

  // Capture console messages from the game
  page.on('console', (msg) => {
    const text = msg.text();
    if (text.includes('[Phase14] VirtualJoystick smoke test PASSED')) {
      passed = true;
    }
    if (text.includes('[Phase14] VirtualJoystick smoke test FAILED')) {
      failed = true;
    }
  });

  try {
    await page.goto(DEV_URL, { waitUntil: 'domcontentloaded', timeout: TIMEOUT });
    await page.waitForSelector('canvas', { timeout: TIMEOUT });

    // Wait up to 8s for the smoke test message to appear
    const deadline = Date.now() + TIMEOUT;
    while (!passed && !failed && Date.now() < deadline) {
      await new Promise(r => setTimeout(r, 200));
    }

    if (failed) {
      console.error('FAIL: VirtualJoystick smoke test reported FAILED in console');
      process.exit(1);
    }
    if (!passed) {
      console.error('FAIL: VirtualJoystick smoke test message not found within timeout');
      process.exit(1);
    }

    console.log('PASS: VirtualJoystick smoke test PASSED message detected in console');
    process.exit(0);
  } catch (err) {
    console.error('FAIL:', err.message);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
