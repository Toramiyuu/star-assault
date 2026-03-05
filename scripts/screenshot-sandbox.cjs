/**
 * Playwright visual verification script for Star Assault sandbox.
 * Run: node scripts/screenshot-sandbox.cjs
 *
 * Checks all 40 weapons have card icons (Nano Banana sprites), verifies panel UI,
 * and does a W09 combat screenshot.
 */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const OUT = path.join(__dirname, '../.playwright-screenshots');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

// Weapon IDs W01–W40
const ALL_WEAPONS = Array.from({ length: 40 }, (_, i) => `W${String(i + 1).padStart(2, '0')}`);

async function shot(page, name) {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  return file;
}

// Clip just the weapon card icon area (140x80 px centered in panel)
async function shotCard(page, wid) {
  const file = path.join(OUT, `cards/${wid}.png`);
  await page.screenshot({
    path: file,
    clip: { x: 224, y: 96, width: 210, height: 90 }, // card image area in panel
  });
  return file;
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1280, height: 720 });

  const errors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (!text.includes('decode audio') && !text.includes('process file')) {
        errors.push(text);
      }
    }
  });
  page.on('pageerror', err => {
    if (!err.message.includes('decode audio')) {
      errors.push(err.message);
    }
  });

  // Mock AudioContext so audio decode doesn't hang the preloader in headless Chrome
  await page.addInitScript(() => {
    const mockDecode = function(buffer, successCb) {
      const emptyBuf = this.createBuffer(1, 1, 22050);
      if (successCb) setTimeout(() => successCb(emptyBuf), 0);
      return Promise.resolve(emptyBuf);
    };
    if (typeof AudioContext !== 'undefined') AudioContext.prototype.decodeAudioData = mockDecode;
    if (typeof webkitAudioContext !== 'undefined') webkitAudioContext.prototype.decodeAudioData = mockDecode;
  });

  console.log('Navigating to http://localhost:5173?sandbox=1 ...');
  await page.goto('http://localhost:5173?sandbox=1');
  await page.waitForSelector('canvas', { timeout: 30000 });
  await page.waitForSelector('#sandbox-panel', { timeout: 30000 }).catch(() => {});

  // Wait for PreloadScene to finish
  await page.waitForFunction(() => window.__PRELOAD_COMPLETE__ === true, { timeout: 30000 })
    .catch(() => console.log('  (preload timed out)'));

  // Wait for SandboxScene running
  await page.waitForFunction(
    () => window.__GAME__?.scene?.scenes?.some(s => s.sys?.settings?.key === 'Sandbox' && s.sys?.settings?.status >= 5),
    { timeout: 15000 }
  ).catch(() => {});

  await page.waitForTimeout(1000);

  const panelVisible = await page.$('#sandbox-panel');
  if (!panelVisible) {
    console.log('✗ Sandbox panel NOT found');
    await shot(page, 'ERROR-no-panel');
    await browser.close();
    return;
  }

  // ── Full weapon card sweep ────────────────────────────────────────────────
  // Create cards subfolder
  const cardsDir = path.join(OUT, 'cards');
  if (!fs.existsSync(cardsDir)) fs.mkdirSync(cardsDir);

  console.log('\n── Scanning all 40 weapon cards ──');

  const missing = [];   // weapons with no visible card icon (black/empty)
  const checked = [];

  for (const wid of ALL_WEAPONS) {
    const btn = await page.$(`[data-id="${wid}"]`);
    if (!btn) {
      missing.push(`${wid} (quick-select button not found)`);
      continue;
    }
    await btn.click();
    await page.waitForTimeout(150);

    // Read the weapon name shown in the panel
    const wname = await page.$eval('#sb-wname', el => el.textContent).catch(() => '?');

    // Grab card image src (the <img> in the panel)
    const imgSrc = await page.$eval('#sb-wicon', el => el.src).catch(() => null);

    // Screenshot the card area
    await shotCard(page, wid);

    // Check if the img element has a valid src (not empty/placeholder)
    const hasIcon = imgSrc && !imgSrc.endsWith('undefined') && imgSrc.length > 10;

    if (!hasIcon) {
      missing.push(`${wid} "${wname}" — img src empty or missing`);
      console.log(`  ✗ ${wid} "${wname}" — NO ICON`);
    } else {
      checked.push(`${wid} "${wname}"`);
      process.stdout.write(`  ✓ ${wid} `);
    }
  }

  console.log(`\n\n── Results: ${checked.length}/40 weapons have card icons ──`);
  if (missing.length) {
    console.log(`\n✗ MISSING ICONS (${missing.length}):`);
    missing.forEach(m => console.log(`  - ${m}`));
  } else {
    console.log('✓ All 40 weapons have card icons');
  }

  // ── W09 combat test ───────────────────────────────────────────────────────
  console.log('\n── W09 PhantomNeedles combat test ──');
  const qs09 = await page.$('[data-id="W09"]');
  if (qs09) {
    await qs09.click();
    await page.waitForTimeout(200);
    const lvlBtns = await page.$$('.sb-lvl');
    if (lvlBtns[4]) { await lvlBtns[4].click(); await page.waitForTimeout(150); }
    const equipBtn = await page.$('#sb-equip');
    if (equipBtn) { await equipBtn.click(); await page.waitForTimeout(400); }
    const spawnBtn = await page.$('#sb-sp-10g');
    if (spawnBtn) {
      await spawnBtn.click();
      await page.waitForTimeout(3500);
      await shot(page, 'w09-combat');
      console.log('  📸 w09-combat.png');
    }
  }

  // ── Summary screenshot ────────────────────────────────────────────────────
  await shot(page, 'final-panel');
  console.log('  📸 final-panel.png');

  if (errors.length) {
    console.log(`\n⚠  JS errors during run (${errors.length}):`);
    errors.slice(0, 5).forEach(e => console.log(`  - ${e}`));
  }

  console.log(`\nAll screenshots saved to: ${OUT}`);
  await browser.close();
})();
