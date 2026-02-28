---
phase: 04-floating-text-polish
plan: 02
subsystem: ui
tags: [phaser3, animation, tween, muzzle-flash, upgrade-cards, sprite-animation]

# Dependency graph
requires:
  - phase: 04-00
    provides: smoke test scaffold for verifying no JS errors

provides:
  - Bottom-up card slide entrance with Back.easeOut overshoot and 80ms stagger (UpgradeCardUI.js)
  - Slide-down exit for unselected cards (Quad.easeIn to GAME.HEIGHT + CARD_H/2)
  - Shot_001-008 sprite sequence loaded as cp_shot_1..8 (PreloadScene.js)
  - Directional muzzle flash at barrel tip using 8-frame Shot sprite animated over 80ms (WeaponManager.js)

affects: [05-game-feel, weapon-systems, upgrade-ui]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - Bottom-up slide-in tween pattern: container spawns at GAME.HEIGHT + CARD_H/2, tweens y to finalY with Back.easeOut
    - Slide-down exit pattern: y tween to GAME.HEIGHT + CARD_H/2 with Quad.easeIn ensures cards fully leave viewport
    - Barrel-tip muzzle flash: normalize vx/vy, offset 30px along velocity direction, rotate image to match angle
    - Frame-step animation without spritesheet: delayedCall chain calling setTexture() for each frame number

key-files:
  created: []
  modified:
    - src/ui/UpgradeCardUI.js
    - src/scenes/PreloadScene.js
    - src/systems/WeaponManager.js

key-decisions:
  - "Card entrance spawns at (x, GAME.HEIGHT + CARD_H/2) — correct X from start, y-slide only; 250ms duration, 80ms stagger, Back.easeOut"
  - "Card exit targets y = GAME.HEIGHT + CARD_H/2 with Quad.easeIn — matches spawn position, cards fully leave screen bottom"
  - "Shot sprites loaded from Boss_01/Effects_Sprites/ — same craftpix pack already in use, no new asset dependency"
  - "Muzzle flash offset 30px along normalized velocity — positions flash at barrel tip without needing weapon-specific config"
  - "len < 1 guard on velocity prevents NaN coordinates for edge-case zero-velocity calls"

patterns-established:
  - "Bottom-up card slide: container y = GAME.HEIGHT + CARD_H/2 at spawn, tween y to finalY with Back.easeOut overshoot"
  - "Barrel-tip offset: normalize velocity vector, multiply by barrel length (30px), add to bullet spawn position"
  - "Frame animation via delayedCall: loop frame 2..N calling setTexture, final call destroys image after FRAME_DUR*N ms"

requirements-completed: [POL-01]

# Metrics
duration: 2min
completed: 2026-02-28
---

# Phase 04 Plan 02: Floating Text Polish — Card Animation + Muzzle Flash Summary

**Bottom-up staggered card slide with Back.easeOut bounce replaces right-slide entrance; muzzle flash moved to barrel tip using 8-frame Shot sprite rotated to match bullet direction**

## Performance

- **Duration:** 2 min
- **Started:** 2026-02-28T02:22:10Z
- **Completed:** 2026-02-28T02:24:23Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments
- Level-up cards now slide in from screen bottom with 80ms stagger between cards and ~10px overshoot bounce (Back.easeOut), giving a satisfying "dealing cards" feel
- Unselected cards exit by sliding back down off-screen (Quad.easeIn) instead of fading to invisible — fully leaves viewport with no partial visibility
- Muzzle flash repositioned from ship center to barrel tip 30px along bullet velocity direction, rotates to match travel angle
- Static white circle replaced with 8-frame Shot_001-008 sprite sequence animating over 80ms — direction-correct visual feedback for every weapon that uses spawnBullet()

## Task Commits

Each task was committed atomically:

1. **Task 1: Card slide-in from bottom** - `d06a94a` (feat)
2. **Task 2: Muzzle flash fix — Shot sprite sequence at barrel tip** - `008f969` (fix)

**Plan metadata:** (docs commit below)

## Files Created/Modified
- `src/ui/UpgradeCardUI.js` - Container spawn changed to bottom-edge, entrance tween targets y (250ms/80ms stagger/Back.easeOut), exit tweens to GAME.HEIGHT + CARD_H/2 with Quad.easeIn
- `src/scenes/PreloadScene.js` - Added loop loading Shot_001-008 from Boss_01/Effects_Sprites/ as cp_shot_1..8
- `src/systems/WeaponManager.js` - spawnMuzzleFlash rewritten: vx/vy params, barrel-tip offset computation, 8-frame sprite animation, len guard; call site updated to pass vx/vy

## Decisions Made
- Card exit uses `y: GAME.HEIGHT + CARD_H / 2` matching spawn position — ensures cards fully slip off-screen bottom with no leftover partial visibility
- Shot sprites reuse existing Boss_01 Effects_Sprites already on disk in the craftpix pack — no new asset download required
- Barrel offset of 30px chosen to visually reach gun nozzle without needing per-weapon configuration

## Deviations from Plan

None — plan executed exactly as written.

## Issues Encountered
None — Shot sprite assets confirmed present at `assets/craftpix-981156-space-shooter-game-kit/Boss-spaceship-game-sprites/PNG/Boss_01/Effects_Sprites/Shot_001-008.png`. Smoke test passed after both tasks.

## User Setup Required
None — no external service configuration required.

## Next Phase Readiness
- POL-01 complete: upgrade card visual feedback loop polished with bottom-slide entrance
- Muzzle flash bug fix complete: all weapons using spawnBullet() now get directional barrel-tip flash
- Phase 04 Plan 03 (final plan) can proceed — floating text and combat polish foundation is solid

---
*Phase: 04-floating-text-polish*
*Completed: 2026-02-28*
