---
phase: 27-ui-polish-ambient-atmosphere
plan: 02
subsystem: ui
tags: [phaser, graphics, health-bar, edge-indicators, game-feel]

requires:
  - phase: 26-game-feel
    provides: "CameraFXManager for health vignette integration"
provides:
  - "Health bar ghost trail on damage (500ms fade)"
  - "Low-HP pulsing red overlay below 25%"
  - "EdgeIndicatorManager for off-screen enemy directional arrows"
affects: [boss-arena, minimap]

tech-stack:
  added: []
  patterns: ["Ghost bar state tracking (_ghostHpRatio, _ghostFadeStart, _prevHpRatio)", "Single Graphics redraw per frame for screen-edge indicators"]

key-files:
  created:
    - src/systems/EdgeIndicatorManager.js
  modified:
    - src/scenes/GameScenePlayer.js
    - src/scenes/GameScene.js

key-decisions:
  - "Ghost bar drawn BEFORE current HP fill so red trail shows behind green bar"
  - "Low-HP pulse uses sine wave (0.008 frequency) for ~800ms oscillation period"
  - "EdgeIndicatorManager uses single Graphics object redrawn each frame instead of pooled game objects"
  - "Boss indicator: 18px gold (0xffaa00) vs regular 10px red (0xff4444) for instant recognition"

patterns-established:
  - "Ghost HP pattern: track _prevHpRatio per frame, trigger ghost on decrease, fade over fixed duration"
  - "Screen-edge indicator: ray-cast from screen center, clamp to viewport edges with margin"

requirements-completed: [UIPOL-03, UIPOL-04]

duration: 7min
completed: 2026-03-28
---

# Phase 27 Plan 02: Health Bar Ghost Trail and Screen-Edge Enemy Indicators Summary

**Fighting-game-style HP ghost trail on damage with 500ms fade, low-HP pulse below 25%, and red directional arrows at screen edges pointing toward off-screen enemies with distinct gold boss indicators**

## Performance

- **Duration:** 7 min
- **Started:** 2026-03-28T15:43:49Z
- **Completed:** 2026-03-28T15:51:27Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments
- Health bar shows red ghost trail behind current HP on damage, fading over 500ms
- Below 25% HP the health bar pulses red via sine-wave overlay (~800ms cycle)
- Red triangular arrows at screen edges point toward nearest 5-8 off-screen enemies
- Boss gets distinct larger (18px) gold indicator vs regular 10px red arrows
- Arrows only show for enemies within 1.5x viewport range, sorted by distance

## Task Commits

Each task was committed atomically:

1. **Task 1: Health bar damage ghost and low-HP pulse** - `8da343c` (feat)
2. **Task 2: Screen-edge enemy indicators** - `630a2a2` (feat)

## Files Created/Modified
- `src/systems/EdgeIndicatorManager.js` - New: screen-edge directional arrow system for off-screen enemies
- `src/scenes/GameScenePlayer.js` - Modified: ghost bar trail and low-HP pulse in updatePlayerBars()
- `src/scenes/GameScene.js` - Modified: EdgeIndicatorManager import, create(), update(), shutdown()

## Decisions Made
- Ghost bar drawn BEFORE current HP fill so the red trail appears behind the green bar
- Single Graphics object for edge indicators (cleared/redrawn each frame) over pooled game objects -- simpler with max 8 arrows
- Boss indicator uses 18px size and gold color (0xffaa00) for immediate visual distinction from regular 10px red arrows
- Ray-casting from screen center to determine arrow placement on viewport edges with 30px margin inset

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
- Stale dist directory caused ENOTEMPTY build error on Windows (not code-related). Resolved with --emptyOutDir flag.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Ghost trail and edge indicators fully operational
- Edge indicator system can be extended to show friendly units or objectives if needed
- Ready for Phase 27 Plan 03 (ambient space effects)

---
*Phase: 27-ui-polish-ambient-atmosphere*
*Completed: 2026-03-28*
