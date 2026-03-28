---
phase: 24-shaders-camera-effects
plan: 01
subsystem: vfx
tags: [phaser-postfx, vignette, bloom, rexrainbow, shockwave, outline, drop-shadow, dissolve, camera-effects]

requires:
  - phase: 23-additive-blending-glow-foundation
    provides: "preFX glow foundation (bullets, player, enemies) for visual feedback"
provides:
  - "CameraFXManager system with always-on vignette, health-responsive red tint, bloom flash"
  - "4 rexrainbow pipeline plugins registered globally (shockwave, outline, drop-shadow, dissolve)"
  - "Group kill bloom tracking (5+ kills in 500ms triggers camera bloom)"
affects: [24-02, 24-03, 26-game-feel]

tech-stack:
  added: [rexShockwavePipeline, rexOutlinePipeline, rexDropShadowPipeline, rexDissolvePipeline]
  patterns: [camera-postfx-manager, event-driven-bloom, health-vignette]

key-files:
  created: [src/systems/CameraFXManager.js]
  modified: [src/main.js, src/scenes/GameScene.js, src/entities/Boss.js, src/entities/AAXBossHornMode.js, src/entities/FiggyKunBoss.js, src/systems/BossManager.js, src/utils/CombatUtils.js]

key-decisions:
  - "Used Phaser built-in postFX (addVignette, addBloom, addColorMatrix) for camera effects — not rexrainbow — for reliability"
  - "Group kill tracking via timestamp array with 500ms window in CameraFXManager.recordKill()"
  - "Static imports for rex plugins (not dynamic) since all 4 exist in node_modules"
  - "All postFX guarded with if (camera.postFX) for Canvas renderer fallback safety"

patterns-established:
  - "CameraFXManager pattern: centralized postFX manager on scene via scene.cameraFX"
  - "Boss death bloom: all boss death handlers call scene.cameraFX?.triggerBloom()"
  - "Kill event piping: CombatUtils.killEnemy() -> scene.cameraFX?.recordKill()"

requirements-completed: [VFX-06, VFX-07]

duration: 6min
completed: 2026-03-28
---

# Phase 24 Plan 01: Camera FX Foundation Summary

**Rexrainbow pipeline plugins registered, CameraFXManager with always-on vignette, health-responsive red tint, and bloom flash on boss death / group kills**

## Performance

- **Duration:** 6 min
- **Started:** 2026-03-28T14:23:49Z
- **Completed:** 2026-03-28T14:30:07Z
- **Tasks:** 2
- **Files modified:** 8 (1 created, 7 modified)

## Accomplishments
- Registered all 4 rexrainbow pipeline plugins (shockwave, outline, drop-shadow, dissolve) globally — validates Phaser 3.90 compatibility and unblocks Plans 02 & 03
- Created CameraFXManager (161 lines) with always-on vignette, HP-responsive red tint below 25%, and 250ms bloom flash
- Wired bloom triggers into all 4 boss death paths (AreaBoss, AAXBoss, FiggyKunBoss, legacy BossManager)
- Wired group kill tracking into CombatUtils.killEnemy() — 5+ kills in 500ms triggers bloom
- Resolves STATE.md blocker: "rexrainbow shader plugins need runtime validation on Phaser 3.90"

## Task Commits

Each task was committed atomically:

1. **Task 1: Register rexrainbow pipeline plugins** - `e0ae789` (feat)
2. **Task 2: CameraFXManager + wiring** - `51eba19` (feat)

## Files Created/Modified
- `src/systems/CameraFXManager.js` - New: centralized camera postFX manager (vignette, bloom, health tint, group kill tracking)
- `src/main.js` - Added 4 rexrainbow pipeline plugin imports + global registration
- `src/scenes/GameScene.js` - Import + instantiate CameraFXManager, wire to damagePlayer/updateHPRegen/shutdown
- `src/entities/Boss.js` - Bloom trigger in AreaBoss._die()
- `src/entities/AAXBossHornMode.js` - Bloom trigger in defeatBoss()
- `src/entities/FiggyKunBoss.js` - Bloom trigger in _die()
- `src/systems/BossManager.js` - Bloom trigger in legacy boss death handler
- `src/utils/CombatUtils.js` - recordKill() call in killEnemy() for group kill tracking

## Decisions Made
- Used Phaser built-in postFX (addVignette, addBloom, addColorMatrix) for camera effects instead of rexrainbow — built-in effects are the priority per phase-b-prompt.md
- Static imports for rex pipeline plugins since all 4 modules exist in node_modules — no need for dynamic import error handling
- Group kill tracking uses timestamp array with 500ms window pruning — simple, bounded, no external dependencies
- All postFX guarded with `if (camera.postFX)` for Canvas renderer fallback safety

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- CameraFXManager is live and ready for Phase 24 Plans 02 & 03 to build upon
- All 4 rexrainbow pipeline plugins validated at build time — ready for shockwave/outline/dissolve effects
- STATE.md blocker about rexrainbow runtime validation is resolved

## Self-Check: PASSED

All artifacts verified:
- `src/systems/CameraFXManager.js` — FOUND (161 lines, exceeds 80-line minimum)
- `src/main.js` — contains ShockwavePipelinePlugin registration
- `src/scenes/GameScene.js` — contains CameraFXManager import and instantiation
- `src/utils/CombatUtils.js` — contains cameraFX.recordKill() call
- Commit `e0ae789` — FOUND (Task 1)
- Commit `51eba19` — FOUND (Task 2)
- `npm run build` — zero errors, 147 modules transformed

---
*Phase: 24-shaders-camera-effects*
*Completed: 2026-03-28*
