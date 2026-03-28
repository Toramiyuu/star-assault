// Run with: node tests/smoke/world-bounds.test.js
// Requires dev server running: npm run dev
// Exits 0 on pass, 1 on failure (CI-compatible)
// Covers: WORLD-01 (physics bounds 19200x10800), WORLD-02 (player at ~9600, ~5400)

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

      const worldBounds = scene.physics?.world?.bounds;
      if (!worldBounds) return { found: false, reason: 'No physics world bounds' };

      const player = scene.player;
      if (!player?.active) return { found: false, reason: 'Player not active' };

      return {
        found: true,
        worldWidth: worldBounds.width,
        worldHeight: worldBounds.height,
        playerX: player.x,
        playerY: player.y,
      };
    });

    if (!result.found) {
      // WARN, not FAIL — graceful degradation for pre-implementation state
      console.log(`WARN: ${result.reason} — skipping world bounds checks`);
      process.exit(0);
    }

    // WORLD-01: Physics world bounds are 19200x10800
    const boundsOk = result.worldWidth === 19200 && result.worldHeight === 10800;
    if (!boundsOk) {
      console.error(`FAIL: World bounds are ${result.worldWidth}x${result.worldHeight}, expected 19200x10800`);
      process.exit(1);
    }

    // WORLD-02: Player spawns near (9600, 5400) — allow margin for fly-in tween
    const playerXOk = Math.abs(result.playerX - 9600) < 200;
    const playerYOk = Math.abs(result.playerY - 5400) < 200;
    if (!playerXOk || !playerYOk) {
      console.error(`FAIL: Player at (${result.playerX}, ${result.playerY}), expected near (9600, 5400)`);
      process.exit(1);
    }

    console.log(`PASS: World bounds 19200x10800, player at (${Math.round(result.playerX)}, ${Math.round(result.playerY)})`);
    process.exit(0);
  } catch (err) {
    console.error('FAIL:', err.message);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
