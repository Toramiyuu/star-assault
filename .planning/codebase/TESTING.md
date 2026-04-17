# Testing Patterns

**Analysis Date:** 2026-04-17

## Overview

Star Assault is a browser-based Phaser 3 game. **There is no traditional unit-test framework** (no Jest, Vitest, Mocha, Bun test). Instead, the project uses a multi-layered *verification* strategy:

1. **Smoke tests** (Puppeteer, headless) — boot game, check for canvas + JS errors
2. **Headless integration scripts** (Playwright) — drive the running dev server through gameplay flows, capture screenshots, assert state via `window.render_game_to_text()`
3. **Balance calculation scripts** (pure Node, no browser) — verify weapon math against `balance_table.md`
4. **Manual visual verification** — screenshots committed at project root (`phaser_*.png`, `scrapyard_*.png`, `diag-*.png`, `test-flight-*.png`, etc.) as proof for completed phases
5. **Build verification** — `npm run build` (Vite) must succeed before a phase is marked complete

## Test Frameworks & Tooling

**Runners (all ad-hoc Node scripts):**
- Puppeteer `^24.37.5` — used by files in `tests/smoke/*.test.js`
- Playwright `^1.58.2` — used by files in `scripts/*.mjs` and `tests/*-smoke.mjs`

**Why two drivers?** Smoke tests (fast, boot-only) use Puppeteer; gameplay-driving scripts with deeper interaction use Playwright. Both are committed — do not consolidate without a plan.

**Assertion style:** Hand-rolled `check(name, condition, detail)` helpers that track pass/warn/fail counters and exit with the correct code:
```js
function check(name, condition, detail = '') {
  if (condition === 'warn') { warned++; console.warn(`  WARN: ${name}`); }
  else if (condition)       { passed++; console.log(`  PASS: ${name}`); }
  else                      { failed++; console.error(`  FAIL: ${name}`); }
}
```
Exit 0 on pass (warnings are acceptable for pre-implementation scaffolds); exit 1 on any hard fail.

**No assertion library** — `assert`, `expect`, `chai` etc. are not used.

**Run commands** (no `test` script in `package.json`):
```bash
npm run dev                                # Start dev server on port 5181 (required first)
node tests/smoke/game-loads.test.js        # Run a single smoke test
node tests/smoke/scoring.test.js           # Run ScoreManager smoke test
node tests/boss-world-space-smoke.mjs      # Boss spawn/world-space smoke
node tests/minimap-smoke.mjs               # Minimap smoke
node tests/totem-smoke.mjs                 # Totem smoke
node scripts/combat-test.mjs               # Full combat flow (writes combat-verify.png)
node scripts/balance-check.cjs             # Weapon balance verification (requires Sandbox scene)
node scripts/playthrough-audit.mjs         # Full playthrough audit
node scripts/test-flight.mjs               # Movement mechanics check
```

**No CI/CD pipeline** — all verification is local.

## Test File Organization

```
tests/
├── smoke/                              # Puppeteer smoke tests (fast, boot-only)
│   ├── audio-sfx.test.js
│   ├── boss-phases.test.js
│   ├── camera-follow.test.js
│   ├── debug-logger.test.js
│   ├── debug-metrics.test.js
│   ├── game-loads.test.js              # Canvas 1920x1080 + zero JS errors
│   ├── hud-no-drift.test.js
│   ├── monkey-patch-removed.test.js
│   ├── orientation-lock.test.js
│   ├── passive-cc.test.js
│   ├── results-scene.test.js
│   ├── rex-joystick.test.js
│   ├── scoring.test.js                 # Pure module test — imports ScoreManager directly
│   ├── virtual-joystick-active.test.js
│   ├── wave-config.test.js
│   └── world-bounds.test.js
├── boss-world-space-smoke.mjs          # Larger Playwright smoke (BOSS-01..05)
├── minimap-smoke.mjs
└── totem-smoke.mjs

scripts/                                # Playwright gameplay + verification scripts
├── balance-check.cjs                   # CJS — W01..W40 × L1..L5 stats extraction
├── bulletproof-test.mjs
├── check-cards.mjs
├── combat-test.mjs                     # End-to-end combat flow
├── diag-test.mjs
├── final-verify.mjs
├── high-res-check.mjs
├── playthrough-audit.mjs               # Writes run-flow-audit.{json,md}
├── screenshot-sandbox.cjs
└── test-flight.mjs                     # Movement mechanics verification
```

