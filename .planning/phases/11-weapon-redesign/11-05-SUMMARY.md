---
phase: 11-weapon-redesign
plan: 05
subsystem: weapons
tags: [weapons, control, roguelite, phaser3, combat, synergy]

# Dependency graph
requires:
  - phase: 11-weapon-redesign
    provides: UpgradeManager _applyControlWeapon() stub, controlSlots tracking, CONTROL_WEAPON_REGISTRY (Plans 02-03 created KillWeaponBase + activateKill)
  - phase: 11-weapon-redesign plan 01
    provides: C01-C08 card stubs in upgrades.js, UpgradeManager routing skeleton
provides:
  - "ControlWeaponBase.js — base class for all C01-C08 Control weapons"
  - "GravityStitch.js (C05) — orbital enemy pair linking, slingshot direction timing, cascade L3"
  - "SignalScramble.js (C06) — scrambled enemies copy and fire received weapon hits at allies"
  - "BehavioralOverride.js (C07) — enemy recruitment to blue ally, chain kills, simultaneous self-destruct L3"
  - "QuarantineBuoy.js (C08) — placed sticky buoy, wall at 3 absorbed, pandemic pulse L3"
  - "WeaponManager CONTROL_WEAPON_REGISTRY with C05-C08 registered"
  - "WeaponManager activateControl() method mirroring activateKill()"
  - "UpgradeManager _applyControlWeapon() wired to activateControl()"
  - "8 Control x Kill synergy pairs documented in CONTROL_WEAPON_REGISTRY comment"
affects:
  - 11-weapon-redesign plans 06-08 (Assist weapons and HUD)
  - UpgradeManager (controlSlots routing now fully live)
  - WeaponManager triggerActive() (C08 Quarantine Buoy in active queue)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "ControlWeaponBase mirrors KillWeaponBase: activate(scene)/deactivate()/setLevel(n)/update(delta)/triggerActive() interface"
    - "Control weapon timer pattern: scene.time.addEvent loop in onActivate(); removed in onDeactivate()"
    - "Enemy data flag synergy system: stitchPartner/scrambled/overrideAlly/quarantined flags readable by Kill weapons"
    - "activateControl() pattern: identical to activateKill() — Map lookup, instantiate if absent, setLevel always called"

key-files:
  created:
    - src/weapons/ControlWeaponBase.js
    - src/weapons/GravityStitch.js
    - src/weapons/SignalScramble.js
    - src/weapons/BehavioralOverride.js
    - src/weapons/QuarantineBuoy.js
  modified:
    - src/systems/WeaponManager.js
    - src/systems/UpgradeManager.js

key-decisions:
  - "ControlWeaponBase created here (Plan 05) not Plan 04 — Plans 02-05 are parallel wave 2 and ControlWeaponBase was missing; created as Rule 3 blocking fix"
  - "GravityStitch slingshot direction uses scene.time.now timing (not physics angle) — provides the 'timing = direction' gameplay feel described in design doc"
  - "SignalScramble copy projectiles are manual Graphics circles (no bullet pool) — avoids coupling to player bullet pool for enemy-fired copies"
  - "BehavioralOverride ally firing uses tween-based pseudo-projectiles instead of physics bullets — ally fires don't need pierce/crit system"
  - "QuarantineBuoy triggerActive() places buoy at player position — matches active button semantic from CONTEXT.md"
  - "All 8 Control x Kill synergy pairs documented as comments in CONTROL_WEAPON_REGISTRY — readable by future weapon implementations without runtime cost"

patterns-established:
  - "Control weapon active button: override triggerActive() in ControlWeaponBase subclass; WeaponManager.triggerActive() routes via ACTIVE_WEAPON_QUEUE check on activeControlWeapons"
  - "Enemy state flag synergy: enemy.setData('stitchPartner'/'scrambled'/'overrideAlly'/'quarantined') — Kill weapons check these flags to apply bonus effects"
  - "Control weapon cleanup pattern: _clearAll() called from onDeactivate(); scene event listeners removed; timers removed; graphics destroyed"

requirements-completed: [WEAPON-01]

# Metrics
duration: 9min
completed: 2026-03-03
---

# Phase 11 Plan 05: Control Weapons C05-C08 Summary

**C05-C08 Control weapons (GravityStitch orbital slingshot, SignalScramble enemy copy-fire, BehavioralOverride blue ally chain, QuarantineBuoy sticky wall) + full C01-C08 WeaponManager registry with 8 synergy pairs**

## Performance

- **Duration:** 9 min
- **Started:** 2026-03-03T09:12:23Z
- **Completed:** 2026-03-03T09:21:41Z
- **Tasks:** 2
- **Files modified:** 7 (5 created, 2 modified)

