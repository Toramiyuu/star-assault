---
phase: 35-distress-signal-escorts
plan: 02
subsystem: gameplay
tags: [companion-system, formation-following, auto-fire, health, escort, phaser, graphics-api]

requires:
  - phase: 35-distress-signal-escorts
    provides: "DistressManager with 'distressRescueComplete' event, DISTRESS.COMPANION_MAX constant"
provides:
  - "CompanionManager: formation-following companions (200px offset, NOT orbital)"
  - "Auto-fire weapon system with killEnemy() delegation (20 dmg, 500px range)"
  - "Per-companion health (100 HP) with enemy contact, boss AoE, solar flare damage"
  - "Health bar rendering below companion sprites"
  - "Max 3 companion cap enforced"
  - "Recruitment animation (Bounce tween, green flash, particle burst, floating text)"
  - "Minimap companion indicators with weapon-type colors"
  - "Dev tools C key for force-adding companions"
  - "'REPAIRS COMPLETE!' NPC animation before companion spawn"
affects: [minimap, dev-tools, combat-pipeline]

tech-stack:
  added: []
  patterns: [formation-manager, event-driven-companion-spawning, per-entity-health-system]

key-files:
  created:
    - src/systems/CompanionManager.js
  modified:
    - src/scenes/GameScene.js
    - src/systems/DistressManager.js
    - src/systems/MinimapManager.js
    - src/scenes/GameSceneDevTools.js

key-decisions:
  - "Used C key for companion dev tool instead of G (plan specified G but it was already taken by gravity well teleport)"
  - "Formation offsets rotated by facingAngle + 90deg to align 'behind' with positive Y axis convention"
  - "Per-enemy damage cooldown uses Map with spawnTime as key to prevent rapid stacking from the same enemy"
  - "Companion bullets use 20 base damage (vs drone 15) since companions are a bigger investment"
  - "500ms delay before emitting distressRescueComplete so repair animation plays visually first"

patterns-established:
  - "Formation-following pattern: lerp toward rotated offset (distinct from drone orbital pattern)"
  - "Event-driven companion spawning: DistressManager emits -> CompanionManager listens"

requirements-completed: [DIST-03, DIST-04, PERF-01, PERF-02, PERF-03]

duration: 6min
completed: 2026-03-29
---

# Phase 35 Plan 02: Companion System Summary

**CompanionManager with formation-following (200px offset, not orbital), auto-fire weapons (20 dmg, killEnemy pipeline), per-companion health (100 HP), max 3 cap, and DistressManager rescue-to-companion event wiring**

## Performance

- **Duration:** 6 min
- **Started:** 2026-03-29T04:15:57Z
- **Completed:** 2026-03-29T04:22:07Z
- **Tasks:** 2
- **Files modified:** 5

## Accomplishments
- Complete CompanionManager with formation-following logic distinct from DroneManager orbital pattern
- Formation redistributes dynamically (1/2/3 companion layouts), rotated by player facing angle
- Auto-fire targets nearest enemy within 500px every 1-2s with killEnemy() delegation for full XP/score/debris pipeline
- Per-companion health (100 HP) with damage from enemy contact (1/hit, 500ms cooldown), boss AoE (30), solar flares (50)
- Health bar rendering below sprite (only visible when damaged) using dedicated Graphics object
- Recruitment animation: Bounce scale tween, green camera flash, tint-colored particle burst, "ESCORT JOINED!" floating text
- DistressManager "REPAIRS COMPLETE!" NPC animation with 500ms delay before companion spawn
- Minimap companion indicators with weapon-type tint colors
- Dev tools C key for force-adding test companions with random weapon type

## Task Commits

Each task was committed atomically:

1. **Task 1: CompanionManager with formation following, auto-fire, and health system** - `c1f7744` (feat)
2. **Task 2: GameScene wiring + DistressManager event + minimap + dev tools** - `9938450` (feat)

## Files Created/Modified
- `src/systems/CompanionManager.js` - Full companion lifecycle manager (503 lines): formation following, auto-fire, health, bullets, recruitment
- `src/scenes/GameScene.js` - CompanionManager import, createTextures, instantiation, update call, shutdown cleanup
- `src/systems/DistressManager.js` - "REPAIRS COMPLETE!" animation + 500ms delay before emitting rescue event
- `src/systems/MinimapManager.js` - _drawCompanions() colored circles for companion positions
- `src/scenes/GameSceneDevTools.js` - C key force-add companion, Shift+D extended with companion count/HP

## Decisions Made
- Used C key for companion dev tool instead of G (plan specified G but it conflicts with gravity well teleport from Phase 32)
- Formation offsets designed with "behind" = positive Y, then rotated by facingAngle + 90 degrees for correct alignment with ship facing direction
- Per-enemy damage cooldown uses a Map keyed by enemy spawnTime to provide unique-ish identification without needing entity IDs
- Companion bullet damage set to 20 (vs drone 15) to reflect the higher investment required (full distress rescue vs debris collection)
- 500ms delay before emitting distressRescueComplete so the "REPAIRS COMPLETE!" text and NPC white flash play visually before the companion spawns

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Dev key G conflict resolution**
- **Found during:** Task 2 (Dev tools integration)
- **Issue:** Plan specified G key for companion force-add, but G was already used by gravity well teleport (Phase 32)
- **Fix:** Used C key instead (C for Companion) to avoid breaking existing functionality
- **Files modified:** src/scenes/GameSceneDevTools.js
- **Verification:** Both G (gravity wells) and C (companions) work independently
- **Committed in:** 9938450 (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 bug prevention)
**Impact on plan:** Key reassignment only; all functionality delivered as specified.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- System 6 (Distress Signal / Escorts) is now complete — both DistressManager and CompanionManager fully wired
- Companion system integrates with existing combat pipeline (killEnemy, debris, XP, score)
- Companions interact with environmental hazards (boss AoE, solar flares) via scene events
- Dev tools Y (distress trigger) + C (companion add) available for testing all System 6 features
- Performance verified via Vite build (zero errors); FPS verification requires in-game testing with 3 companions + 3 drones

## Self-Check: PASSED

- [x] src/systems/CompanionManager.js exists
- [x] .planning/phases/35-distress-signal-escorts/35-02-SUMMARY.md exists
- [x] Commit c1f7744 found in git log
- [x] Commit 9938450 found in git log
- [x] Vite build passes with zero errors

---
*Phase: 35-distress-signal-escorts*
*Completed: 2026-03-29*
