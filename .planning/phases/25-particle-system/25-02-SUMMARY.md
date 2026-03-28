---
phase: 25-particle-system
plan: 02
subsystem: particles
tags: [phaser, particles, combat-vfx, thrust-trail, death-burst, hit-sparks]

# Dependency graph
requires:
  - phase: 25-particle-system
    plan: 01
    provides: ParticleManager with burst() and continuous() APIs, 4 placeholder particle textures
provides:
  - Enemy death particle bursts (faction-colored, 8-15 particles per kill)
  - Hit spark particles (3-5 white/yellow sparks per bullet impact)
  - Player thrust trail emitter (continuous, speed-scaled, blue-to-white)
affects: [25-particle-system, 26-game-feel]

# Tech tracking
tech-stack:
  added: []
  patterns: [faction-colored-death-bursts, throttled-hit-sparks, speed-scaled-continuous-emitter]

key-files:
  created: []
  modified:
    - src/utils/CombatUtils.js
    - src/scenes/GameScenePlayer.js

key-decisions:
  - "Thrust trail position detection uses frame-to-frame position delta instead of physics velocity — works for all input methods (keyboard, touch, joystick)"
  - "Thrust trail update placed in updateExhaust() (not handleInput) since it already has exhaust offset math and runs every frame"
  - "Hit spark particles inside existing 120ms throttle gate to reuse the same spam protection"

patterns-established:
  - "FACTION_COLORS palette for particle tints — reusable for any faction-colored effect"
  - "Position-delta speed detection for input-agnostic movement tracking"

requirements-completed: [PART-01, PART-02, PART-03]

# Metrics
duration: 4min
completed: 2026-03-28
---

# Phase 25 Plan 02: Combat Particle Effects Summary

**Faction-colored death bursts in killEnemy(), white/yellow hit sparks in flashEnemy(), and continuous speed-scaled thrust trail on player ship**

## Performance

- **Duration:** 4 min
- **Started:** 2026-03-28T15:04:20Z
- **Completed:** 2026-03-28T15:08:38Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- Enemy death bursts fire faction-colored particles (8-12 normal, 15 elite) with 300-500ms lifespan on every kill
- Hit spark particles (3-5 white/yellow sparks, 80-120ms) accompany existing spritesheet VFX, throttled at 120ms per enemy
- Player thrust trail emits continuous blue-to-white particles: 50/sec when moving, 10/sec idle, exhaust direction follows movement

## Task Commits

Each task was committed atomically:

1. **Task 1: Enemy death particle bursts and hit spark particles** - `35c4f7d` (feat)
2. **Task 2: Player ship thrust trail particle emitter** - `19dab02` (feat)

## Files Created/Modified
- `src/utils/CombatUtils.js` - Added death burst in killEnemy() with FACTION_COLORS palette, hit sparks in flashEnemy() inside throttle gate
- `src/scenes/GameScenePlayer.js` - Added thrust emitter creation in createPlayer(), per-frame update in updateExhaust(), cleanup in playerDeath()

## Decisions Made
- Used position-delta speed detection (frame-to-frame) instead of physics velocity for thrust trail — this works identically for keyboard, touch-drag, and joystick input methods
- Placed thrust trail update in updateExhaust() alongside the existing exhaust sprite logic rather than in handleInput() — cleaner separation since both are engine-rear visual effects
- Hit spark particles share the existing 120ms-per-enemy throttle gate rather than adding a separate throttle — avoids visual spam without extra bookkeeping

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- All three core combat particle effects are wired in and budget-tracked
- Ready for Plan 03 (bullet trails, totem ambient, boss warning particles)
- ParticleManager handles all lifecycle management and performance budget enforcement

## Self-Check: PASSED

All created files verified on disk. All commit hashes verified in git log.

---
*Phase: 25-particle-system*
*Completed: 2026-03-28*
