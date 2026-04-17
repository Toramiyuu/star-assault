# Deferred Items Wrap-up Plan

Created: 2026-04-17
Status: COMPLETE
Approved: Yes
Iterations: 1
Worktree: No
Type: Bugfix

## Summary

Tackles the items flagged as "deferred" at the end of the Spec 4 session:
- **F4 (boss audit):** Pierce rule unification across all modern bosses via `_wireBossCollision` helper
- **F2 (boss audit):** Arena teardown on player death — extract to `BossManager._teardownFiggyArena` + hook into `playerDeath`
- **F7 (boss audit):** Decouple arena teardown from `FiggyKunBoss` entity
- **F3 (boss audit):** Replace native `setTimeout` in FiggyKun `_die` with `scene.time.delayedCall` so timers pause/cancel with the scene
- Re-run of `calculate_*.mjs` balance scripts to regenerate JSON outputs after the balance rebalance spec

## Fix Approach

### `src/systems/BossManager.js`

1. **Added `_wireBossCollision(bossInstance)`** — unified helper replacing 4 duplicated `physics.add.overlap` blocks (VoidWalker × 2, AreaBoss × 2, FiGGY × 2, the legacy AAX spawn path left untouched). Single rule: boss hit → takeDamage → always consume bullet, never decrement pierce. Respects `_hitBoss`, `_entering`, `_bossImmune` guards. Net removal ~130 lines of duplicated collision logic.

2. **Added `_teardownFiggyArena({ skipPlayerTeleport })`** — centralised arena teardown (arena bg/fill/border/debris/hidden objects/enemies, camera, zoom, world-suspension flag). Preserves suspension-flag-flip-last ordering from F6.

3. **Added `abortArenaOnPlayerDeath()`** — thin wrapper that no-ops if not in arena, otherwise calls `_teardownFiggyArena({ skipPlayerTeleport: true })`.

### `src/entities/FiggyKunBoss.js`

1. **Replaced inline teardown block in `_die`'s `resumeAfterDefeat`** with a call to `bm._teardownFiggyArena()`. Teardown code now lives in one place (BossManager), not reaching into manager internals from the entity. Resolves audit F7 coupling concern.

2. **Replaced the 2 native `setTimeout` calls in `_die`** with `this.scene.time.delayedCall`. The 3× explosion-offset chain and the 3500ms defeat-sequence timer are now Phaser-tracked — they pause when the scene pauses and cancel on scene shutdown, preventing callbacks from firing into a torn-down scene.

### `src/scenes/GameScenePlayer.js`

1. **`playerDeath` now calls `scene.boss?.abortArenaOnPlayerDeath?.()`** immediately after setting `isGameOver`. Wrapped in try/catch so the death flow cannot fail even if teardown throws. If player dies inside the FiGGY arena, the arena is torn down before the retry/results flow runs — no more inherited frozen enemies or permanently suspended world systems on retry.

### Balance scripts

- Re-ran `node calculate_dps.mjs > weapon_dps.json`
- Re-ran `node calculate_ehp.mjs > wave_ehp.json`
- Re-ran `node calculate_combined_dps.mjs > combined_dps.json`
- Re-ran `node generate_balance_table.mjs > balance_table.md`
- Confirmed Ship Lvl 6 avg DPS now 338.98 (was 242.6, now +33% over Lvl 5 at 254.24) — the "wall" at wave 11 should now be climbable.

## Progress

- [x] Task 1: Add `_wireBossCollision` helper and replace 4 duplicated overlap blocks
- [x] Task 2: Add `_teardownFiggyArena` + `abortArenaOnPlayerDeath` to BossManager
- [x] Task 3: Refactor FiggyKun `_die` to use helper; replace native setTimeout with scene.time.delayedCall
- [x] Task 4: Wire `abortArenaOnPlayerDeath` call into `playerDeath`
- [x] Task 5: Re-run balance scripts
- [x] Task 6: Verify

**Tasks:** 6 | **Done:** 6

## Verification Evidence

- Build clean: 23.66s, 184 modules, no errors.
- BossManager.js net line reduction: ~130 lines of duplicated collision code removed; replaced with one helper.
- FiggyKunBoss.js `_die` now uses scene.time.delayedCall (no native setTimeout in the death path).
- `grep setTimeout src/entities/FiggyKunBoss.js` returns no hits in `_die`.
- Balance JSONs regenerated: Lvl 6 avgDps 338.98 > Lvl 5 254.24 (was identical before the +1 weapon slot fix).

## Still Deferred

- **F5 — TimerTracker for 153 delayedCall sites** — not done. Scope is too broad to handle autonomously without a focused pass; the hot-path candidates (BossManager, WaveManager, FiggyKunBoss setTimeout) have been individually converted. A proper TimerTracker would centralize cancellation on scene shutdown across all managers; recommend a dedicated follow-up spec with per-manager testing.
- **Boss.js / GameScene.js file splits** — file-size reductions (Boss.js 2395, GameScene.js 1998, FiggyKunBoss.js 1891, PreloadScene.js 1603, WaveManager.js 1471). Multi-thousand-line refactors need real playtest validation; not safe autonomously.
- **F8/F9 (config extraction, private-state reaches)** — 200+ magic numbers and 7 cross-manager `_` prefix writes. Mechanical but large-scope.
- **F10 (WeaponFusionManager listener mismatch)** — 2 unbalanced listeners, small but targeted.
- **Graphics API migration (127 remaining sites)** — audit F7 (code-quality). Stalled migration from `scene.add.graphics()` to Ludo sprites; needs inventory pass + lint rule.
