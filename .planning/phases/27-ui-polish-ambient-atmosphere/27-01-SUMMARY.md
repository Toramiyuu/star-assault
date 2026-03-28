---
phase: 27-ui-polish-ambient-atmosphere
plan: 01
subsystem: ui
tags: [phaser-text, css-animation, combo-counter, xp-bar, tween]

requires:
  - phase: 26-game-feel
    provides: CameraFXManager flash/shake presets, damage numbers
provides:
  - Kill combo counter system (ComboCounter.js) with color escalation
  - XP bar smooth CSS tween animation
  - Level-up celebration (flash, bounce, particle burst)
affects: [27-ui-polish-ambient-atmosphere]

tech-stack:
  added: []
  patterns: [Phaser Text pinned to camera for game-world HUD, CSS animation classes with animationend cleanup, dirty-flag DOM write optimization]

key-files:
  created: [src/systems/ComboCounter.js]
  modified: [src/systems/HUD.js, src/utils/CombatUtils.js, src/scenes/GameScene.js, src/systems/XPManager.js, index.html]

key-decisions:
  - "ComboCounter uses Phaser.Text (not DOM) because it's game-world feedback that should respect camera scroll"
  - "XP bar 200ms smooth fill already handled by CSS transition on #xp-fill — no JS tween needed"
  - "Level-up particles use Phaser Graphics circles with ADD blend mode for lightweight green/white burst"

patterns-established:
  - "CSS animation class pattern: add class, listen animationend, remove class — prevents stale animation state"
  - "Dirty-flag DOM optimization: cache last-written value, skip DOM write when unchanged"

requirements-completed: [UIPOL-01, UIPOL-02]

duration: 5min
completed: 2026-03-28
---

# Phase 27 Plan 01: Kill Combo Counter & XP Bar Celebration Summary

**Kill combo counter with white-to-red color escalation at x2-x20+ and XP bar level-up celebration with flash, bounce, and particle burst**

## Performance

- **Duration:** 5 min
- **Started:** 2026-03-28T15:43:49Z
- **Completed:** 2026-03-28T15:49:03Z
- **Tasks:** 2
- **Files modified:** 6

## Accomplishments
- ComboCounter system tracks rapid kills within 1s window, displays x2+ with color escalation (white -> yellow -> orange -> red at x20+)
- Scale-bounce tween on each combo increment, 400ms fade-out after 1.5s of inactivity
- XP bar dirty-flag optimization eliminates per-frame DOM writes when XP hasn't changed
- Level-up celebration: white flash CSS animation on XP fill, scaleY bounce on XP track, 10 green/white Phaser circle particles bursting upward

## Task Commits

Each task was committed atomically:

1. **Task 1: Kill combo counter system** - `e23c4a9` (feat)
2. **Task 2: XP bar smooth tween and level-up celebration** - `5808492` (feat)

## Files Created/Modified
- `src/systems/ComboCounter.js` - New kill combo tracking and display manager
- `src/systems/HUD.js` - Added dirty-flag XP tracking and levelUpCelebration() method
- `src/utils/CombatUtils.js` - Wired comboCounter.recordKill() into killEnemy()
- `src/scenes/GameScene.js` - ComboCounter instantiation in create() and cleanup in shutdown()
- `src/systems/XPManager.js` - Wired hud.levelUpCelebration() into onLevelUp()
- `index.html` - Added xpLevelUp and xpBounce CSS keyframe animations

## Decisions Made
- ComboCounter uses Phaser.Text (not DOM) — it's game-world feedback that should respect camera scroll and depth sorting
- XP bar smooth fill was already working via CSS `transition: width 0.2s ease-out` — no JS tween overlay needed
- Level-up particles use lightweight Phaser Graphics circles with ADD blend mode rather than ParticleManager to avoid budget impact

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Combo counter and XP bar celebration are wired and functional
- Ready for 27-02 (ambient space effects) and 27-03 (remaining UI polish)

## Self-Check: PASSED

All 6 files verified present. Both commits (e23c4a9, 5808492) verified in git log.

---
*Phase: 27-ui-polish-ambient-atmosphere*
*Completed: 2026-03-28*
