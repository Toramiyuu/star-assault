// Run with: node tests/smoke/virtual-joystick-active.test.js
// Requires dev server running: npm run dev (port 5181)
// Exits 0 on pass, 1 on failure (CI-compatible)
// Covers: LAND-04, LAND-05 (VirtualJoystick for mobile landscape touch input)
//
// Verifies that the VirtualJoystick is instantiated in the Game scene on
// touch-capable devices, positioned in the left third of the screen, with
// base and thumb game objects pinned to the viewport (scrollFactor 0).

import puppeteer from 'puppeteer';

const DEV_URL = 'http://localhost:5181/?dev=1';
const TIMEOUT = 12000;

(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));

  try {
    // Emulate a touch-capable device so the game detects mobile input
    await page.emulate({
      viewport: { width: 1920, height: 1080, hasTouch: true, deviceScaleFactor: 1 },
      userAgent: 'Mozilla/5.0 (Linux; Android 12; Pixel 6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
    });

    await page.goto(DEV_URL, { waitUntil: 'domcontentloaded', timeout: TIMEOUT });
    await page.waitForSelector('canvas', { timeout: TIMEOUT });

    // Wait for Phaser to boot (Boot -> Preload -> Menu)
    await new Promise(r => setTimeout(r, 2000));

    // Force-launch Game scene directly (bypasses Menu/Prologue/StarterSelect)
    await page.evaluate(() => {
      const game = window.__GAME__;
      if (game) game.scene.start('Game', { dev: true });
    });

    // Wait for Game scene to initialise + countdown to progress (~4s)
    await new Promise(r => setTimeout(r, 4500));

    if (errors.length > 0) {
      console.error('FAIL: JS errors detected:\n' + errors.join('\n'));
      process.exit(1);
    }

    // ── Check 1: joystick exists on the Game scene ──
    const joystickCheck = await page.evaluate(() => {
      const game = window.__GAME__;
      if (!game) return { ok: false, reason: 'window.__GAME__ not set' };

      const scene = game.scene.scenes.find(s => s.scene.key === 'Game');
      if (!scene || !scene.scene.isActive()) return { ok: false, reason: 'Game scene not active' };

      if (!scene.joystick) return { ok: false, reason: 'scene.joystick is null or undefined' };
      if (typeof scene.joystick !== 'object') return { ok: false, reason: 'scene.joystick is not an object' };

      // ── Check 2: scrollFactor on base and thumb ──
      const base = scene.joystick.base;
      const thumb = scene.joystick.thumb;

      if (!base) return { ok: false, reason: 'joystick.base missing' };
      if (!thumb) return { ok: false, reason: 'joystick.thumb missing' };

      const baseSFX = base.scrollFactorX ?? null;
      const baseSFY = base.scrollFactorY ?? null;
      const thumbSFX = thumb.scrollFactorX ?? null;
      const thumbSFY = thumb.scrollFactorY ?? null;

      if (baseSFX !== 0 || baseSFY !== 0) {
        return { ok: false, reason: `base scrollFactor=(${baseSFX}, ${baseSFY}), expected (0, 0)` };
      }
      if (thumbSFX !== 0 || thumbSFY !== 0) {
        return { ok: false, reason: `thumb scrollFactor=(${thumbSFX}, ${thumbSFY}), expected (0, 0)` };
      }

      // ── Check 3: joystick is in the left third of the screen ──
      // GAME.WIDTH = 1920, left third = x < 640
      const jx = scene.joystick.x;
      const gameWidth = 1920;
      const leftThird = gameWidth / 3;

      if (jx >= leftThird) {
        return { ok: false, reason: `joystick.x=${jx} is not in left third (< ${leftThird})` };
      }

      return {
        ok: true,
        x: jx,
        baseSF: { x: baseSFX, y: baseSFY },
        thumbSF: { x: thumbSFX, y: thumbSFY },
      };
    });

    if (!joystickCheck.ok) {
      console.error(`FAIL: ${joystickCheck.reason}`);
      process.exit(1);
    }

    console.log(`  OK: joystick exists at x=${joystickCheck.x}`);
    console.log(`  OK: base scrollFactor=(${joystickCheck.baseSF.x}, ${joystickCheck.baseSF.y})`);
    console.log(`  OK: thumb scrollFactor=(${joystickCheck.thumbSF.x}, ${joystickCheck.thumbSF.y})`);

    console.log('PASS: VirtualJoystick active in Game scene, left-third positioned, viewport-pinned');
    process.exit(0);
  } catch (err) {
    console.error('FAIL:', err.message);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