## Accomplishments
- Created ControlWeaponBase.js — base class for all C01-C08 Control weapons with activate/deactivate/setLevel/update/triggerActive interface
- Implemented GravityStitch (C05): links 2 enemy pairs in mutual orbit via magenta dashed thread; slingshot fires survivor perpendicular to stitch line at 600px/s through crowd; L3 GRAVITY CASCADE triggers further slingshotting + 400px+ shots curve toward player
- Implemented SignalScramble (C06): scrambles 1-3 nearest enemies (yellow flicker); tracks last weaponHit; fires 60/80/100% damage copies at allies after 1s delay; L3 BROADCAST JAM sync-fires across all visible enemies; K08 synergy via scrambleInstant flag
- Implemented BehavioralOverride (C07): promotes highest-HP enemy to blue ally (1.5x scale); ally fires at enemies every 1.5s; chain recruits on ally kill; simultaneous 150/200px AoE self-destruct at timer end; L3 3 allies + 150px rally aura -20% enemy speed
- Implemented QuarantineBuoy (C08): active button places yellow hexagon buoy; enemies stuck 2s with wobble; buoy grows per absorbed; 3 simultaneous = 12s impassable wall; L3 PANDEMIC PROTOCOL infects 120px zone + 50 dmg pulse at 10+ infected
- Updated WeaponManager with CONTROL_WEAPON_REGISTRY (C05-C08), activeControlWeapons Map, activateControl() method, Control weapon update loop, triggerActive() routing for C08
- Wired UpgradeManager._applyControlWeapon() to call weaponManager.activateControl()
- Documented all 8 Control x Kill synergy pairs in CONTROL_WEAPON_REGISTRY comments

## Task Commits

Each task was committed atomically:

1. **Task 1: C05 GravityStitch + C06 SignalScramble + ControlWeaponBase** - `9602ce1` (feat)
2. **Task 2: C07 BehavioralOverride + C08 QuarantineBuoy + WeaponManager registry** - `2126c93` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified
- `src/weapons/ControlWeaponBase.js` - Base class for C01-C08 Control weapons with triggerActive() for active-button weapons
- `src/weapons/GravityStitch.js` - C05: orbital pair linking, slingshot direction timing, L3 cascade + curve-back
- `src/weapons/SignalScramble.js` - C06: yellow flicker scramble, last-hit-weapon copy, L3 broadcast jam, K08 synergy
- `src/weapons/BehavioralOverride.js` - C07: blue ally recruitment, chain recruits, simultaneous self-destruct + AoE, L3 rally aura
- `src/weapons/QuarantineBuoy.js` - C08: sticky buoy, wall formation at 3 absorbed, L3 pandemic infection + pulse
- `src/systems/WeaponManager.js` - Added CONTROL_WEAPON_REGISTRY, activeControlWeapons, activateControl(), updated triggerActive() and destroy()
- `src/systems/UpgradeManager.js` - Wired _applyControlWeapon() to activateControl()

## Decisions Made
- ControlWeaponBase created in Plan 05 (not Plan 04) because Plans 02-05 run in parallel wave 2 and the base class was missing — Rule 3 auto-fix (blocking issue)
- Slingshot direction uses scene.time.now timing state for the "timing = direction" gameplay feel from CONTEXT.md
- Ally fire in BehavioralOverride uses tween pseudo-projectiles (not bullet pool) — alien bullets don't need pierce/crit system
- QuarantineBuoy triggerActive() places buoy at player position matching CONTEXT.md active button semantic

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Created ControlWeaponBase.js (missing dependency)**
- **Found during:** Task 1 (GravityStitch + SignalScramble)
- **Issue:** GravityStitch and SignalScramble extend ControlWeaponBase which didn't exist (Plan 04 hadn't run yet — parallel wave 2)
- **Fix:** Created src/weapons/ControlWeaponBase.js mirroring KillWeaponBase with triggerActive() hook
- **Files modified:** src/weapons/ControlWeaponBase.js (new)
- **Verification:** File exists, imports correctly in GravityStitch.js and SignalScramble.js
- **Committed in:** 9602ce1 (Task 1 commit)

---

**Total deviations:** 1 auto-fixed (blocking dependency)
**Impact on plan:** Single fix necessary — ControlWeaponBase is the interface all Control weapons implement. No scope creep.

## Issues Encountered
- None — all 4 weapons implemented and registered as specified

## User Setup Required
None — no external service configuration required.

## Next Phase Readiness
- All 4 Control weapons (C05-C08) fully implemented and registered in WeaponManager
- activateControl() API ready for Plan 04 (TidalLock/ParallaxDrift/EchoChamber/Undertow) to hook into
- UpgradeManager._applyControlWeapon() live — picking Control cards in-game will now activate weapons
- C08 QuarantineBuoy registered in ACTIVE_WEAPON_QUEUE for active button routing
- 8 Control x Kill synergy pairs documented as code comments — Kill weapons (Plans 02-03) can implement bonus effects by checking enemy data flags

## Self-Check

**Files exist:**
- `src/weapons/ControlWeaponBase.js` — FOUND
- `src/weapons/GravityStitch.js` — FOUND
- `src/weapons/SignalScramble.js` — FOUND
- `src/weapons/BehavioralOverride.js` — FOUND
- `src/weapons/QuarantineBuoy.js` — FOUND
- `src/systems/WeaponManager.js` — FOUND (modified)
- `src/systems/UpgradeManager.js` — FOUND (modified)

**Commits exist:**
- `9602ce1` — Task 1 (GravityStitch + SignalScramble + ControlWeaponBase)
- `2126c93` — Task 2 (BehavioralOverride + QuarantineBuoy + WeaponManager registry)

## Self-Check: PASSED

---
*Phase: 11-weapon-redesign*
*Completed: 2026-03-03*
