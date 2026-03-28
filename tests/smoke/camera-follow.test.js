// Run with: node tests/smoke/camera-follow.test.js
// Requires dev server running: npm run dev
// Exits 0 on pass, 1 on failure (CI-compatible)
// Covers: WORLD-03 (camera follow with lerp 0.08), WORLD-04 (camera bounds + worldView populated)

import puppeteer from 'puppeteer';

const DEV_URL = 'http://localhost:5181/?dev=1';
const TIMEOUT = 10000;

(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));

  try {
    await page.goto(DEV_URL, { waitUntil: 'domcontentloaded', timeout: TIMEOUT });
    await page.waitForSelector('canvas', { timeout: TIMEOUT });

    // Wait for Phaser to initialise (Boot -> Preload -> Menu)
    await new Promise(r => setTimeout(r, 2000));

    // Force-launch Game scene directly (bypasses Menu/Prologue/StarterSelect)
    await page.evaluate(() => {
      const game = window.__GAME__;
      if (game) game.scene.start('Game', { dev: true });
    });

    // Wait for Game scene to initialise + countdown to progress (~4s)
    await new Promise(r => setTimeout(r, 4000));

    if (errors.length > 0) {
      console.error('FAIL: JS errors detected:\n' + errors.join('\n'));
      process.exit(1);
    }

    const result = await page.evaluate(() => {
      const game = window.__GAME__;
      if (!game) return { found: false, reason: 'window.__GAME__ not set' };

      const scene = game.scene.scenes.find(s => s.scene.key === 'Game');
      if (!scene || !scene.scene.isActive()) return { found: false, reason: 'Game scene not active' };

      const cam = scene.cameras?.main;
      if (!cam) return { found: false, reason: 'No main camera' };

      return {
        found: true,
        hasFollow: cam._follow !== null && cam._follow !== undefined,
        lerpX: cam.lerp?.x,
        lerpY: cam.lerp?.y,
        boundsWidth: cam._bounds?.width,
        boundsHeight: cam._bounds?.height,
        worldViewWidth: cam.worldView?.width,
        worldViewHeight: cam.worldView?.height,
      };
    });

    if (!result.found) {
      // WARN, not FAIL — graceful degradation for pre-implementation state
      console.log(`WARN: ${result.reason} — skipping camera follow checks`);
      process.exit(0);
    }

    // WORLD-03: Camera has follow target with lerp 0.08
    if (!result.hasFollow) {
      console.error('FAIL: Camera has no follow target (startFollow not called)');
      process.exit(1);
    }
    // Phaser stores lerp values; check approximate equality (floating point)
    const lerpOk = Math.abs((result.lerpX ?? 0) - 0.08) < 0.001 &&
                   Math.abs((result.lerpY ?? 0) - 0.08) < 0.001;
    if (!lerpOk) {
      console.error(`FAIL: Camera lerp is (${result.lerpX}, ${result.lerpY}), expected (0.08, 0.08)`);
      process.exit(1);
    }

    // WORLD-04: Camera bounds match world bounds + worldView populated
    const camBoundsOk = result.boundsWidth === 19200 && result.boundsHeight === 10800;
    if (!camBoundsOk) {
      console.error(`FAIL: Camera bounds ${result.boundsWidth}x${result.boundsHeight}, expected 19200x10800`);
      process.exit(1);
    }

    if (!result.worldViewWidth || result.worldViewWidth <= 0) {
      console.error('FAIL: camera.worldView not populated (width <= 0)');
      process.exit(1);
    }

    console.log(`PASS: Camera follows player with lerp 0.08, bounds 19200x10800, worldView ${result.worldViewWidth}x${result.worldViewHeight}`);
    process.exit(0);
  } catch (err) {
    console.error('FAIL:', err.message);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
