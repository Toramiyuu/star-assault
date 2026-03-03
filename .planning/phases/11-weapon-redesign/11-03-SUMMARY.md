---
phase: 11-weapon-redesign
plan: 03
subsystem: weapons
tags: [weapons, kill-weapons, active-button, passive, roguelite, phaser3]

# Dependency graph
requires:
  - phase: 11-weapon-redesign
    plan: 01
    provides: K05-K08 card definitions in upgrades.js, UpgradeManager._applyKillWeapon() stub
  - phase: 11-weapon-redesign
    plan: 02
    provides: KillWeaponBase class, K01-K04 implementations, WeaponManager.activateKill()
provides:
  - "K05 Ripcord: anchor plant, damage tether, detonation, Dead Man's Switch (L3)"
  - "K06 Molt: autonomous turret with HP-scaled fire rate, unarmed speed mode, Metamorphosis (L3)"
  - "K07 Afterimage: ghost at 3s-ago trajectory, independent fire, Crossfire Amplification (L3)"
  - "K08 Counterbattery: enemy bullet interception every 3s, homing counter-shots, Saturation Fire (L3)"
  - "WeaponManager.triggerActive(): priority queue dispatches to highest-priority active weapon"
  - "GameScene F key: calls triggerActive() without breaking existing key bindings"
affects:
  - 11-weapon-redesign plans 04-08 (Control/Assist weapon implementations)
  - GameScene input (F key added for active button)
  - WeaponManager (K05-K08 registry, ACTIVE_WEAPON_QUEUE, triggerActive, activateControl scaffold)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "KillWeaponBase subclass pattern: onActivate/onDeactivate/onLevelUp/onUpdate hooks + activate()/deactivate()/setLevel() public API"
    - "Active-button toggle state machine: IDLE->ANCHORED->IDLE (Ripcord), MERGED->MOLTED->MERGED (Molt)"
    - "Dead Man's Switch via damagePlayer() monkey-patch: idempotent wrap guard on scene._ripcordDMSPatched"
    - "Ring buffer position history: circular array, head pointer, 50ms tick update (Afterimage)"
    - "Dynamic fire interval reschedule: addEvent loop=false + reschedule in callback (Molt turret, Afterimage ghost)"
    - "Homing bullet via update() override with per-frame velocity steering, 45 deg/s turn rate (Counterbattery)"
    - "ACTIVE_WEAPON_QUEUE priority array: first matching active weapon fires (WeaponManager.triggerActive)"

key-files:
  created:
    - src/weapons/Ripcord.js
    - src/weapons/Molt.js
    - src/weapons/Afterimage.js
    - src/weapons/Counterbattery.js
  modified:
    - src/systems/WeaponManager.js
    - src/scenes/GameScene.js

key-decisions:
  - "Dead Man's Switch monkey-patches GameScene.damagePlayer() — idempotent guard via scene._ripcordDMSPatched prevents double-wrap; bound to scene not scene events since GameScene has no damage event emitter"
  - "Molt speed bonus uses playerStats.addPercent/removePercent pair — symmetric add/remove guarantees no permanent stat leak on reform; speed restored even if reform is forced by timeout"
  - "Afterimage ring buffer pre-fills with current player position on activate — ghost has valid position immediately instead of 3s delay before first sensible position"
  - "Counterbattery Saturation Fire listens to scene.events 'enemyKilled' — fire-and-forget; saturationUsed flag prevents infinite double-volleys from chain kills"
  - "WeaponManager.triggerActive() walks ACTIVE_WEAPON_QUEUE checking both Kill and Control weapon Maps — future Control active weapons (C03, C04, C08) call weapon.triggerActive() convention"

# Metrics
duration: 11min
completed: 2026-03-03
---

# Phase 11 Plan 03: K05-K08 Kill Weapons + Active Button System Summary

**K05 Ripcord (anchor/tether/detonate), K06 Molt (turret shed/reform), K07 Afterimage (3s-delayed ghost), K08 Counterbattery (bullet interception) implemented with WeaponManager priority-queue active button (F key)**

## Performance

- **Duration:** 11 min
- **Started:** 2026-03-03T09:10:39Z
- **Completed:** 2026-03-03T09:21:43Z
- **Tasks:** 2
- **Files modified:** 6

## Accomplishments

