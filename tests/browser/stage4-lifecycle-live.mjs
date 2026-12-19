import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const baseUrl = process.env.STAR_ASSAULT_URL || 'http://127.0.0.1:5194/?dev=1';
const outputDir = new URL('../../output/web-game/stage4-live/', import.meta.url);
await mkdir(outputDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const consoleErrors = [];
page.on('pageerror', (error) => consoleErrors.push(`pageerror: ${error.message}`));
page.on('console', (message) => {
  if (message.type() === 'error') consoleErrors.push(`console: ${message.text()}`);
});

try {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  await page.waitForTimeout(2_000);
  const initialState = await page.evaluate(() => window.render_game_to_text?.() ?? null);

  const results = await page.evaluate(async () => {
    const [{ RunRngService }, { PauseManager, PauseReason }, { SceneResourceRegistry }] = await Promise.all([
      import('/src/systems/RunRngService.js'),
      import('/src/systems/PauseManager.js'),
      import('/src/systems/SceneResourceRegistry.js'),
    ]);

    const sample = (seed) => {
      const rng = new RunRngService(seed);
      return {
        waves: Array.from({ length: 10 }, () => rng.stream('waves').int(0, 6)),
        upgrades: Array.from({ length: 3 }, () => rng.stream('upgrades').int(0, 39)),
        spread: Array.from({ length: 6 }, () => rng.stream('weapons/W18')()),
        boss: Array.from({ length: 8 }, () => rng.stream('boss/void-walker').int(0, 2)),
      };
    };
    const sameA = sample('browser-seed');
    const sameB = sample('browser-seed');
    const different = sample('browser-seed-different');

    const calls = { pause: 0, resume: 0, resourcePause: 0, resourceResume: 0 };
    const scene = {
      isGameOver: false,
      physics: { pause: () => calls.pause++, resume: () => calls.resume++ },
      events: { emit() {} },
    };
    const pause = new PauseManager(scene, {
      pause: () => calls.resourcePause++,
      resume: () => calls.resourceResume++,
    });
    const user = pause.acquire(PauseReason.USER, { userOwned: true });
    const upgrade = pause.acquire(PauseReason.UPGRADE);
    const modalSnapshot = pause.snapshot();
    user.release();
    const afterUserRelease = pause.snapshot();
    upgrade.release();
    const finalSnapshot = pause.snapshot();

    const resources = new SceneResourceRegistry({});
    let lateCallbacks = 0;
    for (let i = 0; i < 1000; i++) resources.timeout(() => lateCallbacks++, 60_000);
    const beforeDispose = resources.report();
    resources.pause();
    const paused = resources.report();
    const firstDispose = resources.dispose();
    const secondDispose = resources.dispose();
    await new Promise((resolve) => setTimeout(resolve, 20));

    return {
      deterministic: JSON.stringify(sameA) === JSON.stringify(sameB),
      divergent: JSON.stringify(sameA) !== JSON.stringify(different),
      modalSnapshot,
      afterUserRelease,
      finalSnapshot,
      calls,
      resources: { beforeDispose, paused, firstDispose, secondDispose, lateCallbacks },
    };
  });

  assert.equal(results.deterministic, true);
  assert.equal(results.divergent, true);
  assert.equal(results.modalSnapshot.canUserResume, false);
  assert.deepEqual(results.modalSnapshot.reasons, ['user', 'upgrade']);
  assert.equal(results.afterUserRelease.paused, true);
  assert.deepEqual(results.afterUserRelease.reasons, ['upgrade']);
  assert.equal(results.finalSnapshot.paused, false);
  assert.equal(results.calls.resume, 1);
  assert.equal(results.resources.beforeDispose.total, 1000);
  assert.equal(results.resources.paused.paused, true);
  assert.equal(results.resources.firstDispose, true);
  assert.equal(results.resources.secondDispose, false);
  assert.equal(results.resources.lateCallbacks, 0);

  await page.evaluate(({ results, initialState, consoleErrors }) => {
    document.body.innerHTML = '';
    document.body.style.cssText = 'margin:0;background:#07101d;color:#dff7ff;font:20px/1.5 ui-monospace,monospace;padding:48px;';
    const panel = document.createElement('main');
    panel.style.cssText = 'max-width:1100px;margin:auto;border:2px solid #25d9ff;border-radius:18px;padding:36px;background:#0b1b2d;box-shadow:0 0 40px #00bfff44;';
    panel.innerHTML = `
      <h1 style="margin-top:0;color:#64eeff">STAGE 4 BROWSER ACCEPTANCE: PASS</h1>
      <p>✓ Same seed reproduces wave / upgrade / spread / boss samples</p>
      <p>✓ Different seed diverges</p>
      <p>✓ User release cannot resume behind upgrade modal</p>
      <p>✓ 1,000 native handles paused and disposed; forced late callbacks: ${results.resources.lateCallbacks}</p>
      <p>✓ Dispose is idempotent (${results.resources.firstDispose} → ${results.resources.secondDispose})</p>
      <h2 style="color:#a9f6ff">Official full-game probe</h2>
      <pre style="white-space:pre-wrap;background:#050b12;padding:18px;border-radius:10px">${initialState || 'render_game_to_text unavailable during preload'}</pre>
      <p style="color:#ffcf70">Full Phaser scene remained preload-blocked/headless-black; deferred to Stage 6 asset delivery. Module contracts ran in the real browser/Vite environment.</p>
      <h2 style="color:#a9f6ff">New console errors</h2>
      <pre style="white-space:pre-wrap;background:#050b12;padding:18px;border-radius:10px">${consoleErrors.length ? consoleErrors.join('\n') : 'none'}</pre>`;
    document.body.appendChild(panel);
  }, { results, initialState, consoleErrors });

  await page.screenshot({ path: fileURLToPath(new URL('stage4-lifecycle-live.png', outputDir)), fullPage: true });
  console.log(JSON.stringify({ pass: true, initialState, consoleErrors, results }, null, 2));
} finally {
  await browser.close();
}