**Naming:**
- `tests/smoke/*.test.js` — Puppeteer fast boot/unit checks, `.test.js` suffix
- `tests/*-smoke.mjs` — Playwright deeper smoke tests, `-smoke.mjs` suffix
- `scripts/*.mjs` / `scripts/*.cjs` — verification/audit scripts, kebab-case, phase/feature-specific

## Smoke Test Pattern (Puppeteer)

Canonical structure — see `tests/smoke/game-loads.test.js`:

```js
import puppeteer from 'puppeteer';

const DEV_URL = 'http://localhost:5181';
const TIMEOUT = 8000;

(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));

  try {
    await page.goto(DEV_URL, { waitUntil: 'domcontentloaded', timeout: TIMEOUT });
    await page.waitForSelector('canvas', { timeout: TIMEOUT });
    await new Promise(r => setTimeout(r, 2000));

    if (errors.length > 0) {
      console.error('FAIL: JS errors detected:\n' + errors.join('\n'));
      process.exit(1);
    }
    // ... additional assertions ...
    console.log('PASS: Game loads, canvas renders at 1920x1080, no JS errors');
    process.exit(0);
  } catch (err) {
    console.error('FAIL:', err.message);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
```

**Required elements:**
- CI-compatible exit codes (0 pass, 1 fail)
- `page.on('pageerror', ...)` to catch uncaught JS errors
- Wait for `canvas` selector before assertions
- 2-second grace period for Phaser initialization
- `finally { await browser.close(); }` — always clean up

## Module Import Smoke Pattern

Some smoke tests import source modules directly and test pure logic — see `tests/smoke/scoring.test.js`:

```js
const mod = await import('../../src/systems/ScoreManager.js');
const ScoreManager = mod.ScoreManager;
const sm = new ScoreManager(null);   // scene arg may be null for logic-only tests

check('getLetterGrade(50000) === "S"', sm.getLetterGrade(50000) === 'S');
```

This pattern works when the class's methods don't touch `this.scene`. For Phaser-dependent code, use the Puppeteer pattern instead.

**Pre-implementation scaffold convention:** When the tested feature doesn't exist yet, the test exits `0` with WARN status. This lets you check in scaffolds ahead of implementation:
```js
if (typeof sm.getLetterGrade !== 'function') {
  check('getLetterGrade() method exists', 'warn', 'Method not yet implemented');
}
```

## Playwright Gameplay Scripts

Scripts in `scripts/*.mjs` drive full gameplay flows. Pattern from `scripts/combat-test.mjs`:

```js
import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
await page.setViewportSize({ width: 1920, height: 1080 });

await page.goto('http://localhost:5181');
await page.waitForTimeout(3000);

// Drive gameplay via mouse/keyboard
await page.mouse.click(960, 540);
await page.waitForTimeout(2000);
await page.keyboard.down('w');
await page.waitForTimeout(5000);
await page.keyboard.up('w');

await page.screenshot({ path: 'combat-verify.png' });
await browser.close();
```

**Dev-mode URL:** Many scripts append `?dev=1` to unlock dev tools / shortcuts (e.g., `tests/boss-world-space-smoke.mjs` uses `http://localhost:5181/?dev=1`).

**State inspection** — use the runtime globals exposed by `src/main.js`:
- `window.render_game_to_text()` → JSON string of full game state (scenes, player, enemies, counts, XP, cooldowns)
- `window.__GAME__` → Phaser.Game root
- `window.__SA_ACTIVE_GAME_SCENE` → active GameScene
- `window.__PRELOAD_COMPLETE__` → preload sync flag
- `window.advanceTime(ms)` → deterministic frame-stepping for time-sensitive assertions

Example (from balance scripts):
```js
await page.waitForFunction(() => window.__PRELOAD_COMPLETE__ === true, { timeout: 30000 });
const stats = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
```

## Balance Verification

Pure-Node scripts that import config and compute derived stats — no browser required:
- `calculate_dps.mjs` — per-weapon DPS by level → `weapon_dps.json`
- `calculate_combined_dps.mjs` → `combined_dps.json`, `combined_balance_table.md`
- `calculate_ehp.mjs` — wave effective-HP curve → `wave_ehp.json`
- `generate_balance_table.mjs` → `balance_table.md`

Pattern (from `calculate_dps.mjs`):
```js
import { WEAPON_STATS } from './src/config/weapons.js';
const dps = {};
for (const [weaponId, weaponData] of Object.entries(WEAPON_STATS)) {
  dps[weaponId] = {};
  for (let i = 0; i < weaponData.levels.length; i++) {
    dps[weaponId][i + 1] = weaponData.levels[i].dmg / weaponData.levels[i].interval;
  }
}
console.log(JSON.stringify(dps, null, 2));
```

