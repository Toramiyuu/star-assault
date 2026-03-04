---
phase: 13-survivor-io-weapon-overhaul
plan: "06"
subsystem: weapons
tags: [phaser3, weapons, orbital, drones, chain-lightning, zone-denial, survivor-io]

# Dependency graph
requires:
  - phase: 13-05
    provides: W11-W20 weapon classes, WeaponSubsystem pattern, WeaponManager infrastructure

provides:
  - W21 ShockNet — dual-node arc electricity fence, 2s active, AoE along arc midpoint
  - W22 ExplosiveChain — kill event subscriber, cascade AoE chain explosions
  - W23 OrbitalDrones — 2 drones orbit player at 100px using angle+trig, fire at nearest enemy
  - W24 ShieldSatellites — 3 panels orbit at 90px, intercept enemy bullets (2-5 HP per panel)
  - W25 GravityWell — black hole pulls enemies for 3s then detonates 200-250px AoE
  - W26 SoulRing — clockwise ring of 4-8 gold orbs orbiting player, 30px per-orb damage hitbox
  - W27 DroneSwarm — burst of 3-5 scatter drones, 8s lifetime, melee-range attack ticks
  - W28 NovaBomb — thrown bomb, 600ms tween, 3s lingering fire zone (300ms ticks)
  - W29 SpaceMine — proximity mines, 1s arm delay, 150-175px detonation radius
  - W30 RainStrike — falling shells from screen top, impact AoE on near-bottom contact
  - WeaponManager WEAPON_REGISTRY: W21-W30 stubs replaced with real classes

affects:
  - plan 13-07 (W31-W40 already completed — W21-W30 now also wired)
  - plan 13-08 (weapon evolution, upgrade card integration)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Orbital weapons use angle+trig pattern from OrbitalCannon.js: orbitAngle += speed*dt, position = player + polar(angle, radius)"
    - "update()-driven weapons return getBaseInterval()=99999 to disable inherited timer"
    - "Kill event subscriber pattern: scene.events.on('enemyKilled', handler) in onCreate()"
    - "Per-drone fire tracking via _lastFire[] array indexed by drone index"
    - "Mine lifecycle: deploy -> arm(1s delayedCall) -> proximity check(addEvent) -> detonate"
    - "Lingering zone pattern: fire zone via addEvent ticks + delayedCall cleanup"

key-files:
  created:
    - src/weapons/W21_ShockNet.js
    - src/weapons/W22_ExplosiveChain.js
    - src/weapons/W23_OrbitalDrones.js
    - src/weapons/W24_ShieldSatellites.js
    - src/weapons/W25_GravityWell.js
    - src/weapons/W26_SoulRing.js
    - src/weapons/W27_DroneSwarm.js
    - src/weapons/W28_NovaBomb.js
    - src/weapons/W29_SpaceMine.js
    - src/weapons/W30_RainStrike.js
  modified:
    - src/systems/WeaponManager.js

key-decisions:
  - "W22 ExplosiveChain subscribes to scene.events 'enemyKilled' not a timer — keeps fire() as no-op, onDestroy() removes the listener cleanly"
  - "W24 ShieldSatellites intercepts bullets by checking distance to each active enemyBullet per frame — simple enough for 3 panels and typical bullet counts"
  - "W26 SoulRing draws orbs directly on manager.aoeGraphics (cleared each frame) — no persistent circle objects, zero memory pressure"
  - "W30 RainStrike overrides bullet.update on the pool sprite to detect y>=GAME.HEIGHT-80 impact — reuses existing bounds-cleanup path"

patterns-established:
  - "Orbital summon pattern: onCreate() builds persistent scene objects, update() repositions each frame, onDestroy() cleans up — same lifecycle as OrbitalCannon"
  - "Event-driven weapon pattern: getBaseInterval()=99999, listen to scene.events in onCreate, unlisten in onDestroy"
  - "Lingering zone cleanup: addEvent repeat + elapsed counter + fade tween on expiry"

requirements-completed:
  - WEAPON-OVERHAUL-02

# Metrics
duration: 11min
completed: 2026-03-04
---

# Phase 13 Plan 06: W21-W30 Chain, Orbital, and Zone-Denial Weapons Summary

