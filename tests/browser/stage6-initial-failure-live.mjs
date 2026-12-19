import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const baseURL = process.env.STAGE6_URL || 'http://127.0.0.1:5226/?renderer=canvas';
const outputDir = resolve('output/web-game/stage6-delivery');
await mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await context.newPage();
const expectedAsset = 'assets/audio/music/menu.mp3';
const unexpectedErrors = [];
let aborted = 0;
await page.route(`**/${expectedAsset}`, async (route) => { aborted++; await route.abort('failed'); });
page.on('pageerror', (error) => unexpectedErrors.push({ type: 'pageerror', message: error.message }));
page.on('console', (message) => {
  if (message.type() === 'error' && !message.text().includes('ERR_FAILED')) {
    unexpectedErrors.push({ type: 'console', message: message.text() });
  }
});

let result;
try {
  await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__PRELOAD_SETTLED__ === true, null, { timeout: 90_000 });
  const state = await page.evaluate(() => ({
    report: window.__GAME__.registry.get('runtimeAssetDelivery').report(),
    activeScenes: window.__GAME__.scene.getScenes(true).map((scene) => scene.sys.settings.key),
    preloadComplete: window.__PRELOAD_COMPLETE__,
  }));
  await page.screenshot({ path: resolve(outputDir, 'stage6-initial-failure.png'), fullPage: true });
  result = {
    pass: aborted >= 1 && unexpectedErrors.length === 0
      && state.report.initial.status === 'failed'
      && state.report.initial.failed.some(({ url }) => url.includes(expectedAsset))
      && state.activeScenes.includes('Preload') && !state.activeScenes.includes('Menu')
      && state.preloadComplete === false,
    aborted,
    expectedAsset,
    ...state,
    unexpectedErrors,
  };
} catch (error) {
  result = { pass: false, fatal: error.stack || String(error), aborted, unexpectedErrors };
} finally {
  await writeFile(resolve(outputDir, 'stage6-initial-failure-result.json'), `${JSON.stringify(result, null, 2)}\n`);
  await browser.close();
}

console.log(JSON.stringify(result, null, 2));
if (!result.pass) process.exitCode = 1;

