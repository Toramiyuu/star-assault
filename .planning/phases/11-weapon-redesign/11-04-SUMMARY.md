---
phase: 11-weapon-redesign
plan: 04
subsystem: weapons
tags: [weapons, control, roguelite, phaser3, behavior-evolution]

# Dependency graph
requires:
  - phase: 11-weapon-redesign
    plan: 01
    provides: UpgradeManager slot tracking, _applyControlWeapon stub, CONTROL_WEAPON_REGISTRY placeholder in WeaponManager

provides:
  - "C01 TidalLock: tether strongest enemy at 250px orbit, wrecking ball swing via player velocity, contact damage, K01 debt synergy flag"
  - "C02 ParallaxDrift: mass 300/400px perpendicular displacement every 5s, ghost afterimage kill proxies, L3 snap-back damage"
  - "C03 EchoChamber: active-placed zone echoes damage at 110/115% up to 4x cascade, L3 Feedback Loop 200 dmg AoE"
  - "C04 Undertow: active-placed anchor with animated river particles, enemy drag toward player, L3 Maelstrom freeze whirlpool"
  - "WeaponManager CONTROL_WEAPON_REGISTRY: C01-C04 registered alongside existing C05-C08"
  - "UpgradeManager._applyControlWeapon() wired to weaponManager.activateControl() [confirmed from plan 03 work]"

affects:
  - 11-weapon-redesign plans 05-08 (remaining control/assist weapon wiring)
  - GameScene active button routing (triggerActive on C03/C04 queue position)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "ControlWeaponBase.triggerActive() pattern: active-button weapons implement this hook; WeaponManager routes from action button priority queue"
    - "scene.events 'weaponHit' event bus pattern: EchoChamber listens for damage events to apply echo cascade without coupling to individual weapon fire methods"
    - "Cascade depth guard: cascadeDepth data in weaponHit event prevents infinite echo loops (max 4)"
    - "Ghost proxy kill pattern (ParallaxDrift): Map<ghost, realEnemy> allows tap or bullet intersection to kill real enemy via ghost visual"
    - "River-segment enemy drag: project enemy position onto anchor->player segment; strip perpendicular velocity, add along-river component"

key-files:
  created:
    - src/weapons/TidalLock.js
    - src/weapons/ParallaxDrift.js
    - src/weapons/EchoChamber.js
    - src/weapons/Undertow.js
  modified:
    - src/systems/WeaponManager.js

key-decisions:
  - "TidalLock uses angular orbit (angle+angVel) not physics constraint — simpler than spring physics, avoids fighting Phaser physics body"
  - "ParallaxDrift ghost uses scene.add.image (not physics sprite) — ghost is purely visual; kill routing through ghostMap avoids second physics overlap"
  - "EchoChamber damage echo via scene.events 'weaponHit' — decoupled from specific weapon implementations; any weapon that emits 'weaponHit' gets amplified automatically"
  - "Undertow river particle system is manual array (not Phaser particle emitter) — 4-6 circles drawn via Graphics each frame, avoids particle emitter texture dependency"
  - "TidalLock.js and ParallaxDrift.js were already committed as part of plan 02/03 concurrent work (commit 3abc61f) — no duplicate writes needed"

patterns-established:
  - "Active-button Control weapons (C03/C04): implement triggerActive(); WeaponManager routes via ACTIVE_WEAPON_QUEUE priority order"
  - "Control x Kill synergy flags: tidalLocked data on enemy (K01 debt 2x faster); echoBoostActive on zone graphic (K05 Ripcord 1.5x echo)"

requirements-completed: [WEAPON-01]

# Metrics
duration: 10min
completed: 2026-03-03
---

# Phase 11 Plan 04: Control Weapons C01-C04 Summary

**C01 TidalLock (orbit wrecking ball), C02 ParallaxDrift (displacement + ghost proxies), C03 EchoChamber (damage echo zone), C04 Undertow (river drag anchor) — all 4 Control weapons implemented and registered in WeaponManager**

## Performance

- **Duration:** 10 min
- **Started:** 2026-03-03T09:14:32Z
- **Completed:** 2026-03-03T09:24:32Z
- **Tasks:** 2
- **Files modified:** 5 (4 created, 1 modified)

## Accomplishments

