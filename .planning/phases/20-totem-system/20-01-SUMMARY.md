---
phase: 20-totem-system
plan: 01
subsystem: gameplay
tags: [phaser3, graphics-api, state-machine, procedural, seeded-random]

requires:
  - phase: 15-world-architecture
    provides: WORLD constants (19200x10800) for totem placement bounds
  - phase: 14-phaser3-migration
    provides: Phaser 3 Graphics API, scene.time.delayedCall()
provides:
  - TotemManager class with placement, proximity, state machine, and procedural visuals
  - TotemState enum (READY, ACTIVATING, GRANTING, DORMANT)
  - TOTEM config constants (count, activation, visuals, colors)
affects: [20-totem-system plans 02 and 03, GameScene wiring]

tech-stack:
  added: []
  patterns: [manager-pattern-with-state-machine, rejection-sampling-placement, procedural-graphics-batch-draw]

key-files:
  created:
    - src/systems/TotemManager.js
  modified:
    - src/config/constants.js

key-decisions:
  - "Single Graphics object batch-draws all totems (no per-totem GameObjects) for GPU efficiency"
  - "Two separate Graphics layers: gfx at depth 5 (totem bodies) and progressGfx at depth 15 (progress bars above enemies)"
  - "Placeholder hooks (_onActivationStart, _onActivationEnd, _grantReward) for Plan 02 spawn surge wiring"

patterns-established:
  - "TotemState enum + per-totem state field for lifecycle management"
  - "Rejection sampling placement with configurable MIN_SPACING and MARGIN"

requirements-completed: [TOTEM-01, TOTEM-02, TOTEM-06, TOTEM-07]

duration: 3min
completed: 2026-03-28
---

# Phase 20 Plan 01: TotemManager Core Summary

**TotemManager with seeded-random placement (8-12 totems), proximity-based state machine (READY/ACTIVATING/GRANTING/DORMANT), and procedural Graphics API visuals (pulsing glow + progress bar)**

## Performance

- **Duration:** 3 min
- **Started:** 2026-03-28T07:14:54Z
- **Completed:** 2026-03-28T07:17:24Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- TOTEM constants exported from constants.js with all required fields (count range, activation params, visual dimensions, colors)
- TotemManager class (269 lines) with seeded random totem placement using rejection sampling
- Per-frame proximity detection with single-activation exclusivity and activation cancellation on leaving range
- State machine transitions (READY->ACTIVATING->GRANTING->DORMANT) with WaveState guard
- Procedural Graphics API rendering: pulsing concentric circles (READY/ACTIVATING), progress bar, dormant grey, granting flash

## Task Commits

Each task was committed atomically:

1. **Task 1: Add TOTEM constants to constants.js** - `6650c93` (feat)
2. **Task 2: Create TotemManager class with placement, proximity, state machine, and visuals** - `c4a196b` (feat)

## Files Created/Modified
- `src/config/constants.js` - Added TOTEM config object with 19 fields (counts, activation, visuals, colors)
- `src/systems/TotemManager.js` - New 269-line TotemManager class with TotemState enum

## Decisions Made
- Single Graphics object batch-draws all totems rather than creating per-totem GameObjects (matches XPManager's orb rendering pattern for GPU efficiency)
- Two separate Graphics layers at different depths: totem bodies at depth 5 (above background, below player) and progress bars at depth 15 (above enemies, below HUD)
- Placeholder hooks for Plan 02 wiring: _onActivationStart, _onActivationEnd, _grantReward are empty methods ready to be filled

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- TotemManager ready for GameScene wiring in Plan 02
- Placeholder hooks (_onActivationStart, _onActivationEnd) ready for spawn surge integration
- _grantReward placeholder ready for reward system in Plan 03
- All imports verified clean (WORLD, TOTEM from constants.js; WaveState from WaveManager.js)

## Self-Check: PASSED

- All 2 files exist (constants.js, TotemManager.js)
- Both commits verified (6650c93, c4a196b)
- SUMMARY.md created and complete

---
*Phase: 20-totem-system*
*Completed: 2026-03-28*
