---
phase: 37-warp-rift-zones
plan: 01
subsystem: gameplay
tags: [phaser, portal, warp-rift, pocket-dimension, scene-transition, minimap, edge-indicator]

requires:
  - phase: 36-beacon-network
    provides: "GameScene manager lifecycle pattern, edge indicator pattern, minimap integration pattern"
provides:
  - "WarpRiftManager with portal lifecycle, pacing, minimap, edge indicators"
  - "PocketDimensionScene skeleton with dissolve transitions"
  - "GameScene rift return state restoration with invulnerability"
  - "getRifts() API for minimap rendering"
affects: [37-02-PLAN, pocket-dimension-combat, warp-rift-rewards]

tech-stack:
  added: []
  patterns: ["Self-managed edge indicator via own Graphics object (scrollFactor 0)", "Scene data round-trip preservation for inter-scene state continuity"]

key-files:
  created:
    - src/systems/WarpRiftManager.js
    - src/scenes/PocketDimensionScene.js
  modified:
    - src/scenes/GameScene.js
    - src/systems/MinimapManager.js
    - src/scenes/GameSceneDevTools.js
    - src/main.js

key-decisions:
  - "R key for rift dev tools (W conflicts with WASD movement) — R/Shift+R for spawn/status"
  - "WarpRiftManager owns its own edge indicator Graphics (same pattern as DistressManager) rather than modifying EdgeIndicatorManager"
  - "Purple pulsing minimap dots always visible regardless of fog (rifts are critical temporal events)"
  - "Rift return skips countdown — gameStarted=true immediately, waves resume"
  - "Death in pocket dimension routes to ResultsScene directly (no lives system in Star Assault)"

patterns-established:
  - "Scene data round-trip: GameScene passes state via data payload to PocketDimensionScene, which passes it back on exit for lossless restoration"
  - "10s invulnerability with colored blink on rift return — purple tint distinguishes from normal damage blink"

requirements-completed: [WARP-01, WARP-02, WARP-04, PERF-01, PERF-03]

duration: 7min
completed: 2026-03-29
---

# Phase 37 Plan 01: Warp Rift Zones Summary

**WarpRiftManager with scheduled purple portals, minimap/edge indicators, and PocketDimensionScene skeleton with dissolve round-trip transitions**

## Performance

- **Duration:** 7 min
- **Started:** 2026-03-29T06:23:43Z
- **Completed:** 2026-03-29T06:30:47Z
- **Tasks:** 2
- **Files modified:** 6

## Accomplishments
- WarpRiftManager spawns portals on schedule (first at 2:30, every 2-3min) with rotating/pulsing purple visual, particle emitter, glow ring
- Purple pulsing minimap dots and purple edge arrows for off-screen rift discovery
- PocketDimensionScene with procedural nebula background, arena border, survival timer placeholder
- Full state round-trip: runElapsed, score, kills, credits, position all preserved through rift entry and return
- 10-second purple-blink invulnerability on rift return with "RIFT SURVIVED!" floating text

## Task Commits

Each task was committed atomically:

1. **Task 1: WarpRiftManager with portal lifecycle, visuals, minimap, and edge indicators** - `19a3bb1` (feat)
2. **Task 2: PocketDimensionScene skeleton with dissolve transitions and scene registration** - `6a9f0b0` (feat)

## Files Created/Modified
- `src/systems/WarpRiftManager.js` - Portal spawning, pacing, visuals, entry detection, edge indicators, dev tools
- `src/scenes/PocketDimensionScene.js` - Pocket dimension arena scene with nebula background and dissolve transitions
- `src/scenes/GameScene.js` - WarpRiftManager integration + _handleRiftReturn() for state restoration
- `src/systems/MinimapManager.js` - Purple pulsing dots for active warp rifts
- `src/scenes/GameSceneDevTools.js` - R/Shift+R dev tools for rift spawning and status dump
- `src/main.js` - PocketDimensionScene registration in Phaser config

## Decisions Made
- Used R key for rift dev tools instead of W (plan said W but it conflicts with WASD movement)
- WarpRiftManager owns its own edge indicator Graphics object rather than modifying EdgeIndicatorManager (same self-contained pattern as DistressManager)
- Rift minimap dots always visible regardless of fog of war (critical temporal events should be discoverable)
- Death in pocket dimension goes directly to ResultsScene (Star Assault has no lives system)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Changed dev tool key from W to R**
- **Found during:** Task 1 (dev tools integration)
- **Issue:** Plan specified W key for warp rift dev tools, but W is used by WASD movement input — pressing W would trigger both movement and rift spawn in dev mode
- **Fix:** Used R key (mnemonic for "Rift") with Shift+R for status dump
- **Files modified:** src/scenes/GameSceneDevTools.js
- **Verification:** Build passes, no key conflict
- **Committed in:** 19a3bb1 (Task 1 commit)

---

**Total deviations:** 1 auto-fixed (1 bug)
**Impact on plan:** Minor keybinding change to avoid input conflict. No scope creep.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- WarpRiftManager is ready for Plan 02's pocket dimension combat system
- PocketDimensionScene has the temporary 3-second auto-exit that Plan 02 will replace with elite enemy waves, survival timer, and real rewards
- _exitToPocketResult() stub accepts survived/rewards parameters for Plan 02 integration
- GameScene._handleRiftReturn() is ready to process reward data from Plan 02

## Self-Check: PASSED

- [x] src/systems/WarpRiftManager.js exists
- [x] src/scenes/PocketDimensionScene.js exists
- [x] 37-01-SUMMARY.md exists
- [x] Commit 19a3bb1 found (Task 1)
- [x] Commit 6a9f0b0 found (Task 2)
- [x] Vite build: 0 errors

---
*Phase: 37-warp-rift-zones*
*Completed: 2026-03-29*
