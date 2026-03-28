---
phase: 21-minimap
plan: 01
subsystem: hud
tags: [minimap, phaser-graphics, hud-overlay, coordinate-mapping]

requires:
  - phase: 20-totem
    provides: "TotemManager with totems array and TotemState enum"
provides:
  - "MinimapManager class with world-to-minimap coordinate transform"
  - "MINIMAP constants block in constants.js"
  - "GameScene minimap wiring (create, update, destroy)"
affects: [hud, game-loop, visual-feedback]

tech-stack:
  added: []
  patterns: ["Single Graphics clear-and-redraw per frame (matches TotemManager/XPManager pattern)", "setScrollFactor(0) viewport pinning for HUD overlays"]

key-files:
  created:
    - src/systems/MinimapManager.js
  modified:
    - src/config/constants.js
    - src/scenes/GameScene.js

key-decisions:
  - "Depth 95: above game objects (0-22) and enemy HP bars (50), below HUD text (100+)"
  - "16:9 aspect ratio (160x90) matches WORLD (19200x10800) for distortion-free mapping"
  - "Player dot drawn last for z-order priority over overlapping totem dots"
  - "Minimap update gated by gameStarted flag -- hidden during countdown"

patterns-established:
  - "MinimapManager: single Graphics + setScrollFactor(0) + clear/redraw per frame"
  - "World-to-minimap coordinate mapping: mapX + (worldX / WORLD.WIDTH) * MINIMAP.WIDTH"

requirements-completed: [MAP-01, MAP-02, MAP-03, MAP-04, MAP-05]

duration: 3min
completed: 2026-03-28
---

# Phase 21 Plan 01: Minimap Manager Summary

**MinimapManager with world-to-minimap coordinate mapping for player, totems, and boss -- single Graphics overlay at depth 95 in bottom-right corner**

## Performance

- **Duration:** 3 min
- **Started:** 2026-03-28T08:15:52Z
- **Completed:** 2026-03-28T08:19:32Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments
- Created MinimapManager class with single Graphics object, setScrollFactor(0) viewport pinning, and depth 95
- Implemented _worldToMinimap coordinate transform mapping 19200x10800 world to 160x90 minimap
- Player (green), totem (state-colored), and boss (pulsing red) dots render correctly
- World boundary visible as minimap border rectangle
- Wired into GameScene create(), update(), and shutdown() lifecycle

## Task Commits

Each task was committed atomically:

1. **Task 1: Add MINIMAP constants and create MinimapManager class** - `6075830` (feat)
2. **Task 2: Wire MinimapManager into GameScene create and update** - `ba9dc1d` (feat)

## Files Created/Modified
- `src/systems/MinimapManager.js` - MinimapManager class with all drawing logic and coordinate transform
- `src/config/constants.js` - MINIMAP constants block (WIDTH=160, HEIGHT=90, MARGIN=16, DEPTH=95)
- `src/scenes/GameScene.js` - Import, create, update, and shutdown wiring for MinimapManager

## Decisions Made
- Depth 95 chosen to sit above game objects (0-22) and enemy HP bars (50) but below HUD text (100+) and upgrade cards (300+)
- 16:9 aspect ratio (160x90) matches WORLD aspect ratio (19200x10800) for no distortion
- Player dot drawn last so it renders on top of any overlapping totem dots at same position
- Minimap update gated by gameStarted flag so it only appears after countdown finishes
- Boss dot handles both direct sprite and _activeAreaBoss patterns for compatibility with all boss types

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- MinimapManager complete and wired into GameScene
- Ready for 21-02-PLAN.md (minimap smoke tests and visual verification)

## Self-Check: PASSED

All files exist on disk. All commit hashes verified in git log.

---
*Phase: 21-minimap*
*Completed: 2026-03-28*
