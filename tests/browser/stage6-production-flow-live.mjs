import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';

const baseURL = process.env.STAGE6_URL || 'http://127.0.0.1:5226/';
const outputDir = resolve('output/web-game/stage6-delivery');
// This is the total production-flow budget, not a fresh late-loader allowance.
// Subtract elapsed startup time below so the inner wait and final assertion
// enforce the same honest ten-minute end-to-end ceiling.
const productionFlowTimeout = Number(process.env.STAGE6_PRODUCTION_TIMEOUT || 600_000);
await mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = [];
const requests = [];
const startedAt = Date.now();

page.on('pageerror', (error) => errors.push({ type: 'pageerror', message: error.message }));
page.on('console', (message) => {
  if (message.type() === 'error') errors.push({ type: 'console', message: message.text() });
  else if (message.type() === 'warning' && /missing|__MISSING|texture.*not found|audio.*not found/i.test(message.text())) {
    errors.push({ type: 'warning', message: message.text() });
  }
});
page.on('requestfailed', (request) => errors.push({ type: 'requestfailed', url: request.url(), message: request.failure()?.errorText }));
page.on('response', (response) => {
  const url = response.url();
  requests.push({ url, status: response.status() });
  if (response.status() >= 400) errors.push({ type: 'http', url, status: response.status() });
});

const activeScenes = () => page.evaluate(() => window.__GAME__?.scene?.getScenes(true)
  .map((scene) => scene.sys.settings.key) || []);
const waitScene = (key, timeout = 120_000) => page.waitForFunction((sceneKey) =>
  window.__GAME__?.scene?.getScenes(true)?.some((scene) => scene.sys.settings.key === sceneKey), key, { timeout });
const clickVirtual = async (x, y) => {
  const canvas = page.locator('canvas');
  const box = await canvas.boundingBox();
  if (!box) throw new Error('Canvas has no bounding box.');
  await canvas.click({ position: { x: x / 1920 * box.width, y: y / 1080 * box.height } });
};

