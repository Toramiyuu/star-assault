import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const baseURL = process.env.STAGE7_URL || process.argv[2] || 'http://127.0.0.1:5226/?renderer=canvas';
const outputDir = resolve('output/web-game/stage7-flow');
await mkdir(outputDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 844, height: 390 },
  deviceScaleFactor: 1,
  hasTouch: true,
  isMobile: true,
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push({ type: 'pageerror', message: error.message }));
page.on('console', (message) => {
  if (message.type() === 'error') errors.push({ type: 'console', message: message.text() });
  if (message.type() === 'warning' && /missing|texture.*not found|audio.*not found/i.test(message.text())) {
    errors.push({ type: 'warning', message: message.text() });
  }
});
page.on('requestfailed', (request) => errors.push({ type: 'requestfailed', url: request.url(), message: request.failure()?.errorText }));

await page.addInitScript(() => {
  localStorage.clear();
  localStorage.setItem('sa_reduced_motion', '1');
  const nativeMatchMedia = window.matchMedia.bind(window);
  window.matchMedia = (query) => {
    if (query === '(pointer: coarse)' || query === '(max-width: 1366px)') {
      return { matches: true, media: query, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; } };
    }
    return nativeMatchMedia(query);
  };
});

const waitScene = (key, timeout = 120_000) => page.waitForFunction((sceneKey) =>
  window.__GAME__?.scene?.getScenes(true)?.some((scene) => scene.sys.settings.key === sceneKey), key, { timeout });

