#!/usr/bin/env node
/**
 * Automated playthrough audit — launches the game, plays through key moments,
 * screenshots each system, captures FPS + console errors, and outputs a report.
 */
import puppeteer from 'puppeteer';
import { writeFileSync, mkdirSync } from 'fs';

const URL = 'http://localhost:5181/?dev=1';
const SCREENSHOTS_DIR = './playthrough-screenshots';
mkdirSync(SCREENSHOTS_DIR, { recursive: true });

const results = [];
const errors = [];

function log(msg) { console.log(`[AUDIT] ${msg}`); }

async function screenshot(page, name, description) {
  const path = `${SCREENSHOTS_DIR}/${name}.png`;
  await page.screenshot({ path });
  log(`📸 ${name}: ${description}`);
  return path;
}

async function getFPS(page) {
  return page.evaluate(() => window.__game?.loop?.actualFps?.toFixed(1) || 'N/A');
}

async function getGameState(page) {
  return page.evaluate(() => {
    const scene = window.__game?.scene?.getScene('Game');
    if (!scene) return null;
    return {
      wave: scene.waveManager?.currentWave || 0,
      enemies: scene.enemies?.getChildren()?.filter(e => e.active)?.length || 0,
      hp: scene.hp,
      shield: scene.playerShieldCurrent,
      score: scene.score,
      level: scene.xpManager?.level || 1,
      particles: scene.particles?.getParticleCount?.() || 0,
      gameStarted: scene.gameStarted,
      isGameOver: scene.isGameOver,
      // Phase C systems
      debris: scene.debrisManager?.debris?.length || 0,
      drones: scene.droneManager?.drones?.length || 0,
      companions: scene.companionManager?.companions?.length || 0,
      beacons: scene.beaconManager?.beacons?.length || 0,
      hazardActive: scene.hazardManager?.getStatus?.()?.activeHazards || 0,
      blackboxes: scene.blackboxManager?.carriedCount || 0,
      gravityWells: scene.gravityWellManager?.wells?.length || 0,
      totems: scene.totemManager?.totems?.length || 0,
    };
  });
}

async function pressKey(page, key, delay = 100) {
  await page.keyboard.press(key);
  await new Promise(r => setTimeout(r, delay));
}

async function holdKeys(page, keys, duration) {
  for (const k of keys) await page.keyboard.down(k);
  await new Promise(r => setTimeout(r, duration));
  for (const k of keys) await page.keyboard.up(k);
}

