---
plan: "10-06"
phase: "10-full-combat-rebalance"
status: complete
completed: 2026-03-02
---

# Plan 10-06 Summary: CC Visual Feedback + Damage Number Scaling

## What Was Built

### Task 1: Blue CC Tint on Slowed Enemies (SlowField + flashEnemy)
- `src/passives/SlowField.js`: Enemies entering the slow radius get `ccTint = 0x4499ff` stored as a data key and `setTintFill(0x4499ff)` applied. When they leave the radius, the data key and tint are cleared. The flash guard `_flashTimer` is checked to avoid stomping an active hit flash.
- `src/passives/SlowField.js` `onDestroy()`: clears all `ccTint` data and tints from all active enemies + boss sprites.
- `src/utils/CombatUtils.js` `flashEnemy()`: after flash, checks `enemy.getData('ccTint')` — if present, restores CC tint via `setTintFill(ccTint)` instead of calling bare `clearTint()`. This keeps CC visuals persistent through hit flashes.

### Task 2: Orange Wind-Streak Visual for RepelBurst Hits
- `src/passives/RepelBurst.js`: Added `this._streaks = []` to constructor.
- `_firePulse()`: records pre-push and post-push positions for each hit enemy, creates a brief 120ms orange tint flash (0xff8844) on enemies, restores ccTint or elite tint afterward.
- `drawEffects()`: renders 150ms directional orange line streaks (alpha fades to 0) showing push direction.
- `update()`: expires streaks (150ms) alongside existing ring expiry (600ms).

### Task 3: Rapid-Fire Damage Number Scaling
- `src/ui/FloatingTextManager.js`: `spawn()` now accepts optional `rapidHits` (default 0). For non-crit/non-elite types, scale grows by +0.1 per hit (max 8 hits = 1.8x scale) and color lerps from white toward deep red-orange using hex string interpolation.
- `src/scenes/GameSceneCollisions.js`: tracks `rapidHits` per-enemy with 500ms decay window (resets if gap > 500ms between hits). Passes `newRapidHits` to `spawn()` on crit hits.

## Key Files
- `src/passives/SlowField.js` — blue CC tint logic + onDestroy cleanup
- `src/utils/CombatUtils.js` — flashEnemy() ccTint-aware restore
- `src/passives/RepelBurst.js` — orange tint flash + wind-streak drawing
- `src/ui/FloatingTextManager.js` — rapidHits param + size/color scaling
- `src/scenes/GameSceneCollisions.js` — rapidHits tracking per-enemy

## Self-Check: PASSED
- game-loads.test.js: PASS (3 separate task commits, all clean)
- 3 atomic commits: feat(10-06/t1), feat(10-06/t2), feat(10-06/t3)
