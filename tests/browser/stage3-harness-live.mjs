import { chromium } from 'playwright';
import fs from 'node:fs';
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on('pageerror', (error) => errors.push(`pageerror: ${error}`));
page.on('console', (message) => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });
try {
  await page.goto(process.argv[2] || 'http://127.0.0.1:5213/tests/browser/stage3-combat-harness.html', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForFunction(() => window.__STAGE3_RESULT__, null, { timeout: 15000 });
  const result = await page.evaluate(() => window.__STAGE3_RESULT__);
  const payload = { ...result, errors, pass: result.pass && errors.length === 0 };
  await page.screenshot({ path: 'output/web-game/stage3-combat-acceptance.png', fullPage: true });
  fs.writeFileSync('output/web-game/stage3-combat-acceptance.json', JSON.stringify(payload, null, 2));
  console.log(JSON.stringify(payload, null, 2));
  if (!payload.pass) process.exitCode = 1;
} finally { await browser.close(); }
