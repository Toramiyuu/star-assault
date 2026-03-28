---
phase: 14-phaser-3-migration-landscape-foundation
plan: 02
subsystem: ui, gameplay
tags: [phaser3, orientation-lock, css-media-query, scene-timer, mobile]

# Dependency graph
requires:
  - phase: 14-01
    provides: "Phaser 3.90 migration + landscape 1920x1080 config"
provides:
  - "Portrait orientation lock overlay for mobile devices"
  - "All setTimeout workarounds reverted to scene.time.delayedCall()"
  - "Automated Puppeteer orientation lock smoke test"
affects: [boss-fights, cutscenes, dialogue-system, mobile-ux]

# Tech tracking
tech-stack:
  added: []
  patterns: [css-orientation-media-query, phaser3-scene-time-delayedcall]

key-files:
  created:
    - tests/smoke/orientation-lock.test.js
  modified:
    - index.html
    - src/main.js
    - src/narrative/CutscenePlayer.js
    - src/entities/FiggyKunBoss.js
    - src/ui/DialogueOverlay.js

key-decisions:
  - "Keep _looseTimers array in FiggyKunBoss for _repeatEvent setInterval cleanup — only _delay() reverted"
  - "Death sequence setTimeouts in FiggyKunBoss._die() kept as raw setTimeout because they intentionally bypass the _isDead guard"
  - "max-width: 1024px on portrait media query prevents desktop narrow windows from triggering overlay"

patterns-established:
  - "Orientation lock: CSS media query overlay + best-effort API call fallback"
  - "Timer pattern: scene.time.delayedCall() for all scene-lifecycle-aware delays"

requirements-completed: [MIG-02, LAND-02]

# Metrics
duration: 4min
completed: 2026-03-28
---

# Phase 14 Plan 02: Orientation Lock + setTimeout Reversion Summary

**Mobile orientation lock overlay with CSS media queries, reverted 3 Phaser 4 setTimeout workarounds to native scene.time.delayedCall()**

## Performance

- **Duration:** 4 min
- **Started:** 2026-03-28T04:05:50Z
- **Completed:** 2026-03-28T04:09:47Z
- **Tasks:** 2
- **Files modified:** 6

## Accomplishments
- Portrait mobile viewport shows "rotate your device" overlay; landscape hides it; desktop never shows it
- CutscenePlayer._delay(), FiggyKunBoss._delay(), and DialogueOverlay grace/auto-dismiss all reverted from setTimeout to scene.time.delayedCall()
- Automated Puppeteer test validates orientation overlay in portrait and landscape viewports
- All 4 Phase 14 smoke tests pass (game-loads, rex-joystick, monkey-patch-removed, orientation-lock)

## Task Commits

Each task was committed atomically:

1. **Task 1: Add orientation lock overlay + revert setTimeout workarounds** - `147e6f2` (feat)
2. **Task 2: Orientation lock smoke test** - `99bb283` (test)

## Files Created/Modified
- `index.html` - Added #rotate-overlay div + CSS media queries for portrait/landscape
- `src/main.js` - Added game.scale.lockOrientation('landscape') on ready event
- `src/narrative/CutscenePlayer.js` - Reverted _delay() to scene.time.delayedCall, removed _timers array
- `src/entities/FiggyKunBoss.js` - Reverted _delay() to scene.time.delayedCall
- `src/ui/DialogueOverlay.js` - Reverted grace period and auto-dismiss from setTimeout to scene.time.delayedCall
- `tests/smoke/orientation-lock.test.js` - New Puppeteer test for orientation overlay visibility

## Decisions Made
- Kept `_looseTimers` in FiggyKunBoss because `_repeatEvent()` still uses setInterval and needs cleanup tracking
- Kept raw setTimeout in FiggyKunBoss._die() death sequence because it intentionally runs after _isDead=true (the _delay() wrapper blocks callbacks when dead)
- Used `max-width: 1024px` on portrait media query to prevent false positives on desktop browsers in narrow windows

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Preserved _looseTimers for _repeatEvent cleanup**
- **Found during:** Task 1 (FiggyKunBoss _delay reversion)
- **Issue:** Plan said to remove _looseTimers array entirely, but _repeatEvent() still pushes setInterval IDs to it
- **Fix:** Kept _looseTimers with updated comment; only _delay() was reverted
- **Files modified:** src/entities/FiggyKunBoss.js
- **Verification:** grep confirmed _repeatEvent still pushes to _looseTimers, _die() cleanup still clears them
- **Committed in:** 147e6f2 (Task 1 commit)

---

**Total deviations:** 1 auto-fixed (1 bug prevention)
**Impact on plan:** Necessary to prevent broken interval cleanup in boss fight. No scope creep.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Phase 14 complete: Phaser 3.90 migration done, landscape 1920x1080, orientation lock, all setTimeout workarounds reverted
- Ready for Phase 15 (next milestone phase)
- All smoke tests green

---
*Phase: 14-phaser-3-migration-landscape-foundation*
*Completed: 2026-03-28*

## Self-Check: PASSED

All 6 files verified present. Both commit hashes (147e6f2, 99bb283) found in git log.
