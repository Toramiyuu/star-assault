---
phase: 16-hud-audit-landscape-layout
plan: 03
subsystem: input
tags: [virtual-joystick, rexrainbow, touch-input, mobile, landscape, phaser3]

# Dependency graph
requires:
  - phase: 16-01
    provides: "HUD scroll-factor audit ensuring setScrollFactor(0) on all HUD elements"
  - phase: 14
    provides: "rexVirtualJoystick plugin registered globally in main.js"
provides:
  - "VirtualJoystick for mobile landscape touch input (left-third, analog movement)"
  - "Mobile/desktop input path separation in handleInput()"
  - "Smoke test for joystick instantiation, position, and scroll factor"
affects: [phase-17, phase-18, gameplay-tuning]

# Tech tracking
tech-stack:
  added: []
  patterns: ["Mobile-first input branching: scene.isMobile + scene.joystick guards", "Analog force normalization for proportional movement speed"]

key-files:
  created:
    - "tests/smoke/virtual-joystick-active.test.js"
  modified:
    - "src/scenes/GameScene.js"
    - "src/scenes/GameScenePlayer.js"

key-decisions:
  - "Joystick at 15% width, 70% height — Survivor.io-style left-third thumb zone"
  - "Disable tap-to-move entirely on mobile when joystick active — prevents conflicting inputs"
  - "Analog proportional force (not 8-dir snapping) — smooth movement via forceX/forceY normalization"

patterns-established:
  - "Mobile input detection: scene.isMobile = device.input.touch"
  - "Joystick force normalization: Math.min(force / radius, 1) for 0-1 speed scaling"

requirements-completed: [LAND-04, LAND-05]

# Metrics
duration: 4min
completed: 2026-03-28
---

# Phase 16 Plan 03: Virtual Joystick for Mobile Landscape Summary

**rexrainbow VirtualJoystick with analog proportional movement in the left-third touch zone, replacing tap-to-move on mobile devices**

## Performance

- **Duration:** 4 min
- **Started:** 2026-03-28T05:23:50Z
- **Completed:** 2026-03-28T05:28:04Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments
- VirtualJoystick instantiated on touch devices at 15% screen width (left third), 70% height
- Analog proportional movement via forceX/forceY normalization — smooth, not 8-dir snapped
- Tap-to-move disabled on mobile when joystick active — no conflicting input paths
- Desktop keyboard + mouse input completely unchanged
- Joystick base and thumb pinned to viewport via setScrollFactor(0)
- Smoke test verifying joystick existence, scroll factor, and left-third positioning

## Task Commits

Each task was committed atomically:

1. **Task 1: Create VirtualJoystick smoke test** - `cc1cd6d` (test)
2. **Task 2: Implement VirtualJoystick and adapt touch input** - `666a40e` (feat)

## Files Created/Modified
- `tests/smoke/virtual-joystick-active.test.js` - Puppeteer smoke test with touch emulation verifying joystick instantiation, scroll factor, and positioning
- `src/scenes/GameScene.js` - _createVirtualJoystick() method, mobile detection, tap-to-move guarding, shutdown cleanup
- `src/scenes/GameScenePlayer.js` - Joystick-driven analog movement branch in handleInput(), facingAngle and bank tilt integration

## Decisions Made
- Joystick positioned at (GAME.WIDTH * 0.15, GAME.HEIGHT * 0.7) — well within left third, comfortable thumb reach in landscape
- Tap-to-move completely disabled on mobile (not just deprioritized) — prevents thumb-covers-content problem that motivated this plan
- Analog force normalization uses `Math.min(force / radius, 1)` — gives smooth speed ramp from deadzone to max
- forceMin set to 16 — dead zone prevents micro-drift from resting thumbs
- Joystick `fixed: false` — appears where user first touches within radius (more natural feel)

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Mobile input system complete — joystick handles all movement, desktop unchanged
- HUD elements remain pinned (verified by hud-no-drift test)
- Ready for weapon aim refinement (right-side touch zone) if needed in future phases
- All three smoke tests pass: virtual-joystick-active, hud-no-drift, game-loads

## Self-Check: PASSED

- [x] tests/smoke/virtual-joystick-active.test.js exists
- [x] src/scenes/GameScene.js exists
- [x] src/scenes/GameScenePlayer.js exists
- [x] 16-03-SUMMARY.md exists
- [x] Commit cc1cd6d found
- [x] Commit 666a40e found

---
*Phase: 16-hud-audit-landscape-layout*
*Completed: 2026-03-28*
