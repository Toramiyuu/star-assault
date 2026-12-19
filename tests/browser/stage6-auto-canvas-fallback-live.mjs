import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await context.newPage();
const errors = [];
await page.addInitScript(() => {
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function getContext(type, ...args) {
    if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') return null;
    return original.call(this, type, ...args);
  };
});
page.on('pageerror', (error) => errors.push({ type: 'pageerror', message: error.message }));
page.on('console', (message) => { if (message.type() === 'error') errors.push({ type: 'console', message: message.text() }); });

let result;
try {
  await page.goto(process.env.STAGE6_AUTO_URL || 'http://127.0.0.1:5226/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__GAME__?.scene?.getScenes(true)?.some((scene) => scene.sys.settings.key === 'Menu'), null, { timeout: 90_000 });
  const state = await page.evaluate(() => ({
    rendererType: window.__GAME__.renderer.type,
    activeScenes: window.__GAME__.scene.getScenes(true).map((scene) => scene.sys.settings.key),
    preload: window.__GAME__.registry.get('runtimeAssetDelivery').initial.status,
  }));
  await page.screenshot({ path: resolve('output/web-game/stage6-delivery/stage6-auto-canvas.png'), fullPage: true });
  result = { pass: errors.length === 0 && state.rendererType === 1 && state.preload === 'loaded', ...state, errors };
} catch (error) {
  result = { pass: false, fatal: error.stack || String(error), errors };
} finally {
  await writeFile(resolve('output/web-game/stage6-delivery/stage6-auto-canvas-result.json'), `${JSON.stringify(result, null, 2)}\n`);
  await browser.close();
}
console.log(JSON.stringify(result, null, 2));
if (!result.pass) process.exitCode = 1;

