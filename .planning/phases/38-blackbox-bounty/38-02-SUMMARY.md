---
phase: 38-blackbox-bounty
plan: 02
subsystem: gameplay
tags: [blackbox, bounty, reward-ui, stacking, weapon-skip, stat-boost, ability, drone, phaser3]

# Dependency graph
requires:
  - phase: 38-blackbox-bounty-01
    provides: "BlackboxManager with spawn/pickup/carry/decode lifecycle and 'blackboxDecoded' event"
  - phase: 33-ship-debris
    provides: "DroneManager with drone assembly, orbit, firing, and expiry pipeline"
provides:
  - "12-entry REWARD_POOL with common/rare/legendary rewards across weapon/stat/ability/drone types"
  - "Stacking multiplier: 1 box=3 options, 2 boxes=5 options, 3 boxes=7 options+guaranteed legendary"
  - "Reward selection UI overlay with game pause, clickable cards, keyboard shortcuts (1-7)"
  - "Weapon skip reward using lowest-level weapon upgrade pattern from WarpRiftManager"
  - "Stat boost rewards via playerStats addPercent/addFlat for damage/speed/health/fireRate"
  - "Ability rewards: magnet range doubling, area nuke screen-clear, legendary Phase Shift invulnerability"
  - "DroneManager.spawnRewardDrone() public API with configurable extended lifespan (120s)"
  - "Complete Blackbox Bounty system operational end-to-end"
affects: [phase-c-completion, performance-monitoring]

# Tech tracking
tech-stack:
  added: []
  patterns: ["Reward card UI with Container cleanup pattern", "spawnTime offset trick for extended drone lifespan", "Scene-level bonus properties for blackbox stat rewards"]

key-files:
  created: []
  modified: [src/systems/BlackboxManager.js, src/systems/DroneManager.js, src/scenes/GameScene.js]

key-decisions:
  - "Weapon skip reward follows exact _applyRiftWeaponUpgrade pattern from GameScene — lowest-level weapon +1 level, all max = 500 bonus XP fallback"
  - "Stat boost rewards applied via playerStats.addPercent/addFlat for permanent effect — not scene-level multipliers"
  - "Extended drone lifespan achieved by offsetting spawnTime forward so age check yields longer real duration"
  - "DroneManager.spawnRewardDrone() as public API rather than inline spawn in BlackboxManager — follows SRP"
  - "Reward UI uses Container for grouped cleanup + separate overlay Graphics for depth ordering"

patterns-established:
  - "Reward card UI pattern: Container + overlay + interactive zones + keyboard shortcuts for selection"
  - "spawnTime offset for extended entity lifespans without modifying expiry check logic"

requirements-completed: [BBOX-04, BBOX-05, PERF-01, PERF-02, PERF-03]

# Metrics
duration: 11min
completed: 2026-03-29
---

# Phase 38 Plan 02: Blackbox Bounty Rewards Summary

**12-reward pool with 3-tier stacking multiplier (3/5/7+legendary options), card selection UI, weapon/stat/ability/drone rewards, and DroneManager.spawnRewardDrone() API**

## Performance

- **Duration:** 11 min
- **Started:** 2026-03-29T07:09:44Z
- **Completed:** 2026-03-29T07:20:27Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments
- 12-entry REWARD_POOL spanning 3 rarity tiers (common, rare, legendary) and 4 reward types (weapon, stat, ability, drone)
- Stacking multiplier correctly scales options: 1 box=3, 2 boxes=5, 3 boxes=7 with guaranteed legendary at 3-stack
- Full reward selection UI with darkened overlay, colored card borders, rarity labels, keyboard shortcuts (1-7), hover effects, and legendary pulsing gold animation
- All 4 reward types functional: weapon level skip (follows WarpRift pattern), stat boosts via playerStats, abilities (magnet double/area nuke/Phase Shift), and extended-lifespan reward drones
- DroneManager.spawnRewardDrone() public API with configurable lifespan (default 120s = 2x normal)
- GameScene 'blackboxDecoded' event fully wired to reward generation and UI display

## Task Commits

Each task was committed atomically:

1. **Task 1: Reward pool, stacking multiplier, selection UI, and reward application** - `b39fd08` (feat)
2. **Task 2: Visual verification and FPS performance check** - verification only, no code changes

## Files Created/Modified
- `src/systems/BlackboxManager.js` - Added REWARD_POOL (12 entries), _generateRewardOptions() stacking logic, _showRewardUI() card overlay, _applyReward() routing to weapon/stat/ability/drone handlers, _closeRewardUI() cleanup (1217 lines total)
- `src/systems/DroneManager.js` - Added spawnRewardDrone() public API with configurable lifespan via spawnTime offset (638 lines total)
- `src/scenes/GameScene.js` - Wired 'blackboxDecoded' event to _generateRewardOptions() + _showRewardUI() instead of log-only stub

## Decisions Made
- Weapon skip follows the exact same _applyRiftWeaponUpgrade() pattern: find lowest-level owned weapon, bump by N levels, fallback to 500 bonus XP if all max
- Stat boosts use playerStats.addPercent/addFlat for permanent effect through the existing stat pipeline (not custom scene-level multipliers)
- Extended drone lifespan uses spawnTime offset trick: set spawnTime to (now + 60s) so age check yields 120s real lifespan without modifying DroneManager expiry logic
- Reward UI uses Phaser Container for grouped cleanup plus separate overlay Graphics for correct depth layering
- DroneManager.spawnRewardDrone() exposed as public API for SRP — BlackboxManager doesn't need to know drone internals

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
- Pre-existing CameraFXManager error (this._redTintFx.tint is not a function) caused game freeze during runtime verification when player took damage. This is unrelated to the blackbox system and exists independently. Logged to deferred-items.md.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Complete Blackbox Bounty system operational end-to-end: drop -> pickup -> carry -> decode -> reward selection -> application
- Phase 38 (System 9: Blackbox Bounty) is fully implemented across 2 plans
- Ready for Phase 39 (Weapon Fusion) or Phase 40 (Time Dilation)
- Pre-existing CameraFXManager.updateHealthVignette error should be addressed in a future bugfix pass

## Self-Check: PASSED

- [x] src/systems/BlackboxManager.js exists (1217 lines)
- [x] src/systems/DroneManager.js exists (638 lines)
- [x] .planning/phases/38-blackbox-bounty/38-02-SUMMARY.md exists
- [x] Commit b39fd08 found (Task 1)
- [x] Build passes (vite build exit 0)

---
*Phase: 38-blackbox-bounty*
*Completed: 2026-03-29*
