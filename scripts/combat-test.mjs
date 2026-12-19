
import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1920, height: 1080 });

  console.log('--- STARTING COMBAT STRESS TEST ---');

  try {
    await page.goto('http://localhost:5181');
    await page.waitForTimeout(3000);

    // 1. Pass Menu
    console.log('Passing menu...');
    await page.mouse.click(960, 540); // Click center to start
    await page.waitForTimeout(2000);

    // 2. Select Tracker Bolts (W06) - 2nd card usually
    console.log('Selecting Tracker Bolts...');
    await page.mouse.click(960, 500); 
    await page.waitForTimeout(3000); // Wait for fly-in

    // 3. Move and Engage
    console.log('Engaging combat...');
    // Move around to trigger spawns
    await page.keyboard.down('w');
    await page.waitForTimeout(5000); // 5 seconds of movement/combat
    await page.keyboard.up('w');

    // 4. Verify Movement Mechanics in Combat
    console.log('Testing Drift & Boost in combat...');
    await page.keyboard.down(' '); // Boost
    await page.waitForTimeout(1000);
    await page.keyboard.down('Shift'); // Start Drift
    await page.waitForTimeout(1000);
    await page.keyboard.up('Shift');
    await page.keyboard.up(' ');

    // 5. Capture Combat Screenshot
    await page.screenshot({ path: 'combat-verify.png' });
    console.log('Screenshot saved: combat-verify.png');

    // 6. Wait for Log Dump
    console.log('Refreshing to trigger log dump...');
    await page.reload();
    await page.waitForTimeout(2000);

    console.log('--- COMBAT TEST COMPLETE ---');

  } catch (err) {
    console.error('Combat Test Failed:', err);
  } finally {
    await browser.close();
  }
})();
