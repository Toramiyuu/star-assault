---
phase: 16-hud-audit-landscape-layout
plan: 01
subsystem: ui
tags: [phaser3, scrollFactor, hud, camera, viewport-pinning]

requires:
  - phase: 15-camera-follow-world-bounds
    provides: Camera follow + world bounds (creates the drift problem this plan fixes)
provides:
  - HUD overlay elements pinned to camera viewport via setScrollFactor(0)
  - Hardcoded 1080x1920 portrait dimensions eliminated from XPManager and UpgradeCardUI
  - Smoke test verifying HUD pinning at world corners
affects: [17-weapon-vfx, 18-boss-fight-rebalance]

tech-stack:
  added: []
  patterns: [setScrollFactor(0) on all depth >= 99 display objects, GAME.WIDTH/HEIGHT for viewport dimensions]

key-files:
  created:
    - tests/smoke/hud-no-drift.test.js
  modified:
    - src/systems/XPManager.js
    - src/ui/UpgradeCardUI.js
    - src/entities/AAXBossEffects.js
    - src/entities/AAXBossHornMode.js
    - src/entities/AAXBoss.js

key-decisions:
  - "All standalone Phaser display objects at depth >= 300 in UpgradeCardUI get individual setScrollFactor(0) calls"
  - "Container.setScrollFactor(0) handles children in Phaser 3 so container children don't need individual calls"
  - "FURY MODE text Y positions converted from hardcoded 800/680 to GAME.HEIGHT * 0.74/0.63 fractions"

patterns-established:
  - "setScrollFactor(0) audit pattern: any full-screen overlay/flash must chain .setScrollFactor(0) after creation"
  - "Smoke test pattern for HUD drift: teleport player to world corners, check scrollFactor on depth >= 99 objects"

requirements-completed: [LAND-03]

duration: 7min
completed: 2026-03-28
---

# Phase 16 Plan 01: HUD Audit & Landscape Layout Summary

**Camera-pinned all gameplay overlays (XP flash, upgrade cards, boss effects) via setScrollFactor(0) and eliminated hardcoded 1080x1920 portrait dimensions**

## Performance

- **Duration:** 7 min
- **Started:** 2026-03-28T05:10:10Z
- **Completed:** 2026-03-28T05:18:00Z
- **Tasks:** 2
- **Files modified:** 6

## Accomplishments
- Created smoke test verifying HUD elements stay pinned at two world corners (top-left and bottom-right)
- Fixed 14 standalone display objects in UpgradeCardUI missing setScrollFactor(0)
- Fixed XPManager ship evolve flash using hardcoded 1080x1920 instead of GAME.WIDTH/HEIGHT
- Added setScrollFactor(0) to 5 boss effect overlays/text in AAXBossEffects and AAXBossHornMode
- Converted hardcoded Y positions in FURY MODE text to GAME.HEIGHT fractions

## Task Commits

Each task was committed atomically:

1. **Task 1: Create HUD-no-drift smoke test** - `c5ce266` (test)
2. **Task 2: Fix setScrollFactor(0) and hardcoded dimensions** - `75a5378` (feat)

## Files Created/Modified
- `tests/smoke/hud-no-drift.test.js` - Puppeteer smoke test checking scrollFactor at world corners + DOM #hud-top position
- `src/systems/XPManager.js` - Replaced fillRect(0,0,1080,1920) with GAME.WIDTH/HEIGHT
- `src/ui/UpgradeCardUI.js` - Added setScrollFactor(0) to overlay, labels, images, containers, buttons (14 calls total)
- `src/entities/AAXBossEffects.js` - setScrollFactor(0) on phase2 dark overlay, white flash, TRANSFORMATION text, phase announce text
- `src/entities/AAXBossHornMode.js` - setScrollFactor(0) on "YOU'LL BE LUCKY!" text and defeat text
- `src/entities/AAXBoss.js` - FURY MODE text Y converted to GAME.HEIGHT fractions

## Decisions Made
- All standalone objects in UpgradeCardUI get individual setScrollFactor(0) since Phaser 3 does not propagate scroll factor from scene to children
- Container children inherit the container's scrollFactor, so only the container itself needs the call
- Boss HUD (AAXBossHUD.js) already had setScrollFactor(0) from prior implementation, no changes needed

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
- Flaky HMR navigation error during test run (external file modification triggered Vite HMR reload mid-test) - resolved by waiting for HMR to settle

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- All gameplay overlay/flash effects are now camera-pinned
- Ready for Phase 16 Plan 02 (DOM HUD layout/landscape adjustments)
- Boss bullet bounds remain using GAME dimensions (deferred to Phase 18 per STATE.md decision)

## Self-Check: PASSED

All 6 files verified present. Both commit hashes (c5ce266, 75a5378) found in git log.

---
*Phase: 16-hud-audit-landscape-layout*
*Completed: 2026-03-28*