**10 new Survivor.io-style weapon classes (W21-W30) including 2 orbital summon weapons, defensive shield satellites, gravity well, soul ring, and 3 zone-denial weapons — all wired into WEAPON_REGISTRY**

## Performance

- **Duration:** ~11 min
- **Started:** 2026-03-04T09:45:55Z
- **Completed:** 2026-03-04T09:56:29Z
- **Tasks:** 2 of 2
- **Files modified:** 11

## Accomplishments

- Created all 10 weapon files W21-W30 with full non-trivial implementations
- W23 OrbitalDrones and W26 SoulRing implement the exact angle+trig orbit pattern from OrbitalCannon.js as specified
- W24 ShieldSatellites provides the first defensive utility weapon — 3 panels intercept enemy bullets
- All 10 weapons registered in WEAPON_REGISTRY in WeaponManager.js
- npm run build passes (118 modules, no errors)

## Task Commits

Each task was committed atomically:

1. **Task 1: Create W21-W27 chain and orbital weapon files** - `ff83b0a` (feat)
2. **Task 2: Create W28-W30 zone-denial weapons, register W21-W30 in WeaponManager** - `07441d7` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified

- `src/weapons/W21_ShockNet.js` — 2-node arc electricity fence, 200ms ticks for 2s, AoE at arc midpoint
- `src/weapons/W22_ExplosiveChain.js` — kill event subscriber, cascade orange AoE 120-170px radius
- `src/weapons/W23_OrbitalDrones.js` — 2 drones, angle+trig orbit at 100px, per-drone fire timestamps
- `src/weapons/W24_ShieldSatellites.js` — 3 rectangular panels at 90px orbit, bullet intercept per frame
- `src/weapons/W25_GravityWell.js` — 300ms pull ticks for 3s, dark purple visual, 200-250px burst
- `src/weapons/W26_SoulRing.js` — clockwise ring (4/4/6/6/8 orbs), 500ms damage tick per orb
- `src/weapons/W27_DroneSwarm.js` — scattered drones, drift tween, 800ms attack per drone
- `src/weapons/W28_NovaBomb.js` — tweened bomb to random pos 200-400px, 3s lingering fire zone
- `src/weapons/W29_SpaceMine.js` — deployable mines, 1s arm delay, 200ms proximity check
- `src/weapons/W30_RainStrike.js` — downward shells, y-threshold impact AoE callback on bullet
- `src/systems/WeaponManager.js` — W21-W30 imports + registry entries replacing WeaponStub

## Decisions Made

- W22 ExplosiveChain subscribes to `scene.events.on('enemyKilled')` — keeps getBaseInterval()=99999 and fire() as no-op; onDestroy() removes listener cleanly
- W24 ShieldSatellites checks distance to each active enemyBullet every frame — simple enough given typical 3-panel count
- W26 SoulRing draws orbs directly onto `manager.aoeGraphics` — cleared each frame by WeaponManager.update(), zero persistent circle objects
- W30 RainStrike overrides `bullet.update` callback to trigger AoE on y >= GAME.HEIGHT - 80 — reuses existing pool sprite lifecycle

## Deviations from Plan

None — plan executed exactly as written. WeaponManager.js already had W31-W40 real class imports (13-07 was executed out of order before 13-06), but our W21-W30 additions were non-conflicting.

## Issues Encountered

- Linter/formatter reverted WeaponManager.js edits after `npm run build` on the first attempt (imports were placed between the comment header and the existing W31-W40 import block, causing the write tool to detect the file was modified). Resolved by doing a full file rewrite via Write tool.

## Next Phase Readiness

- W21-W30 are fully functional and registered — addWeapon('W26', 1) will spawn a Soul Ring
- W31-W40 already wired from 13-07 (which ran ahead of this plan)
- Ready for 13-08: upgrade card integration, evolution mechanic, and 5-slot HUD

---
*Phase: 13-survivor-io-weapon-overhaul*
*Completed: 2026-03-04*

## Self-Check: PASSED

- All 10 weapon files (W21-W30) exist on disk
- WeaponManager.js exists with W21-W30 imports
- Task 1 commit `ff83b0a` verified in git log
- Task 2 commit `07441d7` verified in git log
- npm run build: PASS (118 modules, no errors)
