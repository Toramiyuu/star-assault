---
plan: "10-05"
phase: "10-full-combat-rebalance"
status: complete
completed: 2026-03-02
---

# Plan 10-05 Summary: Upgrade Card UI — Pros/Cons + Meta Rewards

## What Was Built

### Task 1: Pros/Cons Rendering in UpgradeCardUI
Added a green/red pros-and-cons section to upgrade cards in `src/ui/UpgradeCardUI.js`. Rendered between the level pips and the description area using `levelData.pros[]` (green `#69F0AE`) and `levelData.cons[]` (red `#FF6E6E`). Capped at 3 pros + 2 cons to prevent layout overflow. Also updated `_onCardSelected()` to dispatch meta reward cards via their `_apply(scene)` function rather than `applyUpgrade(id)`.

### Task 2: Pros/Cons Arrays in upgrades.js
- **B06 Void Shield**: Fixed cumulative values bug — changed values from `{2,3,4}` to `{2,5,9}` so the label "+2/+3/+4 shield" matches the net delta applied per level. Added pros/cons arrays to each level.
- **DEMO-01**: Confirmed pros/cons arrays already present from Plan 10-03.

### Task 3: Post-Max Meta Rewards in UpgradeManager
- Added `META_REWARDS` constant at module scope in `src/systems/UpgradeManager.js` with 3 GOLD-rarity meta cards: `META-SCORE` (+10% score multiplier), `META-SHIELD` (full shield refill + +1 max shield), `META-HP` (+1 HP + +1 max HP).
- `drawCards()` pads drawn cards with meta rewards when `drawn.length < count` after pool exhaustion.
- `this._usedMetaIds = new Set()` tracks claimed meta rewards per run.
- `_onCardSelected()` in UpgradeCardUI dispatches meta cards via `upgrade._apply(scene)`.

## Key Files
- `src/ui/UpgradeCardUI.js` — pros/cons rendering + meta card dispatch
- `src/config/upgrades.js` — B06 cumulative fix + pros/cons on key cards
- `src/systems/UpgradeManager.js` — META_REWARDS + drawCards() padding

## Self-Check: PASSED
- game-loads.test.js: PASS
- wave-config.test.js: 43/43 PASS
- boss-phases.test.js: 11/11 PASS
- B06 cumulative values confirmed fixed (2,5,9 not 2,3,4)
- DEMO-01 pros/cons verified present