let result;
try {
  await page.goto(baseURL, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await waitScene('Menu', 90_000);
  const menuState = await page.evaluate(() => ({
    live: document.getElementById('game-live-region')?.textContent,
    reduced: window.__SA_REDUCED_MOTION,
    motionChecked: document.getElementById('menu-reduced-motion')?.checked,
    canvasRole: document.querySelector('canvas')?.getAttribute('role'),
    canvasLabel: document.querySelector('canvas')?.getAttribute('aria-label'),
    pauseLabel: document.getElementById('pause-btn')?.getAttribute('aria-label'),
    fullscreenLabel: document.getElementById('fullscreen-btn')?.getAttribute('aria-label'),
    settingsTargets: [
      document.getElementById('menu-music-volume'),
      document.getElementById('menu-sfx-volume'),
      document.getElementById('menu-reduced-motion')?.closest('label'),
    ].map((element) => element?.getBoundingClientRect().toJSON()),
  }));
  await page.screenshot({ path: resolve(outputDir, 'stage7-mobile-menu.png'), fullPage: true });

  await page.keyboard.press('Enter');
  await waitScene('Prologue', 60_000);
  const reservation = await page.evaluate(() => JSON.parse(localStorage.getItem('star-assault-arena'))?.attempts?.[0]);
  await page.waitForTimeout(100);
  await page.keyboard.press('Space');
  await waitScene('StarterSelectScene', 30_000);
  const starterState = await page.evaluate(() => ({
    choices: window.__GAME__.scene.getScene('StarterSelectScene')._choiceIds,
    reduced: window.__GAME__.scene.getScene('StarterSelectScene').reducedMotion,
    choiceDetail: document.getElementById('choice-detail-panel')?.textContent,
    choiceDetailHidden: document.getElementById('choice-detail-panel')?.hidden,
    choiceDetailFontSize: getComputedStyle(document.getElementById('choice-detail-panel')).fontSize,
  }));
  await page.screenshot({ path: resolve(outputDir, 'stage7-mobile-starter.png'), fullPage: true });

  await page.keyboard.press('Digit1');
  const starterStartBox = await page.locator('#choice-start-button').boundingBox();
  await page.locator('#choice-start-button').click();
  await waitScene('Game', 240_000);
  await page.waitForFunction(() => window.__SA_ACTIVE_GAME_SCENE?.gameStarted === true, null, { timeout: 90_000 });
  await page.waitForFunction(() =>
    window.__SA_ACTIVE_GAME_SCENE?.pauseManager?.reasons?.includes('narrative'), null, { timeout: 10_000 });

  for (let index = 0; index < 24; index++) {
    const narrative = await page.evaluate(() => window.__SA_ACTIVE_GAME_SCENE?.pauseManager?.reasons?.includes('narrative'));
    if (!narrative) break;
    await page.waitForFunction(() => {
      const scene = window.__SA_ACTIVE_GAME_SCENE;
      return !scene?.pauseManager?.reasons?.includes('narrative')
        || scene?.narrative?.dialogueBox?._tapReady === true;
    }, null, { timeout: 5_000 });
    const canvasBox = await page.locator('canvas').boundingBox();
    await page.touchscreen.tap(
      canvasBox.x + canvasBox.width / 2,
      canvasBox.y + canvasBox.height * 0.88,
    );
    await page.waitForTimeout(100);
  }
  await page.waitForFunction(() => {
    const scene = window.__SA_ACTIVE_GAME_SCENE;
    return scene && !scene.controlsLocked && !scene.cutscenePlaying
      && !(scene.pauseManager?.reasons || []).includes('narrative');
  }, null, { timeout: 30_000 });
  await page.evaluate(() => {
    const scene = window.__SA_ACTIVE_GAME_SCENE;
    scene.events.emit('ability_unlocked', 'boost');
    scene.events.emit('ability_unlocked', 'drift');
    scene.events.emit('ability_unlocked', 'blink');
    scene._stage7BeaconCalls = 0;
    scene.beaconManager = scene.beaconManager || {};
    scene.beaconManager.placeBeacon = () => { scene._stage7BeaconCalls++; };
    const originalReady = scene.startup.isReady.bind(scene.startup);
    scene.startup.isReady = (id) => id === 'beacons' ? true : originalReady(id);
    scene._updateTouchActionState();
  });

  const boost = page.locator('[data-action="boost"]');
  const drift = page.locator('[data-action="drift"]');
  const blink = page.locator('[data-action="blink"]');
  const beacon = page.locator('[data-action="beacon"]');
  const abilityBoxes = await Promise.all([boost, drift, blink, beacon].map((locator) => locator.boundingBox()));
  await boost.dispatchEvent('pointerdown', { pointerId: 1 });
  const boostHeld = await page.evaluate(() => window.__SA_ACTIVE_GAME_SCENE.touchBoostHeld);
  await boost.dispatchEvent('pointerup', { pointerId: 1 });
  const beforeBlink = await page.evaluate(() => ({
    x: window.__SA_ACTIVE_GAME_SCENE.player.x,
    y: window.__SA_ACTIVE_GAME_SCENE.player.y,
  }));
  await blink.dispatchEvent('pointerdown', { pointerId: 2 });
  const afterBlink = await page.evaluate(() => ({
    x: window.__SA_ACTIVE_GAME_SCENE.player.x,
    y: window.__SA_ACTIVE_GAME_SCENE.player.y,
    cooldown: window.__SA_ACTIVE_GAME_SCENE.blinkOnCooldown,
  }));
  await beacon.focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);

  const gameState = await page.evaluate(() => {
    const canvasRect = document.querySelector('canvas').getBoundingClientRect();
    const hudRect = document.getElementById('hud-top').getBoundingClientRect();
    const xpRect = document.getElementById('xp-track').getBoundingClientRect();
    const scene = window.__SA_ACTIVE_GAME_SCENE;
    return {
      isMobile: scene.isMobile,
      joystick: !!scene.joystick,
      reduced: scene.reducedMotion,
      ranked: scene.rankedRun,
      rankedAttemptId: scene.rankedAttemptId,
      beaconCalls: scene._stage7BeaconCalls,
      hud: { top: hudRect.top, bottom: hudRect.bottom, height: hudRect.height },
      xp: { top: xpRect.top, bottom: xpRect.bottom },
      canvas: { top: canvasRect.top, bottom: canvasRect.bottom, width: canvasRect.width, height: canvasRect.height },
      choiceDetailHidden: document.getElementById('choice-detail-panel')?.hidden,
      pauseBox: document.getElementById('pause-btn')?.getBoundingClientRect().toJSON(),
      fullscreenBox: document.getElementById('fullscreen-btn')?.getBoundingClientRect().toJSON(),
    };
  });
  await page.screenshot({ path: resolve(outputDir, 'stage7-mobile-gameplay.png'), fullPage: true });

  await page.focus('#pause-btn');
  await page.evaluate(() => {
    const scene = window.__SA_ACTIVE_GAME_SCENE;
    scene.upgradeManager.getLoadout = () => ({
      weapons: { W01: 4, W06: 4, W10: 4, W14: 4 },
    });
    scene.upgradeManager.ownedUpgrades = new Map([
      ['STAT_HP', 4], ['STAT_DMG', 4], ['STAT_SPD', 4],
      ['STAT_SHIELD', 4], ['STAT_CRIT', 4], ['STAT_LIFESTEAL', 4],
    ]);
    scene.pauseMenu.show();
  });
  await page.waitForFunction(() => window.__SA_ACTIVE_GAME_SCENE?.pauseMenu?.isActive === true);
  const pauseState = await page.evaluate(() => {
    const dialog = document.getElementById('mobile-pause-dialog');
    const targets = [
      ...dialog.querySelectorAll('.mobile-pause-control, .mobile-pause-motion, .mobile-pause-resume'),
    ];
    const targetBoxes = targets.map((element) => element.getBoundingClientRect().toJSON());
    return {
      role: dialog.getAttribute('role'),
      modal: dialog.getAttribute('aria-modal'),
      text: dialog.textContent,
      fourLevelFourWeapons: dialog.querySelectorAll('.mobile-pause-weapons span').length === 4
        && [...dialog.querySelectorAll('.mobile-pause-weapons span')].every((node) => node.textContent.includes('LV 4')),
      hasAllPassives: ['+Max HP', '+Damage', '+Speed', '+Shield', '+Crit Chance', 'Life Steal']
        .every((name) => dialog.textContent.includes(name)),
      minControlHeight: Math.min(...targetBoxes.map((box) => box.height)),
      sfxLabel: dialog.querySelector('input[type="range"]')?.getAttribute('aria-label'),
      motionLabel: dialog.querySelector('input[type="checkbox"]')?.getAttribute('aria-label'),
      activeElement: document.activeElement?.className,
      hudHidden: document.getElementById('hud-top').style.display === 'none',
      touchHidden: document.getElementById('touch-actions').style.display === 'none',
      previousFocus: window.__SA_ACTIVE_GAME_SCENE.pauseMenu._previousFocus?.id,
      reasons: window.__SA_ACTIVE_GAME_SCENE.pauseManager.reasons,
    };
  });
  await page.keyboard.press('Tab');
  const focusWrappedForward = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'SFX volume');
  await page.keyboard.press('Shift+Tab');
  const focusWrappedBackward = await page.evaluate(() => document.activeElement?.classList.contains('mobile-pause-resume'));
  await page.screenshot({ path: resolve(outputDir, 'stage7-mobile-pause-max.png'), fullPage: true });
  await page.locator('.mobile-pause-resume').click();
  await page.waitForFunction(() => window.__SA_ACTIVE_GAME_SCENE?.pauseMenu?.isActive === false);
  await page.waitForTimeout(50);
  const focusAfterResume = await page.evaluate(() => ({ id: document.activeElement?.id, tag: document.activeElement?.tagName }));
  const focusRestored = focusAfterResume.id === 'pause-btn';

  const secondPage = await context.newPage();
  await secondPage.goto(baseURL, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await secondPage.waitForFunction(() => window.__GAME__?.scene?.getScenes(true)?.some((scene) => scene.sys.settings.key === 'Menu'), null, { timeout: 90_000 });
  const reloadState = await secondPage.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('star-assault-arena'));
    return {
      attemptStatus: data?.attempts?.[0]?.status,
      live: document.getElementById('game-live-region')?.textContent,
      game: window.__SA_ACTIVE_GAME_SCENE ? {
        controlsLocked: window.__SA_ACTIVE_GAME_SCENE.controlsLocked,
        cutscenePlaying: window.__SA_ACTIVE_GAME_SCENE.cutscenePlaying,
        pauseReasons: window.__SA_ACTIVE_GAME_SCENE.pauseManager?.reasons,
        dialogueActive: window.__SA_ACTIVE_GAME_SCENE.dialogueOverlay?._active,
        dialogueIndex: window.__SA_ACTIVE_GAME_SCENE.dialogueOverlay?._index,
      } : null,
      menuCanPlay: window.__GAME__.scene.getScene('Menu').arena.canPlay(),
    };
  });
  await secondPage.close();

  await page.bringToFront();
  await page.evaluate(() => {
    const scene = window.__SA_ACTIVE_GAME_SCENE;
    scene.scoreManager.score = 1234;
    scene.scoreManager.totalKills = 12;
    scene.upgradeManager.checkUndying = () => false;
    scene.hp = 1;
    scene.damagePlayer(9999, 'stage7-acceptance');
  });
  await waitScene('Results', 45_000);
  const resultsState = await page.evaluate(() => {
    const arena = JSON.parse(localStorage.getItem('star-assault-arena'));
    const texts = window.__GAME__.scene.getScene('Results').children.list
      .filter((object) => typeof object?.text === 'string').map((object) => object.text);
    return {
      texts,
      live: document.getElementById('game-live-region')?.textContent,
      attempt: arena?.attempts?.[0],
      activeScenes: window.__GAME__.scene.getScenes(true).map((scene) => scene.sys.settings.key),
      mobileSummary: document.getElementById('mobile-results-summary')?.textContent,
      mobileReturnBox: document.getElementById('mobile-results-return')?.getBoundingClientRect().toJSON(),
    };
  });
  await page.screenshot({ path: resolve(outputDir, 'stage7-mobile-results.png'), fullPage: true });
  await page.keyboard.press('Enter');
  await waitScene('Menu', 30_000);
  const finalMenuState = await page.evaluate(() => ({
    live: document.getElementById('game-live-region')?.textContent,
    canPlay: window.__GAME__.scene.getScene('Menu').arena.canPlay(),
    activeScenes: window.__GAME__.scene.getScenes(true).map((scene) => scene.sys.settings.key),
    attempt: JSON.parse(localStorage.getItem('star-assault-arena'))?.attempts?.[0],
  }));
  await page.close();

  const minAbilitySize = Math.min(...abilityBoxes.flatMap((box) => box ? [box.width, box.height] : [0]));
  result = {
    pass: errors.length === 0
      && menuState.reduced && menuState.motionChecked
      && menuState.canvasRole === 'application'
      && /Weapons fire automatically/i.test(menuState.canvasLabel || '')
      && menuState.pauseLabel && menuState.fullscreenLabel
      && menuState.settingsTargets.every((box) => box?.height >= 44)
      && reservation?.status === 'started'
      && starterState.choices?.length === 3 && starterState.reduced
      && starterState.choiceDetail && !starterState.choiceDetailHidden
      && parseFloat(starterState.choiceDetailFontSize) >= 14
      && /—/.test(starterState.choiceDetail)
      && starterStartBox?.height >= 44
      && gameState.isMobile && gameState.joystick && gameState.reduced && gameState.ranked
      && gameState.choiceDetailHidden
      && Math.min(gameState.pauseBox.width, gameState.pauseBox.height,
        gameState.fullscreenBox.width, gameState.fullscreenBox.height) >= 44
      && gameState.rankedAttemptId === reservation.id
      && minAbilitySize >= 44 && boostHeld
      && afterBlink.cooldown && (afterBlink.x !== beforeBlink.x || afterBlink.y !== beforeBlink.y)
      && gameState.beaconCalls === 1
      && gameState.hud.height === 74 && gameState.xp.bottom <= gameState.hud.bottom + 0.5
      && gameState.hud.top >= gameState.canvas.top - 0.5
      && pauseState.role === 'dialog' && pauseState.modal === 'true'
      && pauseState.fourLevelFourWeapons && pauseState.hasAllPassives
      && pauseState.minControlHeight >= 44
      && pauseState.sfxLabel === 'SFX volume' && pauseState.motionLabel === 'Reduce motion'
      && pauseState.activeElement.includes('mobile-pause-resume')
      && pauseState.hudHidden && pauseState.touchHidden
      && focusWrappedForward && focusWrappedBackward && focusRestored
      && pauseState.reasons.includes('user')
      && reloadState.attemptStatus === 'started' && reloadState.menuCanPlay === true
      && resultsState.attempt?.status === 'completed' && resultsState.attempt.score > 0
      && resultsState.texts.includes('[ RETURN TO MENU ]')
      && /Score/.test(resultsState.mobileSummary || '') && resultsState.mobileReturnBox?.height >= 44
      && /Daily score recorded/i.test(resultsState.live || '')
      && finalMenuState.attempt?.status === 'completed' && finalMenuState.canPlay === true
      && finalMenuState.activeScenes.includes('Menu') && !finalMenuState.activeScenes.includes('Game'),
    menuState,
    reservation,
    starterState,
    starterStartBox,
    gameState,
    pauseState,
    focusWrappedForward,
    focusWrappedBackward,
    focusRestored,
    focusAfterResume,
    abilityBoxes,
    minAbilitySize,
    boostHeld,
    beforeBlink,
    afterBlink,
    reloadState,
    resultsState,
    finalMenuState,
    errors,
  };
} catch (error) {
  const diagnostics = await page.evaluate(() => {
    const prologue = window.__GAME__?.scene?.getScene?.('Prologue');
    return {
      activeScenes: window.__GAME__?.scene?.getScenes?.(true)?.map((scene) => scene.sys.settings.key),
      prologue: prologue ? {
        active: prologue.scene.isActive(),
        skipped: prologue._skipped,
        allRevealed: prologue._allRevealed,
        skipReady: prologue._skipReady,
        reducedMotion: prologue.reducedMotion,
        inputEnabled: prologue.input?.enabled,
      } : null,
      activeElement: document.activeElement?.outerHTML?.slice?.(0, 300),
      live: document.getElementById('game-live-region')?.textContent,
      game: window.__SA_ACTIVE_GAME_SCENE ? {
        controlsLocked: window.__SA_ACTIVE_GAME_SCENE.controlsLocked,
        cutscenePlaying: window.__SA_ACTIVE_GAME_SCENE.cutscenePlaying,
        pauseReasons: window.__SA_ACTIVE_GAME_SCENE.pauseManager?.reasons,
        dialogueVisible: window.__SA_ACTIVE_GAME_SCENE.dialogueOverlay?.isVisible?.(),
        dialogueBox: window.__SA_ACTIVE_GAME_SCENE.narrative?.dialogueBox ? {
          visible: window.__SA_ACTIVE_GAME_SCENE.narrative.dialogueBox._visible,
          tapReady: window.__SA_ACTIVE_GAME_SCENE.narrative.dialogueBox._tapReady,
          typingDone: window.__SA_ACTIVE_GAME_SCENE.narrative.dialogueBox._typingDone,
          queuedLines: window.__SA_ACTIVE_GAME_SCENE.narrative.dialogueBox._queue?.length,
          inputHandler: !!window.__SA_ACTIVE_GAME_SCENE.narrative.dialogueBox._inputHandler,
          keyHandler: !!window.__SA_ACTIVE_GAME_SCENE.narrative.dialogueBox._keyHandler,
          routed: window.__SA_DIALOGUE_INPUT_ROUTED === true,
          routeActive: typeof window.__SA_DIALOGUE_ADVANCE === 'function',
          dialogueButton: window.__SA_ACTIVE_GAME_SCENE.narrative.dialogueBox._dialogueButton ? {
            hidden: window.__SA_ACTIVE_GAME_SCENE.narrative.dialogueBox._dialogueButton.hidden,
            handler: !!window.__SA_ACTIVE_GAME_SCENE.narrative.dialogueBox._dialogueButtonHandler,
          } : null,
        } : null,
      } : null,
    };
  }).catch(() => null);
  result = { pass: false, fatal: error.stack || String(error), diagnostics, errors };
} finally {
  await writeFile(resolve(outputDir, 'stage7-gameflow-result.json'), `${JSON.stringify(result, null, 2)}\n`);
  await browser.close();
}

console.log(JSON.stringify(result, null, 2));
if (!result.pass) process.exitCode = 1;
