---
phase: 11-weapon-redesign
plan: 06
subsystem: scenes
tags: [weapon-selection, starter-select, game-scene, passive-cc-retirement, ui]

# Dependency graph
requires:
  - phase: 11-weapon-redesign
    plan: 01
    provides: "K01-K08 Kill weapon card definitions; killSlots Map in UpgradeManager"
  - phase: 11-weapon-redesign
    plan: 02
    provides: "KillWeaponBase; K01-K04 weapon behavior classes"
  - phase: 11-weapon-redesign
    plan: 03
    provides: "K05-K08 weapon behavior classes; KILL_WEAPON_REGISTRY; triggerActive()"
  - phase: 11-weapon-redesign
    plan: 04
    provides: "C01-C04 Control weapon classes"
  - phase: 11-weapon-redesign
    plan: 05
    provides: "ControlWeaponBase; C05-C08 Control weapon classes; CONTROL_WEAPON_REGISTRY"
provides:
  - "StarterSelectScene: 3-card RNG Kill weapon selection screen before each run"
  - "MenuScene routes to StarterSelectScene (not directly to GameScene)"
  - "StarterSelectScene registered in main.js Phaser scene array"
  - "GameScene reads starterKillId from scene data; activates chosen Kill weapon at level 1"
  - "PassiveCCManager retired — instantiation commented out; update()/destroy()/notifyPlayerDamaged() calls removed"
  - "PA01-PA09 passive CC cards excluded from UpgradeManager drawCards() pool"
  - "Mobile ACT button: orange circle at bottom-right, pointerdown triggers weaponManager.triggerActive()"
affects:
  - MenuScene (routing change)
  - GameScene (starter weapon wiring, PassiveCCManager removal, ACT button)
  - UpgradeManager (PA card filter)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Daily-seed pattern: Math.floor(Date.now()/86400000) for stable-within-day RNG in StarterSelectScene"
    - "Mulberry32 local closure RNG — same function as main SeededRandom.js, local copy for scene isolation"
    - "Fisher-Yates shuffle with seeded RNG — shuffleSeeded() for deterministic card draw"
    - "Phaser Container card pattern: hitArea rectangle on container enables setInteractive on layered graphics"
    - "Zone-based touch button: this.add.zone() with setInteractive() for ACT button hit area"
    - "Comment-out retirement pattern: PassiveCCManager lines commented with // retired note, file kept for reference"

key-files:
  created:
    - src/scenes/StarterSelectScene.js
  modified:
    - src/scenes/MenuScene.js
    - src/main.js
    - src/scenes/GameScene.js
    - src/systems/UpgradeManager.js

key-decisions:
  - "StarterSelectScene uses daily seed (Date.now()/86400000) — offers same 3 weapons within one day's session; different each day"
  - "Fallback starterKillId = 'K01' in GameScene for dev/debug mode (bypass StarterSelectScene)"
  - "PassiveCCManager file kept on disk (not deleted); instantiation/update/destroy calls commented out with retirement comment"
  - "PA01-PA09 excluded from UpgradeManager drawCards() by id.startsWith('PA') || type==='passiveCC' filter"
  - "Mobile ACT button uses Phaser Zone for hit area (larger than visual circle for easier mobile tapping)"
  - "upgradeManager.scene = this set immediately after construction (was already set via constructor, explicit set ensures consistency)"

requirements-completed: [WEAPON-01, UPGR-01]

# Metrics
duration: 5min
completed: 2026-03-03
---

# Phase 11 Plan 06: StarterSelectScene + GameScene Integration Summary

**3-card Kill weapon selection screen before each run; GameScene activates chosen starter weapon; PassiveCCManager retired**

## Performance

- **Duration:** 5 min
- **Started:** 2026-03-03T09:12:29Z
- **Completed:** 2026-03-03T09:17:57Z
- **Tasks:** 2
- **Files modified:** 5 (1 created, 4 modified)

