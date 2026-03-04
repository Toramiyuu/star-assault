---
phase: 13-survivor-io-weapon-overhaul
plan: 03
subsystem: ui
tags: [phaser3, weapons, input, facingAngle, starterSelect]

# Dependency graph
requires:
  - phase: 13-02
    provides: "40-weapon UPGRADES array (W01-W40, type='weapon'); weaponSlots/ownedUpgrades Maps in UpgradeManager"
provides:
  - "GameScene has no ACT button — _createActButton() removed, _actBtn is gone"
  - "F key no longer triggers weapon activation in GameScene"
  - "scene.facingAngle initialized to -Math.PI/2 in GameScene.create()"
  - "GameScenePlayer.handleInput() updates scene.facingAngle from keyboard and touch movement"
  - "StarterSelectScene draws 3 cards from all 40 weapons (type='weapon'), not kill-only"
  - "Starter weapon wired into both weaponSlots and ownedUpgrades after selection"
affects: [13-04, 13-05, 13-06, 13-07, 13-08, 13-09]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "facingAngle pattern: scene.facingAngle = Math.atan2(moveY, moveX), initialized to -PI/2, updated only when moving (preserves last-known direction when stationary)"
    - "starterWeaponId flow: StarterSelectScene -> GameScene via scene.start() data, wired into weaponManager.addWeapon() + upgradeManager.weaponSlots + upgradeManager.ownedUpgrades"

key-files:
  created: []
  modified:
    - src/scenes/GameScene.js
    - src/scenes/GameScenePlayer.js
    - src/scenes/StarterSelectScene.js

key-decisions:
  - "facingAngle initialized before any weapon fires (GameScene.create() early init guards against W10-W15 reading undefined on first frame)"
  - "StarterSelectScene: no exclusions from 40-weapon pool — all weapons are suitable for wave 1 in Survivor.io auto-fire paradigm (unlike K08 which was excluded from kill-weapon selection)"
  - "StarterSelectScene card accent colors now match weapon rarity (common=green, rare=blue, epic=purple) instead of uniform KILL_RED"
  - "Sandbox dev panel killSlots references left intact — legacy stubs per Phase 13 decision, not part of main game flow"

patterns-established:
  - "facingAngle update pattern: compute moveX/moveY from both kb+touch at end of handleInput(), update scene.facingAngle only when |move|>0.01 (keeps stationary direction stable)"

requirements-completed: [WEAPON-OVERHAUL-01, WEAPON-OVERHAUL-04]

# Metrics
duration: 6min
completed: 2026-03-04
---

# Phase 13 Plan 03: GameScene / GameScenePlayer / StarterSelectScene Auto-Fire Wiring Summary

**ACT button fully removed from GameScene; scene.facingAngle tracking added to handleInput(); StarterSelectScene draws from all 40 weapons and passes starterWeaponId**

## Performance

- **Duration:** ~6 min
- **Started:** 2026-03-04T09:23:03Z
- **Completed:** 2026-03-04T09:29:10Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments

- Removed _createActButton(), _flashActButtonPassive(), F-key triggerActive() block from GameScene — no ACT button for auto-fire paradigm
- Added this.facingAngle = -Math.PI/2 init in GameScene.create() so directional weapons (W10-W15) never read undefined on first frame
- GameScenePlayer.handleInput() now computes a unified moveX/moveY from keyboard or touch and calls Math.atan2 to update scene.facingAngle only when the player is moving (stationary keeps last-known direction)
- StarterSelectScene pool changed from category=kill to type=weapon, now drawing from all 40 W-series weapons
- StarterSelectScene passes starterWeaponId to GameScene; GameScene wires it into weaponManager.addWeapon() + upgradeManager.weaponSlots + upgradeManager.ownedUpgrades (both Maps, per plan requirement)
- Card visuals updated: [K] badge replaced with rarity label (COMMON/RARE/EPIC), accent colors now match weapon rarity

## Task Commits

Each task was committed atomically:

1. **Task 1: Remove ACT button + F key from GameScene; add facingAngle init and starter weapon wiring** - `3c0b860` (feat)
2. **Task 2: Add facingAngle tracking to GameScenePlayer.handleInput() + update StarterSelectScene** - `436343d` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified

- `src/scenes/GameScene.js` - Removed _createActButton()/_flashActButtonPassive()/F-key block; added facingAngle init; starterWeaponId wiring
- `src/scenes/GameScenePlayer.js` - handleInput() computes moveX/moveY and updates scene.facingAngle
- `src/scenes/StarterSelectScene.js` - Full weapon pool filter; starterWeaponId passthrough; rarity-colored cards

## Decisions Made

- facingAngle initialized to -Math.PI/2 (facing up) before any weapon fires — prevents directional weapons from reading undefined on frame 1
- No weapon exclusions in StarterSelectScene — all 40 weapons are valid starters in auto-fire mode (unlike K08/K03 kill-weapon exclusions which were specific to manual-activation mechanics)
- Card accent colors changed to rarity-based (common green / rare blue / epic purple) since the kill-category red no longer applies
- Sandbox dev panel killSlots references left intact — legacy stubs per Phase 13 architectural decision, not touched by this plan

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Plans 13-04 and 13-05 can now safely use scene.facingAngle to implement directional weapon behavior (W10-W15)
- StarterSelectScene correctly draws from the full weapon pool and passes the chosen weapon ID through to GameScene
- GameScene correctly registers the starter weapon in both weaponSlots and ownedUpgrades so UpgradeManager slot-cap logic works correctly from the first level-up
- Build verified clean (npm run build passes, 78 modules, no errors)

---
*Phase: 13-survivor-io-weapon-overhaul*
*Completed: 2026-03-04*
