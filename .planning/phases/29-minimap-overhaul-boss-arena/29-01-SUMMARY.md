---
phase: 29-minimap-overhaul-boss-arena
plan: 01
subsystem: ui
tags: [minimap, fog-of-war, discovery, loot-indicators, phaser-graphics]

requires:
  - phase: 21-minimap
    provides: "MinimapManager base with player/totem/boss dots"
  - phase: 20-totems
    provides: "TotemManager with totem state machine and world placement"
provides:
  - "Fog of war grid (Uint8Array 48x27) with per-frame player reveal"
  - "Totem discovery system (hidden in fog, ? in explored, dot when approached)"
  - "Loot minimap indicators (XP orbs cyan-green, ground drops amber)"
affects: [29-02-boss-arena, minimap-visual-polish]

tech-stack:
  added: []
  patterns: ["Uint8Array fog grid with O(1) cell lookups", "Lazy text pool for minimap labels", "Squared distance for discovery checks (no sqrt)"]

key-files:
  created: []
  modified:
    - src/systems/MinimapManager.js
    - src/config/constants.js

key-decisions:
  - "Fog grid uses 400px cells (48x27=1296 cells) — balance between precision and iteration cost"
  - "Discovery uses squared distance comparison (no sqrt) for performance"
  - "Question mark labels use lazy-allocated Phaser.Text pool — only created when totems exist in explored-but-undiscovered state"
  - "Loot dots use single fillStyle per type (batch render) — XP orbs at 0.6 alpha, drops at 0.7 alpha for visual hierarchy"

patterns-established:
  - "Fog grid reveal: Uint8Array with cell-radius marking around player position"
  - "Discovery state: Set-based permanent tracking — once discovered, never hidden again"

requirements-completed: [MAP-10, MAP-11, MAP-12]

duration: 7min
completed: 2026-03-28
---

# Phase 29 Plan 01: Minimap Fog of War, Totem Discovery, and Loot Indicators Summary

**Fog of war grid with player reveal, 3-state totem discovery markers, and XP/drop loot dots on the minimap**

## Performance

- **Duration:** 7 min
- **Started:** 2026-03-28T16:29:16Z
- **Completed:** 2026-03-28T16:36:59Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- Minimap starts mostly dark; explored areas remain visible as player moves (MAP-10)
- Undiscovered totems show as "?" markers with grey diamonds; approaching within ~500px reveals the actual colored dot (MAP-11)
- XP orbs and ground drops appear as small colored dots on the minimap in explored areas (MAP-12)
- MinimapManager.js at 279 lines (under 300-line target)

## Task Commits

Each task was committed atomically:

1. **Task 1: Fog of war grid + explored area rendering** - `0258b59` (feat)
2. **Task 2: Totem discovery markers + loot indicators** - `c1b0890` (feat)

## Files Created/Modified
- `src/config/constants.js` - Added FOG_CELL_SIZE, FOG_COLOR, FOG_ALPHA, DISCOVERY_RANGE, LOOT_XP_COLOR, LOOT_DROP_COLOR, LOOT_DOT_RADIUS to MINIMAP
- `src/systems/MinimapManager.js` - Added fog grid, _revealAroundPlayer, _drawFog, totem discovery logic, _drawLoot, question mark text pool

## Decisions Made
- Fog grid cell size 400px gives 48x27=1296 cells — granular enough for smooth reveal without excessive iteration
- Squared distance comparison for totem discovery avoids sqrt calls each frame
- Lazy text pool for "?" markers avoids upfront allocation (totems may not be in explored areas)
- Render order: background -> bounds -> fog -> loot -> totems -> boss -> player (loot under totems, player always on top)

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Minimap overhaul complete — fog of war, discovery, and loot indicators all functional
- Ready for Phase 29 Plan 02 (boss arena enhancements)

---
*Phase: 29-minimap-overhaul-boss-arena*
*Completed: 2026-03-28*
