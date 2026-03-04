---
phase: 13-survivor-io-weapon-overhaul
plan: 07
subsystem: weapons
tags: [phaser3, weapon-system, survivor-io, aoe, movement-reactive, auto-charge, freeze, emp, poison]

requires:
  - phase: 13-04
    provides: WeaponSubsystem base class, WeaponManager WEAPON_REGISTRY, W01-W10 implementations
  - phase: 13-05
    provides: W11-W20 weapon implementations, facingAngle pattern, update()-driven weapons
  - phase: 13-06
    provides: W21-W30 weapon implementations, orbital/summon/zone-denial patterns, enemyKilled event

provides:
  - W31-W40 weapon class files with non-trivial fire()/update() implementations
  - W31 CryoBolt — piercing freeze bolt (freeze data key on bullets, 1500ms immobilize)
  - W32 FrostCross — 4-directional (L1-3) / 8-directional (L4+) frost shots
  - W33 PhaseTrap — rift zone at player position, 6s AoE DoT ticking every 400ms
  - W34 InfernoTrail — fire zones placed on enemy kill positions via enemyKilled event
  - W35 Chakram — perpendicular spinning blades that reverse toward player after 700ms
  - W36 EMPBurst — disables ALL enemy bullets for 3-4s, zero damage (pure utility)
  - W37 PoisonMist — 5s poison cloud at enemy cluster centroid, DoT ticking
  - W38 Slipstream — fires in movement direction only while moving (update()-driven)
  - W39 VoidCoil — charge accumulates while moving, radial AoE detonation on stop
  - W40 ChargedBolt — 2s auto-charge then massive pierce shot in facing direction
  - WEAPON_REGISTRY fully populated: all 40 W-series slots use real classes (no stubs)
  - GameSceneCollisions: freeze bullet data key support for W31 CryoBolt
  - CombatUtils.killEnemy() already emits 'enemyKilled' (W22/W34 hook verified)

affects: [13-08, 13-09, GameScene, SandboxScene, WeaponManager, GameSceneCollisions]

tech-stack:
  added: []
  patterns:
    - "update()-driven weapons: getBaseInterval()=99999, override update() to bypass parent timer"
    - "Movement-reactive pattern: check player.body.speed > threshold in update()"
    - "Charge accumulation pattern: delta/1000 * chargeRate, Math.min(1.0, charge)"
    - "Event-hooked weapon: onCreate() subscribes, onDestroy() unsubscribes scene events"
    - "Bullet data key extension: spawnBullet() + b.setData('freeze', ms) for CC effects"
    - "Freeze CC in collision handler: _frozen guard prevents stacking; restores tint correctly"

key-files:
  created:
    - src/weapons/W31_CryoBolt.js
    - src/weapons/W32_FrostCross.js
    - src/weapons/W33_PhaseTrap.js
    - src/weapons/W34_InfernoTrail.js
    - src/weapons/W35_Chakram.js
    - src/weapons/W36_EMPBurst.js
    - src/weapons/W37_PoisonMist.js
    - src/weapons/W38_Slipstream.js
    - src/weapons/W39_VoidCoil.js
    - src/weapons/W40_ChargedBolt.js
  modified:
    - src/systems/WeaponManager.js
    - src/scenes/GameSceneCollisions.js

key-decisions:
  - "W38 Slipstream: override full update() (not just fire()) to accumulate delta correctly and reset on stop"
  - "W39 VoidCoil: draw charging aura via manager.aoeGraphics (cleared each frame) not add.graphics()"
  - "W40 ChargedBolt: _firing flag prevents double-fire within same update tick"
  - "W34 InfernoTrail: receives enemy object from 'enemyKilled' event — x/y extracted from enemy before destroy()"
  - "W36 EMPBurst: restore deactivated bullets only if b.active===false to avoid restoring recycled pool entries"
  - "Freeze collision handler: _frozen data key gates freeze to prevent re-application while frozen"

patterns-established:
  - "update()-driven weapons bypass parent timer: getBaseInterval()=99999 is the signal"
  - "Movement-reactive weapons: player.body.speed threshold check in update()"
  - "Charge systems: accumulate via (delta/1000)*rate, clamp to [0,1], detonate below threshold"
  - "Event-hooked weapons: always bind in constructor (this._onKill = ..bind(this)) for off() compat"

requirements-completed:
  - WEAPON-OVERHAUL-02

duration: 8min
completed: 2026-03-04
---

# Phase 13 Plan 07: W31-W40 Weapons + Full 40-Weapon Registry Summary

**W31-W40 weapon implementations completing the 40-weapon pool: freeze CC (CryoBolt), EMP bullet-disable utility, movement-reactive Slipstream/VoidCoil, auto-charge ChargedBolt, and poison/inferno zone-denial weapons**

## Performance

