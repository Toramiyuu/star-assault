---
phase: 18-world-space-enemy-spawning
plan: 02
subsystem: weapons
tags: [phaser3, camera, worldView, bullets, xp, drops, ricochet, vortex]

requires:
  - phase: 15-camera-follow-world-bounds
    provides: "Camera follow system with world bounds, WORLD constant"
provides:
  - "Camera-relative bullet cleanup for all weapon types"
  - "Camera-relative XP orb and ground drop cleanup"
  - "Camera-relative W18 RicochetRound wall bounce"
  - "Player-following EventHorizon vortex"
affects: [weapons, combat, xp-system, drops]

tech-stack:
  added: []
  patterns: ["camera.worldView + padding for all out-of-bounds cleanup"]

key-files:
  created: []
  modified:
    - src/systems/WeaponManager.js
    - src/scenes/GameScene.js
    - src/scenes/GameScenePlayer.js
    - src/entities/EnemyBehaviors.js
    - src/weapons/SeekerDrone.js
    - src/systems/XPManager.js
    - src/systems/GroundDropManager.js
    - src/weapons/W18_RicochetRound.js
    - src/weapons/EventHorizon.js

key-decisions:
  - "200px padding for bullet/drop cleanup — generous enough to prevent pop-in"
  - "300px padding for XP orb cleanup — orbs drift slowly, need extra margin"
  - "Removed GroundDropManager SPAWN_X/Y_MIN/MAX clamping — invalid in open world, all drops spawn at explicit enemy death positions"
  - "EventHorizon vortex follows player (100px above) instead of fixed screen center — vortex is a player-relative weapon"

patterns-established:
  - "camera.worldView + pad pattern: cache camera ref outside closure, read wv inside update() for live viewport tracking"

requirements-completed: [MIG-04, MIG-05]

duration: 6min
completed: 2026-03-28
---

# Phase 18 Plan 02: Bullet/Orb/Drop Camera-Relative Cleanup Summary

**All 9 weapon bullet cleanup, XP orb cleanup, ground drop cleanup, and weapon-specific calculations migrated from GAME bounds to camera.worldView**

## Performance

- **Duration:** 6 min
- **Started:** 2026-03-28T06:13:22Z
- **Completed:** 2026-03-28T06:19:18Z
- **Tasks:** 2
- **Files modified:** 9

## Accomplishments
- All player bullet, enemy bullet, and weapon-specific bullet cleanup uses camera.worldView + 200px padding
- XP orbs persist at enemy death positions with camera-relative cleanup (300px padding)
- Ground drops spawn at exact enemy death position (removed invalid GAME-relative clamping)
- W18 RicochetRound bounces off visible camera viewport edges
- EventHorizon vortex follows player position instead of fixed GAME.WIDTH/2

## Task Commits

Each task was committed atomically:

1. **Task 1: Migrate bullet cleanup bounds in WeaponManager, GameScene, GameScenePlayer, EnemyBehaviors, SeekerDrone** - `2a742a0` (feat)
2. **Task 2: Migrate XP orbs, ground drops, W18 RicochetRound, EventHorizon to camera.worldView** - `82f6fa8` (feat)

## Files Created/Modified
- `src/systems/WeaponManager.js` - spawnBullet() uses camera.worldView + 200px for bullet cleanup
- `src/scenes/GameScene.js` - fireEnemyBullet() uses camera.worldView + 200px for enemy bullet cleanup
- `src/scenes/GameScenePlayer.js` - firePlayerBullet() main bullets + missiles use camera.worldView + 200px
- `src/entities/EnemyBehaviors.js` - fireDiveSpread/fireAimedBullet use camera.worldView + 200px
- `src/weapons/SeekerDrone.js` - Homing missile cleanup uses camera.worldView + 200px
- `src/systems/XPManager.js` - Orb cleanup uses camera.worldView + 300px
- `src/systems/GroundDropManager.js` - Drop cleanup uses camera.worldView + 200px; removed SPAWN_X/Y clamping
- `src/weapons/W18_RicochetRound.js` - Wall bounce uses camera.worldView edges
- `src/weapons/EventHorizon.js` - Vortex follows player (100px above)

## Decisions Made
- Used 200px padding for bullets/drops (enough margin to prevent visible pop-in at screen edges)
- Used 300px padding for XP orbs (they drift slowly and need extra margin)
- Removed GroundDropManager spawn clamping constants entirely — all drops spawn at explicit x,y from enemy death positions, so GAME-relative clamping was incorrect in open world
- EventHorizon vortex follows player position rather than camera center — the weapon pulls enemies toward the player, so player-relative is the correct reference

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed fireDiveSpread bullet cleanup in EnemyBehaviors.js**
- **Found during:** Task 1
- **Issue:** Plan only mentioned fireAimedBullet and fireFormationBurst, but fireDiveSpread also had GAME-bounds bullet cleanup
- **Fix:** Applied same camera.worldView + 200px pattern to fireDiveSpread
- **Files modified:** src/entities/EnemyBehaviors.js
- **Verification:** Build succeeds
- **Committed in:** 2a742a0 (Task 1 commit)

---

**Total deviations:** 1 auto-fixed (1 bug)
**Impact on plan:** Additional fix necessary for correctness — diver bullets would have been instantly recycled without it.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- All bullet/orb/drop cleanup now uses camera-relative bounds
- Weapons fire correctly at any world position
- Ready for further Phase 18 plans (enemy spawning migration)

---
*Phase: 18-world-space-enemy-spawning*
*Completed: 2026-03-28*
