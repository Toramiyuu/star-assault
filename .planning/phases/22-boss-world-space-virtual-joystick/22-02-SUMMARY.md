---
phase: 22-boss-world-space-virtual-joystick
plan: 02
subsystem: entities
tags: [boss, camera, worldView, world-space, coordinate-conversion, phaser3]

# Dependency graph
requires:
  - phase: 18-world-space-enemy-spawning
    provides: "camera.worldView bullet cleanup pattern established for enemies"
  - phase: 22-boss-world-space-virtual-joystick (plan 01)
    provides: "BossManager world-space spawn, zoom, and _zoomRestore/_logBossDefeat APIs"
provides:
  - "AreaBoss (Boss.js) with camera.worldView-relative positioning"
  - "FiggyKunBoss with camera.worldView-relative positioning"
  - "AAXBoss and all AAX helper files with camera.worldView-relative positioning"
  - "Boss defeat handlers trigger BossManager zoom restore and debug logging"
affects: [boss-combat, world-space, camera-zoom]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Boss homeYOffset pattern: store offset, compute wv.y + offset each frame"
    - "World-space telegraphs: use wv.x/wv.width instead of setScrollFactor(0) for graphics that reference world coordinates"
    - "Screen-space overlays: use cam.width/cam.height with setScrollFactor(0) for full-screen flashes"
    - "Bullet cleanup: camera.worldView + 300px padding for all boss projectiles"

key-files:
  created: []
  modified:
    - "src/entities/Boss.js"
    - "src/entities/FiggyKunBoss.js"
    - "src/entities/AAXBoss.js"
    - "src/entities/AAXBossAttacks.js"
    - "src/entities/AAXBossHornMode.js"
    - "src/entities/AAXBossEffects.js"
    - "src/entities/AAXBossHUD.js"

key-decisions:
  - "Telegraph graphics switched from setScrollFactor(0) to world-space: telegraphs reference boss sprite.y (world coordinate) so mixing with screen-space scrollFactor caused misalignment"
  - "AAX helper files (Attacks, HornMode, Effects, HUD) converted alongside AAXBoss.js as Rule 3 auto-fix: they share GAME references that would break boss behavior if left unconverted"
  - "Screen-space overlays (white flash, fury mode text, phase announcements) use cam.width/cam.height with setScrollFactor(0) for correct full-screen coverage at any zoom level"

patterns-established:
  - "homeYOffset pattern: boss stores offset from camera top, computes absolute Y as wv.y + homeYOffset each frame"
  - "World-space telegraph pattern: Graphics objects without setScrollFactor(0), using wv.x and wv.width for full-viewport-width effects at boss world position"

requirements-completed: [BOSS-01, BOSS-02, BOSS-04]

# Metrics
duration: 19min
completed: 2026-03-28
---

# Phase 22 Plan 02: Boss Entity World-Space Coordinate Conversion Summary

**Converted all 7 boss entity files (~6000 lines) from hardcoded GAME.WIDTH/HEIGHT to camera.worldView-relative coordinates with 300px bullet cleanup padding**

## Performance

- **Duration:** 19 min
- **Started:** 2026-03-28T08:48:27Z
- **Completed:** 2026-03-28T09:07:38Z
- **Tasks:** 2
- **Files modified:** 7

## Accomplishments
- Eliminated all GAME.WIDTH/HEIGHT positioning references across 7 boss entity files (110+ references converted to camera.worldView)
- Boss spawn, movement, strafing, telegraphs, bullet cleanup, cutscenes, and floating text all work in world-space coordinates
- Boss defeat handlers now trigger BossManager zoom restore and debug logging via _zoomRestore, _logBossDefeat, and _cleanupWarning
- Fixed telegraph graphics that incorrectly mixed setScrollFactor(0) with world-space coordinates

## Task Commits

Each task was committed atomically:

1. **Task 1: Convert Boss.js (AreaBoss) from GAME to camera.worldView coordinates** - `896b813` (feat)
2. **Task 2: Convert FiggyKunBoss.js, AAXBoss.js, and AAX helpers** - `ddbee59` (feat)

