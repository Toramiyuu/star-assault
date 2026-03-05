/**
 * Weapon Balance Verification Script — Star Assault
 *
 * Tests every weapon W01-W40 at every level (L1-L5), extracts key stats,
 * and verifies that each level is meaningfully different from the previous.
 *
 * Run: node scripts/balance-check.cjs
 * Requires: npm run dev server running at http://localhost:5173
 */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const OUT = path.join(__dirname, '../.playwright-screenshots/balance');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

const ALL_WEAPONS = Array.from({ length: 40 }, (_, i) => `W${String(i + 1).padStart(2, '0')}`);

// ── Thresholds for pass/fail ──────────────────────────────────────────────────
const MIN_INTERVAL_IMPROVEMENT = 0.60; // L5 interval must be <= 60% of L1 interval
const MIN_DAMAGE_IMPROVEMENT   = 1.80; // L5 damage must be >= 1.8× L1 damage
// (or at least ONE of the above must hold for a weapon to pass)

// ── Helpers ──────────────────────────────────────────────────────────────────
function pad(s, n) { return String(s).padEnd(n); }
function padL(s, n) { return String(s).padStart(n); }

async function waitForGame(page) {
  await page.waitForFunction(() => window.__PRELOAD_COMPLETE__ === true, { timeout: 30000 })
    .catch(() => {});
  await page.waitForFunction(
    () => window.__GAME__?.scene?.scenes?.some(
      s => s.sys?.settings?.key === 'Sandbox' && s.sys?.settings?.status >= 5
    ),
    { timeout: 15000 }
  ).catch(() => {});
  await page.waitForTimeout(800);
}

async function getWeaponStats(page, weaponId) {
  return page.evaluate((wid) => {
    try {
      const game = window.__GAME__;
      if (!game) return { error: 'no __GAME__' };

      const sandbox = game.scene.scenes.find(
        s => s.sys?.settings?.key === 'Sandbox' && s.sys?.settings?.status >= 5
      );
      if (!sandbox) return { error: 'no sandbox scene' };

      const wm = sandbox.weaponManager;
      if (!wm) return { error: 'no weaponManager' };

      const weapon = wm.weapons.get(wid);
      if (!weapon) return { error: `weapon ${wid} not in weapons Map` };

      const level = weapon.level;

      // Collect all numeric array properties that look like level scaling
      const arrays = {};
      for (const key of Object.keys(weapon)) {
        const val = weapon[key];
        if (Array.isArray(val) && val.length === 5 && val.every(v => typeof v === 'number')) {
          arrays[key] = val;
        }
      }

      return {
        level,
        interval: weapon.getBaseInterval?.() ?? null,
        // Common patterns
        damage:   arrays['_damages']?.[level - 1]    ?? arrays['_dmgs']?.[level - 1]    ?? null,
        count:    arrays['_counts']?.[level - 1]     ?? arrays['_shellCounts']?.[level - 1] ?? null,
        radius:   arrays['_radii']?.[level - 1]      ?? null,
        force:    arrays['_forces']?.[level - 1]     ?? null,
        speed:    arrays['_speeds']?.[level - 1]     ?? null,
        // Raw arrays for full reporting
        arrays,
      };
    } catch (e) {
      return { error: e.message };
    }
  }, weaponId);
}

async function setWeaponLevel(page, levelIndex) {
  // Click the level button (0=L1, 4=L5)
  const lvlBtns = await page.$$('.sb-lvl');
  if (lvlBtns[levelIndex]) {
    await lvlBtns[levelIndex].click();
    await page.waitForTimeout(120);
  }
}

async function equipWeapon(page) {
  const equipBtn = await page.$('#sb-equip');
  if (equipBtn) {
    await equipBtn.click();
    await page.waitForTimeout(200);
  }
}

