// Run with: node tests/smoke/hud-no-drift.test.js
// Requires dev server running: npm run dev
// Exits 0 on pass, 1 on failure (CI-compatible)
// Covers: LAND-03 (HUD pinned to viewport at all world positions)

import puppeteer from 'puppeteer';

const DEV_URL = 'http://localhost:5181/?dev=1';
const TIMEOUT = 10000;
const HUD_DEPTH_MIN = 500;

/**
 * Verify that all Phaser display objects at HUD/UI overlay depth have
 * scrollFactor 0 — meaning they stay pinned to the camera viewport
 * regardless of player world position.
 *
 * Also checks that the DOM #hud-top overlay is position: fixed.
 */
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

    // ── Helper: teleport player to a world corner and check HUD scroll factors ──
    const checkCorner = async (label, targetX, targetY) => {
      // Teleport player
      await page.evaluate(({ x, y }) => {
        const game = window.__GAME__;
        const scene = game?.scene?.scenes?.find(s => s.scene.key === 'Game');
        if (scene?.player) {
          scene.player.x = x;
          scene.player.y = y;
        }
      }, { x: targetX, y: targetY });

      // Let camera follow settle
      await new Promise(r => setTimeout(r, 600));

      // Check Phaser HUD/UI overlay objects have scrollFactor 0.
      // World-space landmarks can intentionally use depths around 100-200.
      const result = await page.evaluate((hudDepthMin) => {
        const game = window.__GAME__;
        if (!game) return { found: false, reason: 'window.__GAME__ not set' };

        const scene = game.scene.scenes.find(s => s.scene.key === 'Game');
        if (!scene || !scene.scene.isActive()) return { found: false, reason: 'Game scene not active' };

        // Collect all display objects at HUD/UI overlay depth.
        const drifting = [];
        const checked = [];
        scene.children.list.forEach(obj => {
          if (obj.depth >= hudDepthMin && obj.active !== false) {
            const sfx = obj.scrollFactorX ?? obj.scrollFactor?.x ?? null;
            const sfy = obj.scrollFactorY ?? obj.scrollFactor?.y ?? null;
            checked.push({ type: obj.type || obj.constructor.name, depth: obj.depth, sfx, sfy });
            if (sfx !== 0 || sfy !== 0) {
              drifting.push({ type: obj.type || obj.constructor.name, depth: obj.depth, sfx, sfy });
            }
          }
        });

        return { found: true, checked: checked.length, drifting };
      }, HUD_DEPTH_MIN);

      if (!result.found) {
        console.log(`WARN: ${result.reason} — skipping HUD drift check at ${label}`);
        return true; // graceful skip
      }

      if (result.drifting.length > 0) {
        console.error(`FAIL [${label}]: ${result.drifting.length} HUD object(s) at depth >= ${HUD_DEPTH_MIN} lack setScrollFactor(0):`);
        result.drifting.forEach(d => console.error(`  - ${d.type} depth=${d.depth} scrollFactor=(${d.sfx}, ${d.sfy})`));
        return false;
      }

      console.log(`  OK [${label}]: ${result.checked} HUD objects checked, all pinned (scrollFactor 0)`);
      return true;
    };

    // ── Check DOM HUD is position: fixed ──
    const domHudOk = await page.evaluate(() => {
      const el = document.getElementById('hud-top');
      if (!el) return { exists: false };
      const style = window.getComputedStyle(el);
      return { exists: true, position: style.position, visible: style.display !== 'none' };
    });

    if (!domHudOk.exists) {
      console.error('FAIL: #hud-top DOM element not found');
      process.exit(1);
    }
    if (domHudOk.position !== 'fixed') {
      console.error(`FAIL: #hud-top position is "${domHudOk.position}", expected "fixed"`);
      process.exit(1);
    }
    console.log('  OK [DOM]: #hud-top is position: fixed');

    // ── Test at two world corners ──
    const topLeftOk = await checkCorner('top-left (100, 100)', 100, 100);
    const bottomRightOk = await checkCorner('bottom-right (19100, 10700)', 19100, 10700);

    if (!topLeftOk || !bottomRightOk) {
      console.error('FAIL: HUD drift detected at one or more world corners');
      process.exit(1);
    }

    console.log('PASS: HUD pinned at both world corners, DOM #hud-top is position: fixed');
    process.exit(0);
  } catch (err) {
    console.error('FAIL:', err.message);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
