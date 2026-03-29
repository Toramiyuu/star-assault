---
phase: 38-blackbox-bounty
plan: 01
subsystem: gameplay
tags: [blackbox, bounty, scan-station, carry-penalty, decode, death-drop, minimap, phaser3]

# Dependency graph
requires:
  - phase: 37-warp-rift
    provides: "WarpRiftManager pattern for self-contained Graphics-based system managers"
  - phase: 36-beacon-network
    provides: "BeaconManager pattern for scene-level penalty properties (beaconSpawnReduction)"
provides:
  - "BlackboxManager with spawn/pickup/carry/decode/death-drop lifecycle"
  - "BLACKBOX constant block with all tuning values"
  - "4 scan stations at map quadrant positions with procedural visuals and minimap dots"
  - "scene.blackboxSpawnBonus, blackboxSpeedPenalty, blackboxAggroMult penalty properties"
  - "'blackboxDecoded' event for Plan 02 reward UI"
  - "Boss death hooks (AreaBoss, legacy, AAX) all spawn blackboxes"
  - "Elite kill 10% blackbox drop via killEnemy pipeline"
affects: [38-02-PLAN, reward-ui, boss-drops]

# Tech tracking
tech-stack:
  added: []
  patterns: ["Scene-level penalty properties pattern (blackboxSpawnBonus/SpeedPenalty/AggroMult)", "WaveManager spawn interval division for spawn rate bonus"]

key-files:
  created: [src/systems/BlackboxManager.js]
  modified: [src/config/constants.js, src/scenes/GameScene.js, src/scenes/GameSceneDevTools.js, src/scenes/GameScenePlayer.js, src/utils/CombatUtils.js, src/entities/Boss.js, src/entities/AAXBossHornMode.js, src/systems/BossManager.js, src/systems/MinimapManager.js, src/systems/WaveManager.js]

key-decisions:
  - "Scan station positions at 25%/75% of WORLD.WIDTH/HEIGHT for even quadrant distribution"
  - "Speed penalty applied at handleInput() level via multiplicative bbPenalty — integrates with existing PlayerStats without modifying it"
  - "Spawn rate bonus applied by dividing WaveManager spawn interval by (1 + bonus) — same division pattern as totemSpawnMultiplier"
  - "AAX boss blackbox drop placed in AAXBossHornMode.defeatBoss() where sprite is still alive (not BossManager.onAAXBossDefeated where it's already null)"
  - "Death drops offset horizontally by 25px each so multiple boxes don't overlap perfectly"

patterns-established:
  - "Scene penalty property pattern: system sets scene.xxxPenalty per frame, consumers read it independently (zero-coupling)"
  - "WaveManager spawn rate multiplier: divide spawn interval by multiplier factor for faster spawns"

requirements-completed: [BBOX-01, BBOX-02, BBOX-03, BBOX-05, PERF-01, PERF-03]

# Metrics
duration: 7min
completed: 2026-03-29
---

# Phase 38 Plan 01: Blackbox Bounty Summary

**BlackboxManager with boss/elite drops, carry penalties (aggro/spawn/speed), 4 scan stations, 3s decode timer, death-drop with 30s recollect, and full minimap integration**

## Performance

- **Duration:** 7 min
- **Started:** 2026-03-29T06:58:29Z
- **Completed:** 2026-03-29T07:05:38Z
- **Tasks:** 2
- **Files modified:** 11

## Accomplishments
- Created BlackboxManager (380+ lines) handling the entire blackbox bounty lifecycle: spawning, pickup, carrying with escalating penalties, decode at scan stations, death-drop with timed recollect
- Wired all 3 boss death paths (AreaBoss._die, BossManager.defeat, AAXBossHornMode.defeatBoss) to guarantee blackbox drops
- Added elite kill 10% blackbox drop chance via CombatUtils.killEnemy pipeline
- 4 scan stations placed at map quadrant positions with procedural satellite dish visuals and always-visible blue minimap dots
- Player speed penalty (-10%/box) and enemy spawn rate bonus (+50%/box) fully integrated into movement and wave systems

## Task Commits

Each task was committed atomically:

1. **Task 1: BlackboxManager + BLACKBOX constants + scan stations + drop/pickup/carry/decode/death-drop** - `2ee3557` (feat)
2. **Task 2: Wire BlackboxManager into GameScene, boss death pipeline, killEnemy, minimap, and player speed** - `f318f5c` (feat)

## Files Created/Modified
- `src/systems/BlackboxManager.js` - Full blackbox bounty lifecycle manager (380+ lines)
- `src/config/constants.js` - BLACKBOX constant block with all tuning values
- `src/scenes/GameScene.js` - BlackboxManager creation, update, destroy, event listener
- `src/scenes/GameSceneDevTools.js` - X key spawn blackbox, Shift+X status dump
- `src/scenes/GameScenePlayer.js` - Speed penalty integration in handleInput
- `src/utils/CombatUtils.js` - Elite kill 10% blackbox drop hook
- `src/entities/Boss.js` - AreaBoss._die() guaranteed blackbox spawn
- `src/entities/AAXBossHornMode.js` - AAX boss defeat guaranteed blackbox spawn
- `src/systems/BossManager.js` - Legacy boss defeat guaranteed blackbox spawn
- `src/systems/MinimapManager.js` - Scan station blue dots + blackbox cyan dots
- `src/systems/WaveManager.js` - Spawn rate bonus via interval division

## Decisions Made
- Speed penalty applied multiplicatively at handleInput() level rather than modifying PlayerStats — avoids altering the stat system, integrates cleanly with existing speed modifiers
- AAX boss blackbox drop placed in defeatBoss() (AAXBossHornMode.js) where boss.sprite still exists, not in onAAXBossDefeated() where aaxBoss is already null
- Scan stations use satellite-dish procedural Graphics (base circle, antenna, dish arc) matching the project's Graphics API pattern
- Death drops offset by 25px horizontally to prevent visual overlap when multiple boxes drop simultaneously

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- BlackboxManager fully operational — Plan 02 adds reward selection UI, stacking multiplier, and visual polish
- 'blackboxDecoded' event is emitted with {count, stationIndex} payload, ready for Plan 02's reward card system
- All carrying penalties functional and testable via dev tools (X key)
- Build passes, all systems wired

## Self-Check: PASSED

- [x] src/systems/BlackboxManager.js exists
- [x] .planning/phases/38-blackbox-bounty/38-01-SUMMARY.md exists
- [x] Commit 2ee3557 found (Task 1)
- [x] Commit f318f5c found (Task 2)
- [x] Build passes (vite build exit 0)

---
*Phase: 38-blackbox-bounty*
*Completed: 2026-03-29*
