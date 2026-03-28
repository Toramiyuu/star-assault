---
phase: 30-final-polish-performance
plan: 02
subsystem: scenes, visual-variety
tags: [dissolve, scene-transitions, craftpix, enemy-sprites, polish]

requires:
  - phase: 24-shader-effects
    provides: "SceneTransitionManager.dissolveToScene() utility and rexDissolvePipeline"
provides:
  - "All player-facing scene transitions use dissolve effect"
  - "6 enemy military ship variants loaded (up from 4)"
  - "formation_leader and bomber each have 3 visual variants"
affects: [gameplay-feel, visual-polish]

tech-stack:
  added: []
  patterns:
    - "All scene transitions via SceneTransitionManager.dissolveToScene() except bootstrap (Boot/Preload)"

key-files:
  created: []
  modified:
    - src/narrative/PrologueScene.js
    - src/narrative/EpilogueScene.js
    - src/scenes/StarterSelectScene.js
    - src/scenes/PreloadScene.js
    - src/config/waves.js

key-decisions:
  - "Only bootstrap scenes (Boot->Preload, Preload->Menu) keep raw scene.start — dissolve would look wrong on loading screen"
  - "Ships 05/06 distributed one per enemy type (05 to formation_leader, 06 to bomber) for balanced visual variety"

patterns-established:
  - "dissolveToScene is the universal scene transition — grep for scene.start to verify no regressions"

requirements-completed: [POLISH-03, ART-03]

duration: 4min
completed: 2026-03-28
---

# Phase 30 Plan 02: Scene Dissolves & Enemy Ship Variety Summary

**Dissolve transitions wired into all gameplay scene changes; Craftpix enemy ships 05/06 added for 3-variant visual variety per enemy type**

## Performance

- **Duration:** 4 min
- **Started:** 2026-03-28T16:59:01Z
- **Completed:** 2026-03-28T17:03:38Z
- **Tasks:** 2
- **Files modified:** 5

## Accomplishments
- All player-facing scene transitions now use smooth dissolve effects (Prologue->StarterSelect, StarterSelect->Game, Epilogue->Results)
- Enemy military faction ships expanded from 4 to 6 loaded sprites with damaged variants
- formation_leader and bomber enemy types each now have 3 visual variants instead of 2
- Zero hard cuts in the player-facing game flow

## Task Commits

Each task was committed atomically:

1. **Task 1: Wire dissolve transitions into remaining hard-cut scenes** - `1a3520c` (feat)
2. **Task 2: Add Craftpix enemy ship variety** - `0fd64f6` (feat)

## Files Created/Modified
- `src/narrative/PrologueScene.js` - Added SceneTransitionManager import, dissolve to StarterSelectScene
- `src/narrative/EpilogueScene.js` - Added SceneTransitionManager import, dissolve to Results
- `src/scenes/StarterSelectScene.js` - Added SceneTransitionManager import, dissolve to Game
- `src/scenes/PreloadScene.js` - Extended enemy ship loading loop from 4 to 6 ships
- `src/config/waves.js` - Added cp_enem_ship_05 to formation_leader, cp_enem_ship_06 to bomber

## Decisions Made
- Only bootstrap scenes (Boot->Preload, Preload->Menu) retain raw scene.start() — dissolve on a loading screen transition would dissolve an empty/partial screen
- Ships 05 and 06 split across enemy types (one each) rather than adding both to both, for balanced distribution

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Ready for 30-03 (next plan in phase)
- All scene transitions are polished
- Enemy visual variety is complete

## Self-Check: PASSED

All 5 modified files verified on disk. Both task commits (1a3520c, 0fd64f6) confirmed in git log.

---
*Phase: 30-final-polish-performance*
*Completed: 2026-03-28*
