---
phase: 23-additive-blending-glow-foundation
plan: 03
subsystem: vfx
tags: [phaser, preFX, glow, addGlow, enemy-bullets, danger-feedback]

# Dependency graph
requires:
  - phase: 23-02
    provides: "preFX glow infrastructure, weapon bullet colors, player glow"
provides:
  - "Red/orange danger glow on all enemy bullet sources (11 call sites across 6 files)"
  - "applyEnemyBulletGlow() shared helper in CombatUtils.js"
  - "Complete Phase 23 VFX foundation (VFX-01 through VFX-05)"
affects: [24-shader-effects, 26-game-feel]

# Tech tracking
tech-stack:
  added: []
  patterns: ["Shared glow helper with preFX.clear() for pooled bullet recycling"]

key-files:
  created: []
  modified:
    - src/utils/CombatUtils.js
    - src/scenes/GameScene.js
    - src/entities/EnemyBehaviors.js
    - src/entities/AAXBossAttacks.js
    - src/entities/Boss.js
    - src/entities/FiggyKunBoss.js
    - src/systems/BossManager.js

key-decisions:
  - "Shared applyEnemyBulletGlow() helper in CombatUtils.js for DRY across 6 files"
  - "preFX.clear() before addGlow prevents shader stacking on recycled pooled bullets"
  - "Glow color 0xff2200 (red/orange) distinct from player palette (blue/green/purple)"

patterns-established:
  - "Enemy bullet glow pattern: import applyEnemyBulletGlow, call after texture/scale setup, before body.enable"

requirements-completed: [VFX-04]

# Metrics
duration: 5min
completed: 2026-03-28
---

# Phase 23 Plan 03: Enemy Bullet Danger Glow Summary

**Red/orange preFX danger glow on all 11 enemy bullet creation sites across 6 files using shared CombatUtils helper**

## Performance

- **Duration:** 5 min
- **Started:** 2026-03-28T14:06:45Z
- **Completed:** 2026-03-28T14:12:36Z
- **Tasks:** 2
- **Files modified:** 7

## Accomplishments
- Created shared `applyEnemyBulletGlow()` helper in CombatUtils.js with preFX.clear() for safe recycling
- Applied red/orange danger glow (0xff2200) to all 11 enemy bullet creation sites across 6 files
- Enemy glow clearly distinct from player weapon palette (blue/green/purple vs red/orange)
- Completes all Phase 23 VFX requirements (VFX-01 through VFX-05)

## Task Commits

Each task was committed atomically:

1. **Task 1: Enemy bullet danger glow across all fire sources** - `e4e49c7` (feat)
2. **Task 2: Visual verification of all Phase 23 VFX** - auto-approved (checkpoint, auto_advance=true)

## Files Created/Modified
- `src/utils/CombatUtils.js` - Added applyEnemyBulletGlow() shared helper with preFX.clear() + addGlow(0xff2200)
- `src/scenes/GameScene.js` - Applied glow in fireEnemyBullet() for regular enemy bullets
- `src/entities/EnemyBehaviors.js` - Applied glow in fireDiveSpread() and fireAimedBullet()
- `src/entities/AAXBossAttacks.js` - Applied glow in spawnBullet() and fireMouthSpread() horizontal sweep
- `src/entities/Boss.js` - Applied glow in reflected bullets, _spawnHomingMissile, _spawnEnemyBullet
- `src/entities/FiggyKunBoss.js` - Applied glow in _spawnHomingMissile and _spawnBullet
- `src/systems/BossManager.js` - Applied glow in phase 3 aimed bullet

## Decisions Made
- Used shared helper in CombatUtils.js rather than inline preFX calls — keeps all 6 files DRY and centralizes glow parameters
- preFX.clear() before addGlow() prevents shader stacking when bullets are recycled from the pool (critical for 80-bullet pool)
- Chose 0xff2200 (red-orange) for enemy glow — strong contrast with player blue/green/purple palette

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- All Phase 23 (Additive Blending + Glow Foundation) VFX requirements complete
- VFX-01: Additive blending on projectiles, energy pickups, explosions (23-01)
- VFX-02: Player blue glow, red damage flash, invulnerability shine (23-02)
- VFX-03: 9+ weapon types with distinct bullet glow colors (23-02)
- VFX-04: Enemy bullets have red/orange danger glow (23-03)
- VFX-05: XP gems and pickups pulse with glow intensity (23-01)
- Ready for Phase 24 (Shader Effects) which builds on this glow foundation

---
*Phase: 23-additive-blending-glow-foundation*
*Completed: 2026-03-28*
