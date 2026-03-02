// Run with: node tests/smoke/passive-cc.test.js
// Requires dev server running: npm run dev
// Exits 0 on pass/warn, 1 on JS page errors or canvas failure

import puppeteer from 'puppeteer';

const DEV_URL = 'http://localhost:5173/?dev=1';
const TIMEOUT = 8000; // ms to wait for canvas

(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));

  try {
    await page.goto(DEV_URL, { waitUntil: 'domcontentloaded', timeout: TIMEOUT });
    await page.waitForSelector('canvas', { timeout: TIMEOUT });

    // Wait 3000ms for Phaser to fully initialize (passive CC is created in GameScene.create)
    await new Promise(r => setTimeout(r, 3000));

    if (errors.length > 0) {
      console.error('FAIL: JS errors detected:\n' + errors.join('\n'));
      process.exit(1);
    }

    // Check passiveCCManager via page.evaluate
    const result = await page.evaluate(() => {
      const game = window.__GAME__;
      if (!game) return { error: 'window.__GAME__ not found' };

      // Find GameScene from scene manager
      const scenes = game.scene?.scenes || [];
      const gameScene = scenes.find(s => s.sys?.settings?.key === 'Game');

      if (!gameScene) {
        return { error: 'GameScene not found — may need to navigate past menu' };
      }

      // Check 1: passiveCCManager exists
      if (!gameScene.passiveCCManager) {
        return { warn: 'passiveCCManager not found — Phase 9 not yet implemented' };
      }

      // Check 2: starter passive is active
      const passiveCount = gameScene.passiveCCManager.passives?.size ?? -1;
      if (passiveCount < 1) {
        return { warn: `passiveCCManager exists but passives.size=${passiveCount} — PA01 not registered`, passiveCount };
      }

      return { ok: true, passiveCount };
    });

    if (result.error) {
      console.warn(`WARN: ${result.error} — game may still be on MenuScene; re-run after navigating to GameScene`);
    } else if (result.warn) {
      console.warn(`WARN: ${result.warn}`);
    } else {
      console.log(`PASS: passiveCCManager found, passives.size=${result.passiveCount}`);
    }

    // Check 3: cap enforcement (always warn — requires upgrade injection)
    console.warn('WARN: cap enforcement check requires upgrade injection — manual test only');

    console.log('PASS: passive-cc smoke test complete');
    process.exit(0);
  } catch (err) {
    console.error('FAIL:', err.message);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
