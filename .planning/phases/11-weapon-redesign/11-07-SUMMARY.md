---
phase: 11-weapon-redesign
plan: 07
subsystem: ui
tags: [upgrade-cards, pause-menu, results-scene, loadout, category-badges]

# Dependency graph
requires:
  - phase: 11-weapon-redesign
    plan: 01
    provides: "kill/control/assist category field on upgrade card definitions"
  - phase: 11-weapon-redesign
    plan: 06
    provides: "getLoadout() on UpgradeManager; killSlots/controlSlots/assistSlots Maps"
provides:
  - "[K] red badge / [C] cyan badge / [A] teal badge on UpgradeCardUI cards with a category field"
  - "PauseMenu loadout panel: 3-column Kill/Control/Assist display with weapon names and level pips"
  - "ResultsScene YOUR BUILD section: color-coded category labels with weapon names and level suffixes"
  - "GameScenePlayer passes serialized loadout to ResultsScene via getLoadout()"
affects:
  - UpgradeCardUI (badge overlay on each card)
  - PauseMenu (loadout section below volume sliders)
  - ResultsScene (build summary section)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Container-relative badge pattern: add Graphics + Text to container using -CARD_W/2 + offset coords"
    - "Serialized loadout pattern: getLoadout() called at game-end and passed to ResultsScene via scene.start data"
    - "Fallback accessor pattern: data?.loadout ?? scene.get('Game')?.upgradeManager?.getLoadout?.()"

key-files:
  created: []
  modified:
    - src/ui/UpgradeCardUI.js
    - src/ui/PauseMenu.js
    - src/scenes/ResultsScene.js
    - src/scenes/GameScenePlayer.js

key-decisions:
  - "Badge in container coordinate space: (-CARD_W/2 + 10, -CARD_H/2 + 10) top-left of rarity band — no overlap with existing name/stat/icon"
  - "PauseMenu PANEL_H expanded to 900 (from 500) to fit 3 columns with up to 3 weapons each below sliders"
  - "ResultsScene receives loadout as serialized data (not live reference) via triggerVictory/playerDeath — avoids coupling to live GameScene state"
  - "ResultsScene has getLoadout() fallback accessor via scene.get('Game') for edge cases where data is missing"

requirements-completed: [WEAPON-01, UPGR-01]

# Metrics
duration: 4min
completed: 2026-03-03
---

# Phase 11 Plan 07: Category Badge UI + Loadout Display Summary

**[K]/[C]/[A] colored badges on upgrade cards, 3-column loadout panel in PauseMenu, and YOUR BUILD section in ResultsScene**

## Performance

- **Duration:** 4 min
- **Started:** 2026-03-03T09:43:13Z
- **Completed:** 2026-03-03T09:47:13Z
- **Tasks:** 2
- **Files modified:** 4

## Accomplishments

- Added [K]/[C]/[A] category badges to `UpgradeCardUI._createCard()`: 44x28 rounded rect in top-left of card band, color-coded (kill=0xCC1111 red, control=0x1188CC cyan, assist=0x118877 teal); only renders when `upgrade.category` is set; heal cards and legacy cards without category skip badge
- Added `_buildLoadout()` to PauseMenu: 3-column layout (Kill/Control/Assist) below volume sliders; weapon names with filled (0xFFFF44 yellow) / empty (0x444444) level pip circles; empty categories show "--- empty ---" placeholder rows; panel expanded to 900px tall to accommodate
- Added "YOUR BUILD" section to ResultsScene: color-coded category labels followed by weapon names with L1/L2/L3 suffixes; positioned between score breakdown and "See you tomorrow!" footer
- Updated `GameScenePlayer.triggerVictory()` and `playerDeath()` to pass `loadout: scene.upgradeManager?.getLoadout?.()` so ResultsScene receives pre-serialized loadout data

## Task Commits

Each task was committed atomically:

1. **Task 1: UpgradeCardUI — category badges [K]/[C]/[A]** - `3ea107e` (feat)
2. **Task 2: PauseMenu loadout panel + ResultsScene build summary** - `4a00c6c` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified

- `src/ui/UpgradeCardUI.js` — Category badge (Graphics + Text) added to card container in `_createCard()`
- `src/ui/PauseMenu.js` — PANEL_H expanded to 900; `_buildLoadout()` method added; called from `_buildUI()`
- `src/scenes/ResultsScene.js` — YOUR BUILD section added after score breakdown lines; reads from `data.loadout`
- `src/scenes/GameScenePlayer.js` — Both result-routing functions now pass `loadout` field via `getLoadout()`

## Decisions Made

- Badge coordinates use container-relative space matching existing card layout constants (CARD_W/2, CARD_H/2); placed in rarity band top-left, no overlap with name/icon/stat
- PauseMenu panel expanded to PANEL_H=900 (was 500) to give enough vertical space for 3 weapon rows per category column below sliders
- Loadout serialized at game-end rather than passed as live reference — avoids depending on GameScene still being active when ResultsScene renders
- Fallback accessor in ResultsScene (`scene.get('Game')?.upgradeManager?.getLoadout?.()`) handles edge cases like dev restarts

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing Critical] Added loadout serialization in GameScenePlayer**
- **Found during:** Task 2 (ResultsScene build summary)
- **Issue:** Plan said "pass upgradeManager reference via scene data" but ResultsScene is a separate Scene instance with no live reference to GameScene's upgradeManager after `scene.start()` destroys GameScene
- **Fix:** Called `getLoadout()` in `triggerVictory()` and `playerDeath()` and passed the result as `loadout` field in scene start data; added fallback accessor in ResultsScene for edge cases
- **Files modified:** `src/scenes/GameScenePlayer.js`, `src/scenes/ResultsScene.js`
- **Verification:** Automated check confirms `getLoadout` present in both files
- **Committed in:** `4a00c6c` (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 missing critical — correctness)
**Impact on plan:** Required deviation: passing a live object reference across scene boundary doesn't work in Phaser. Serialization is the correct pattern. No scope creep.

## Issues Encountered

- None

## User Setup Required

None — no external service configuration required.

## Next Phase Readiness

- All visual category indicators in place: upgrade cards show [K]/[C]/[A] badges, pause screen shows loadout columns, results screen shows final build
- Phase 11 Plan 08 (final plan) can build on this to add slot-full visual on drawer UI or any remaining polish

## Self-Check

**Files exist:**
- `src/ui/UpgradeCardUI.js` — FOUND
- `src/ui/PauseMenu.js` — FOUND
- `src/scenes/ResultsScene.js` — FOUND
- `src/scenes/GameScenePlayer.js` — FOUND
- `.planning/phases/11-weapon-redesign/11-07-SUMMARY.md` — FOUND (this file)

**Commits exist:**
- `3ea107e` — Task 1 (UpgradeCardUI category badges)
- `4a00c6c` — Task 2 (PauseMenu loadout + ResultsScene build summary)

## Self-Check: PASSED

---
*Phase: 11-weapon-redesign*
*Completed: 2026-03-03*
