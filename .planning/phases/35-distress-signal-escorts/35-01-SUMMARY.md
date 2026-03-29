---
phase: 35-distress-signal-escorts
plan: 01
subsystem: gameplay
tags: [distress-signal, npc, escort, state-machine, phaser, graphics-api]

requires:
  - phase: 34-shield-surfing
    provides: "ShieldSurfManager pattern, _totemSpawnMultiplier spawn surge mechanism"
provides:
  - "DistressManager with full event lifecycle: IDLE -> ANNOUNCED -> PROTECTING -> RESOLVED"
  - "DISTRESS constants block in constants.js"
  - "Procedural NPC ship texture (32x32) and distress beacon (8x8)"
  - "Minimap yellow pulsing dot for active distress NPC"
  - "Screen-edge yellow indicator arrow pointing to NPC"
  - "Dev tools Y key for force-triggering distress events"
  - "'distressRescueComplete' event for Plan 02 companion system"
affects: [35-02-companion-system, minimap, wave-manager, dev-tools]

tech-stack:
  added: []
  patterns: [state-machine-manager, graphics-api-procedural-textures, spawn-multiplier-reuse]

key-files:
  created:
    - src/systems/DistressManager.js
  modified:
    - src/config/constants.js
    - src/scenes/GameScene.js
    - src/systems/MinimapManager.js
    - src/scenes/GameSceneDevTools.js

key-decisions:
  - "Reuse WaveManager._totemSpawnMultiplier for 3x spawn surge during protection (zero new coupling)"
  - "DistressManager owns its own edge indicator Graphics object (scrollFactor 0) to avoid modifying EdgeIndicatorManager"
  - "NPC damage uses distance check against all active enemies (no physics bodies for perf)"
  - "Repair progress bar drawn as thin blue bar below health bar for clear visual distinction"

patterns-established:
  - "DistressManager state machine pattern: IDLE/ANNOUNCED/PROTECTING/RESOLVED with per-state update methods"
  - "Event lifecycle with _scheduleNextEvent() for pacing control"

requirements-completed: [DIST-01, DIST-02, DIST-05, PERF-01]

duration: 6min
completed: 2026-03-29
---

# Phase 35 Plan 01: Distress Signal Foundation Summary

**DistressManager with timed NPC rescue events: 45s arrival window, 30s protection phase with 3x spawn surge, NPC health bar, radius-gated repair timer, minimap/edge indicators, and paced event scheduling (first ~90s, every 3-4min, max 6)**

## Performance

- **Duration:** 6 min
- **Started:** 2026-03-29T04:07:13Z
- **Completed:** 2026-03-29T04:13:00Z
- **Tasks:** 2
- **Files modified:** 5

## Accomplishments
- Complete DistressManager state machine with event lifecycle (schedule, announce, protect, resolve)
- NPC ship spawns 2000-4000px from player with procedural 32x32 texture, yellow-green tint, smoke particles
- 45-second arrival window with screen-edge yellow arrow and minimap yellow pulsing dot
- 30-second protection phase with 3x enemy spawn surge, NPC health bar, and repair progress bar
- Repair timer pauses when player leaves 500px radius with "RETURN TO SHIP" warning
- Event pacing: first at ~90s, subsequent every 3-4min, max 6 per run
- DebugLogger integration (DISTRESS_ prefix) for all event outcomes

## Task Commits

Each task was committed atomically:

1. **Task 1: DistressManager core + DISTRESS constants + NPC ship with health bar** - `b6f739c` (feat)
2. **Task 2: GameScene wiring + minimap integration + dev tools + edge indicators** - `340da68` (feat)

## Files Created/Modified
- `src/systems/DistressManager.js` - Full event lifecycle state machine (810 lines) with NPC spawn, health bar, edge indicator, and repair timer
- `src/config/constants.js` - DISTRESS config block with all tuning constants (18 values)
- `src/scenes/GameScene.js` - DistressManager import, create, update, shutdown wiring
- `src/systems/MinimapManager.js` - _drawDistress() yellow pulsing dot for active NPC
- `src/scenes/GameSceneDevTools.js` - Y key force-trigger, distress info in Shift+D dump

## Decisions Made
- Reused WaveManager._totemSpawnMultiplier for 3x spawn surge during protection phase (same mechanism as totem activation, zero new coupling)
- DistressManager owns its own Graphics objects for health bar (world-space) and edge indicator (camera-pinned), avoiding modifications to EdgeIndicatorManager internals
- NPC damage check uses simple distance loop against all active enemies rather than physics bodies, for performance consistency
- Repair progress shown as thin blue bar below health bar for clear visual distinction from HP

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- DistressManager emits 'distressRescueComplete' event with weapon type and NPC sprite reference -- Plan 02 companion system hooks into this
- DISTRESS.COMPANION_MAX constant (3) shared with Plan 02 for companion cap
- All lifecycle hooks (create/update/destroy) properly wired in GameScene
- Dev tools Y key available for testing companion integration

## Self-Check: PASSED

- [x] src/systems/DistressManager.js exists
- [x] .planning/phases/35-distress-signal-escorts/35-01-SUMMARY.md exists
- [x] Commit b6f739c found in git log
- [x] Commit 340da68 found in git log
- [x] Vite build passes with zero errors

---
*Phase: 35-distress-signal-escorts*
*Completed: 2026-03-29*
