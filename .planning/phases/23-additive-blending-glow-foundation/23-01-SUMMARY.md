---
phase: 23-additive-blending-glow-foundation
plan: 01
subsystem: vfx
tags: [phaser, blendmodes, preFX, glow, additive-blending, tweens]

# Dependency graph
requires:
  - phase: 22-boss-world-space-virtual-joystick
    provides: "Stable Phaser 3.90 game loop with all systems running"
provides:
  - "Additive blend mode on explosions (Phaser.BlendModes.ADD)"
  - "preFX glow with pulsing tween on XP orb sprites"
  - "preFX glow with pulsing tween on ground drop sprites"
  - "Enhanced Graphics fallback XP orb rendering with additive blend + bloom halo"
affects: [23-02, 23-03, 24, 25]

# Tech tracking
tech-stack:
  added: []
  patterns: ["preFX.addGlow with tween for pulsing glow on collectibles", "WebGL-safe preFX guard pattern (if sprite.preFX)"]

key-files:
  created: []
  modified:
    - "src/systems/Explosions.js"
    - "src/systems/XPManager.js"
    - "src/systems/GroundDropManager.js"

key-decisions:
  - "Explosions were the only luminous object using NORMAL blend — all projectiles already used ADD"
  - "preFX glow only works on textured GameObjects, not Graphics — dual path: sprite=preFX, Graphics=enhanced alpha"
  - "Green glow (0x00ff88) for XP orbs, amber glow (0xffaa00) for ground drops — color distinguishes pickup type"

patterns-established:
  - "preFX glow pulse: addGlow() + tween on outerStrength with yoyo/repeat -1 for breathing effect"
  - "WebGL guard: if (sprite.preFX) before any preFX calls"
  - "Store glow fx reference on game object (orb._glowFx, drop.glowFx) for cleanup tracking"

requirements-completed: [VFX-01, VFX-05]

# Metrics
duration: 6min
completed: 2026-03-28
---

# Phase 23 Plan 01: Additive Blending + Glow Foundation Summary

**Additive blend mode on explosions, pulsing preFX glow on XP orbs (green, 800ms) and ground drops (amber, 1000ms), enhanced Graphics fallback with bloom halo**

## Performance

- **Duration:** 6 min
- **Started:** 2026-03-28T13:55:25Z
- **Completed:** 2026-03-28T14:01:46Z
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments
- Explosions now glow with additive blending against the dark starfield instead of rendering as opaque overlays
- XP orb sprites pulse with a green preFX glow (outerStrength 2-6 over 800ms) making them visually magnetic
- Ground drop pickups pulse with an amber preFX glow (outerStrength 2-5 over 1000ms) making power items enticing
- Graphics fallback XP orbs have enhanced alpha (0.12) and a new bloom halo ring at 2.5x radius with additive blend

## Task Commits

Each task was committed atomically:

1. **Task 1: Additive blending on explosions + XP orb Graphics fallback** - `d4dfa26` (feat)
2. **Task 2: Pulsing preFX glow on XP orb sprites and ground drop pickups** - `4b02d39` (feat)

## Files Created/Modified
- `src/systems/Explosions.js` - Changed BlendModes.NORMAL to BlendModes.ADD on explosion sprites
- `src/systems/XPManager.js` - Added preFX glow+tween on sprite orbs, enhanced Graphics fallback alpha+halo, additive blend on _gfx layer
- `src/systems/GroundDropManager.js` - Added preFX glow+tween on drop sprites with amber color, stored glowFx reference

## Decisions Made
- Explosions were the only luminous object still using NORMAL blend mode — full audit confirmed all projectiles, bullets, and energy effects already used ADD
- Used preFX.addGlow only on the sprite path (textured GameObjects) since preFX is not available on Graphics objects — the Graphics fallback path uses enhanced alpha values with additive blend mode instead
- Chose distinct glow colors per pickup type: green (0x00ff88) for XP gems matching their core color, amber (0xffaa00) for ground drops signaling "power item"

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- Ready for 23-02 (Player ship glow + weapon-distinct bullet colors)
- preFX glow pattern established — same approach will apply to player ship and bullet effects
- WebGL guard pattern (`if (sprite.preFX)`) ready for reuse across all future preFX usage

---
*Phase: 23-additive-blending-glow-foundation*
*Completed: 2026-03-28*