## Accomplishments

- Created `StarterSelectScene.js`: daily-seeded RNG draws 3 unique Kill weapon cards from UPGRADES; card UI with dark rounded rect, [K] badge, weapon name, LEVEL 1 label, L1 description, synergy hint; selection highlights card (white border), dims others (0.4 alpha); START RUN button fades in with pulse tween; routes to 'Game' with { starterKillId, seed, dev }
- Updated `MenuScene.js`: both pointerdown (canPlay) and keydown-D (dev bypass) handlers now route to 'StarterSelectScene' instead of 'Game' directly
- Updated `main.js`: imported StarterSelectScene, inserted after MenuScene in Phaser scene array
- Updated `GameScene.js`: reads `data.starterKillId` (fallback 'K01'); calls `weaponManager.activateKill(starterKillId, 1, this)` + seeds `upgradeManager.killSlots`; PassiveCCManager instantiation, `init()`, `update()`, `destroy()`, and `notifyPlayerDamaged()` all removed/commented; `_createActButton()` adds orange mobile ACT button at bottom-right
- Updated `UpgradeManager.js`: `drawCards()` filter now excludes all PA-prefixed cards and `passiveCC` type — passive CC auras can never appear in upgrade draws

## Task Commits

Each task was committed atomically:

1. **Task 1: StarterSelectScene + MenuScene routing + main.js registration** - `ecaa13b` (feat)
2. **Task 2: GameScene — starter Kill weapon wiring, PassiveCCManager retirement, active button** - `b62dbe9` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified

- `src/scenes/StarterSelectScene.js` — New 3-card weapon picker with daily-seed RNG, card highlight UI, START RUN button
- `src/scenes/MenuScene.js` — Play button + D key now route to StarterSelectScene
- `src/main.js` — StarterSelectScene imported and registered in Phaser scene array
- `src/scenes/GameScene.js` — starterKillId wiring, PassiveCCManager retirement, mobile ACT button
- `src/systems/UpgradeManager.js` — PA card exclusion filter in drawCards()

## Decisions Made

- Daily seed for StarterSelectScene ensures stable 3-card offer within a day's session; changes next day
- PassiveCCManager file preserved on disk for reference; all call sites commented out with retirement note
- PA01-PA09 excluded by both id prefix and type check for belt-and-suspenders safety
- Mobile ACT button uses Zone (larger hitArea than visual) to improve touch accuracy on mobile

## Deviations from Plan

None — plan executed exactly as written. Both tasks completed with all specified files, routing changes, wiring, retirement, and button creation matching the plan spec.

## Issues Encountered

- None

## User Setup Required

None — no external service configuration required.

## Next Phase Readiness

- Phase 11 Plan 06 is the final integration plan — StarterSelectScene is now the primary entry point to each run
- Kill weapons are active from wave 1 with the chosen starter
- UpgradeManager drawCards correctly excludes PA passive CC auras
- F key + mobile ACT button fire active weapons (K05 Ripcord, K06 Molt, C03-C08 active types)
- Phase 11 complete: data layer (01) + Kill weapons K01-K04 (02) + K05-K08 (03) + Control C01-C04 (04) + C05-C08 (05) + integration (06)

## Self-Check

**Files exist:**
- `src/scenes/StarterSelectScene.js` — FOUND
- `src/scenes/MenuScene.js` — FOUND
- `src/main.js` — FOUND
- `src/scenes/GameScene.js` — FOUND
- `src/systems/UpgradeManager.js` — FOUND
- `.planning/phases/11-weapon-redesign/11-06-SUMMARY.md` — FOUND

**Commits exist:**
- `ecaa13b` — Task 1 (StarterSelectScene + MenuScene + main.js)
- `b62dbe9` — Task 2 (GameScene wiring + PassiveCCManager retirement + ACT button)

## Self-Check: PASSED

---
*Phase: 11-weapon-redesign*
*Completed: 2026-03-03*
