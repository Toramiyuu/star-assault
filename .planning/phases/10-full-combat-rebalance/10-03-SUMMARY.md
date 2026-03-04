---
phase: 10-full-combat-rebalance
plan: "03"
status: complete
commit: 428b5e4
---

# Plan 10-03 Summary — Bomb Redesign + Demolitions Upgrade Tree

## What was done

### Task 1: GroundDropManager redesign
- `src/systems/GroundDropManager.js`:
  - **Bomb rate**: `chance: 0.025 → 0.010` (1.0% — rarer, more special)
  - **Boss drops**: Removed guaranteed bomb from `spawnBossDrops()` — heart + shield only
  - **Drop persistence**: Removed 10s LIFETIME auto-expiry check and urgency flicker logic from `update()`. Drops now display at full alpha until collected
  - **`clearAllDrops()` method**: Destroys all active drops — called by WaveManager on wave clear
  - **Demolitions-aware bomb damage**: `_playBombDrama()` reads `upgradeManager.getDemoLevel()`:
    - Level 0 (default): 180px radius, unlimited enemies
    - Level 1: 250px radius, up to 8 enemies
    - Level 2: 450px radius, up to 20 enemies
    - Level 3: Screen clear (9999px radius, unlimited)
  - Added `scene.audio?.duckAllAudio?.(1000)` hook after bomb detonation (Plan 10-07 audio)
- `src/systems/WaveManager.js`: Added `this.scene.groundDropManager?.clearAllDrops?.()` in `_enterClear()`

### Task 2: Demolitions upgrade tree + UpgradeManager hook
- `src/config/upgrades.js`: Added `DEMO-01` upgrade (rarity: BLUE, type: 'demolitions', maxLevel: 3) with 3 level objects including `pros[]` and `cons[]` fields for the Phase 10-05 card UI
- `src/systems/UpgradeManager.js`:
  - `this.demoLevel = 0` initialized in constructor
  - `getDemoLevel()` method returns `this.demoLevel || 0`
  - `applyUpgrade()` special handling for `type === 'demolitions'`: sets `this.demoLevel` and bypasses `_applyUpgradeValues()` (demoLevel is not a PlayerStat)

## Verification results

```
wave-config.test.js: 43 total — 43 passed, 0 warned, 0 failed → exit 0
```

P10-D (UPGRADES contains Demolitions): PASS — Found: DEMO-01 "Demolitions"
All 43 checks green.
