---
phase: 23-additive-blending-glow-foundation
plan: 02
subsystem: vfx
tags: [phaser3, preFX, glow, shine, additive-blending, webgl]

# Dependency graph
requires:
  - phase: 14-weapon-system
    provides: "WeaponManager, WeaponSubsystem, WEAPON_CONFIGS, MainGun"
provides:
  - "Player preFX blue ambient glow with damage flash and invulnerability shine"
  - "Weapon-distinct glowColor field on all 40 WEAPON_CONFIGS entries"
  - "Auto-applied preFX.addGlow on all spawned bullets via WeaponManager"
  - "Recycled bullet preFX.clear() preventing shader stacking"
affects: [24-shader-pipeline, 25-particle-effects, 26-game-feel]

# Tech tracking
tech-stack:
  added: []
  patterns: ["preFX glow/shine on sprites for visual feedback", "auto-resolve config fields in bullet pool spawn"]

key-files:
  created: []
  modified:
    - "src/scenes/GameScenePlayer.js"
    - "src/scenes/GameScene.js"
    - "src/config/weapons.js"
    - "src/systems/WeaponManager.js"
    - "src/weapons/MainGun.js"

key-decisions:
  - "Store player glow ref as scene._playerGlowFx for cross-method access (damagePlayer tweens it)"
  - "Auto-resolve glowColor from WEAPON_CONFIGS in WeaponManager.spawnBullet() rather than requiring each weapon to pass it explicitly"
  - "Clear preFX on recycled bullets before adding new glow to prevent shader stacking (performance critical with 180 pooled bullets)"
  - "Guard all preFX calls with WebGL-only safety checks for Canvas renderer fallback"

patterns-established:
  - "preFX glow pattern: store FX ref on scene, tween properties for state changes, remove on cleanup"
  - "Config-driven VFX: glowColor in weapon config auto-applied at spawn time"

requirements-completed: [VFX-02, VFX-03]

# Metrics
duration: 8min
completed: 2026-03-28
---

# Phase 23 Plan 02: Player Glow + Weapon Bullet Colors Summary

**preFX blue ambient glow on player ship with red damage flash/invulnerability shine, plus weapon-distinct bullet glow colors for all 40 weapons**

## Performance

- **Duration:** 8 min
- **Started:** 2026-03-28T13:55:29Z
- **Completed:** 2026-03-28T14:03:59Z
- **Tasks:** 2
- **Files modified:** 5

## Accomplishments
- Player ship has persistent blue preFX glow (0x4488ff) that pops against the dark starfield
- Damage triggers red flash (0xff0000, outerStrength 8) that tweens back to blue over 300ms
- Invulnerability periods (both standard and Quantum Phase) add a preFX shine effect, removed when invulnerability ends
- All 40 weapons in WEAPON_CONFIGS have unique glowColor fields with visually distinct colors
- WeaponManager.spawnBullet() auto-resolves glowColor from weapon config and applies preFX.addGlow
- Recycled bullets have preFX cleared before re-application, preventing shader stacking
- MainGun bullets get light blue glow (0x88ccff) via both legacy and subsystem fire paths

## Task Commits

Each task was committed atomically:

1. **Task 1: Player ship preFX glow with damage flash and invulnerability shine** - `bc56f96` (feat)
2. **Task 2: Weapon-distinct bullet glow colors via config and preFX** - `561f668` (feat)

## Files Created/Modified
- `src/scenes/GameScenePlayer.js` - Player blue glow in createPlayer(), legacy bullet glow in firePlayerBullet()
- `src/scenes/GameScene.js` - Red damage flash tween and invulnerability shine effect in damagePlayer()
- `src/config/weapons.js` - glowColor field added to all 40 weapon entries
- `src/systems/WeaponManager.js` - Import WEAPON_CONFIGS, auto-resolve glowColor, apply preFX.addGlow with recycled bullet clearing
- `src/weapons/MainGun.js` - Explicit light blue glowColor in MainGun.fire() opts

## Decisions Made
- Stored player glow reference as `scene._playerGlowFx` for cross-method access between createPlayer() and damagePlayer()
- Auto-resolve glowColor from WEAPON_CONFIGS in WeaponManager.spawnBullet() using weaponId lookup, so individual weapons don't need to explicitly pass it
- Used `b.preFX.clear()` before adding new glow on recycled bullets to prevent shader stacking (critical with 180 pooled bullets)
- All preFX calls guarded with WebGL-only safety checks (preFX is undefined on Canvas renderer)

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing Critical] MainGun legacy fire path in GameScenePlayer.js**
- **Found during:** Task 2
- **Issue:** The plan mentioned handling MainGun glow but `firePlayerBullet()` in GameScenePlayer.js creates bullets directly without going through WeaponManager.spawnBullet(), so those bullets would not get glow
- **Fix:** Added preFX.addGlow(0x88ccff) directly in the firePlayerBullet() loop after bullet body setup
- **Files modified:** src/scenes/GameScenePlayer.js
- **Verification:** Build passes, both fire paths produce glowing bullets
- **Committed in:** 561f668 (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 missing critical)
**Impact on plan:** Essential for correctness — legacy fire path would have produced non-glowing bullets otherwise. No scope creep.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- preFX glow foundation complete for player and bullets
- glowColor config available for all 40 weapons, ready for future phases to use for particle color matching
- Phase 24 (shader pipeline) can build on the preFX patterns established here
- Phase 25 (particle effects) can read glowColor for color-matched particles

## Self-Check: PASSED

All 5 modified files verified on disk. Both task commits (bc56f96, 561f668) verified in git log.

---
*Phase: 23-additive-blending-glow-foundation*
*Completed: 2026-03-28*
