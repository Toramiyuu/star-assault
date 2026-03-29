---
phase: 33-ship-debris-crafting
plan: 01
subsystem: gameplay
tags: [debris, crafting, phaser, particles, inventory, magnet-collect]

requires:
  - phase: 31-environmental-hazards
    provides: "AsteroidStorm with debris stub (scene.asteroidDebris)"
  - phase: 32-gravitational-slingshot
    provides: "GravityWellManager pattern for world-space systems"
provides:
  - "DebrisManager with complete spawn/persist/collect/inventory/cap lifecycle"
  - "DEBRIS constants block in constants.js"
  - "CombatUtils.killEnemy debris integration"
  - "AsteroidStorm debris routing through DebrisManager"
  - "D/Shift+D dev tools for debris testing"
affects: [33-ship-debris-crafting, drone-system, warp-rift-debris]

tech-stack:
  added: []
  patterns: [procedural-texture-generation, magnet-radius-collection, oldest-first-cap-enforcement]

key-files:
  created:
    - src/systems/DebrisManager.js
  modified:
    - src/config/constants.js
    - src/utils/CombatUtils.js
    - src/systems/hazards/AsteroidStorm.js
    - src/scenes/GameScene.js
    - src/scenes/GameSceneDevTools.js

key-decisions:
  - "Graphics API procedural textures for debris (no sprite assets needed)"
  - "Magnet collection uses squared distance for performance"
  - "Oldest-first despawn when world cap exceeded (FIFO)"
  - "AsteroidStorm debris fully routed through DebrisManager, old stub removed"

patterns-established:
  - "DebrisManager.trySpawnDebris(x, y, type) API for all debris sources"
  - "forceSpawnDebris() bypass for dev tools testing"
  - "Event-driven drone threshold: scene.events.emit('droneThresholdReached')"

requirements-completed: [DEBRIS-01, DEBRIS-02, DEBRIS-05, PERF-01, PERF-03]

duration: 5min
completed: 2026-03-29
---

# Phase 33 Plan 01: Debris Manager Foundation Summary

**DebrisManager with 30% spawn on enemy kills, 60s persist, 100px magnet collection, per-type inventory, 200 world cap, and asteroid storm integration**

## Performance

- **Duration:** 5 min
- **Started:** 2026-03-29T03:11:53Z
- **Completed:** 2026-03-29T03:17:00Z
- **Tasks:** 3
- **Files modified:** 6

## Accomplishments
- Complete debris lifecycle system: spawn -> persist with fade -> magnet collect -> inventory -> drone threshold event
- 30% chance debris spawn wired into CombatUtils.killEnemy() for all enemy deaths
- Asteroid storm debris fully migrated from raw stub array to DebrisManager
- Dev tools (D/Shift+D) for spawn testing and inventory inspection

## Task Commits

Each task was committed atomically:

1. **Task 1: DEBRIS constants + DebrisManager foundation** - `a076eb7` (feat)
2. **Task 2: Wire debris into killEnemy and asteroid storm** - `9085c06` (feat)
3. **Task 3: GameScene lifecycle wiring + dev tools** - `8f06e4f` (feat)

## Files Created/Modified
- `src/systems/DebrisManager.js` - Central debris lifecycle manager (spawn, persist, collect, inventory, cap)
- `src/config/constants.js` - DEBRIS constants block (spawn chance, magnet, persist, cap, drone thresholds)
- `src/utils/CombatUtils.js` - killEnemy() debris spawn integration
- `src/systems/hazards/AsteroidStorm.js` - Asteroid debris routed through DebrisManager
- `src/scenes/GameScene.js` - DebrisManager instantiation, update, shutdown
- `src/scenes/GameSceneDevTools.js` - D key spawn test, Shift+D inventory dump

## Decisions Made
- Used Graphics API procedural textures (irregular polygon shard + glow circle) instead of sprite assets
- Magnet collection uses squared distance comparison for performance (avoids sqrt each frame)
- Oldest-first FIFO despawn when world cap exceeded (simplest, fairest)
- AsteroidStorm._spawnDebris now delegates entirely to DebrisManager, old stub code removed
- Collection tween (150ms fly-to-player) provides satisfying visual feedback

## Deviations from Plan
None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- DebrisManager ready for Plan 02 (drone assembly system)
- droneThresholdReached event fires when 15 same-type fragments collected
- Inventory tracking and forceSpawnDebris API available for testing drone builds
- Dev tools D/Shift+D provide rapid debris testing without waiting for enemy kills

## Self-Check: PASSED

All 6 files verified present. All 3 task commits verified (a076eb7, 9085c06, 8f06e4f).

---
*Phase: 33-ship-debris-crafting*
*Completed: 2026-03-29*
