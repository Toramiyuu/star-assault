
import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1920, height: 1080 });

  try {
    console.log('Navigating to game...');
    await page.goto('http://localhost:5181');
    
    // Wait for the "Tap to Start" or the game canvas to be visible
    await page.waitForSelector('canvas');
    await page.waitForTimeout(5000); // Give assets time to load

    console.log('Clicking to bypass menu...');
    await page.mouse.click(960, 540);
    await page.waitForTimeout(3000);

    console.log('Taking high-res screenshot...');
    await page.screenshot({ path: 'verify-ui-fix.png', fullPage: true });
    console.log('Saved: verify-ui-fix.png');

  } catch (err) {
    console.error('Diagnostic failed:', err);
  } finally {
    await browser.close();
  }
})();
