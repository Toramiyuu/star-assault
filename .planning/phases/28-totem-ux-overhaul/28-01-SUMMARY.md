---
phase: 28-totem-ux-overhaul
plan: 01
subsystem: gameplay
tags: [totem, activation, decay, radius-circle, progress-bar, phaser-graphics]

requires:
  - phase: 20
    provides: "Totem system with placement, activation, rewards"
  - phase: 25
    provides: "Ambient particle system for totem effects"
  - phase: 26
    provides: "CameraFXManager for totem activation feedback"
provides:
  - "Gradual decay (~3s) on leaving totem range instead of instant reset"
  - "200px activation radius circle visible on READY and ACTIVATING totems"
  - "Improved progress bar with border, above-totem positioning, and decay color"
affects: [28-02-PLAN, totem-ux]

tech-stack:
  added: []
  patterns: ["_decaying flag for gradual state transition within ACTIVATING enum value"]

key-files:
  created: []
  modified:
    - "src/config/constants.js"
    - "src/systems/TotemManager.js"

key-decisions:
  - "Decay uses _decaying flag on ACTIVATING state instead of new enum value — simpler, progress bar already renders during ACTIVATING"
  - "Radius circle drawn before glow circles on same Graphics object for correct layering (later draws layer above earlier)"
  - "Progress bar raised from -45 to -55 offset to avoid overlap with radius circle visual"

patterns-established:
  - "_decaying flag pattern: gradual state transition without new enum value; re-entering range resumes accumulation"

requirements-completed: [TOTEM-10, TOTEM-11, TOTEM-12]

duration: 4min
completed: 2026-03-28
---

# Phase 28 Plan 01: Totem UX Overhaul - Radius Circle, Progress Bar, Gradual Decay Summary

**Gradual 3s decay on leaving totem range, 200px activation radius circle, and progress bar with decay color indicator**

## Performance

- **Duration:** 4 min
- **Started:** 2026-03-28T16:03:03Z
- **Completed:** 2026-03-28T16:07:05Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- Gradual decay over ~3s when player leaves totem range (instead of instant reset), creating Megabonk-style "flee or stay" tension
- Semi-transparent 200px radius circle on READY and ACTIVATING totems (not DORMANT) showing activation range
- Progress bar improvements: raised position above totem, white border outline, red-orange fill during decay state

## Task Commits

Each task was committed atomically:

1. **Task 1: Gradual decay state machine + radius circle constants** - `65fb044` (feat)
2. **Task 2: Activation radius circle + progress bar visual improvements** - `333831c` (feat)

## Files Created/Modified
- `src/config/constants.js` - Added DECAY_DURATION_MS, RADIUS_CIRCLE_ALPHA/STROKE_ALPHA/STROKE_WIDTH, DECAY_COLOR, raised PROGRESS_BAR_OFFSET_Y
- `src/systems/TotemManager.js` - Gradual decay logic in _checkProximity, radius circle rendering in _drawTotem, progress bar border + decay color

## Decisions Made
- Used `_decaying` flag on totem object within existing ACTIVATING state rather than adding a new enum value — the progress bar already renders during ACTIVATING, so decay is visually automatic
- Radius circle drawn as the first element in _drawTotem (before glow circles) so it renders behind/below the totem body on the same Graphics depth
- Progress bar offset raised from -45 to -55 to accommodate the radius circle visual without overlap

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Ready for 28-02 (remaining totem UX improvements)
- Radius circle and decay system provide visual foundation for further totem polish

## Self-Check: PASSED

- All key files exist on disk
- Both task commits verified in git history (65fb044, 333831c)

---
*Phase: 28-totem-ux-overhaul*
*Completed: 2026-03-28*
