---
phase: 07-wave-pacing-scoring-rebalance
plan: "02"
subsystem: gameplay
tags: [player-weapons, xp, upgrades, balance, spread-shot, damage-cap]

# Dependency graph
requires:
  - phase: 07-00
    provides: Phase 7 smoke test scaffold (wave-config, scoring, game-loads tests)
  - phase: 07-01
    provides: WaveManager 8-state machine, 12-wave arc, 75s wave durations
provides:
  - Always-on 3-shot fan spread main gun (no single-shot fallback)
  - PLAYER.DAMAGE_CAP = 60 and PLAYER.DMG_MULT_CAP = 2.0 in constants.js
  - XP thresholds: 120 (lvl 0-4) / 180 (lvl 5-9) / 250+30*(lvl-10) (lvl 10+)
  - playerSpread default = 0; Gn01 upgrades add shots beyond 3-shot base
  - Gn01 description updated to reflect 3-shot base semantics
affects:
  - 07-03 (wave spawning — player now fires 3 shots, density tuning context changes)
  - 07-07 (full upgrade redesign — damage cap foundation established here)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - Always-on fan spread pattern: totalShots = 3 + playerSpread; spreadFraction maps to arc
    - Damage cap enforcement in _apply() after all flat+percent modifiers
    - shotsFired increments once per salvo (not per bullet) for accuracy tracking

key-files:
  created: []
  modified:
    - src/scenes/GameScenePlayer.js
    - src/config/constants.js
    - src/systems/PlayerStats.js
    - src/systems/XPManager.js
    - src/config/upgrades.js

key-decisions:
  - "3-shot spread: spreadFraction = i/(totalShots-1) - 0.5 maps evenly across arc; ox=±40px, vx=±100px/s"
  - "playerSpread default changed from 1 to 0 — 3 base shots are hardcoded in firePlayerBullet(), not from playerSpread"
  - "BULLET_SCALE = 0.08 (actual file value, not 0.15 from plan template)"
  - "Damage cap applied in PlayerStats._apply() after all modifiers — single enforcement point"
  - "spread_shot powerup branch removed from firePlayerBullet(); powerup entry left in place to avoid breaking PowerUpManager"
  - "XP thresholds stepped (not linear): 120/180/250+ calibrated for 75s waves at 20-30 enemy density"

patterns-established:
  - "Fan spread pattern: totalShots > 1 ? (i / (totalShots - 1) - 0.5) : 0 for even arc distribution"
  - "Import PLAYER from constants.js in PlayerStats.js for cap values"

requirements-completed: [WEAPON-01, UPGR-01, DIFF-02]

# Metrics
duration: 3min
completed: 2026-03-01
---

# Phase 7 Plan 02: 3-Shot Spread + XP Rebalance + Damage Cap Summary

**Always-on 3-shot fan spread main gun replacing conditional single-shot, XP thresholds calibrated for 75s/20-30-enemy waves, and PLAYER.DAMAGE_CAP=60 enforced in PlayerStats to prevent power-ceiling exploits**

## Performance

- **Duration:** 3 min
- **Started:** 2026-03-01T00:18:58Z
- **Completed:** 2026-03-01T00:21:38Z
- **Tasks:** 2
- **Files modified:** 5

## Accomplishments
- `firePlayerBullet()` now fires 3 bullets in a fan spread from wave 1 (no single-shot fallback); `shotsFired` increments once per salvo
- `PLAYER.DAMAGE_CAP = 60` and `PLAYER.DMG_MULT_CAP = 2.0` added to constants.js; `PlayerStats._apply()` enforces the damage cap after all modifiers
- XP thresholds rebalanced: 120 per level (1-5), 180 per level (6-10), 250+30*(level-10) after that — calibrated for 75s waves at 20-30 enemy density
- `playerSpread` default changed from 1 to 0; Gn01 upgrade labels and description updated to reflect adding shots on top of 3-shot base

## Task Commits

Each task was committed atomically:

1. **Task 1: Convert main gun to always-on 3-shot spread** - `de2fd47` (feat)
2. **Task 2: Rebalance XP thresholds and update Gn01 description** - `55cbb6b` (feat)

## Files Created/Modified
- `src/scenes/GameScenePlayer.js` - firePlayerBullet() rewritten: always-on 3-shot fan spread, spread_shot branch removed
- `src/config/constants.js` - PLAYER.DAMAGE_CAP=60 and PLAYER.DMG_MULT_CAP=2.0 added
- `src/systems/PlayerStats.js` - import PLAYER from constants; playerSpread default 1->0; damage cap enforced in _apply()
- `src/systems/XPManager.js` - getThreshold() replaced with tiered 120/180/250+ formula
- `src/config/upgrades.js` - Gn01 labels updated to "4-shot/5-shot/6-shot salvo"; description and deprecation note updated

## Decisions Made
- BULLET_SCALE uses the actual file value (0.08), not the plan template value (0.15)
- `spreadFraction = i / (totalShots - 1) - 0.5` gives even arc distribution without special-casing totalShots=1
- Damage cap enforced in `PlayerStats._apply()` (single enforcement point) rather than in `getDamage()` (which doesn't exist — stats are stored directly on scene)
- The `spread_shot` powerup entry in PowerUpManager is left in place but the branch in `firePlayerBullet()` is removed — avoids breaking any PowerUpManager references

## Deviations from Plan

None — plan executed exactly as written. The only adaptation was using actual file values (BULLET_SCALE=0.08) rather than the plan template's placeholder comment value.

## Issues Encountered
None.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- 3-shot base gun is ready; plan 07-03 can tune spawn rates and enemy density with this as the survivability baseline
- Damage cap foundation is in place for plan 07-07 (full upgrade redesign)
- Gn01 values [1,2,3] are cumulative totals (playerSpread) — correct per MEMORY.md cumulative-value pattern

---
*Phase: 07-wave-pacing-scoring-rebalance*
*Completed: 2026-03-01*
