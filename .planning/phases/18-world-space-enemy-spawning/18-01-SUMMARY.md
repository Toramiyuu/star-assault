---
phase: 18-world-space-enemy-spawning
plan: 01
subsystem: gameplay
tags: [phaser3, camera, worldView, spawning, enemy-ai, hud]

requires:
  - phase: 15-open-world-foundation
    provides: "WORLD constants (19200x10800), center-lock camera, world-space coordinate system"
  - phase: 17-parallax-starfield-background
    provides: "setScrollFactor patterns for camera-relative rendering"
provides:
  - "Camera-relative enemy spawn ring via camera.worldView"
  - "World-space enemy AI checks (on-screen firing, out-of-bounds cleanup)"
  - "setScrollFactor(0) on all WaveManager HUD overlay texts"
affects: [18-02, enemy-bullets, boss-spawning]

tech-stack:
  added: []
  patterns: ["camera.worldView for spawn ring calculation", "setScrollFactor(0) for HUD text pinning", "WORLD bounds clamping for world-space entities"]

key-files:
  created: []
  modified: ["src/systems/WaveManager.js"]

key-decisions:
  - "Spawn margin 80px outside camera.worldView edges for off-screen spawning"
  - "Out-of-bounds cleanup uses 600px padding beyond worldView, not fixed GAME bounds"
  - "PERFECT WAVE floating text positioned at player world coords instead of GAME center"
  - "Crimson phase-shift fallback uses WORLD.CENTER_X/Y instead of GAME.WIDTH/HEIGHT center"

patterns-established:
  - "camera.worldView pattern: const wv = scene.cameras.main.worldView for viewport-relative calculations"
  - "HUD text pinning: .setScrollFactor(0) on all announcement/overlay texts that use GAME.WIDTH/HEIGHT positioning"

requirements-completed: [WORLD-05, WORLD-06]

duration: 5min
completed: 2026-03-28
---

# Phase 18 Plan 01: World-Space Enemy Spawning Summary

**Enemy spawn ring migrated from GAME viewport coords to camera.worldView, with HUD overlays pinned via setScrollFactor(0)**

## Performance

- **Duration:** 5 min
- **Started:** 2026-03-28T06:13:21Z
- **Completed:** 2026-03-28T06:18:19Z
- **Tasks:** 2
- **Files modified:** 1

## Accomplishments
- Enemy spawn ring now uses camera.worldView rectangle, spawning enemies around the visible viewport wherever the player is in the 19200x10800 world
- Enemy on-screen firing check and out-of-bounds cleanup migrated to camera.worldView
- Crimson phase-shift teleport clamped to WORLD bounds (not GAME viewport bounds)
- All HUD overlay texts (HORDE INCOMING, BOSS INCOMING, BOSS DEFEATED, wave announcements) pinned to screen with setScrollFactor(0)
- PERFECT WAVE floating text repositioned to player world coordinates

## Task Commits

Each task was committed atomically:

1. **Task 1: Migrate getEdgeSpawnPosition() and enemy AI to camera.worldView** - `33716ac` (feat)
2. **Task 2: Pin HUD overlay text with setScrollFactor(0)** - `30f528e` (feat)

## Files Created/Modified
- `src/systems/WaveManager.js` - World-space enemy spawning, AI checks, and HUD text pinning

## Decisions Made
- Spawn margin set to 80px outside camera.worldView edges (matches research recommendation)
- Out-of-bounds cleanup uses 600px padding beyond worldView (generous padding prevents premature cleanup of fast-moving enemies)
- PERFECT WAVE floating text moved from GAME center to player position since showFloatingText is world-space (not scrollFactor-pinned)
- Crimson phase-shift fallback position uses WORLD.CENTER_X/Y when player is null

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed PERFECT WAVE text using wrong coordinate space**
- **Found during:** Task 2
- **Issue:** showFloatingText() renders in world-space (no setScrollFactor), but PERFECT WAVE was positioned at GAME.WIDTH/2, GAME.HEIGHT/2 (viewport coords 960,540) which is near the top-left of the 19200x10800 world -- thousands of pixels from the player
- **Fix:** Changed to use player.x, player.y - 80 as the text position (world-space coordinates where the player actually is)
- **Files modified:** src/systems/WaveManager.js
- **Verification:** Build succeeds, text now appears at player location
- **Committed in:** 30f528e (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 bug)
**Impact on plan:** Bug fix was necessary for correct text positioning in world-space. No scope creep.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- WaveManager.js fully migrated to world-space coordinates
- Ready for 18-02: bullet bounds, boss spawn positioning, and remaining world-space fixes
- Spawn ring automatically adapts to camera zoom changes (worldView resizes with zoom level)

## Self-Check: PASSED

All files exist, all commits verified.

---
*Phase: 18-world-space-enemy-spawning*
*Completed: 2026-03-28*