- **Duration:** 8 min
- **Started:** 2026-03-04T09:06:26Z
- **Completed:** 2026-03-04T09:14:29Z
- **Tasks:** 2
- **Files modified:** 12 (10 created, 2 modified)

## Accomplishments
- Created all 10 weapon class files W31-W40, each extending WeaponSubsystem with non-trivial mechanics
- W36 EMPBurst: first pure-utility zero-damage weapon — disables all enemy bullets for up to 4s
- W39 VoidCoil + W40 ChargedBolt: movement-reactive/auto-charge update()-driven weapons
- WEAPON_REGISTRY now fully populated: all 40 W-series slots use real weapon classes (zero WeaponStub entries)
- GameSceneCollisions extended with 'freeze' bullet data key handler for W31 CryoBolt CC effect
- 'enemyKilled' event already present in CombatUtils.killEnemy() — W22 ExplosiveChain and W34 InfernoTrail hooks verified working

## Task Commits

Each task was committed atomically:

1. **Task 1: Create W31-W40 weapon class files** - `684a824` (feat)
2. **Task 2: Register W31-W40 in WeaponManager; add freeze support** - `bf640cb` (feat)

**Plan metadata:** (docs commit — created below)

## Files Created/Modified
- `src/weapons/W31_CryoBolt.js` — Pierce freeze bolt; bullet gets freeze=1500 data key for CC
- `src/weapons/W32_FrostCross.js` — 4-diagonal (L1-3) / 8-directional (L4+) frost shots
- `src/weapons/W33_PhaseTrap.js` — Rift zone at player position; 6s DoT every 400ms; max rift cap
- `src/weapons/W34_InfernoTrail.js` — Fire zone at kill positions; hooks 'enemyKilled' scene event
- `src/weapons/W35_Chakram.js` — Perpendicular spinning blades; reverses toward player at 700ms
- `src/weapons/W36_EMPBurst.js` — Disables all enemy bullets; EMP ring visual; NO damage
- `src/weapons/W37_PoisonMist.js` — Poison cloud at enemy cluster centroid; 5s DoT stacking
- `src/weapons/W38_Slipstream.js` — Fires in movement direction only while moving; update()-driven
- `src/weapons/W39_VoidCoil.js` — Charge while moving, radial AoE detonation on stop; update()-driven
- `src/weapons/W40_ChargedBolt.js` — 2s auto-charge; massive pierce=99 shot in facing direction; update()-driven
- `src/systems/WeaponManager.js` — Added W31-W40 imports; replaced last 10 stubs with real classes
- `src/scenes/GameSceneCollisions.js` — Added freeze CC application on bullet hit with _frozen guard

## Decisions Made
- W38 Slipstream overrides full `update()` rather than just `fire()` — delta accumulation must reset to 0 when player stops, which parent update() doesn't support
- W39 VoidCoil draws charging aura via `manager.aoeGraphics` (cleared each frame by WeaponManager) rather than creating/destroying Graphics objects
- W40 ChargedBolt uses `_firing` flag to prevent double-fire within a single update() tick
- W34 InfernoTrail receives enemy object (not x/y) from 'enemyKilled' — CombatUtils emits `enemy` reference with x/y still valid before destroy()
- W36 EMPBurst restoration guard: only restores bullet if `b.active===false` to avoid restoring pool entries that were recycled to new bullets
- Freeze collision handler uses `_frozen` data key gate to prevent re-applying freeze while already frozen

## Deviations from Plan

None - plan executed exactly as written.

CombatUtils.killEnemy() already emitted 'enemyKilled' at line 103 (passing enemy object) — the plan's "check and add if missing" step found it already present. W34's `_onKill(enemy)` handler extracts x/y from the enemy object rather than expecting `_onKill(x, y)` as the plan spec suggested.

## Issues Encountered
- Build failure on first `npm run build` attempt was a pre-existing issue: `vite-plugin-static-copy` failing on a missing craftpix asset PNG file. Second run succeeded with `118 modules transformed`. The asset copy error is out-of-scope and pre-existed plan 13-07.

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- All 40 weapons implemented and registered — WEAPON_REGISTRY complete
- Plan 13-08 can proceed with evolution mechanic (weapon upgrade paths/combinations)
- Plan 13-09 can proceed with integration/balance pass
- Freeze CC in GameSceneCollisions is active — any weapon setting `bullet.setData('freeze', ms)` will auto-work

## Self-Check: PASSED

- All 10 W31-W40 files: FOUND
- WeaponStub count in WeaponManager: 1 (class def only, not used in registry)
- Task commits: 684a824, bf640cb — FOUND
- SUMMARY commit: d35647b — FOUND
- Build: 118 modules transformed, PASS

---
*Phase: 13-survivor-io-weapon-overhaul*
*Completed: 2026-03-04*
