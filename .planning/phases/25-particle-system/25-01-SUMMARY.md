---
phase: 25-particle-system
plan: 01
subsystem: particles
tags: [phaser, particles, performance-budget, textures, canvas]

# Dependency graph
requires:
  - phase: 24-shaders-camera-effects
    provides: CameraFXManager pattern (centralized FX manager per scene)
provides:
  - ParticleManager with burst() and continuous() emitter creation
  - 4 placeholder particle textures (circle, spark, soft, ring)
  - 3-tier performance budget enforcement (warn 1000, alert 2000, cap 3000)
  - DebugLogger live particle count in snapshots
affects: [25-particle-system, 26-game-feel]

# Tech tracking
tech-stack:
  added: []
  patterns: [centralized-particle-manager, canvas-generated-textures, performance-budget-enforcement]

key-files:
  created:
    - src/systems/ParticleManager.js
  modified:
    - src/scenes/PreloadScene.js
    - src/scenes/GameScene.js
    - src/systems/DebugLogger.js

key-decisions:
  - "Canvas-based texture generation (radial gradients) instead of Graphics+generateTexture for particle textures — better alpha gradient quality"
  - "Soft degradation for continuous emitters (3x frequency reduction) vs hard block for burst emitters when budget capped"
  - "Budget state transitions always update immediately but log messages are throttled to 2s intervals to prevent spam"

patterns-established:
  - "ParticleManager.burst(x, y, config) for one-shot effects with auto-destroy"
  - "ParticleManager.continuous(x, y, config) for persistent emitters (caller manages lifecycle)"
  - "Performance budget: scene.particles.getBudgetState() for downstream consumers to adapt"

requirements-completed: [PART-08, ART-02]

# Metrics
duration: 5min
completed: 2026-03-28
---

# Phase 25 Plan 01: Particle Foundation Summary

**Centralized ParticleManager with burst/continuous emitter creation, 3-tier performance budget (warn/alert/cap at 1000/2000/3000), and 4 canvas-generated placeholder particle textures**

## Performance

- **Duration:** 5 min
- **Started:** 2026-03-28T14:56:02Z
- **Completed:** 2026-03-28T15:01:14Z
- **Tasks:** 2
- **Files modified:** 4

## Accomplishments
- Created ParticleManager.js with centralized emitter pooling, tracking, and auto-destroy
- Generated 4 placeholder particle textures via canvas (particle_circle, particle_spark, particle_soft, particle_ring) ready for all downstream effects
- Wired live particle count into DebugLogger snapshots (replaces hardcoded 0)
- 3-tier performance budget: warn at 1000, alert at 2000, hard cap at 3000 particles — logged via window.debugLog

## Task Commits

Each task was committed atomically:

1. **Task 1: Placeholder particle textures + ParticleManager** - `1828108` (feat)
2. **Task 2: Wire ParticleManager into GameScene + DebugLogger** - `926b19d` (feat)

## Files Created/Modified
- `src/systems/ParticleManager.js` - Centralized particle system with burst(), continuous(), update(), getParticleCount(), getBudgetState(), destroy()
- `src/scenes/PreloadScene.js` - Added _generateParticleTextures() creating 4 canvas-based placeholder textures
- `src/scenes/GameScene.js` - Import + instantiate ParticleManager, update every frame, destroy on shutdown
- `src/systems/DebugLogger.js` - Replace particleCount: 0 placeholder with live scene.particles.getParticleCount()

## Decisions Made
- Used canvas radial gradients (document.createElement('canvas') + createRadialGradient) for particle textures instead of Phaser Graphics.generateTexture — canvas approach produces smoother alpha gradients and matches the existing _processDropPNGs / _generateDropTextures pattern
- Continuous emitters get soft degradation (3x reduced frequency) when budget is capped rather than hard blocking — ensures thrust trails and ambient effects don't abruptly vanish
- Budget log throttle set to 2000ms to match existing PERF_INTERVAL in DebugLogger

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- ParticleManager foundation is complete and wired into GameScene
- All 4 placeholder textures are loadable by downstream emitters
- Ready for Plan 02 (death bursts, hit sparks, thrust trail) and Plan 03 (bullet trails, totem ambient, boss warning)

## Self-Check: PASSED

All created files verified on disk. All commit hashes verified in git log.

---
*Phase: 25-particle-system*
*Completed: 2026-03-28*
