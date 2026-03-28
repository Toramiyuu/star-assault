---
phase: 16-hud-audit-landscape-layout
plan: 02
subsystem: ui
tags: [phaser3, landscape-layout, percentage-positioning, menu-ui, card-ui]

# Dependency graph
requires:
  - phase: 14-landscape-migration
    provides: "GAME constants set to 1920x1080 landscape"
  - phase: 15-camera-world-bounds
    provides: "Center-lock camera requiring setScrollFactor(0) for UI"
provides:
  - "All menu/scene UI repositioned for 1920x1080 landscape viewport"
  - "Percentage-based Y-coords (GAME.HEIGHT * fraction) across six UI files"
  - "Upgrade cards and starter cards sized for 1080px viewport height"
affects: [16-hud-audit-landscape-layout, visual-polish]

# Tech tracking
tech-stack:
  added: []
  patterns: ["GAME.HEIGHT * fraction for all Y-positioning", "Card height 400-420px for landscape viewport"]

key-files:
  created: []
  modified:
    - src/scenes/MenuScene.js
    - src/scenes/ResultsScene.js
    - src/scenes/StarterSelectScene.js
    - src/narrative/PrologueScene.js
    - src/narrative/EpilogueScene.js
    - src/ui/UpgradeCardUI.js

key-decisions:
  - "Card height 420px (StarterSelect) / 400px (UpgradeCard) — fits 1080px height with ship, title, and buttons"
  - "Font sizes reduced proportionally (40-54px titles to 36-40px, 18-24px body to 14-20px) for landscape"
  - "PrologueScene already percentage-based — no changes needed"

patterns-established:
  - "Pattern: GAME.HEIGHT * fraction for all Y-positions in menu/overlay scenes"
  - "Pattern: Card dimensions ~290x400 for landscape upgrade/starter cards"

requirements-completed: [LAND-03]

# Metrics
duration: 9min
completed: 2026-03-28
---

# Phase 16 Plan 02: Menu/UI Landscape Layout Summary

**Converted six menu/UI files from portrait-era hardcoded Y-pixels to percentage-based landscape positioning for 1920x1080 viewport**

## Performance

- **Duration:** 9 min
- **Started:** 2026-03-28T05:10:13Z
- **Completed:** 2026-03-28T05:19:19Z
- **Tasks:** 2
- **Files modified:** 6

## Accomplishments
- MenuScene background and all text/buttons repositioned with GAME.WIDTH/2 and GAME.HEIGHT * fraction
- ResultsScene panel, grade, score breakdown, and footer converted from portrait Y-values (960, 560, 780, 1480, 1560) to percentage-based
- EpilogueScene header and text lines converted from hardcoded pixels to GAME.HEIGHT * fraction
- StarterSelectScene cards reduced from 620px to 420px height with proportional font/spacing adjustments
- UpgradeCardUI cards reduced from 580px to 400px height with compact ship showcase and tighter vertical layout
- Zero portrait-era "1080x1920" comment references remain in modified files

## Task Commits

Each task was committed atomically:

1. **Task 1: Convert MenuScene, ResultsScene, and narrative scenes to landscape layout** - `f507b2a` (feat)
2. **Task 2: Convert StarterSelectScene and UpgradeCardUI to landscape card layout** - `4fc77bb` (feat)

## Files Created/Modified
- `src/scenes/MenuScene.js` - Background centered at GAME.WIDTH/2, GAME.HEIGHT/2; all Y-positions use GAME.HEIGHT * fraction
- `src/scenes/ResultsScene.js` - Panel, header, grade, score lines, footer all percentage-based; reduced font sizes
- `src/narrative/PrologueScene.js` - Already percentage-based (committed as-is for completeness)
- `src/narrative/EpilogueScene.js` - Header and text lines converted to GAME.HEIGHT * fraction
- `src/scenes/StarterSelectScene.js` - Card height 620->420px, ship area 160->120px, font sizes reduced
- `src/ui/UpgradeCardUI.js` - Card height 580->400px, ship showcase 220->100px, compact vertical spacing

## Decisions Made
- Card height of 420px (StarterSelect) and 400px (UpgradeCard) chosen to fit within 1080px viewport with ship showcase, title, cards, hint, and button all visible without scrolling
- Font sizes reduced by ~20-30% across all scenes to maintain readability at the shorter viewport height
- PrologueScene was already using percentage-based positioning via `(GAME.HEIGHT - totalH) * 0.4` calculation, so no changes were necessary

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- All menu/UI scenes now use percentage-based positioning for landscape
- Plan 01 (setScrollFactor audit) and Plan 03 (virtual joystick) can proceed independently
- Visual verification of actual rendered layout recommended when reviewing the game

## Self-Check: PASSED

- All 7 files verified present on disk
- Both commits (f507b2a, 4fc77bb) verified in git log
- Smoke test passes: game loads at 1920x1080 without JS errors

---
*Phase: 16-hud-audit-landscape-layout*
*Completed: 2026-03-28*
