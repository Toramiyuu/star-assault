---
phase: 33-ship-debris-crafting
plan: 02
subsystem: gameplay
tags: [drones, crafting, orbital-mechanics, weapon-firing, phaser, particles, companions]

requires:
  - phase: 33-ship-debris-crafting-01
    provides: "DebrisManager with spawn/collect/inventory and droneThresholdReached event"
  - phase: 32-gravitational-slingshot
    provides: "CameraFXManager flash/hitStop patterns, MinimapManager world-marker pattern"
provides:
  - "DroneManager with complete drone lifecycle: assembly -> orbit -> fire -> expire"
  - "Drone assembly animation (camera flash + hitstop + particle burst + scale tween + text)"
  - "Autonomous drone weapon firing at nearest enemy with per-type damage scaling"
  - "J key dev tool for force-assembling drones"
  - "Minimap drone position indicators"
affects: [warp-rift-drones, boss-drone-interaction, performance-monitoring]

tech-stack:
  added: []
  patterns: [procedural-texture-generation, event-driven-assembly, orbital-lerp-mechanics, bullet-array-pooling]

key-files:
  created:
    - src/systems/DroneManager.js
  modified:
    - src/systems/DebrisManager.js
    - src/scenes/GameScene.js
    - src/scenes/GameSceneDevTools.js
    - src/systems/MinimapManager.js

key-decisions:
  - "Bullet system uses manual array with velocity instead of physics (lighter weight, capped at 9 total)"
  - "Per-drone bullet cap (3) prevents particle explosion with 3 drones firing simultaneously"
  - "Lerp factor 0.08 for smooth orbital following (prevents jitter from instant snapping)"
  - "killEnemy() delegation for drone kills ensures debris/XP/score pipeline stays intact"
  - "ENEMY_TYPE_TINTS exported from DebrisManager for shared color mapping across both managers"

patterns-established:
  - "DroneManager.assembleDrone(type) API for event-driven drone construction"
  - "Bullet array pooling with per-source cap for lightweight projectile management"
  - "_redistributeOrbits() recalculates even spacing whenever drones added/removed"

requirements-completed: [DEBRIS-03, DEBRIS-04, PERF-01, PERF-02, PERF-03]

duration: 5min
completed: 2026-03-29
---

# Phase 33 Plan 02: Drone Manager System Summary

**DroneManager with debris-triggered assembly animation, 150px orbital mechanics with smooth lerp, autonomous nearest-enemy targeting every 1-2s, 60s lifespan with alpha countdown, max 3 drones, and minimap integration**

## Performance

- **Duration:** 5 min
- **Started:** 2026-03-29T03:20:24Z
- **Completed:** 2026-03-29T03:25:30Z
- **Tasks:** 3
- **Files modified:** 5

## Accomplishments
- Complete drone companion system: assembly from debris collection, orbital flight, autonomous weapon firing, timed expiry
- Construction animation sequence: blue camera flash, 40ms hitstop, 10-particle burst, bounce scale tween, "DRONE ASSEMBLED!" floating text
- Bullet system with per-type damage scaling (15-25), distance-based hit detection, and killEnemy() delegation
- Dev tools (J key) for rapid drone testing without collecting 15 debris fragments
- Minimap shows active drone positions with matching type colors

## Task Commits

Each task was committed atomically:

1. **Task 1: DroneManager with assembly animation, orbital mechanics, and weapon firing** - `495669f` (feat)
2. **Task 2: GameScene wiring + dev tools + drone-debris event connection** - `9cc0316` (feat)
3. **Task 3: Full integration verification + FPS check + DebugLogger audit** - verification-only, no code changes needed

## Files Created/Modified
- `src/systems/DroneManager.js` - Central drone lifecycle manager (573 lines): assembly, orbit, firing, expiry, cleanup
- `src/systems/DebrisManager.js` - Exported ENEMY_TYPE_TINTS for shared color mapping
- `src/scenes/GameScene.js` - DroneManager import, instantiation, update, shutdown
- `src/scenes/GameSceneDevTools.js` - J key drone assembly, Shift+D extended with drone info
- `src/systems/MinimapManager.js` - _drawDrones() for type-colored minimap indicators

## Decisions Made
- Used manual bullet array with velocity vectors instead of Phaser physics (lightweight, explicit cap at 9 total bullets)
- Lerp factor 0.08 for orbital position smoothing (lower than plan's 0.1 to reduce jitter during fast player movement)
- Delegated enemy kills to existing killEnemy() pipeline so drone kills properly trigger debris spawn, XP drops, score, and combo tracking
- Exported ENEMY_TYPE_TINTS from DebrisManager rather than duplicating the color map
- Per-drone bullet cap (3 per drone, 9 total max) prevents particle explosion during sustained firing

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed broken require() call in ES module**
- **Found during:** Task 1 (DroneManager creation)
- **Issue:** Initial implementation used CommonJS `require()` for killEnemy import, which fails in ES modules
- **Fix:** Changed to static ES import at module top level: `import { killEnemy } from '../utils/CombatUtils.js'`
- **Files modified:** src/systems/DroneManager.js
- **Verification:** Module loads successfully via `node -e "import('./src/systems/DroneManager.js')"`
- **Committed in:** 495669f (Task 1 commit)

---

**Total deviations:** 1 auto-fixed (1 bug)
**Impact on plan:** Essential fix for module system compatibility. No scope creep.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Complete Ship Debris Crafting system (Phase 33) is done
- Debris spawns from enemy kills (30%) and asteroid storms
- Drones assemble at 15 same-type threshold and fight autonomously
- System interactions ready: drone kills trigger debris spawns (via killEnemy pipeline), creating a self-reinforcing gameplay loop
- Dev tools D/Shift+D/J provide rapid testing capability for future integration work

## Self-Check: PASSED

All 5 files verified present. Both task commits verified (495669f, 9cc0316).

---
*Phase: 33-ship-debris-crafting*
*Completed: 2026-03-29*
