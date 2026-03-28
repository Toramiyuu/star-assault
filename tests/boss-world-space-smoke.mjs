// Run with: node tests/boss-world-space-smoke.mjs
// Requires dev server running: npx vite --port 5181
// Exits 0 on pass, 1 on failure (CI-compatible)
// Covers: BOSS-01 through BOSS-05

import puppeteer from 'puppeteer';

const DEV_URL = 'http://localhost:5181/?dev=1';
const TIMEOUT = 15000;

// ── Constants (must match src/config/constants.js) ──────────────────────────

const GAME_WIDTH = 1920;
const GAME_HEIGHT = 1080;
const WORLD_WIDTH = 19200;
const WORLD_HEIGHT = 10800;

// BOSS_ENCOUNTER constants
const BOSS_SPAWN_OFFSET = 400;
const BOSS_ZOOM_LEVEL = 0.85;
const BOSS_WARNING_DEPTH = 200;
const BOSS_DEBUG_CATEGORY = 'GAME';

// ── Helpers ─────────────────────────────────────────────────────────────────

let passCount = 0;
let failCount = 0;

function report(name, pass, detail = '') {
  if (pass) {
    passCount++;
    console.log(`  PASS: ${name}${detail ? ' -- ' + detail : ''}`);
  } else {
    failCount++;
    console.error(`  FAIL: ${name}${detail ? ' -- ' + detail : ''}`);
  }
}

/**
 * Wait for GameScene to be active and BossManager to exist.
 * Polls every 250ms until timeout.
 */
async function waitForGameScene(page, timeoutMs = TIMEOUT) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const ready = await page.evaluate(() => {
      const game = window.__GAME__;
      if (!game) return false;
      const scene = game.scene.scenes.find(s => s.scene.key === 'Game');
      return scene?.scene?.isActive() && scene.boss != null;
    });
    if (ready) return;
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error('Timed out waiting for GameScene + BossManager');
}

/**
 * Inject a helper into the page context that reliably teleports the player.
 * Must be called after GameScene is active.
 */
async function injectTeleportHelper(page) {
  await page.evaluate(() => {
    window.teleportPlayer = (scene, x, y) => {
      scene.touchTarget = null;
      scene.tweens.killTweensOf(scene.player);
      scene.player.x = x;
      scene.player.y = y;
      if (scene.player.body) {
        scene.player.body.reset(x, y);
      }
    };
  });
}

/**
 * Lock game systems to prevent state interference during tests.
 * Same pattern as minimap-smoke.mjs and totem-smoke.mjs.
 */
async function lockGameState(page) {
  await page.evaluate(() => {
    const scene = window.__GAME__.scene.scenes.find(s => s.scene.key === 'Game');

    // Kill narrative system to prevent cutscenes
    if (scene.narrative) {
      scene.narrative.update = () => {};
    }

    // Clear tap-to-move target
    scene.touchTarget = null;

    // Lock cutscenePlaying to false
    Object.defineProperty(scene, 'cutscenePlaying', {
      get() { return false; },
      set() {},
      configurable: true,
    });

    // Lock upgradePaused to false
    Object.defineProperty(scene, 'upgradePaused', {
      get() { return false; },
      set() {},
      configurable: true,
    });

    // Stub upgrade methods that pause the scene
    if (scene.upgradeManager) {
      scene.upgradeManager.triggerWeaponOnlySelection = () => {};
      scene.upgradeManager.triggerCardSelection = () => {};
    }

    // Lock WaveManager state to ACTIVE
    if (scene.waveManager) {
      Object.defineProperty(scene.waveManager, 'state', {
        get() { return 'ACTIVE'; },
        set() {},
        configurable: true,
      });
    }
  });
}

/**
 * Poll for a condition with timeout. Returns the result of conditionFn
 * when truthy, or null on timeout.
 */
async function pollUntil(page, conditionFn, intervalMs = 250, timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const result = await page.evaluate(conditionFn);
    if (result) return result;
    await new Promise(r => setTimeout(r, intervalMs));
  }
  return null;
}

// ── Main ────────────────────────────────────────────────────────────────────

