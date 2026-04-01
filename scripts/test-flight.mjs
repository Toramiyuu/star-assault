
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 }
  });
  const page = await context.newPage();

  console.log('--- STARTING TEST FLIGHT ---');

  try {
    let canvasBounds;
    // 1. Load Game
    await page.goto('http://localhost:5181');
    page.on('console', msg => console.log('PAGE LOG:', msg.text()));
    await page.waitForSelector('#hud-top', { state: 'attached', timeout: 30000 }); // Wait for HUD to be in DOM
    console.log('HUD is attached.');

    // 2. Start Game (Click center to pass "Tap to Start")
    await page.mouse.click(640, 360);
    await page.waitForTimeout(1000); // Wait for weapon select to appear
    
    // Select a weapon (assuming Tracker Bolts is an option)
    // We'll click the first card
    await page.mouse.click(640, 400); 
    await page.waitForSelector('#hud-top', { state: 'visible', timeout: 30000 }); // Wait for HUD to be visible after game start
    console.log('HUD is visible.');
    canvasBounds = await page.locator('canvas').boundingBox();
    if (canvasBounds) {
      await page.screenshot({ path: 'test-flight-02-started.png', clip: canvasBounds });
    }

    // 3. Test Movement & Boost
    console.log('Testing Boost (Space)...');
    await page.keyboard.down('w');
    await page.keyboard.down(' '); // Space
    await page.waitForTimeout(1000);
    canvasBounds = await page.locator('canvas').boundingBox();
    if (canvasBounds) {
      await page.screenshot({ path: 'test-flight-03-boost.png', clip: canvasBounds });
    }
    await page.keyboard.up(' ');

    // 4. Test Drift (Shift)
    console.log('Testing Drift (Shift)...');
    await page.keyboard.down('d');
    await page.waitForTimeout(500);
    await page.keyboard.down('Shift');
    await page.keyboard.up('d'); // Stop steering, should slide
    await page.waitForTimeout(1000);
    canvasBounds = await page.locator('canvas').boundingBox();
    if (canvasBounds) {
      await page.screenshot({ path: 'test-flight-04-drift.png', clip: canvasBounds });
    }
    await page.keyboard.up('Shift');

    // 5. Test Barrel Roll (Shift while Boosting)
    console.log('Testing Barrel Roll...');
    await page.keyboard.down(' '); // Boost
    await page.waitForTimeout(200);
    await page.keyboard.press('Shift'); // Tap Shift
    await page.waitForTimeout(300);
    canvasBounds = await page.locator('canvas').boundingBox();
    if (canvasBounds) {
      await page.screenshot({ path: 'test-flight-05-roll.png', clip: canvasBounds });
    }
    await page.keyboard.up(' ');

    console.log('--- TEST FLIGHT COMPLETE ---');

  } catch (err) {
    console.error('Test Flight Failed:', err);
  } finally {
    await browser.close();
  }
})();
