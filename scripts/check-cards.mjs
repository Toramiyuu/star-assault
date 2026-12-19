
import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1920, height: 1080 });

  try {
    console.log('Opening game...');
    await page.goto('http://localhost:5181');
    await page.waitForTimeout(5000);

    console.log('Clicking to enter Weapon Selection...');
    await page.mouse.click(960, 540);
    await page.waitForTimeout(3000);

    console.log('Capturing selection screen...');
    await page.screenshot({ path: 'verify-weapon-cards.png' });
    console.log('Screenshot saved: verify-weapon-cards.png');

  } catch (err) {
    console.error('Check failed:', err);
  } finally {
    await browser.close();
  }
})();
