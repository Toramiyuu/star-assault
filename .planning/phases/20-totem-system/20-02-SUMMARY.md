---
phase: 20-totem-system
plan: 02
subsystem: gameplay
tags: [totem, risk-reward, spawn-surge, rewards, phaser3]

# Dependency graph
requires:
  - phase: 20-totem-system (plan 01)
    provides: "TotemManager core: placement, proximity detection, state machine, visuals"
provides:
  - "6 totem reward types: weapon_upgrade, temp_shield, xp_multiplier, speed_boost, screen_clear, new_weapon"
  - "Spawn surge coordination: WaveManager 3x multiplier during activation"
  - "XP multiplier support in XPManager via scene._totemXPMultiplier"
  - "Full GameScene wiring: TotemManager init + update in game loop"
  - "DebugLogger integration for all totem lifecycle events"
affects: [20-totem-system plan 03, balance-tuning]

# Tech tracking
tech-stack:
  added: []
  patterns: ["Module-level TOTEM_REWARDS array with apply() callbacks for reward dispatch"]

key-files:
  created: []
  modified:
    - "src/systems/TotemManager.js"
    - "src/systems/WaveManager.js"
    - "src/systems/XPManager.js"
    - "src/scenes/GameScene.js"

key-decisions:
  - "weapon_upgrade and new_weapon both use triggerWeaponOnlySelection() — pool filtering handled internally by UpgradeManager"
  - "Spawn surge only affects regular interval spawn path, not crescendo or minAlive enforcement"
  - "DebugLogger uses window.debugLog?.log('GAME', ...) pattern — no .game() shorthand method exists"

patterns-established:
  - "Totem reward pattern: module-level array of {type, label, color, apply(scene)} objects dispatched via seeded random"

requirements-completed: [TOTEM-03, TOTEM-04, TOTEM-05]

# Metrics
duration: 5min
completed: 2026-03-28
---

# Phase 20 Plan 02: Totem Rewards, Spawn Surge, and GameScene Wiring Summary

**6 totem reward types (weapon upgrade, shield barrier, XP surge, hyperdrive, supernova bomb, new weapon) with 3x spawn surge during activation and full GameScene integration**

## Performance

- **Duration:** 5 min
- **Started:** 2026-03-28T07:20:15Z
- **Completed:** 2026-03-28T07:25:43Z
- **Tasks:** 2
- **Files modified:** 4

## Accomplishments
- WaveManager spawn surge: 3x multiplier on regular spawn interval during totem activation
- XPManager totem multiplier: scene-level XP multiplier applied in addXP()
- 6 reward types implemented using existing game systems (UpgradeManager, PlayerStats, XPManager)
- TotemManager fully wired in GameScene create() and update()
- DebugLogger integration for TOTEM_ACTIVATE_START, TOTEM_ACTIVATE_END, TOTEM_REWARD events

## Task Commits

Each task was committed atomically:

1. **Task 1: Spawn surge in WaveManager + XP multiplier in XPManager** - `af5dee4` (feat)
2. **Task 2: Rewards + spawn surge coordination + GameScene wiring + DebugLogger** - `215144d` (feat)

## Files Created/Modified
- `src/systems/WaveManager.js` - Added _totemSpawnMultiplier (default 1.0) and applied to regular spawn interval
- `src/systems/XPManager.js` - Added totem XP multiplier read in addXP() via scene._totemXPMultiplier
- `src/systems/TotemManager.js` - Filled placeholder hooks: _onActivationStart, _onActivationEnd, _grantReward; added TOTEM_REWARDS array with 6 reward types
- `src/scenes/GameScene.js` - Import TotemManager, instantiate after groundDrops, call update() after waveManager, initialize _totemXPMultiplier

## Decisions Made
- weapon_upgrade and new_weapon both call triggerWeaponOnlySelection() since UpgradeManager handles pool filtering internally
- Spawn surge only affects regular interval-based spawning (not crescendo or minAlive enforcement)
- Used window.debugLog?.log('GAME', ...) instead of plan's window.debugLog?.game() which doesn't exist on DebugLogger

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] DebugLogger API mismatch**
- **Found during:** Task 2 (TotemManager DebugLogger integration)
- **Issue:** Plan specified `window.debugLog?.game('TOTEM_ACTIVATE_START', ...)` but DebugLogger has no `.game()` method. The correct API is `.log('GAME', message, context)`.
- **Fix:** Used `window.debugLog?.log('GAME', ...)` for all three logging calls
- **Files modified:** src/systems/TotemManager.js
- **Verification:** Module imports successfully, build passes
- **Committed in:** 215144d (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 bug)
**Impact on plan:** Trivial API correction. No scope creep.

## Issues Encountered
- Vite build initially failed due to stale dist directory (ENOTEMPTY) — resolved with --emptyOutDir flag. Not a code issue.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Totem system is fully functional: placement, proximity, activation, spawn surge, rewards, visuals
- Plan 03 can add minimap totem markers, sound effects, and visual polish
- All 6 reward types use existing game systems — no new dependencies introduced

## Self-Check: PASSED

- All 4 modified files exist on disk
- Commit af5dee4 (Task 1) verified in git log
- Commit 215144d (Task 2) verified in git log

---
*Phase: 20-totem-system*
*Completed: 2026-03-28*
