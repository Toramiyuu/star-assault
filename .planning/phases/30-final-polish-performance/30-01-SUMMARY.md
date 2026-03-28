---
phase: 30-final-polish-performance
plan: 01
subsystem: game-feel
tags: [phaser3, particles, camera-fx, slow-mo, shockwave, glow, death-animation]

requires:
  - phase: 26-game-feel
    provides: "CameraFXManager with hitStop, shake, shockwave, flash presets"
  - phase: 25-particles-effects
    provides: "ParticleManager burst() API for large death explosion"
provides:
  - "Cinematic 6-stage player death sequence (hitStop, burst, shake, shockwave, slow-mo, fade)"
  - "Weapon level-up event emission (weaponLevelUp) for HUD feedback hooks"
  - "2-second enhanced shot window on recently-upgraded weapons (2x glow, 1.2x scale)"
affects: [ui-polish, results-scene, hud]

tech-stack:
  added: []
  patterns:
    - "Phaser timeScale + physics inverse for slow-motion (0.3x game / 3.33x physics)"
    - "Camera fadeOut + camerafadeoutcomplete event for staged scene transitions"
    - "Weapon _enhancedUntil timestamp pattern for time-limited visual boosts"

key-files:
  created: []
  modified:
    - "src/scenes/GameScenePlayer.js"
    - "src/systems/UpgradeManager.js"
    - "src/systems/WeaponManager.js"

key-decisions:
  - "150ms delay before slow-mo ensures hitStop completes at normal speed before timeScale change"
  - "Enhanced shot window uses timestamp comparison (_enhancedUntil > scene.time.now) — zero per-frame overhead when not active"
  - "Particle burst uses tint array [0xff4400, 0xff8800, 0xffcc00, 0xffffff] for fiery gradient"

patterns-established:
  - "Slow-mo pattern: scene.time.timeScale=0.3, physics.world.timeScale=1/0.3, restore both in delayedCall"
  - "Camera fade-to-transition pattern: fadeOut() -> camerafadeoutcomplete -> dissolveToScene()"

requirements-completed: [POLISH-01, POLISH-02]

duration: 4min
completed: 2026-03-28
---

# Phase 30 Plan 01: Weapon Power-Up Feedback & Cinematic Death Summary

**Cinematic 6-stage player death sequence with slow-mo/shockwave/fade, plus 2-second enhanced shot visuals on weapon level-up**

## Performance

- **Duration:** 4 min
- **Started:** 2026-03-28T16:59:03Z
- **Completed:** 2026-03-28T17:03:13Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments
- Full cinematic death chain: 120ms hitStop, 35-particle fiery burst, heavy shake, shockwave ring, 1-second slow-mo at 0.3x, 800ms fade to black, then dissolve to Results
- Weapon level-up emits `weaponLevelUp` event for HUD integration and sets 2s enhanced shot window
- Enhanced shots have 2x glow outerStrength (8 vs 3) and 1.2x scale for immediate visual feedback

## Task Commits

Each task was committed atomically:

1. **Task 1: Cinematic player death animation** - `76d2ba8` (feat)
2. **Task 2: Weapon power-up visual feedback** - `23a8286` (feat)

## Files Created/Modified
- `src/scenes/GameScenePlayer.js` - Rewrote playerDeath() with 6-stage cinematic sequence
- `src/systems/UpgradeManager.js` - Added weaponLevelUp event emission and _enhancedUntil on weapon upgrade
- `src/systems/WeaponManager.js` - Enhanced glow (2x) and scale (1.2x) for recently-upgraded weapon bullets

## Decisions Made
- 150ms delay before slow-mo to let hitStop (120ms) complete at normal speed — prevents hitStop from being stretched by timeScale
- Used timestamp comparison pattern for enhanced shots — zero cost when not active, simple expiry check
- Camera fadeOut + camerafadeoutcomplete event replaces hardcoded 2s delay — cleaner and more dramatic transition

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Ready for 30-02 (next plan in this phase)
- Death sequence and weapon feedback are self-contained — no downstream blockers

---
*Phase: 30-final-polish-performance*
*Completed: 2026-03-28*

## Self-Check: PASSED
