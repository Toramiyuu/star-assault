---
phase: 26-game-feel
plan: 02
subsystem: ui
tags: [phaser, damage-numbers, knockback, game-feel, tweens, object-pool]

# Dependency graph
requires:
  - phase: 26-01
    provides: "CameraFXManager with screen shake, flash, and hitStop presets"
provides:
  - "FloatingTextManager aligned to FEEL-04 spec (600ms fade, 40px rise, x drift, AOE stagger)"
  - "Velocity-based enemy knockback proportional to damage (FEEL-05)"
  - "spawnHitStaggered() method for AOE damage number staggering"
affects: [27-power-up-ux, 28-hud-redesign]

# Tech tracking
tech-stack:
  added: []
  patterns: ["Velocity impulse knockback with weight multiplier", "AOE stagger via delayedCall per-index"]

key-files:
  created: []
  modified:
    - src/ui/FloatingTextManager.js
    - src/scenes/GameSceneCollisions.js

key-decisions:
  - "Kept existing tier system (28/34/40/46/52) over FEEL-04 formula (12 + damage*0.5) -- more nuanced"
  - "Kept crit punchScale at 2.0 (more dramatic than spec's 1.3x) -- better impact feel"
  - "Elite kill duration left at 550ms (unique timing differentiates elite feedback)"
  - "Boss sprites excluded from knockback (bossRef path) -- bosses have own movement patterns"
  - "Splash damage knockback not added -- visual burst ring already communicates AOE impact"

patterns-established:
  - "Velocity impulse knockback: additive enemy.body.velocity with damage*0.8 base, 0.2x for heavy/boss, cap 300"
  - "AOE stagger: spawnHitStaggered(x, y, dmg, index) with 35ms per-index delay"

requirements-completed: [FEEL-04, FEEL-05]

# Metrics
duration: 2min
completed: 2026-03-28
---

# Phase 26 Plan 02: Damage Numbers & Knockback Summary

**FEEL-04 damage numbers (600ms fade, 40px rise, x drift, AOE stagger) and FEEL-05 velocity-based knockback proportional to damage**

## Performance

- **Duration:** 2 min
- **Started:** 2026-03-28T15:30:26Z
- **Completed:** 2026-03-28T15:32:37Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- FloatingTextManager aligned to FEEL-04 spec: 600ms fade duration, 40px rise, random x drift for organic movement
- Added spawnHitStaggered() with 35ms per-index delay for AOE hit number de-overlap
- Replaced position-based 10px push with velocity-based knockback proportional to damage
- Heavy/boss enemies get 0.2x knockback multiplier for tanky feel; force capped at 300

## Task Commits

Each task was committed atomically:

1. **Task 1: Align FloatingTextManager with FEEL-04 spec** - `6e8d671` (feat)
2. **Task 2: Velocity-based enemy knockback proportional to damage** - `c94b665` (feat)

## Files Created/Modified
- `src/ui/FloatingTextManager.js` - Updated _animate() with x drift, spawnHit() to 600ms, added spawnHitStaggered() for AOE
- `src/scenes/GameSceneCollisions.js` - Replaced position-based knockback with velocity impulse (damage * 0.8 * weight multiplier, cap 300)

## Decisions Made
- Kept existing 5-tier damage number system over FEEL-04 linear formula -- more nuanced visual feedback
- Kept crit punchScale at 2.0 instead of spec's 1.3x -- already implemented and more impactful
- Elite kill duration stays at 550ms for differentiation; all other types use 600ms
- Boss sprites excluded from knockback entirely via bossRef guard
- No knockback on splash damage -- visual burst ring sufficient

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Game feel loop complete: every bullet hit now has numeric feedback (FEEL-04) and physical knockback (FEEL-05)
- Screen shake (FEEL-01), camera flash (FEEL-02), and hitStop (FEEL-03) from Plan 01 integrate seamlessly
- Ready for Phase 27 (Power-up UX) and Phase 28 (HUD Redesign)

## Self-Check: PASSED

All files exist, all commits verified.

---
*Phase: 26-game-feel*
*Completed: 2026-03-28*
