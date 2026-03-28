---
phase: 15-camera-follow-world-bounds
plan: 01
subsystem: gameworld
tags: [phaser, camera, physics, world-bounds, open-world]

requires:
  - phase: 14-phaser-3-migration-landscape-foundation
    provides: "Phaser 3 game with 1920x1080 landscape viewport"
provides:
  - "WORLD constant (WIDTH=19200, HEIGHT=10800, CENTER_X=9600, CENTER_Y=5400)"
  - "Physics world bounds set to 19200x10800"
  - "Camera bounds matching world bounds"
  - "Camera follow with lerp 0.08 smooth tracking"
  - "Player spawns at world center"
  - "camera.worldView populated for downstream phases"
affects: [16-enemy-spawning, 17-hud-scroll-factor, 18-bullet-cleanup, 19-background-parallax, 20-minimap]

tech-stack:
  added: []
  patterns: ["World-space coordinates via WORLD constant", "camera.startFollow with lerp for smooth tracking", "p.worldX/p.worldY for touch input in camera-follow context"]

key-files:
  created:
    - tests/smoke/world-bounds.test.js
    - tests/smoke/camera-follow.test.js
  modified:
    - src/config/constants.js
    - src/scenes/GameScene.js
    - src/scenes/GameScenePlayer.js

key-decisions:
  - "WORLD constant alongside GAME: GAME remains for viewport/HUD sizing, WORLD for open-world dimensions"
  - "Lerp 0.08 for camera follow: smooth tracking without lag"
  - "Player clamp uses WORLD dimensions to allow full map movement"
  - "Touch input uses worldX/worldY to match world-space player position"
  - "Countdown text positioned at WORLD.CENTER for camera-follow visibility"
  - "Smoke tests force-launch Game scene via page.evaluate to bypass Menu/Prologue/StarterSelect flow"

patterns-established:
  - "WORLD.CENTER_X/CENTER_Y for world-center positioning"
  - "Use p.worldX/p.worldY instead of p.x/p.y when camera follows player"
  - "Smoke tests that need Game scene use page.evaluate to force-launch it"

requirements-completed: [WORLD-01, WORLD-02, WORLD-03, WORLD-04]

duration: 7min
completed: 2026-03-28
---

# Phase 15 Plan 01: World Bounds + Camera Follow Summary

**19200x10800 open world with physics bounds, camera follow (lerp 0.08), and player spawn at world center (9600, 5400)**

## Performance

- **Duration:** 7 min
- **Started:** 2026-03-28T04:35:34Z
- **Completed:** 2026-03-28T04:42:50Z
- **Tasks:** 2
- **Files modified:** 5

## Accomplishments
- WORLD constant exported from constants.js with WIDTH=19200, HEIGHT=10800, CENTER_X=9600, CENTER_Y=5400
- Physics world bounds and camera bounds both set to 19200x10800
- Camera follows player with smooth lerp 0.08 tracking
- Player spawns at world center (9600, 5400) instead of viewport coordinates
- Touch input and player clamp corrected for world-space coordinates
- Two Puppeteer smoke tests verify all 4 WORLD requirements

## Task Commits

Each task was committed atomically:

1. **Task 1: Create smoke tests for world bounds and camera follow** - `5828d82` (test)
2. **Task 2: Add WORLD constants, set physics/camera bounds, spawn player at world center, enable camera follow** - `91c8712` (feat)

## Files Created/Modified
- `src/config/constants.js` - Added WORLD constant with open-world dimensions
- `src/scenes/GameScene.js` - Physics/camera bounds, camera follow, world-space touch input, countdown text at world center
- `src/scenes/GameScenePlayer.js` - Player spawn at WORLD.CENTER, clamp to WORLD dimensions, world-space exhaust position
- `tests/smoke/world-bounds.test.js` - Puppeteer smoke test for WORLD-01 (bounds) and WORLD-02 (player position)
- `tests/smoke/camera-follow.test.js` - Puppeteer smoke test for WORLD-03 (camera follow) and WORLD-04 (camera bounds + worldView)

## Decisions Made
- WORLD constant coexists with GAME: GAME remains for viewport/HUD sizing (1920x1080), WORLD for open-world dimensions (19200x10800)
- Camera lerp 0.08 provides smooth tracking without noticeable lag
- Smoke tests force-launch Game scene via page.evaluate() to bypass the Menu -> Prologue -> StarterSelect flow

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Updated smoke tests to force-launch Game scene**
- **Found during:** Task 2 verification
- **Issue:** Smoke tests waited for Game scene but it never started because game flow requires Menu -> Prologue -> StarterSelect -> Game, which needs user interaction
- **Fix:** Added page.evaluate() to force-start Game scene directly via `game.scene.start('Game', { dev: true })` after Phaser initialises
- **Files modified:** tests/smoke/world-bounds.test.js, tests/smoke/camera-follow.test.js
- **Verification:** Both tests now PASS with correct assertions
- **Committed in:** 91c8712 (part of Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 blocking)
**Impact on plan:** Auto-fix necessary for test reliability. No scope creep.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- World bounds and camera follow are working; downstream phases (16-22) can read camera.worldView
- HUD elements will need setScrollFactor(0) audit (Phase 17 concern)
- Enemy spawning will need world-space coordinates (Phase 16 concern)
- Bullet cleanup bounds need updating from GAME to WORLD (Phase 18 concern)

## Self-Check: PASSED

All files exist, all commits verified.

---
*Phase: 15-camera-follow-world-bounds*
*Completed: 2026-03-28*