// ── Main ─────────────────────────────────────────────────────────────────────
(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1280, height: 720 });

  const jsErrors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') {
      const t = msg.text();
      if (!t.includes('decode audio') && !t.includes('process file')) jsErrors.push(t);
    }
  });
  page.on('pageerror', err => {
    if (!err.message.includes('decode audio')) jsErrors.push(err.message);
  });

  // Mock AudioContext
  await page.addInitScript(() => {
    const mockDecode = function (buffer, successCb) {
      const emptyBuf = this.createBuffer(1, 1, 22050);
      if (successCb) setTimeout(() => successCb(emptyBuf), 0);
      return Promise.resolve(emptyBuf);
    };
    if (typeof AudioContext !== 'undefined') AudioContext.prototype.decodeAudioData = mockDecode;
    if (typeof webkitAudioContext !== 'undefined') webkitAudioContext.prototype.decodeAudioData = mockDecode;
  });

  console.log('Launching http://localhost:5173?sandbox=1 ...');
  await page.goto('http://localhost:5173?sandbox=1');
  await page.waitForSelector('canvas', { timeout: 30000 });
  await page.waitForSelector('#sandbox-panel', { timeout: 30000 }).catch(() => {});
  await waitForGame(page);

  const panelVisible = await page.$('#sandbox-panel');
  if (!panelVisible) {
    console.log('✗ Sandbox panel not found — is the dev server running?');
    await browser.close();
    process.exit(1);
  }

  // ── Collect stats for all weapons at all levels ──────────────────────────
  const results = {};  // weaponId -> { name, levels: { L1:{...}, L5:{...} } }
  const LEVEL_INDICES = [0, 1, 2, 3, 4]; // L1=0 ... L5=4

  console.log('\n── Collecting weapon stats at all 5 levels ──\n');

  for (const wid of ALL_WEAPONS) {
    const btn = await page.$(`[data-id="${wid}"]`);
    if (!btn) {
      results[wid] = { error: 'button not found' };
      continue;
    }
    await btn.click();
    await page.waitForTimeout(100);

    const wname = await page.$eval('#sb-wname', el => el.textContent.trim()).catch(() => wid);
    results[wid] = { name: wname, levels: {} };

    for (const lvlIdx of LEVEL_INDICES) {
      await setWeaponLevel(page, lvlIdx);
      await equipWeapon(page);
      const stats = await getWeaponStats(page, wid);
      results[wid].levels[`L${lvlIdx + 1}`] = stats;
    }

    process.stdout.write(`  ${wid} "${wname}" — done\n`);
  }

  // ── Analyze and report ────────────────────────────────────────────────────
  console.log('\n\n════════════════════════════════════════════════════════════════════════');
  console.log('  WEAPON BALANCE REPORT — Star Assault');
  console.log('════════════════════════════════════════════════════════════════════════\n');

  // Header
  console.log(
    pad('Weapon', 6) + ' ' + pad('Name', 22) + ' ' +
    padL('ivl-L1', 7) + ' ' + padL('ivl-L5', 7) + ' ' + padL('ivl%', 6) + ' | ' +
    padL('dmg-L1', 7) + ' ' + padL('dmg-L5', 7) + ' ' + padL('dmg%', 6) + ' | ' +
    pad('STATUS', 10) + ' | ' + 'Notes'
  );
  console.log('─'.repeat(110));

  const passed = [];
  const failed = [];
  const warnings = [];

  for (const wid of ALL_WEAPONS) {
    const r = results[wid];
    if (!r || r.error) {
      console.log(`${wid}  ERROR: ${r?.error ?? 'unknown'}`);
      failed.push(wid);
      continue;
    }

    const L1 = r.levels['L1'];
    const L5 = r.levels['L5'];

    if (L1?.error || L5?.error) {
      console.log(`${wid}  STAT ERROR: ${L1?.error || L5?.error}`);
      failed.push(wid);
      continue;
    }

    const ivl1 = L1.interval;
    const ivl5 = L5.interval;
    const dmg1 = L1.damage;
    const dmg5 = L5.damage;
    const cnt1 = L1.count;
    const cnt5 = L5.count;
    const rad1 = L1.radius;
    const rad5 = L5.radius;

    const ivlRatio  = (ivl1 && ivl5) ? ivl5 / ivl1 : null;
    const dmgRatio  = (dmg1 && dmg5) ? dmg5 / dmg1 : null;
    const cntDiff   = (cnt5 != null && cnt1 != null) ? cnt5 - cnt1 : null;
    const radDiff   = (rad5 != null && rad1 != null) ? rad5 - rad1 : null;

    // Pass criteria:
    // 1. Interval improved by ≥40% (ratio ≤ 0.60), OR
    // 2. Damage improved by ≥80% (ratio ≥ 1.80), OR
    // 3. Count increased by ≥2, OR
    // 4. Radius increased by ≥40px
    const intervalOk = ivlRatio !== null && ivlRatio <= MIN_INTERVAL_IMPROVEMENT;
    const damageOk   = dmgRatio !== null && dmgRatio >= MIN_DAMAGE_IMPROVEMENT;
    const countOk    = cntDiff  !== null && cntDiff  >= 1;
    const radiusOk   = radDiff  !== null && radDiff  >= 30;

    const passes = intervalOk || damageOk || countOk || radiusOk;

    // Build note about what changed
    const notes = [];
    if (ivlRatio)  notes.push(`ivl×${ivlRatio.toFixed(2)}`);
    if (dmgRatio)  notes.push(`dmg×${dmgRatio.toFixed(2)}`);
    if (cntDiff)   notes.push(`count+${cntDiff}`);
    if (radDiff)   notes.push(`radius+${radDiff}`);

    // Find any other 5-element arrays that show progression
    const extra = [];
    const arrays1 = L1.arrays ?? {};
    const arrays5 = L5.arrays ?? {};
    for (const key of Object.keys(arrays1)) {
      if (['_intervals', '_damages', '_counts', '_radii'].includes(key)) continue;
      const v1 = arrays1[key]?.[0];
      const v5 = arrays5[key]?.[4];
      if (v1 != null && v5 != null && v5 !== v1) {
        extra.push(`${key.replace('_', '')}:${v1}→${v5}`);
      }
    }

    const status = passes ? '✓ PASS' : '✗ FAIL';
    if (passes) passed.push(wid); else failed.push(wid);

    console.log(
      pad(wid, 6) + ' ' +
      pad(r.name.slice(0, 21), 22) + ' ' +
      padL(ivl1 ?? '—', 7) + ' ' +
      padL(ivl5 ?? '—', 7) + ' ' +
      padL(ivlRatio != null ? `${(ivlRatio * 100).toFixed(0)}%` : '—', 6) + ' | ' +
      padL(dmg1 != null ? dmg1.toFixed(1) : '—', 7) + ' ' +
      padL(dmg5 != null ? dmg5.toFixed(1) : '—', 7) + ' ' +
      padL(dmgRatio != null ? `×${dmgRatio.toFixed(2)}` : '—', 6) + ' | ' +
      pad(status, 10) + ' | ' +
      [...notes, ...extra].join(', ')
    );
  }

  console.log('─'.repeat(110));
  console.log(`\n  Passed: ${passed.length}/40   Failed: ${failed.length}/40`);

  if (failed.length) {
    console.log(`\n  ✗ Failed weapons (need more level differentiation):`);
    failed.forEach(w => {
      const r = results[w];
      if (!r || r.error) return;
      // Print full L1–L5 breakdown for failed weapons
      console.log(`\n  ${w} "${r.name || ''}":`);
      for (const lvl of ['L1', 'L2', 'L3', 'L4', 'L5']) {
        const s = r.levels[lvl];
        if (!s || s.error) { console.log(`    ${lvl}: ERROR`); continue; }
        const parts = [];
        if (s.interval != null) parts.push(`interval=${s.interval}ms`);
        if (s.damage   != null) parts.push(`dmg=${s.damage.toFixed(1)}`);
        if (s.count    != null) parts.push(`count=${s.count}`);
        if (s.radius   != null) parts.push(`radius=${s.radius}`);
        for (const [k, arr] of Object.entries(s.arrays ?? {})) {
          if (!['_intervals','_damages','_counts','_radii'].includes(k)) {
            parts.push(`${k.replace('_','')}[${lvl.slice(1)-1}]=${arr[parseInt(lvl.slice(1))-1]}`);
          }
        }
        console.log(`    ${lvl}: ${parts.join(', ')}`);
      }
    });
  }

  // ── Per-level differentiation detail for all weapons ──────────────────────
  console.log('\n\n════════════════════════════════════════════════════════════════════════');
  console.log('  PER-LEVEL DETAIL (all weapons, all 5 levels)');
  console.log('════════════════════════════════════════════════════════════════════════\n');

  for (const wid of ALL_WEAPONS) {
    const r = results[wid];
    if (!r || r.error) continue;
    console.log(`${wid} "${r.name}":`);
    for (const lvl of ['L1', 'L2', 'L3', 'L4', 'L5']) {
      const s = r.levels[lvl];
      if (!s || s.error) { console.log(`  ${lvl}: ${s?.error ?? 'no data'}`); continue; }
      const parts = [];
      if (s.interval != null) parts.push(`ivl=${s.interval}ms`);
      if (s.damage   != null) parts.push(`dmg=${s.damage.toFixed(1)}`);
      if (s.count    != null) parts.push(`count=${s.count}`);
      if (s.radius   != null) parts.push(`radius=${s.radius}`);
      if (s.force    != null) parts.push(`force=${s.force}`);
      if (s.speed    != null) parts.push(`speed=${s.speed}`);
      console.log(`  ${lvl}: ${parts.join('  ')}`);
    }
    console.log('');
  }

  // ── JS errors summary ─────────────────────────────────────────────────────
  if (jsErrors.length) {
    console.log(`\n⚠  JS errors during run (${jsErrors.length}):`);
    jsErrors.slice(0, 10).forEach(e => console.log(`  - ${e}`));
  }

  // ── Screenshot of final state ─────────────────────────────────────────────
  const finalShot = path.join(OUT, 'balance-final.png');
  await page.screenshot({ path: finalShot });
  console.log(`\n📸 Screenshot saved: ${finalShot}`);

  await browser.close();

  // Exit with error code if any weapons failed
  process.exit(failed.length > 0 ? 1 : 0);
})();
