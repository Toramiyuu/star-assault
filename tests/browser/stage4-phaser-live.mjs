import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const url = process.env.STAR_ASSAULT_URL || 'http://127.0.0.1:5194/tests/browser/stage4-phaser-harness.html';
const output = new URL('../../output/web-game/stage4-phaser/', import.meta.url);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1100, height: 1100 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
try {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  await page.waitForFunction(() => window.__STAGE4_PHASE__ === 'dialogue-overlay-input', null, { timeout: 30_000 });
  await page.mouse.click(550, 420);
  await page.waitForFunction(() => window.__STAGE4_PHASE__ === 'dialogue-box-input', null, { timeout: 10_000 });
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__STAGE4_PHASE__ === 'ship-evolution-start', null, { timeout: 10_000 });
  await page.locator('#evo-upgrade-btn').click({ force: true });
  await page.waitForFunction(() => window.__STAGE4_PHASE__ === 'ship-evolution-continue', null, { timeout: 10_000 });
  await page.locator('#evo-upgrade-btn').click({ force: true });
  await page.waitForFunction(() => window.__STAGE4_RESULT__, null, { timeout: 30_000 });
  const result = await page.evaluate(() => window.__STAGE4_RESULT__);
  assert.equal(result.pass, true);
  assert.deepEqual(errors, []);
  await writeFile(new URL('stage4-phaser-result.json', output), JSON.stringify({ result, errors }, null, 2));
  await page.screenshot({ path: new URL('stage4-phaser-live.png', output).pathname.replace(/^\/(.:)/, '$1'), fullPage: true });
  console.log(JSON.stringify({ pass: true, result, errors }, null, 2));
} finally { await browser.close(); }
