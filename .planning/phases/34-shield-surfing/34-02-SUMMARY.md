---
phase: 34-shield-surfing
plan: 02
subsystem: gameplay
tags: [shield-surf, ram, slingshot, particles, shockwave, phaser-graphics]

requires:
  - phase: 34-shield-surfing (Plan 01)
    provides: ShieldSurfManager foundation with 5-level upgrade, contact damage, knockback
  - phase: 32-gravitational-slingshot
    provides: GravityWellManager with slingshot exit hook, ParticleManager.emitSlingshotTrail pattern
provides:
  - Ram mode state machine with speed detection, chain tracking (20-enemy cap), 3s cooldown
  - Slingshot-to-ram synergy (SHIELD-04) via GravityWellManager exit hook
  - L5 shockwave AoE on ram kills via CameraFXManager.triggerShockwave
  - emitRamTrail() and emitRamImpact() particle methods in ParticleManager
  - Ram collision override in GameSceneCollisions.onEnemyHitPlayer
affects: [weapon-fusion, beacon-network, warp-rift, distress-signal]

tech-stack:
  added: []
  patterns:
    - "Frame-to-frame speed calculation for velocity-independent movement detection"
    - "Per-frame cascade guard (_shockwaveThisFrame) for AoE chain reaction cap"
    - "Shared _applyRamDamage() method used by both update() scan and physics-overlap path"

key-files:
  created: []
  modified:
    - src/systems/ShieldSurfManager.js
    - src/systems/GravityWellManager.js
    - src/scenes/GameSceneCollisions.js
    - src/systems/ParticleManager.js

key-decisions:
  - "Frame-to-frame position delta for speed calc instead of velocity magnitude (more accurate with collisions)"
  - "200ms grace period before ram deactivation on speed drop (prevents flicker during brief slowdowns)"
  - "Shockwave cascade capped per-frame via boolean flag (prevents infinite L5 chain explosions)"
  - "Ram collision override returns early from onEnemyHitPlayer (player takes zero damage during ram)"
  - "emitRamImpact uses directional spray along facing angle, not radial burst (visual momentum)"

patterns-established:
  - "Ram state machine pattern: activation threshold + deactivation grace timer + chain cap + cooldown"
  - "Cross-system synergy hook: GravityWellManager calls ShieldSurfManager.triggerRamFromSlingshot()"

requirements-completed: [SHIELD-02, SHIELD-03, SHIELD-04, SHIELD-05, PERF-01, PERF-02, PERF-03]

duration: 7min
completed: 2026-03-29
---

# Phase 34 Plan 02: Shield Surfing Ram Mechanics Summary

**Ram mode state machine with speed-scaled damage chaining through 20 enemies, slingshot synergy auto-trigger, L5 shockwave AoE, and directional particle trails**

## Performance

- **Duration:** 7 min
- **Started:** 2026-03-29T03:49:13Z
- **Completed:** 2026-03-29T03:56:01Z
- **Tasks:** 2
- **Files modified:** 4

## Accomplishments
- Ram mode activates at 80% max speed with L4+ shield, chaining through up to 20 enemies with 3x speed-scaled damage (capped at 2.5x speed multiplier)
- Slingshot exit auto-triggers ram mode via GravityWellManager hook (SHIELD-04 synergy)
- L5 ram kills trigger shockwave AoE (200px radius, 50% splash) via CameraFXManager with per-frame cascade guard
- emitRamTrail() and emitRamImpact() added to ParticleManager with budget-aware emission
- Ram visuals: bright white-orange shield arc with V-shaped energy funnel lines during ram, dimmed grey during cooldown

## Task Commits

Each task was committed atomically:

1. **Task 1: Ram mode state machine with speed detection, chain tracking, and damage pipeline** - `01c419e` (feat)
2. **Task 2: Ram visual effects, particle trails, L5 shockwave, and FPS verification** - `1d6f46f` (feat)

## Files Created/Modified
- `src/systems/ShieldSurfManager.js` - Ram state machine, speed detection, chain tracking, L5 shockwave, visual effects (722 lines)
- `src/systems/GravityWellManager.js` - Slingshot exit hook for auto-ram trigger (SHIELD-04)
- `src/scenes/GameSceneCollisions.js` - Ram collision override in onEnemyHitPlayer
- `src/systems/ParticleManager.js` - emitRamTrail() and emitRamImpact() methods

## Decisions Made
- Frame-to-frame position delta for speed calculation instead of velocity magnitude — more accurate when player is affected by gravity wells, collisions, or world bounds
- 200ms grace period before ram deactivation on speed drop — prevents ram flickering during brief collision slowdowns
- Per-frame shockwave cascade cap via boolean flag — prevents infinite L5 chain explosion loops where shockwave kills trigger more shockwaves
- Ram collision in onEnemyHitPlayer returns early with no player damage — core fantasy is plowing through enemies invincibly
- Directional particle spray along facing angle for ram impact (not radial burst) — maintains visual sense of momentum

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Complete shield surfing system: 5 levels, contact damage, knockback, ram-through, shockwave all functional
- Ram mode integrates with gravitational slingshot for the game's most devastating offensive combo
- All performance patterns maintained: no new physics bodies, budget-aware particles, cascade-capped shockwaves
- Ready for System 6 (Distress Signal / Escort Events) or subsequent Phase C systems

## Self-Check: PASSED

- All 4 modified files exist on disk
- Both task commits (01c419e, 1d6f46f) found in git history
- ShieldSurfManager.js: 722 lines (min 350 required)
- ParticleManager.js: contains emitRamTrail (required artifact)
- GravityWellManager.js: contains isRamReady + triggerRamFromSlingshot (slingshot synergy)
- ShieldSurfManager.js: contains triggerShockwave (L5 shockwave link)
- Build succeeds with no errors

---
*Phase: 34-shield-surfing*
*Completed: 2026-03-29*