let result;
try {
  await page.goto(baseURL, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await page.waitForFunction(() => window.__PRELOAD_SETTLED__ === true, null, { timeout: 90_000 });
  await waitScene('Menu', 30_000);
  const menuAt = Date.now();
  const initialReport = await page.evaluate(() => window.__GAME__.registry.get('runtimeAssetDelivery').report());
  const gameChunkBeforePlay = requests.some(({ url }) => /GameScene-[^/]+\.js/.test(url));
  await page.screenshot({ path: resolve(outputDir, 'stage6-menu.png'), fullPage: true });

  await clickVirtual(960, 810);
  await waitScene('Prologue', 60_000);
  await clickVirtual(960, 540);
  await page.waitForTimeout(250);
  await clickVirtual(960, 540);
  await waitScene('StarterSelectScene', 30_000);
  await page.screenshot({ path: resolve(outputDir, 'stage6-starter.png'), fullPage: true });

  await clickVirtual(626, 581);
  await page.waitForTimeout(250);
  await clickVirtual(960, 878);
  const runLoadAt = Date.now();
  await page.waitForFunction(() => {
    const state = window.__GAME__?.registry?.get('runtimeAssetDelivery')?.run;
    return state?.status === 'loaded' || state?.status === 'failed';
  }, null, { timeout: 240_000 });
  const runReport = await page.evaluate(() => window.__GAME__.registry.get('runtimeAssetDelivery').report());
  if (runReport.run.status !== 'loaded') throw new Error(`Run asset delivery failed: ${JSON.stringify(runReport.run.failed.slice(0, 5))}`);
  await waitScene('Game', 60_000);
  await page.waitForFunction(() => window.__SA_ACTIVE_GAME_SCENE?.gameStarted === true, null, { timeout: 60_000 });
  const gameplayAt = Date.now();
  const gameplayScreenshot = await page.screenshot({ path: resolve(outputDir, 'stage6-gameplay.png'), fullPage: true });
  const screenshotStats = await sharp(gameplayScreenshot).stats();
  const gameplayLuma = screenshotStats.channels.slice(0, 3)
    .reduce((sum, channel) => sum + channel.mean, 0) / 3;

  // The real opening dialogue intentionally pauses gameplay-owned startup.
  // Advance it through actual keyboard input so background delivery can resume.
  await page.waitForFunction(() =>
    (window.__SA_ACTIVE_GAME_SCENE?.pauseManager?.reasons || []).includes('narrative'), null, { timeout: 10_000 });
  for (let index = 0; index < 30; index++) {
    const reasons = await page.evaluate(() => window.__SA_ACTIVE_GAME_SCENE?.pauseManager?.reasons || []);
    if (!reasons.includes('narrative')) break;
    await page.waitForFunction(() => {
      const scene = window.__SA_ACTIVE_GAME_SCENE;
      return !(scene?.pauseManager?.reasons || []).includes('narrative')
        || scene?.narrative?.dialogueBox?._tapReady === true;
    }, null, { timeout: 5_000 });
    await page.keyboard.press('Enter');
    await page.waitForTimeout(250);
  }
  await page.waitForFunction(() => !(window.__SA_ACTIVE_GAME_SCENE?.pauseManager?.reasons || []).includes('narrative'), null, { timeout: 30_000 });

  const remainingProductionBudget = Math.max(1, productionFlowTimeout - (Date.now() - startedAt));
  await page.waitForFunction(() => {
    const state = window.__GAME__?.registry?.get('runtimeAssetDelivery')?.late;
    return state?.status === 'loaded' || state?.status === 'failed';
  }, null, { timeout: remainingProductionBudget });
  const finalReport = await page.evaluate(() => window.__GAME__.registry.get('runtimeAssetDelivery').report());
  await page.waitForFunction(() => window.__SA_ACTIVE_GAME_SCENE?.startup?.status?.('late-assets') === 'completed', null, { timeout: 30_000 });
  const startupReport = await page.evaluate(() => window.__SA_ACTIVE_GAME_SCENE.startup.report());
  const gameplayState = await page.evaluate(() => ({
    activeScenes: window.__GAME__.scene.getScenes(true).map((scene) => scene.sys.settings.key),
    gameStarted: window.__SA_ACTIVE_GAME_SCENE?.gameStarted,
    playerActive: !!window.__SA_ACTIVE_GAME_SCENE?.player?.active,
    runTime: window.__SA_ACTIVE_GAME_SCENE?.runTime,
  }));
  const rendererHealth = await page.evaluate(() => {
    const renderer = window.__GAME__?.renderer;
    const textureKeys = ['cp_player_lv1', 'ludo_bg_far', 'ludo_bg_mid'];
    const textures = Object.fromEntries(textureKeys.map((key) => {
      const texture = window.__GAME__?.textures?.get?.(key);
      return [key, {
        exists: !!texture && texture.key !== '__MISSING',
        gpuTexture: !!texture?.source?.[0]?.glTexture,
      }];
    }));
    return {
      rendererType: renderer?.type,
      hasContext: !!renderer?.gl,
      contextLost: renderer?.gl?.isContextLost?.() ?? true,
      textures,
    };
  });
  const missingWarnings = errors.filter((error) => /missing|__MISSING|texture.*not found|audio.*not found/i.test(error.message || ''));
  const runHistory = finalReport.run.history.map(({ status }) => status);
  const lateHistory = finalReport.late.history.map(({ status }) => status);
  result = {
    pass: errors.length === 0 && !gameChunkBeforePlay && finalReport.late.status === 'loaded'
      && gameplayState.gameStarted && gameplayState.playerActive
      && rendererHealth.rendererType === 2 && rendererHealth.hasContext && !rendererHealth.contextLost
      && rendererHealth.textures.cp_player_lv1.exists && rendererHealth.textures.cp_player_lv1.gpuTexture
      && gameplayLuma > 5
      && ['queued', 'loading', 'loaded'].every((status) => runHistory.includes(status))
      && ['queued', 'loading', 'loaded'].every((status) => lateHistory.includes(status))
      && startupReport.jobs.find(({ id }) => id === 'late-assets')?.status === 'completed'
      && menuAt - startedAt <= 30_000
      && runLoadAt - menuAt <= 30_000
      && gameplayAt - runLoadAt <= 90_000
      && Date.now() - startedAt <= productionFlowTimeout,
    timingsMs: { menu: menuAt - startedAt, runLoad: runLoadAt - menuAt, gameplay: gameplayAt - runLoadAt, total: Date.now() - startedAt },
    gameChunkBeforePlay,
    initialReport,
    runReport,
    finalReport,
    startupReport,
    gameplayState,
    rendererHealth,
    gameplayLuma,
    runHistory,
    lateHistory,
    requestCount: requests.length,
    missingWarnings,
    errors,
  };
} catch (error) {
  const diagnostics = await page.evaluate(() => ({
    delivery: window.__GAME__?.registry?.get('runtimeAssetDelivery')?.report?.() ?? null,
    startup: window.__SA_ACTIVE_GAME_SCENE?.startup?.report?.() ?? null,
    gameStarted: window.__SA_ACTIVE_GAME_SCENE?.gameStarted,
  })).catch(() => null);
  result = { pass: false, fatal: error.stack || String(error), activeScenes: await activeScenes().catch(() => []), diagnostics, errors, requestCount: requests.length };
} finally {
  await writeFile(resolve(outputDir, 'stage6-production-flow-result.json'), `${JSON.stringify(result, null, 2)}\n`);
  await browser.close();
}

console.log(JSON.stringify(result, null, 2));
if (!result.pass) process.exitCode = 1;