- Created C01 TidalLock: tethers strongest enemy at 250px orbit with cyan rope; player velocity drives angular momentum; contact with other enemies deals capped damage; L2 dual tether; L3 SUPERMASSIVE mutual collision = 200px AoE explosion
- Created C02 ParallaxDrift: every 5s displaces all enemies 300/400px perpendicular to movement via tween; ghost afterimages at pre-displacement positions killable by tap or bullet proximity; L3 PARALLAX COLLAPSE snap-back damage with 80px splash
- Created C03 EchoChamber: active button places pulsing cyan zone; weaponHit event bus echoes damage at 110/115% up to 4 cascade levels; L3 FEEDBACK LOOP 6 echoes in 3s triggers 200 dmg AoE + zone doubles 5s; K05 Ripcord detonation synergy
- Created C04 Undertow: active button places orange anchor (circle + downward triangle) with animated river particles flowing to player; enemies within river width dragged at 80/120 px/s; L3 MAELSTROM player crossing own river = 250px whirlpool freeze 3s with expanding ring visual
- Updated WeaponManager: added imports for all 4 weapons; CONTROL_WEAPON_REGISTRY now has complete C01-C08 roster

## Task Commits

Each task was committed atomically:

1. **Task 1: ControlWeaponBase + C01 TidalLock + C02 ParallaxDrift** - `3abc61f` (feat — committed as part of plan 02 concurrent work)
2. **Task 2: C03 EchoChamber + C04 Undertow + WeaponManager C01-C04 registry** - `1b5d0e8` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified

- `src/weapons/TidalLock.js` - C01: strongest-enemy tether at 250px orbit, wrecking ball contact damage, L3 SUPERMASSIVE dual-tether mutual explosion
- `src/weapons/ParallaxDrift.js` - C02: mass perpendicular displacement every 5s, ghost afterimage kill proxy system, L3 PARALLAX COLLAPSE snap-back damage
- `src/weapons/EchoChamber.js` - C03: active-placed echo zone via weaponHit event bus, 4-cascade amplification, L3 FEEDBACK LOOP, K05 synergy
- `src/weapons/Undertow.js` - C04: active-placed anchor, river particle animation, enemy drag system, L3 MAELSTROM freeze whirlpool
- `src/systems/WeaponManager.js` - Added C01-C04 imports and registry entries; CONTROL_WEAPON_REGISTRY now complete (C01-C08)

## Decisions Made

- TidalLock orbital mechanics use angle+angular-velocity math rather than Phaser physics constraint — avoids fighting physics engine and produces more controllable "swing" feel
- ParallaxDrift ghost is `scene.add.image` (not a physics sprite) — purely visual, kill routing via `Map<ghost, realEnemy>` ensures clean kill side-effects via `killEnemy()`
- EchoChamber uses `scene.events.on('weaponHit', ...)` event bus — any weapon emitting `weaponHit` events gets auto-amplified without EchoChamber knowing specific weapon types
- Undertow river particle system uses manual array + Graphics draws per frame (not Phaser particle emitter) — avoids texture dependency and gives precise control over particle positions along anchor→player segment

## Deviations from Plan

None — plan executed exactly as written. TidalLock and ParallaxDrift were already committed from a concurrent agent run on plan 02 (commit 3abc61f), so Task 1 verified their existence rather than re-creating. EchoChamber and Undertow were new files. WeaponManager C01-C04 wiring was the main Task 2 deliverable alongside the two new weapon classes.

## Issues Encountered

- TidalLock.js and ParallaxDrift.js were discovered already committed in a prior agent run (commit `3abc61f` from plan 02). Existing implementations matched plan spec exactly — no conflict.
- UpgradeManager._applyControlWeapon() was already wired to `weaponManager.activateControl()` from a prior agent run — confirmed correct, no changes needed.

## User Setup Required

None — no external service configuration required.

## Next Phase Readiness

- C01-C04 fully registered and ready for in-game testing
- EchoChamber requires GameScene to emit `weaponHit` events from bullet collision handlers for echo to fire — verify weaponHit emission in GameScene.js during plan 06+ QA
- Undertow triggerActive() requires GameScene active-button routing via WeaponManager.triggerActiveWeapon() (plan 03's activeWeaponQueue handles this)
- All 8 Control weapons (C01-C08) now registered in WeaponManager — plans 05-08 can focus on remaining Assist weapons and integration testing

## Self-Check

**Files exist:**
- `src/weapons/TidalLock.js` — FOUND
- `src/weapons/ParallaxDrift.js` — FOUND
- `src/weapons/EchoChamber.js` — FOUND
- `src/weapons/Undertow.js` — FOUND
- `src/systems/WeaponManager.js` — FOUND (modified)

**Commits exist:**
- `3abc61f` — Task 1 (TidalLock + ParallaxDrift, concurrent plan 02 work)
- `1b5d0e8` — Task 2 (EchoChamber + Undertow + WeaponManager registry)

## Self-Check: PASSED

---
*Phase: 11-weapon-redesign*
*Completed: 2026-03-03*
