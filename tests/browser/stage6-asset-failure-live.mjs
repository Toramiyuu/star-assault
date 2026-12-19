import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const baseURL = process.env.STAGE6_URL || 'http://127.0.0.1:5226/?renderer=canvas';
const outputDir = resolve('output/web-game/stage6-delivery');
await mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await context.newPage();
const unexpectedErrors = [];
const expectedAsset = 'assets/audio/boost.mp3';
let aborted = 0;
await page.route(`**/${expectedAsset}`, async (route) => { aborted++; await route.abort('failed'); });
page.on('pageerror', (error) => unexpectedErrors.push({ type: 'pageerror', message: error.message }));
page.on('console', (message) => {
  if (message.type() === 'error' && !message.text().includes('ERR_FAILED')) {
    unexpectedErrors.push({ type: 'console', message: message.text() });
  }
});

const waitScene = (key, timeout = 60_000) => page.waitForFunction((sceneKey) =>
  window.__GAME__?.scene?.getScenes(true)?.some((scene) => scene.sys.settings.key === sceneKey), key, { timeout });
const clickVirtual = async (x, y) => {
  const canvas = page.locator('canvas');
  const box = await canvas.boundingBox();
  await canvas.click({ position: { x: x / 1920 * box.width, y: y / 1080 * box.height } });
};

let result;
try {
  await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
  await waitScene('Menu', 90_000);
  await clickVirtual(960, 810);
  await waitScene('Prologue');
  await clickVirtual(960, 540);
  await page.waitForTimeout(200);
  await clickVirtual(960, 540);
  await waitScene('StarterSelectScene');
  await clickVirtual(626, 581);
  await page.waitForTimeout(200);
  await clickVirtual(960, 878);
  await page.waitForFunction(() => {
    const run = window.__GAME__?.registry?.get('runtimeAssetDelivery')?.run;
    return run?.status === 'failed' && run?.completedAt;
  }, null, { timeout: 120_000 });
  await waitScene('RunLoad');
  const report = await page.evaluate(() => window.__GAME__.registry.get('runtimeAssetDelivery').report());
  const activeScenes = await page.evaluate(() => window.__GAME__.scene.getScenes(true).map((scene) => scene.sys.settings.key));
  await page.screenshot({ path: resolve(outputDir, 'stage6-run-failure.png'), fullPage: true });
  result = {
    pass: aborted >= 1 && unexpectedErrors.length === 0 && report.run.status === 'failed'
      && report.run.failed.some(({ url }) => url.includes('assets/audio/boost.mp3'))
      && activeScenes.includes('RunLoad') && !activeScenes.includes('Game'),
    aborted,
    expectedAsset,
    activeScenes,
    run: report.run,
    unexpectedErrors,
  };
} catch (error) {
  result = { pass: false, fatal: error.stack || String(error), aborted, unexpectedErrors };
} finally {
  await writeFile(resolve(outputDir, 'stage6-asset-failure-result.json'), `${JSON.stringify(result, null, 2)}\n`);
  await browser.close();
}

console.log(JSON.stringify(result, null, 2));
if (!result.pass) process.exitCode = 1;