(async () => {
  log('Launching browser...');
  const browser = await puppeteer.launch({
    headless: false, // visible so we can see
    args: ['--window-size=1920,1080', '--no-sandbox'],
    defaultViewport: { width: 1920, height: 1080 },
  });

  const page = await browser.newPage();

  // Capture console errors
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  log('Navigating to game...');
  await page.goto(URL, { waitUntil: 'networkidle2', timeout: 30000 });
  await new Promise(r => setTimeout(r, 3000));

  await screenshot(page, '01_menu', 'Menu screen');

  // Click to start
  log('Starting game...');
  await page.mouse.click(960, 540);
  await new Promise(r => setTimeout(r, 2000));
  await screenshot(page, '02_starter_select', 'Weapon selection');

  // Click first weapon card
  await page.mouse.click(960, 500);
  await new Promise(r => setTimeout(r, 1000));

  // Click next if there's a continue button
  await page.mouse.click(960, 540);
  await new Promise(r => setTimeout(r, 6000)); // wait for countdown + game start

  await screenshot(page, '03_game_start', 'Game started - initial view');

  let fps = await getFPS(page);
  let state = await getGameState(page);
  log(`Game state: wave=${state?.wave} enemies=${state?.enemies} fps=${fps}`);
  results.push({ phase: 'Start', fps, ...state });

  // Move around for 15 seconds to explore
  log('Exploring (15s)...');
  for (let i = 0; i < 5; i++) {
    await holdKeys(page, ['ArrowRight', 'ArrowUp'], 1500);
    await holdKeys(page, ['ArrowDown', 'ArrowLeft'], 1500);
  }

  await screenshot(page, '04_exploration', 'After 15s exploration');
  fps = await getFPS(page);
  state = await getGameState(page);
  log(`State: wave=${state?.wave} enemies=${state?.enemies} fps=${fps} debris=${state?.debris}`);
  results.push({ phase: '15s Explore', fps, ...state });

  // Enable god mode and play aggressively
  log('Enabling god mode (I key)...');
  await pressKey(page, 'i');

  // Skip to wave 3 for more action
  log('Skipping to wave 3...');
  await pressKey(page, 'n'); // next wave
  await new Promise(r => setTimeout(r, 2000));
  await pressKey(page, 'n');
  await new Promise(r => setTimeout(r, 2000));

  await screenshot(page, '05_wave3', 'Wave 3 - increased enemy density');
  fps = await getFPS(page);
  state = await getGameState(page);
  log(`Wave 3: enemies=${state?.enemies} fps=${fps} particles=${state?.particles}`);
  results.push({ phase: 'Wave 3', fps, ...state });

  // Force level ups to test upgrade cards
  log('Testing upgrade system (U key)...');
  await pressKey(page, 'u');
  await new Promise(r => setTimeout(r, 1500));
  await screenshot(page, '06_upgrade_cards', 'Upgrade card selection');

  // Click a card
  await page.mouse.click(960, 450);
  await new Promise(r => setTimeout(r, 1000));

  // Test hazard (H key)
  log('Triggering hazard (H key)...');
  await pressKey(page, 'h');
  await new Promise(r => setTimeout(r, 3000));
  await screenshot(page, '07_hazard', 'Environmental hazard active');
  fps = await getFPS(page);
  results.push({ phase: 'Hazard', fps, ...(await getGameState(page)) });

  // Test gravity well teleport (G key)
  log('Teleporting to gravity well (G key)...');
  await pressKey(page, 'g');
  await new Promise(r => setTimeout(r, 2000));
  await screenshot(page, '08_gravity_well', 'Near gravity well');

  // Move around to play for 20 more seconds
  log('Combat play (20s)...');
  for (let i = 0; i < 7; i++) {
    await holdKeys(page, ['ArrowUp'], 1500);
    await holdKeys(page, ['ArrowRight'], 1500);
  }

  await screenshot(page, '09_mid_combat', 'Mid-game combat');
  fps = await getFPS(page);
  state = await getGameState(page);
  log(`Combat: wave=${state?.wave} enemies=${state?.enemies} fps=${fps} drones=${state?.drones} debris=${state?.debris}`);
  results.push({ phase: 'Mid Combat', fps, ...state });

  // Spawn boss
  log('Spawning boss (B key)...');
  await pressKey(page, 'b');
  await new Promise(r => setTimeout(r, 3000));
  await screenshot(page, '10_boss_spawn', 'Boss spawned');
  fps = await getFPS(page);
  results.push({ phase: 'Boss', fps, ...(await getGameState(page)) });

  // Let boss fight play out
  await new Promise(r => setTimeout(r, 5000));
  await screenshot(page, '11_boss_fight', 'Boss fight in progress');

  // Force some XP to test leveling
  for (let i = 0; i < 5; i++) {
    await pressKey(page, 'x'); // +50 XP each
    await new Promise(r => setTimeout(r, 200));
  }

  // Final state
  fps = await getFPS(page);
  state = await getGameState(page);
  await screenshot(page, '12_final_state', 'Final audit state');

  log('=== PLAYTHROUGH AUDIT COMPLETE ===');

  // Generate report
  const report = {
    timestamp: new Date().toISOString(),
    screenshots: 12,
    consoleErrors: errors.length,
    errors: errors.slice(0, 20),
    snapshots: results,
    finalFPS: fps,
    finalState: state,
  };

  writeFileSync(`${SCREENSHOTS_DIR}/audit-report.json`, JSON.stringify(report, null, 2));
  log(`Report saved to ${SCREENSHOTS_DIR}/audit-report.json`);
  log(`Console errors: ${errors.length}`);
  log(`Final FPS: ${fps}`);

  // Print summary
  console.log('\n=== AUDIT SUMMARY ===');
  for (const r of results) {
    console.log(`  ${r.phase}: FPS=${r.fps} enemies=${r.enemies || '?'} particles=${r.particles || '?'}`);
  }

  await browser.close();
  process.exit(0);
})();
