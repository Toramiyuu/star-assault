
import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1920, height: 1080 });

  console.log('--- STARTING BULLETPROOF TEST ---');

  try {
    await page.goto('http://localhost:5181');
    await page.waitForTimeout(5000); // Heavy wait for load

    // 1. Pass Menu - Attempt multiple clicks in a grid
    console.log('Spamming menu clicks...');
    for(let x=800; x<=1100; x+=100) {
      for(let y=400; y<=700; y+=100) {
        await page.mouse.click(x, y);
      }
    }
    await page.waitForTimeout(3000);

    // 2. Select Weapon - Click several cards
    console.log('Selecting weapon...');
    await page.mouse.click(600, 500); // Card 1
    await page.mouse.click(960, 500); // Card 2
    await page.mouse.click(1300, 500); // Card 3
    await page.waitForTimeout(5000); // Wait for fly-in sequence

    // 3. Combat Loop
    console.log('Active Combat Period (20 seconds)...');
    const startTime = Date.now();
    while (Date.now() - startTime < 20000) {
      await page.keyboard.down('w');
      await page.waitForTimeout(2000);
      await page.keyboard.up('w');
      await page.keyboard.down('d');
      await page.waitForTimeout(2000);
      await page.keyboard.up('d');
      // Test mechanics during combat
      await page.keyboard.down(' '); // Boost
      await page.keyboard.press('Shift'); // Barrel Roll
      await page.waitForTimeout(500);
      await page.keyboard.up(' ');
    }

    // 4. Final Screenshot
    await page.screenshot({ path: 'final-combat-proof.png' });
    console.log('Verification screenshot saved.');

    // 5. Force Log Dump
    await page.reload();
    await page.waitForTimeout(2000);

    console.log('--- BULLETPROOF TEST COMPLETE ---');

  } catch (err) {
    console.error('Test Failed:', err);
  } finally {
    await browser.close();
  }
})();