**Run these after any change to `src/config/weapons.js`, `src/config/waves.js`, or `src/config/upgrades.js`** and check that `balance_table.md` still reflects reality.

`scripts/balance-check.cjs` goes further — drives the Sandbox scene via Playwright to pull live per-level weapon stats and asserts thresholds:
- `MIN_INTERVAL_IMPROVEMENT = 0.60` (L5 interval ≤ 60% of L1)
- `MIN_DAMAGE_IMPROVEMENT = 1.80` (L5 damage ≥ 1.8× L1)

## DebugLogger Integration

`src/systems/DebugLogger.js` is the primary runtime telemetry channel. Tests rely on it:
- **F9 in-game** dumps the log buffer to console
- **Dev server endpoint** `POST http://localhost:5181/api/log-dump` captures logs to disk (handled by `vite-plugin-game-log.js`)
- Captures: `ERROR`, `WARN`, `PERF`, `GAME`, `SPAWN`, `PHYSICS`, `FX` categories
- Up to 500 entries FIFO
- Performance sampling every 2s; heartbeat every 5s during active runs

Output lands in `logs/` and `game-state/` directories — these files become evidence for phase completion.

## Screenshot-Based Verification

Screenshots at the project root document visual proof for each phase and are intentionally committed:
- `phaser_01_menu.png` through `phaser_14_combat_mid.png` — phase walkthroughs
- `scrapyard_01_menu.png`..`scrapyard_08_open.png` — scrapyard feature flow
- `diag-01-initial.png`..`diag-03-final-state.png` — diagnostic states
- `test-flight-02-started.png`..`test-flight-05-roll.png` — movement mechanics
- `combat-verify.png`, `final-combat-proof.png` — combat verification outputs
- `verify-weapon-cards.png` — upgrade UI verification
- `game-metrics.json`, `run-flow-audit.json`, `run-flow-audit.md` — run audits

**CLAUDE.md mandate:** *"prove your code is working ... visually verifying with screenshots if the change is visual."* Take a screenshot before marking any visual change complete.

## Coverage

**Coverage tooling:** None configured. No `nyc`, `c8`, or `--coverage` flags. Coverage is not measured.

**De-facto coverage:** Smoke tests cover boot, HUD, joystick, scoring (partial), boss phases, passive CC, audio, orientation lock, wave config, world bounds, results scene. Gameplay scripts cover the main combat loop, balance, playthrough flow, and movement.

**Gaps (large):** Individual weapon subclasses, most managers (`WaveManager`, `UpgradeManager`, `BossManager`, shrine/totem/rift/blackbox managers), enemy behaviors, narrative scenes, save/load. See `CONCERNS.md` for prioritization.

## Verification Workflow (Per Phase)

Follow this order before marking any phase complete:

1. **Build:** `npm run build` must succeed (Vite, outputs to `dist/`)
2. **Start dev server:** `npm run dev` (port 5181)
3. **Smoke:** `node tests/smoke/game-loads.test.js` — canvas + no JS errors
4. **Feature-specific smoke:** run the relevant `tests/smoke/*.test.js` (e.g., `boss-phases.test.js` for boss work, `scoring.test.js` for score changes)
5. **Balance (if config changed):** re-run `calculate_dps.mjs` / `calculate_combined_dps.mjs` / `calculate_ehp.mjs` and diff the output JSON
6. **Gameplay script (for larger changes):** `node scripts/combat-test.mjs` or `scripts/playthrough-audit.mjs`
7. **Manual visual check:** open the game in a real browser, play through the affected feature
8. **Screenshot:** capture proof (`phaser_<N>_<label>.png` convention) for visual changes
9. **Check DebugLogger output:** dump `logs/` contents, verify no ERROR/WARN regressions

**If any step fails, do not mark the phase complete.**

## Common Patterns

**Async waits:** Prefer `page.waitForFunction(...)` and `page.waitForSelector(...)` over fixed `waitForTimeout`. Fixed timeouts are present in older scripts (e.g., `combat-test.mjs`) but should be replaced when touching those files — see the condition-based waiting guidance in global rules.

**Exit codes:** Every script exits `0` on success, `1` on failure (`process.exit(0)` / `process.exit(1)`). This is required for any future CI integration.

**Logging format:** Two-space indent + `PASS:` / `FAIL:` / `WARN:` prefix for every check. Summary line at end: `N checks total — X passed, Y warned, Z failed`.

**Cleanup:** Always `await browser.close()` in a `finally` block.

---

*Testing analysis: 2026-04-17*
