---
phase: 40-time-dilation
plan: 01
subsystem: gameplay-systems
tags: [time-dilation, totem-subtype, enemy-modifiers, xp-multiplier, dome-visual, bullet-deceleration]

requires:
  - phase: 39-weapon-fusion
    provides: "WeaponFusionManager pattern, GameScene system integration, dev tools pattern"
  - phase: 20-totems
    provides: "TotemManager with activation state machine, reward system, sprite rendering"
provides:
  - "TimeDilationManager: field lifecycle, enemy speed/fire modifiers, attraction, XP multiplier, bullet deceleration"
  - "TotemManager time dilation subtype: purple-tinted totems that activate field instead of granting reward"
  - "WaveManager timeDilationFactor integration in all enemy velocity and fire rate calculations"
  - "TIME_DILATION constants block with all tuning values"
  - "Minimap purple dot color for time dilation totems"
affects: [40-time-dilation]

tech-stack:
  added: []
  patterns:
    - "Per-enemy data key pattern (timeDilationFactor) for modular speed modification"
    - "Scene-level multiplier property (_timeDilationXPMultiplier) for zero-coupling XP integration"
    - "Bullet deceleration via velocity scaling with tint indicator at dome boundary"
    - "Totem subtype via _isTimeDilation flag with seeded random designation"

key-files:
  created:
    - "src/systems/TimeDilationManager.js"
  modified:
    - "src/config/constants.js"
    - "src/systems/TotemManager.js"
    - "src/systems/WaveManager.js"
    - "src/scenes/GameScene.js"
    - "src/scenes/GameSceneDevTools.js"
    - "src/systems/XPManager.js"
    - "src/utils/CombatUtils.js"
    - "src/systems/MinimapManager.js"

key-decisions:
  - "Per-enemy timeDilationFactor data key multiplied into all velocity calculations alongside existing slowFactor"
  - "Bullet deceleration handled in TimeDilationManager._updateEnemyBullets (encapsulated, zero overhead when no field active)"
  - "Totem subtype uses _isTimeDilation flag designated via Fisher-Yates shuffle on seeded random"
  - "Concentric shimmer rings at 0.7x/0.85x/1.0x radius with 10 rotating perimeter dots for energy boundary visual"
  - "T key for dev tools (W/WASD conflict), consistent with other Phase C dev tool patterns"

patterns-established:
  - "Totem subtype pattern: _isTimeDilation flag on totem object, checked in _completeActivation, _drawTotem, _startAmbientParticles"
  - "Enemy bullet dome interaction: velocity scaling with data flag tracking + tint visual indicator"

requirements-completed: [TDIL-01, TDIL-02, TDIL-03, PERF-01, PERF-03]

duration: 10min
completed: 2026-03-29
---

# Phase 40 Plan 01: Time Dilation System Summary

**Time dilation field with 600px dome, 50% enemy speed/fire, 2x XP, 3000px attraction, bullet deceleration, and totem subtype integration**

## Performance

- **Duration:** 10 min
- **Started:** 2026-03-29T08:13:11Z
- **Completed:** 2026-03-29T08:23:20Z
- **Tasks:** 2
- **Files modified:** 9

## Accomplishments
- TimeDilationManager handles full field lifecycle: 600px radius, 20s duration, enemy modifiers, attraction, XP multiplier, 100-enemy cap, diagnostic logging
- TotemManager designates 2 totems as time dilation subtype with purple/blue tint and distinct ambient particles
- WaveManager reads timeDilationFactor in all enemy velocity calculations (zigzagger, diver, bomber, formation_leader, sentinel, crimson, grunt, beacon-targeting) and fire rate
- Enemy bullets visibly decelerate and turn purple when crossing the dome boundary, restore on exit
- Dome visual with concentric shimmer rings, rotating perimeter energy dots, and warning flicker with radius instability
- Field expiry triggers shockwave, camera shake, and 2s player speed boost for escape

## Task Commits

Each task was committed atomically:

1. **Task 1: Constants, TimeDilationManager foundation, and TotemManager subtype integration** - `0669482` (feat)
2. **Task 2: Enemy bullet deceleration at dome boundary and field visual polish** - `a99c2d2` (feat)

## Files Created/Modified
- `src/systems/TimeDilationManager.js` - New: field lifecycle, enemy modifiers, attraction, bullet deceleration, dome rendering
- `src/config/constants.js` - Added TIME_DILATION constants block (radius, duration, speed factors, visual params)
- `src/systems/TotemManager.js` - Totem subtype designation, purple tint, time dilation reward delegation
- `src/systems/WaveManager.js` - timeDilationFactor in all velocity + fire rate calculations
- `src/scenes/GameScene.js` - TimeDilationManager instantiation, update, destroy, XP multiplier property
- `src/scenes/GameSceneDevTools.js` - T key (activate field) and Shift+T (status dump)
- `src/systems/XPManager.js` - _timeDilationXPMultiplier integration in addXP
- `src/utils/CombatUtils.js` - Kill stats tracking for field diagnostic reporting
- `src/systems/MinimapManager.js` - Purple dot color for time dilation totems

## Decisions Made
- Per-enemy timeDilationFactor data key multiplied alongside existing slowFactor (both effects stack)
- Bullet deceleration encapsulated in TimeDilationManager (zero overhead when no field active)
- Totem subtype via Fisher-Yates shuffle on seeded random for deterministic designation
- T key for dev tools (consistent with Phase C pattern, avoids WASD conflict)
- 10 rotating perimeter dots and 3 concentric shimmer rings for layered dome visual

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Time dilation core system fully operational
- Plan 02 can add additional polish, sound effects, or system interactions
- All Phase C (v3.0) innovative gameplay systems now implemented

---
*Phase: 40-time-dilation*
*Completed: 2026-03-29*
