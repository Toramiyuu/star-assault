
import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1920, height: 1080 });

  console.log('--- STARTING DIAGNOSTIC TEST ---');

  try {
    await page.goto('http://localhost:5181');
    await page.waitForTimeout(5000);
    await page.screenshot({ path: 'diag-01-initial.png' });

    console.log('Clicking center...');
    await page.mouse.click(960, 540);
    await page.waitForTimeout(3000);
    await page.screenshot({ path: 'diag-02-after-click.png' });

    console.log('Spamming selection area...');
    for(let i=0; i<5; i++) {
        await page.mouse.click(960, 500 + (i*50));
        await page.waitForTimeout(500);
    }
    await page.waitForTimeout(5000);
    await page.screenshot({ path: 'diag-03-final-state.png' });

  } finally {
    await browser.close();
  }
})();
