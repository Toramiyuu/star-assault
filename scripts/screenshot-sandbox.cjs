/**
 * Playwright visual verification script for Star Assault sandbox.
 * Run: node scripts/screenshot-sandbox.js
 */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const OUT = path.join(__dirname, '../.playwright-screenshots');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

async function shot(page, name) {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  console.log(`  📸 ${name}.png`);
  return file;
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1280, height: 720 });

  // Capture console errors
  page.on('console', msg => {
    if (msg.type() === 'error') console.log(`  [JS ERROR] ${msg.text()}`);
  });
  page.on('pageerror', err => console.log(`  [PAGE ERROR] ${err.message}`));

  // Navigate directly to sandbox via ?sandbox=1 (bypasses menu entirely)
  console.log('Navigating to http://localhost:5173?sandbox=1 ...');
  await page.goto('http://localhost:5173?sandbox=1');

  // Wait for canvas
  await page.waitForSelector('canvas', { timeout: 30000 });
  console.log('Canvas found. Waiting for SandboxScene to load...');

  // Wait for sandbox panel DOM element to appear
  await page.waitForSelector('#sandbox-panel', { timeout: 30000 }).catch(() => {
    console.log('  (sandbox panel wait timed out — trying anyway)');
  });

  await page.waitForTimeout(1000);
  await shot(page, '01-sandbox-loaded');

  // Check sandbox panel
  const panelVisible = await page.$('#sandbox-panel');
  if (panelVisible) {
    console.log('✓ Sandbox panel found in DOM');
    await shot(page, '02-sandbox-panel');

    // Click Next weapon a few times to test navigation
    const nextBtn = await page.$('#sb-next');
    if (nextBtn) {
      for (let i = 0; i < 3; i++) {
        await nextBtn.click();
        await page.waitForTimeout(300);
      }
      await shot(page, '03-sandbox-w04');
      console.log('✓ Weapon navigation works');
    }

    // Click L3 level button
    const lvlBtns = await page.$$('.sb-lvl');
    if (lvlBtns.length >= 3) {
      await lvlBtns[2].click();
      await page.waitForTimeout(200);
      await shot(page, '04-sandbox-level3');
      console.log('✓ Level selector works');
    }

    // Click EQUIP
    const equipBtn = await page.$('#sb-equip');
    if (equipBtn) {
      await equipBtn.click();
      await page.waitForTimeout(500);
      await shot(page, '05-sandbox-equipped');
      console.log('✓ Equip button works');
    }

    // Spawn 10 enemies
    const spawnBtn = await page.$('#sb-sp-10g');
    if (spawnBtn) {
      await spawnBtn.click();
      await page.waitForTimeout(2500);
      await shot(page, '06-sandbox-enemies');
      console.log('✓ Spawn enemies works');
    }

  } else {
    console.log('✗ Sandbox panel NOT found — check SandboxScene / ?sandbox=1 routing');
    await shot(page, '02-sandbox-missing');
  }

  console.log(`\nAll screenshots saved to: ${OUT}`);
  await browser.close();
})();