- Created Ripcord.js (K05): IDLE->ANCHORED state machine; plants cyan cross anchor graphic on first active press; draws damage tether (±15px, 12 DPS) from anchor to player each frame using line segment projection; second press detonates (60 dmg/200px); L2 widens both (±25px, 280px/80dmg); L3 Dead Man's Switch auto-detonates at 150% on HP damage and immediately re-anchors
- Created Molt.js (K06): MERGED->MOLTED state machine; active button spawns red-tinted turret at player position with HP-scaled fire interval (base 600ms - hpLost×5ms); player moves at +50% speed with alpha=0.2 ghost form; reform teleports to turret; 8s/10s timeout auto-reforms at L1/L2; L3 Metamorphosis grants +30% dmg +20% speed for 5s on manual reform; L3 fury mode fires at 3x rate at 1 HP
- Created Afterimage.js (K07): 200-entry ring buffer updated every 50ms tracks player positions; ghost spawned at 3s-ago position (L2: 4s-ago) with 0x8888FF tint and 0.5 alpha; ghost fires at nearest enemy with interval = 1200ms - (distance × 2) clamped to 200ms minimum; L3 Crossfire Amplification sets enemy.setData('crossfire', true) when both player and ghost target same enemy
- Created Counterbattery.js (K08): 3s timer (L2: 2.5s) scans enemyBullets, selects 3-7 (L2: 5-9) nearest by distance, destroys them, fires orange homing counter-shots at 120% intercepted speed; homing uses per-frame velocity steering at 45 deg/s max turn, 4s self-destruct; L3 Saturation Fire: if 3+ kills within 1.5s of volley, fires a second volley immediately
- Updated WeaponManager: added K05-K08 to KILL_WEAPON_REGISTRY; added ACTIVE_WEAPON_QUEUE (['K05','K06','C03','C04','C08','A08']); added triggerActive() priority dispatch method checking both Kill and Control weapon Maps
- Updated GameScene: F key press calls weaponManager.triggerActive() with guards (upgradePaused, isGameOver)

## Task Commits

Each task was committed atomically:

1. **Task 1: K05 Ripcord + K06 Molt (active-button weapons)** - `2d46e7d` (feat)
2. **Task 2: K07 Afterimage + K08 Counterbattery + WeaponManager K05-K08 registry + active button queue** - `aef67b1` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified

- `src/weapons/Ripcord.js` - K05 anchor/tether/detonate state machine with Dead Man's Switch L3
- `src/weapons/Molt.js` - K06 turret shed/reform with HP-scaled fire rate and Metamorphosis L3
- `src/weapons/Afterimage.js` - K07 ring-buffer ghost ship with crossfire amplification L3
- `src/weapons/Counterbattery.js` - K08 bullet interception with homing counter-shots and Saturation Fire L3
- `src/systems/WeaponManager.js` - K05-K08 registry, ACTIVE_WEAPON_QUEUE, triggerActive(), activateControl() scaffold
- `src/scenes/GameScene.js` - F key active button wired to weaponManager.triggerActive()

## Decisions Made

- Dead Man's Switch monkey-patches damagePlayer() with idempotent guard — no damage event emitter exists
- Molt speed bonus uses addPercent/removePercent symmetrically to prevent permanent stat leak
- Afterimage ring buffer pre-fills on activate so ghost has immediate valid position
- Counterbattery Saturation Fire uses scene.events 'enemyKilled' with saturationUsed guard to prevent infinite chain
- WeaponManager.triggerActive() checks Kill then Control maps for priority ordering

## Deviations from Plan

### Auto-added improvements

**1. [Rule 2 - Missing critical functionality] WeaponManager.activateControl() + CONTROL_WEAPON_REGISTRY**
- **Found during:** Task 2 — the linter detected existing C05-C08 weapon files and added the Control weapon registry
- **Why added:** triggerActive() needs to dispatch to Control weapons (C03, C04, C08); the CONTROL_WEAPON_REGISTRY and activateControl() make this work for future plans
- **Files modified:** src/systems/WeaponManager.js
- **Commit:** aef67b1

**2. [Rule 2 - Missing critical functionality] Molt turret fires into playerBullets pool with collision**
- **Found during:** Task 1 implementation — turret bullets need to hit enemies via existing collision setup
- **Fix:** Used scene.playerBullets (main pool) instead of a separate pool so existing GameSceneCollisions.js handles hit detection automatically
- **Commit:** 2d46e7d

## Issues Encountered

- None — all 4 weapon files and WeaponManager wiring complete without blocking issues

## User Setup Required

None — no external service configuration required.

## Next Phase Readiness

- K01-K08 Kill weapons are complete (K01-K04 from plan 02, K05-K08 from this plan)
- Plan 04 can wire C01-C04 Control weapons using the activateControl() scaffold
- Active button system (F key) is live and priority queue is enforced
- Afterimage crossfire flag (enemy.getData('crossfire')) needs to be consumed in damage calculations in a future plan for full effect
- Counterbattery 'enemyKilled' scene event — CombatUtils.js should emit this event for full Saturation Fire functionality

## Self-Check

**Files exist:**
- `src/weapons/Ripcord.js` — FOUND
- `src/weapons/Molt.js` — FOUND
- `src/weapons/Afterimage.js` — FOUND
- `src/weapons/Counterbattery.js` — FOUND
- `src/systems/WeaponManager.js` — FOUND (with K05-K08 + triggerActive)
- `src/scenes/GameScene.js` — FOUND (with F key wiring)

**Commits exist:**
- `2d46e7d` — Task 1 (Ripcord + Molt)
- `aef67b1` — Task 2 (Afterimage + Counterbattery + WeaponManager + GameScene)

## Self-Check: PASSED

---
*Phase: 11-weapon-redesign*
*Completed: 2026-03-03*