## Files Created/Modified
- `src/entities/Boss.js` - AreaBoss with camera.worldView spawn, movement bounds, bullet cleanup, telegraphs, cutscene positions
- `src/entities/FiggyKunBoss.js` - FiggyKunBoss with camera.worldView spawn, strafe, dive, teleport, weave, telegraphs, bullet cleanup
- `src/entities/AAXBoss.js` - AAXBoss with camera.worldView spawn, oscillation movement, dive, return, fury flash, floating text
- `src/entities/AAXBossAttacks.js` - Boss bullet cleanup (300px padding), curtain spawn positions, laser sweep bounds, horn beam convergence
- `src/entities/AAXBossHornMode.js` - Screen-space text uses cam.width/height with setScrollFactor(0)
- `src/entities/AAXBossEffects.js` - Transformation overlay, flash, phase announcement text uses cam dimensions
- `src/entities/AAXBossHUD.js` - AAX HP bar positioning uses cam.width with setScrollFactor(0)

## Decisions Made
- Telegraph graphics switched from setScrollFactor(0) to world-space drawing because they reference this.sprite.y (a world coordinate) -- mixing world coordinates with screen-space scrollFactor caused misalignment
- AAX helper files (4 files) converted as blocking-issue auto-fix since they share GAME references that would break boss behavior
- Screen-space overlays (white flash, fury text, phase announcements) use cam.width/height with setScrollFactor(0) for correct coverage
- homeYOffset pattern established: boss stores Y offset from camera top, recomputes absolute homeY as wv.y + homeYOffset each frame

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Converted AAXBossAttacks.js, AAXBossHornMode.js, AAXBossEffects.js, AAXBossHUD.js**
- **Found during:** Task 2 (AAXBoss conversion)
- **Issue:** These 4 helper files imported from AAXBoss.js contain GAME.WIDTH/HEIGHT references for bullet cleanup, laser sweep bounds, horn beam targeting, transformation overlays, and HUD positioning. Without converting them, AAXBoss behavior would be broken in world space.
- **Fix:** Replaced all GAME references with camera.worldView (world-space) or cam.width/height (screen-space overlays) as appropriate
- **Files modified:** AAXBossAttacks.js, AAXBossHornMode.js, AAXBossEffects.js, AAXBossHUD.js
- **Verification:** Build succeeds, zero GAME references in all 7 files
- **Committed in:** ddbee59 (Task 2 commit)

**2. [Rule 1 - Bug] Fixed telegraph setScrollFactor(0) misalignment**
- **Found during:** Task 1 and Task 2 (telegraph conversion)
- **Issue:** Telegraph graphics used setScrollFactor(0) but drew at world-space sprite.y coordinates. This would render telegraphs at wrong positions when camera is scrolled from (0,0).
- **Fix:** Removed setScrollFactor(0) from telegraph Graphics objects; now draw in world space using wv.x/wv.width for horizontal coverage
- **Files modified:** Boss.js (_drawStrafeTelegraph, _drawChargeTelegraph), FiggyKunBoss.js (_ensureTelegraphGfx, _drawStrafeTelegraph, _drawDiveBombTelegraph)
- **Verification:** Build succeeds
- **Committed in:** 896b813 and ddbee59

---

**Total deviations:** 2 auto-fixed (1 blocking, 1 bug)
**Impact on plan:** Both auto-fixes necessary for correctness. The AAX helper conversion was essential scope that the plan underestimated. No scope creep.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- All three boss entity types fully converted to camera.worldView coordinates
- Ready for Phase 22 Plan 03 (virtual joystick integration, if applicable)
- Boss fights should work correctly at any player position in the 19200x10800 world
- Boss defeat correctly triggers camera zoom restore via BossManager

## Self-Check: PASSED

- All 7 modified files exist on disk
- Both task commits verified (896b813, ddbee59)
- SUMMARY.md created successfully
- Zero GAME.WIDTH/HEIGHT references remain across all boss entity files

---
*Phase: 22-boss-world-space-virtual-joystick*
*Completed: 2026-03-28*
