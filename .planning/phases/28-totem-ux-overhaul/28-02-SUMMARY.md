---
phase: 28-totem-ux-overhaul
plan: 02
subsystem: gameplay
tags: [totem, sprites, canvas-texture, particle-burst, reward-popup, phaser-sprite, celebration]

requires:
  - phase: 28-01
    provides: "Radius circle, progress bar, gradual decay"
  - phase: 25
    provides: "ParticleManager.burst() for celebration particles"
  - phase: 26
    provides: "CameraFXManager shockwave/flash/hitStop"
provides:
  - "Canvas-generated totem sprite textures (ready, activating, dormant) at 64x64"
  - "Sprite-based totem rendering with idle bob/breathe animation"
  - "Multi-effect activation celebration: hitstop + shockwave + flash + particles + reward text popup"
affects: [totem-ux, visual-polish]

tech-stack:
  added: []
  patterns: ["Canvas texture generation with layered geometry (obelisk shape + gradients + energy conduits)", "Scale-bounce reward text popup with sequential tweens"]

key-files:
  created: []
  modified:
    - "src/scenes/PreloadScene.js"
    - "src/systems/TotemManager.js"
    - "src/config/constants.js"

key-decisions:
  - "Canvas-generated 64x64 obelisk shape with linear/radial gradients and energy conduit lines for sci-fi look"
  - "Sprite idle animation via Phaser tween (y bob, angle oscillation, alpha breathing) staggered by pulsePhase"
  - "Reward text popup uses scale bounce (0->1.3->1.0) + delayed float-up/fade pattern for visual punch"
  - "Particle burst uses 20 particles in reward color + white for celebration effect"

patterns-established:
  - "Canvas totem texture generation: drawTotem() helper with base/glow/energy params and dormant flag"
  - "Scale-bounce text popup pattern: 0->overshoot->settle->hold->fadeUp for high-impact reward announcements"

requirements-completed: [TOTEM-13, ART-01, TOTEM-14]

duration: 6min
completed: 2026-03-28
---

# Phase 28 Plan 02: Totem Sprite Textures + Activation Celebration Summary

**Canvas-generated sci-fi obelisk sprites with idle animation replacing Graphics circles, and multi-effect activation celebration with particle burst + scale-bouncing reward text popup**

## Performance

- **Duration:** 6 min
- **Started:** 2026-03-28T16:10:34Z
- **Completed:** 2026-03-28T16:16:52Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments
- Replaced programmer-art concentric circles with detailed 64x64 canvas-generated obelisk sprites with layered geometry (hexagonal body, inner glow gradients, energy conduit lines, bright core highlight)
- Added idle bob/breathe animation on READY totems (y +/-3px, angle +/-5deg, alpha 0.85-1.0, staggered per totem)
- DORMANT totems now render as greyed-out sprites at 0.5 alpha (not plain grey circles)
- Activation celebration now combines 6 effects: reward.apply -> shockwave -> green flash -> hitStop -> 20-particle burst in reward color -> large scale-bouncing reward text popup
- Reward text popup: 28px bold, black stroke, bounces in (0->1.3->1.0), holds 400ms, then floats up 60px and fades out over 600ms

## Task Commits

Each task was committed atomically:

1. **Task 1: Canvas-generated totem sprite textures + sprite-based rendering** - `a488faf` (feat)
2. **Task 2: Activation celebration -- particle burst + reward text popup** - `5c4860b` (feat)

## Files Created/Modified
- `src/scenes/PreloadScene.js` - Added _generateTotemTextures() with 3 canvas textures (ready/activating/dormant obelisk designs)
- `src/systems/TotemManager.js` - Sprite creation, idle animation, _drawTotem sprite-based rendering, particle burst, _showRewardPopup, _cssColorToInt, Ludo art request comment
- `src/config/constants.js` - Added TOTEM.SPRITE_SCALE (1.5) and TOTEM.SPRITE_DEPTH (10)

## Decisions Made
- Used canvas-generated textures with layered geometry (hexagonal body + radial gradients + energy conduit lines) for sci-fi look -- same pattern as existing particle_circle/particle_soft textures
- Idle animation via Phaser tween (not per-frame Graphics redraw) for efficiency -- tween handles interpolation natively
- Reward text popup uses sequential tween chain (scale bounce -> hold -> fade) rather than Timeline for Phaser 3.90 compatibility
- Particle burst uses 20 particles (within PART-08 budget) with reward color + white tint array for varied celebration colors

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Phase 28 (Totem UX Overhaul) is now complete -- both plans executed
- Totems now have quality sprite visuals with idle animation and multi-effect activation celebration
- Ready for next phase in the visual polish pipeline

## Self-Check: PASSED

- All key files exist on disk (PreloadScene.js, TotemManager.js, constants.js)
- Both task commits verified in git history (a488faf, 5c4860b)

---
*Phase: 28-totem-ux-overhaul*
*Completed: 2026-03-28*
