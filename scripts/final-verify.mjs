
import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1920, height: 1080 });

  try {
    console.log('Direct Navigation...');
    await page.goto('http://localhost:5181');
    await page.waitForTimeout(10000); // Massive wait for all assets

    console.log('Triggering Weapon Selection...');
    await page.mouse.click(960, 540); // Bypass splash
    await page.waitForTimeout(5000);

    await page.screenshot({ path: 'final-ui-verification.png' });
    console.log('Saved: final-ui-verification.png');

  } catch (err) {
    console.error(err);
  } finally {
    await browser.close();
  }
})();
