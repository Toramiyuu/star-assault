# Boss Lifecycle Hardening Plan

Created: 2026-04-17
Status: COMPLETE
Approved: Yes
Iterations: 1
Worktree: No
Type: Bugfix

## Summary

**Symptom(s):** Multiple boss-fight regressions and fragility points identified in `.planning/audits/boss.md` (P0/P1 findings F1, F5, F6, F11) plus HP config mismatch identified in `.planning/audits/balance.md`.

**Trigger:** FiGGY-KUN boss defeat / VoidWalker boss entry / damage logging / world restore timing.

**Root Causes:**
- **F1** (P0): Post-defeat breathing-room pause regressed from 3500 ms → 1500 ms at `src/entities/FiggyKunBoss.js:1889`.
- **HP mismatch** (P0 data integrity): `src/config/waves.js:135` declares `bossHP: 800` for boss_01 but `src/entities/FiggyKunBoss.js:48-49` hardcodes `1400`. Two sources of truth; config is ignored. Unify.
- **F6** (P1): `bm._figgyArena = null` is set at `FiggyKunBoss.js:1843` BEFORE the zoom/camera/bg restore calls at `:1877-1881`. `BossManager.shouldSuspendWorldSystems()` returns `!!this._figgyArena`, so suspension flips false for 1-2 frames while the world is still visually in arena state — wave counter / hazards can tick.
- **F5** (P1): `src/entities/VoidWalkerBoss.js:104-114` — entry tween `onComplete` is the only place `_entering = false`. If tween is interrupted (pause/resume, app-backgrounded), flag never clears and boss is permanently invulnerable. FiggyKun has a 15s watchdog; VoidWalker does not.
- **F11** (P2 but cheap): `src/entities/FiggyKunBoss.js:1353, 1354, 1355, 1381` — four `console.log` calls per damage event. At Railgun DPS (5-8 hits/sec) = 20-32 console writes/sec during whole fight; non-trivial cost with DevTools open.

## Investigation

- Verified `FiggyKunBoss.js:1826-1889` wraps teardown in native `setTimeout(..., 1500)`. Explosion chain at `:1816-1823` runs 0-500 ms, then teardown triggers at 1500 ms — total decompression ~2.25 s instead of ~4 s target.
- Verified `BossManager.shouldSuspendWorldSystems()` returns `!!this._figgyArena` — nulling this mid-teardown flips suspension OFF prematurely.
- Verified `VoidWalkerBoss.js` has NO watchdog equivalent to FiggyKun's `_entering` timeout.
- Verified `waves.js` config-vs-entity HP divergence (800 vs 1400). BossManager constructs FiggyKun without passing waves.js config, so entity's hardcoded value wins. 1400 is the effective, balanced value.

## Fix Approach

**Files:**
- `src/entities/FiggyKunBoss.js` — change pause to 3500, re-order teardown, swap 4 console.log to DebugLogger
- `src/entities/VoidWalkerBoss.js` — add entry watchdog
- `src/config/waves.js` — update boss_01 bossHP to match entity (1400) to eliminate config/entity mismatch

**Strategy:**
1. **F1 pause:** Change `}, 1500);` → `}, 3500);` at `FiggyKunBoss.js:1889`.
2. **HP source-of-truth:** Update `waves.js:135` from `bossHP: 800` → `bossHP: 1400`. (Note: this is informational — no code path currently reads it for FiGGY — but it removes the misleading value so future refactors see accurate data.)
3. **F6 teardown order:** Move the `bm._figgyArena = null` line from the middle of the teardown block to be the VERY LAST step, after `_zoomRestore`, `_restoreWorldCamera`, `_cleanupWarning`, and `waveManager.onBossDefeated`. This keeps suspension active until all visual/world-state restores complete.
4. **F5 watchdog:** In `VoidWalkerBoss` entry tween, add a `scene.time.delayedCall(2500, ...)` safety net that force-clears `_entering` and enables the body if the `onComplete` never fires. Match FiggyKun's pattern (`FiggyKunBoss.js:322-332`).
5. **F11 log cleanup:** Replace the 4 bare `console.log` calls with `DebugLogger.instance?.log('BOSS', ...)` which uses a ring buffer and doesn't hit console directly.

**Tests:** No unit-test framework. Build + playwright smoke verification.

## Progress

- [x] Task 1: Apply FiggyKun fixes (F1 pause, F6 teardown order, F11 logs)
- [x] Task 2: Add VoidWalker entry watchdog (F5)
- [x] Task 3: Align waves.js boss_01 HP with entity (1400)
- [x] Task 4: Verify

**Tasks:** 4 | **Done:** 4

## Verification Evidence

- Build clean: 23.52s, 184 modules, no errors.
- F1: `FiggyKunBoss.js:1891` now `}, 3500);` (was 1500).
- F6: `bm._figgyArena = null` moved to final line of `resumeAfterDefeat` block, after all world-restore calls.
- F5: VoidWalker now has `scene.time.delayedCall(2500, ...)` watchdog matching FiggyKun pattern.
- F11: 4 `console.log` calls in `takeDamage` routed through `DebugLogger.instance?.log('BOSS', ...)`.
- HP config: `waves.js:135` updated 800→1400 with comment noting entity is authoritative.

## Tasks

### Task 1: Apply FiggyKun fixes

**Objective:** Post-defeat pause 3500 ms; teardown re-ordered so suspension stays true until world restore completes; damage logs via DebugLogger.

**Files:** `src/entities/FiggyKunBoss.js`

**Verify:** `npm run build` clean.

### Task 2: VoidWalker entry watchdog

**Objective:** Tween interruption cannot leave boss permanently invulnerable.

**Files:** `src/entities/VoidWalkerBoss.js`

**Verify:** `npm run build` clean.

### Task 3: Align waves.js boss_01 HP

**Objective:** Remove config/entity HP mismatch.

**Files:** `src/config/waves.js`

**Verify:** `npm run build` clean; grep confirms `bossHP: 1400` for boss_01.

### Task 4: Verify

**Verify:** Build passes; playwright opens game without new errors; console shows no texture warnings; FiggyKun `console.log` spam absent in build output.
