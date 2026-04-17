# Code Quality Cleanup Plan

Created: 2026-04-17
Status: COMPLETE
Approved: Yes
Iterations: 1
Worktree: No
Type: Bugfix

## Summary

**Symptom:** Two latent crash patterns identified in `.planning/audits/code-quality.md`:
1. **F2 (P0):** `src/systems/WaveManager.js:1425,1439` call `enemy.destroy()` on sprites drawn from the scene's `enemies` group. This permanently removes them from the group and prevents recycling; any cached reference in a pending tween `onUpdate` or `delayedCall` will see a destroyed sprite next frame.
2. **F3 (P0):** `src/entities/Boss.js:135-143` has a destroy-override that logs when the boss sprite is destroyed but does NOT call `scene.tweens.killTweensOf(this.sprite)` or stop `_strafeTween`/`_weaveTween`. When the boss dies mid-tween, Phaser's tween engine fires `onUpdate` against a destroyed target → crash.

**Root Cause:** Defensive cleanup was never added. Both patterns are "works most of the time, crashes under specific timing" — the exact class of bugs that silently plague a long-running game session.

## Investigation

- Confirmed `this.scene.enemies.create(x, y, spriteKey)` at `WaveManager.js:870` — enemies come from a Phaser Group. `killAndHide` is the idiomatic way to return an enemy to the group for later recycling without destroying the sprite or leaving it active.
- Confirmed `Boss.js:135` wraps `origDestroy` but only logs; doesn't cancel tweens. `Boss.js` has 22 `tweens.add` sites per audit, zero `killTweensOf`.

## Fix Approach

**Files:**
- `src/systems/WaveManager.js` — replace `enemy.destroy()` with `killAndHide` + body disable in both margin-cleanup path and `_bomberDetonate`.
- `src/entities/Boss.js` — in destroy override, cancel sprite tweens before calling `origDestroy`.

**Strategy:**
1. In `WaveManager.js`:
   - Replace `enemy.destroy();` at `:1425` with `this.scene.enemies.killAndHide(enemy); if (enemy.body) enemy.body.enable = false;`
   - Replace `enemy.destroy();` at `:1439` (`_bomberDetonate`) with the same pattern.
   - Both sites still call `onEnemyRemoved()` in the bomber path; the margin path doesn't, but `killAndHide` doesn't decrement active counts — add a conservative `onEnemyRemoved()` call if one isn't already upstream. Verify.
2. In `Boss.js`:
   - At the top of the destroy override function body (before the `if (!bossRef._isDead)` log), add:
     ```js
     try {
       bossRef.scene?.tweens?.killTweensOf(this);
       bossRef._strafeTween?.stop?.();
       bossRef._weaveTween?.stop?.();
     } catch (_e) { /* tween system may be torn down already */ }
     ```
   - This cancels any in-flight tween targeting the sprite before the sprite is actually destroyed, preventing `onUpdate` against a dead target.

**Tests:** Build verification only. Race-condition crashes are not reproducible reliably in a static test.

## Progress

- [x] Task 1: Fix enemy pool return in WaveManager (F2)
- [x] Task 2: Cancel boss sprite tweens on destroy (F3)
- [x] Task 3: Verify

**Tasks:** 3 | **Done:** 3

## Verification Evidence

- Build clean: 23.99s, no errors.
- F2: Both `enemy.destroy()` sites in WaveManager (margin cleanup and `_bomberDetonate`) replaced with `killAndHide` + body disable + `onEnemyRemoved()`.
- F3: Boss.js destroy override now cancels sprite tweens and stops `_strafeTween` / `_weaveTween` before calling `origDestroy`.
