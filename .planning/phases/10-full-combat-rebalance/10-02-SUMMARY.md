---
phase: 10-full-combat-rebalance
plan: "02"
status: complete
commit: 44c1f5b
---

# Plan 10-02 Summary — Damage Cap Removal + HP Multiplier Rebalance

## What was done

### Task 1: Remove DAMAGE_CAP and DMG_MULT_CAP
- `src/config/constants.js`: Removed `DAMAGE_CAP: 60` and `DMG_MULT_CAP: 2.0` from PLAYER object
- `src/systems/PlayerStats.js`: Removed `Math.min(val, PLAYER.DAMAGE_CAP)` enforcement in `_apply()`
- `src/systems/UpgradeManager.js`:
  - Removed `console.warn([UpgradeManager] DAMAGE_CAP hit...)` warning block
  - Removed `Math.min(rawMult, multCap)` clamp in `_applySpecialPassive()` for singularity
  - Singularity Engine multiplier now applied directly: `this.dmgMultiplier = levelData.dmgMultiplier`
- Fire rate, speed, shield, and other stat caps remain untouched

### Task 2: Recalibrate HP multiplier curve
- `src/config/waves.js` hpMultiplier changes:
  - Wave 5: `1.4 → 1.5` (slight increase)
  - Wave 6: `1.6 → 2.0` (formation leaders meaningfully tanky)
  - Wave 7: `1.8 → 2.5` (bombers genuinely threatening)
  - Wave 9: `2.0 → 3.0` (steep post-boss_02 escalation)
  - Wave 10: `2.1 → 3.5` (late game requires built upgrades)
  - Wave 11: `2.2 → 4.0` (peak wave)
- minAlive updated: wave 9=30, wave 10=40, wave 11=50

**Resulting HP values at wave 11 (base × 4.0):**
- Grunt: 20 × 4.0 = 80 HP (8 base-damage shots to kill)
- Zigzagger: 30 × 4.0 = 120 HP
- Diver: 40 × 4.0 = 160 HP
- Formation Leader: 80 × 4.0 = 320 HP
- Bomber: 100 × 4.0 = 400 HP

## Verification results

```
wave-config.test.js: 43 total — 42 passed, 1 warned, 0 failed → exit 0
(1 WARN = Demolitions card, fixed in Plan 10-03)
```

P10-B (wave-11 grunt HP >= 60): PASS — grunt HP = 80
P10-C (wave-9 hpMultiplier >= 3.0): PASS — hpMultiplier = 3