(async () => {
  let browser;
  try {
    browser = await puppeteer.launch({ headless: 'shell', args: ['--no-sandbox'] });
  } catch (err) {
    console.error('FAIL: Could not launch Puppeteer:', err.message);
    process.exit(1);
  }

  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });
  const jsErrors = [];
  page.on('pageerror', (err) => jsErrors.push(err.message));

  try {
    // ── Connect to dev server ───────────────────────────────────────────
    try {
      await page.goto(DEV_URL, { waitUntil: 'domcontentloaded', timeout: TIMEOUT });
    } catch (err) {
      console.error('FAIL: Could not connect to dev server.');
      console.error('Start the dev server first: npx vite --port 5181');
      process.exit(1);
    }

    await page.waitForSelector('canvas', { timeout: TIMEOUT });

    // Wait for Phaser to init (Boot -> Preload -> Menu)
    await new Promise(r => setTimeout(r, 2000));

    // Skip menu -- launch Game scene directly
    await page.evaluate(() => {
      const game = window.__GAME__;
      if (game) game.scene.start('Game', { seed: 'test', dev: true });
    });

    // Wait for GameScene to be active and BossManager populated
    await waitForGameScene(page, TIMEOUT);

    // Extra settle time for scene initialization
    await new Promise(r => setTimeout(r, 1500));

    // Lock game state and inject teleport helper
    await lockGameState(page);
    await injectTeleportHelper(page);

    // Let frames process with locked state
    await new Promise(r => setTimeout(r, 500));

    console.log('\n--- Boss World-Space Smoke Tests (BOSS-01 through BOSS-05) ---\n');

    // ── Setup: Teleport player to non-origin position ───────────────────
    // This proves that boss spawns are relative to the player/camera,
    // NOT at world origin or hardcoded screen-space coords.
    const TELEPORT_X = 5000;
    const TELEPORT_Y = 5000;

    await page.evaluate((tx, ty) => {
      const scene = window.__GAME__.scene.scenes.find(s => s.scene.key === 'Game');
      teleportPlayer(scene, tx, ty);
    }, TELEPORT_X, TELEPORT_Y);

    // Let camera catch up to new player position (lerp 0.08 needs several frames)
    await new Promise(r => setTimeout(r, 1500));

    // ── Force-trigger boss spawn ────────────────────────────────────────
    // Use boss_02 (AreaBoss) which is simpler to test in headless mode
    await page.evaluate(() => {
      const scene = window.__GAME__.scene.scenes.find(s => s.scene.key === 'Game');
      scene.boss.spawnBoss('boss_02', 'top');
    });

    // Wait for boss spawn to process (AreaBoss constructor + fly-in tween start)
    await new Promise(r => setTimeout(r, 500));

    // ── BOSS-01: Boss spawns in world space relative to player ──────────

    const bossPositionInfo = await pollUntil(page, () => {
      const scene = window.__GAME__.scene.scenes.find(s => s.scene.key === 'Game');
      const bm = scene.boss;
      const areaBoss = bm?._activeAreaBoss;
      const sprite = areaBoss?.sprite;
      if (!sprite) return null;

      const playerY = scene.player.y;
      const bossY = sprite.y;
      const cam = scene.cameras.main;
      const wv = cam.worldView;

      return {
        bossX: sprite.x,
        bossY: sprite.y,
        playerX: scene.player.x,
        playerY: scene.player.y,
        cameraX: wv.x,
        cameraY: wv.y,
        cameraW: wv.width,
        cameraH: wv.height,
        bossActive: sprite.active,
      };
    }, 250, 10000);

    if (bossPositionInfo) {
      // Boss Y should be near the player's viewport, NOT at screen-space origin (-220 or similar).
      // The camera is centered on the player, so boss should be within a reasonable distance.
      const distFromPlayer = Math.abs(bossPositionInfo.bossY - bossPositionInfo.playerY);
      const nearPlayer = distFromPlayer < 1500;

      // Also verify boss is NOT at screen-space origin (which would indicate unfixed code)
      const notAtOrigin = bossPositionInfo.bossY > 100;

      report('BOSS-01: Boss near player world position',
        nearPlayer && notAtOrigin,
        `bossY=${Math.round(bossPositionInfo.bossY)} playerY=${Math.round(bossPositionInfo.playerY)} dist=${Math.round(distFromPlayer)}`);

      // Verify boss X is near the camera center (boss spawns from 'top' => centered X).
      // Tolerance 800px: camera lerp (0.08) may not have fully converged when boss
      // spawn position was computed from camera.worldView. The key assertion is that
      // bossX is NOT at screen-space origin (0-1920 range from world left edge).
      const cameraCenterX = bossPositionInfo.cameraX + bossPositionInfo.cameraW / 2;
      const xNearCenter = Math.abs(bossPositionInfo.bossX - cameraCenterX) < 800;
      report('BOSS-01: Boss X near camera center (top spawn)',
        xNearCenter,
        `bossX=${Math.round(bossPositionInfo.bossX)} cameraCenterX=${Math.round(cameraCenterX)}`);
    } else {
      report('BOSS-01: Boss near player world position', false, 'Boss sprite not found after spawn');
      report('BOSS-01: Boss X near camera center (top spawn)', false, 'Boss sprite not found');
    }

    // ── BOSS-02: Camera zoom ────────────────────────────────────────────
    // Camera should be zooming to 0.85 (1000ms tween via Sine.easeInOut).
    // In headless mode, game loop timing can be slower than real-time.
    // Poll until zoom reaches near-target or timeout (10s max).
    const zoomInfo = await pollUntil(page, () => {
      const scene = window.__GAME__.scene.scenes.find(s => s.scene.key === 'Game');
      const zoom = scene.cameras.main.zoom;
      if (Math.abs(zoom - 0.85) < 0.05) return { zoom, converged: true };
      return null;
    }, 200, 10000);

    // If poll timed out, get the current zoom value for the report
    const finalZoom = zoomInfo ?? await page.evaluate(() => {
      const scene = window.__GAME__.scene.scenes.find(s => s.scene.key === 'Game');
      return { zoom: scene.cameras.main.zoom, converged: false };
    });

    // Check if zoom moved away from 1.0 toward 0.85 (proves zoomTo was called).
    // In headless mode the tween may not fully complete, so we check that
    // zoom decreased below 0.95 (moved significantly toward 0.85).
    const zoomDecreased = finalZoom.zoom < 0.95;
    const zoomOnTarget = Math.abs(finalZoom.zoom - BOSS_ZOOM_LEVEL) < 0.05;

    report('BOSS-02: Camera zoom activated (moving toward 0.85)',
      zoomDecreased || zoomOnTarget,
      `zoom=${finalZoom.zoom.toFixed(3)} (target=${BOSS_ZOOM_LEVEL})`);

    // ── BOSS-03: Warning indicator ──────────────────────────────────────
    // The warning indicator is shown during the pre-spawn 1500ms delay.
    // Since we called spawnBoss directly (not via WaveManager sequence),
    // the warning may have already been cleaned up. Test by calling
    // _showWarningIndicator directly and checking the objects exist.

    const warningInfo = await page.evaluate(() => {
      const scene = window.__GAME__.scene.scenes.find(s => s.scene.key === 'Game');
      const bm = scene.boss;

      // Call _showWarningIndicator directly to create the objects
      bm._showWarningIndicator('top');

      // Immediately check if the objects were created
      const arrowExists = bm._warningArrow != null && bm._warningArrow.active;
      const textExists = bm._warningText != null && bm._warningText.active;
      const arrowScrollFactor = bm._warningArrow?.scrollFactorX ?? -1;
      const textScrollFactor = bm._warningText?.scrollFactorX ?? -1;
      const arrowDepth = bm._warningArrow?.depth ?? -1;

      return {
        arrowExists,
        textExists,
        arrowScrollFactor,
        textScrollFactor,
        arrowDepth,
      };
    });

    report('BOSS-03: Warning arrow created',
      warningInfo.arrowExists,
      warningInfo.arrowExists ? 'arrow active' : 'arrow NULL or inactive');

    report('BOSS-03: Warning text created',
      warningInfo.textExists,
      warningInfo.textExists ? 'text active' : 'text NULL or inactive');

    report('BOSS-03: Warning pinned to HUD (scrollFactor 0)',
      warningInfo.arrowScrollFactor === 0 && warningInfo.textScrollFactor === 0,
      `arrow.scrollFactor=${warningInfo.arrowScrollFactor} text.scrollFactor=${warningInfo.textScrollFactor}`);

    report('BOSS-03: Warning at correct depth',
      warningInfo.arrowDepth === BOSS_WARNING_DEPTH,
      `depth=${warningInfo.arrowDepth} (expected ${BOSS_WARNING_DEPTH})`);

    // Clean up the warning indicator
    await page.evaluate(() => {
      const scene = window.__GAME__.scene.scenes.find(s => s.scene.key === 'Game');
      scene.boss._cleanupWarning();
    });

    // ── BOSS-04: Boss health bar visible ────────────────────────────────

    const hpBarInfo = await page.evaluate(() => {
      const scene = window.__GAME__.scene.scenes.find(s => s.scene.key === 'Game');
      const hud = scene.hud;
      return {
        bossBarBgExists: hud?.bossBarBg != null,
        bossBarBgActive: hud?.bossBarBg?.active ?? false,
        bossBarBgScrollFactor: hud?.bossBarBg?.scrollFactorX ?? -1,
      };
    });

    report('BOSS-04: Boss HP bar visible',
      hpBarInfo.bossBarBgExists && hpBarInfo.bossBarBgActive,
      hpBarInfo.bossBarBgExists ? 'bossBarBg active' : 'bossBarBg NULL');

    report('BOSS-04: Boss HP bar pinned to HUD',
      hpBarInfo.bossBarBgScrollFactor === 0,
      `scrollFactor=${hpBarInfo.bossBarBgScrollFactor}`);

    // ── BOSS-05: Debug log entry ────────────────────────────────────────

    const debugLogInfo = await page.evaluate(() => {
      const dl = window.debugLog;
      if (!dl) return { loggerExists: false };

      const entries = dl._entries || dl.getEntries?.() || [];
      const bossSpawnEntry = entries.find(e =>
        e.msg?.includes('Boss spawned') && e.cat === 'GAME'
      );

      return {
        loggerExists: true,
        entryCount: entries.length,
        bossSpawnFound: bossSpawnEntry != null,
        bossSpawnMsg: bossSpawnEntry?.msg ?? null,
        bossSpawnCategory: bossSpawnEntry?.cat ?? null,
      };
    });

    report('BOSS-05: DebugLogger exists',
      debugLogInfo.loggerExists,
      debugLogInfo.loggerExists ? 'window.debugLog available' : 'window.debugLog is NULL');

    report('BOSS-05: Boss spawn logged',
      debugLogInfo.bossSpawnFound,
      debugLogInfo.bossSpawnFound
        ? `msg="${debugLogInfo.bossSpawnMsg}" cat=${debugLogInfo.bossSpawnCategory}`
        : `No "Boss spawned" entry found in ${debugLogInfo.entryCount} log entries`);

    // ── Additional: Verify zoom is NOT 0.85 after camera reset ──────────

    const resetInfo = await page.evaluate(() => {
      const scene = window.__GAME__.scene.scenes.find(s => s.scene.key === 'Game');
      // Call resetZoom() to simulate scene restart behavior
      scene.boss.resetZoom();
      return {
        zoomAfterReset: scene.cameras.main.zoom,
      };
    });

    report('BOSS-EXTRA: Camera zoom resets to 1.0',
      Math.abs(resetInfo.zoomAfterReset - 1.0) < 0.01,
      `zoom=${resetInfo.zoomAfterReset.toFixed(3)} after resetZoom()`);

    // ── Console error check ─────────────────────────────────────────────

    const bossErrors = jsErrors.filter(e =>
      e.toLowerCase().includes('boss') || e.toLowerCase().includes('bossmanager')
    );
    report('No BossManager console errors',
      bossErrors.length === 0,
      bossErrors.length > 0 ? `errors: ${bossErrors.join('; ')}` : 'clean');

    // ── Summary ─────────────────────────────────────────────────────────

    console.log(`\n--- Results: ${passCount} passed, ${failCount} failed ---\n`);
    process.exit(failCount > 0 ? 1 : 0);

  } catch (err) {
    console.error('FAIL:', err.message);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
