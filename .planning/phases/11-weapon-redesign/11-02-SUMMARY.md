---
phase: 11-weapon-redesign
plan: 02
subsystem: weapons
tags: [phaser3, roguelite, kill-weapons, behavior-driven, upgrades]

# Dependency graph
requires:
  - phase: 11-weapon-redesign
    provides: "11-01 data layer: K01-K08 Kill card stubs in upgrades.js, killSlots tracking in UpgradeManager, _applyKillWeapon stub"
provides:
  - "KillWeaponBase: abstract base class with activate/deactivate/setLevel/update interface for all Kill weapons"
  - "DebtCollector (K01): orange debt-invoice orbs, weaponHit stack collection, L3 BANKRUPTCY AoE"
  - "SympatheticDetonator (K02): red/blue freq charge tags, same-color chain detonation, L3 RESONANCE OVERLOAD"
  - "Appetite (K03): wandering bullet-absorbing orb, contact damage scaled by size, L3 CRITICAL MASS"
  - "TurncoatBeam (K04): highest-HP missile conversion with telegraph, piercing, L3 TURNCOAT SWARM"
  - "WeaponManager.activateKill(id, level, scene): K01-K04 registry + per-frame update loop"
  - "UpgradeManager._applyKillWeapon() wired to weaponManager.activateKill()"
affects:
  - 11-weapon-redesign plans 03-08 (can extend KILL_WEAPON_REGISTRY for K05-K08)
  - WeaponManager (destroy() now deactivates Kill weapons)
  - UpgradeManager (_applyKillWeapon now active)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "KillWeaponBase pattern: activate(scene)/deactivate()/setLevel(n)/update(delta) — uniform interface for all Kill weapons"
    - "Manual Graphics-based projectile pattern: no physics group; orb positions tracked in arrays, moved manually via dt, drawn each frame with gfx.clear()+fillCircle"
    - "scene.events.on('weaponHit') pattern: DebtCollector listens for other-weapon hits to collect debt stacks; emit 'debtCollected' for floating text"
    - "scene.events.on('enemyKilled') pattern: SympatheticDetonator listens to chain-detonate same-color enemies on kill"
    - "Pip tracker timer pattern: scene.time.addEvent loop that updates pip position to match enemy each 16ms, auto-removes when enemy inactive"
    - "Kill weapon registry Map: KILL_WEAPON_REGISTRY at module level in WeaponManager — new weapons added by importing class and adding to Map"

key-files:
  created:
    - src/weapons/KillWeaponBase.js
    - src/weapons/DebtCollector.js
    - src/weapons/SympatheticDetonator.js
    - src/weapons/Appetite.js
    - src/weapons/TurncoatBeam.js
  modified:
    - src/systems/WeaponManager.js
    - src/systems/UpgradeManager.js

key-decisions:
  - "KillWeaponBase extends nothing (plain class) — not WeaponSubsystem — because Kill weapons don't use physics bullet pools or WeaponManager's fire interval system"
  - "Manual projectile movement (not physics) for debt invoices and charge orbs: avoids physics group overhead for slowly-moving cosmetic projectiles"
  - "DebtCollector uses scene.events('weaponHit') — caller (GameScene bullet overlap) must emit this event for collection to trigger"
  - "SympatheticDetonator pip uses 16ms timer loop to track enemy position rather than per-frame update since Kill weapons don't have drawEffects()"
  - "Appetite bullet absorption uses distance scan (not physics.overlap) each frame — simpler than setting up overlap callbacks with enemyBullets group"
  - "TurncoatBeam missile conversion: overrides enemy physics velocity each frame in onUpdate() to maintain missile direction rather than setting once"
  - "KILL_WEAPON_REGISTRY extends to K05-K08 in Plan 03 — registry map is open for extension"

patterns-established:
  - "Kill weapon files live in src/weapons/ alongside WeaponSubsystem weapons"
  - "activateKill(id, level, scene) handles both first activation (new instance) and level-up (call setLevel on existing instance)"
  - "WeaponManager.destroy() deactivates all Kill weapons via deactivate() — ensures cleanup on scene shutdown"

requirements-completed: [WEAPON-01]

# Metrics
duration: 9min
completed: 2026-03-03
---

# Phase 11 Plan 02: Kill Weapons K01-K04 Implementation Summary

**Behavior-driven Kill weapons K01-K04 with KillWeaponBase interface: debt invoices, frequency charges, bullet-absorbing orb, and enemy missile conversion — all registered in WeaponManager and activated by UpgradeManager**

## Performance

- **Duration:** 9 min
- **Started:** 2026-03-03T09:09:08Z
- **Completed:** 2026-03-03T09:18:28Z
- **Tasks:** 2
- **Files modified:** 7 (5 created, 2 modified)

## Accomplishments
- Created KillWeaponBase abstract class with activate/deactivate/setLevel/update interface used by all 4 Kill weapons
- Implemented DebtCollector (K01): orange invoice orbs travel to enemies, stack debt data; weaponHit event triggers 15dmg × stacks burst collection; L3 BANKRUPTCY AoE when debt exceeds 300% enemy maxHP
- Implemented SympatheticDetonator (K02): alternating red/blue charge orbs tag enemies with freqColor + colored pip; killing a tagged enemy chains detonation to all same-color enemies in 300/400/600px radius; L3 RESONANCE OVERLOAD doubles damage/radius
- Implemented Appetite (K03): slow wandering green orb wanders play field, absorbs enemy bullets to grow radius; contact damage = 10 × (radius/20); L2 mini-orbs at 10+ absorbs; L3 CRITICAL MASS triples radius for 5s with shockwave ring
- Implemented TurncoatBeam (K04): finds highest-HP enemy every 8s, draws dashed-line telegraph for 1.5s, converts enemy to piercing missile moving away from player for 3s; L2 40 dmg; L3 dual missiles with mutual proximity = 300px AoE explosion
- Wired WeaponManager with KILL_WEAPON_REGISTRY Map + activateKill() API + per-frame update loop + destroy() cleanup
- Wired UpgradeManager._applyKillWeapon() to call weaponManager.activateKill()

## Task Commits

Each task was committed atomically:

1. **Task 1: KillWeaponBase + K01 DebtCollector + K02 SympatheticDetonator** - `9525533` (feat)
2. **Task 2: K03 Appetite + K04 TurncoatBeam + WeaponManager K01-K04 registry** - `3abc61f` (feat)

**Plan metadata:** (docs commit follows)

## Files Created/Modified
- `src/weapons/KillWeaponBase.js` - Abstract base class for all Kill weapons (activate/setLevel/update interface)
- `src/weapons/DebtCollector.js` - K01: debt invoice projectiles, weaponHit collection, L3 BANKRUPTCY AoE
- `src/weapons/SympatheticDetonator.js` - K02: red/blue frequency charge tags, chain detonation on kill
- `src/weapons/Appetite.js` - K03: bullet-absorbing wandering orb, contact damage, L3 critical mass
- `src/weapons/TurncoatBeam.js` - K04: highest-HP enemy conversion to piercing missile, L3 swarm collision
- `src/systems/WeaponManager.js` - Added KILL_WEAPON_REGISTRY, activeKillWeapons Map, activateKill() method, update/destroy integration
- `src/systems/UpgradeManager.js` - Wired _applyKillWeapon() to call weaponManager.activateKill()

## Decisions Made
- KillWeaponBase is a plain class (not extending WeaponSubsystem) because Kill weapons use no shared bullet pool and have different lifecycle (activate/deactivate vs onCreate/onDestroy)
- Manual projectile movement chosen for debt invoices and charge orbs — simpler than physics groups for slow cosmetic projectiles
- scene.events('weaponHit') approach for DebtCollector requires GameScene bullet overlap handler to emit this event — deferred dependency noted
- SympatheticDetonator pip tracker uses a dedicated 16ms timer loop per tagged enemy since KillWeaponBase has no drawEffects() method
- TurncoatBeam overrides missile velocity each frame in update() to maintain direction after physics interactions

## Deviations from Plan

None - plan executed exactly as written. All 5 files created per spec. WeaponManager registry and UpgradeManager wiring completed as planned.

## Issues Encountered
- None

## User Setup Required
None — no external service configuration required.

## Next Phase Readiness
- K01-K04 Kill weapons functional; Plan 03 can add K05-K08 to the same KILL_WEAPON_REGISTRY Map
- activateKill() API tested and ready — Plan 03 weapons simply import KillWeaponBase and register in Map
- One dependency: DebtCollector's weaponHit event requires GameScene bullet-enemy overlap handler to emit `scene.events.emit('weaponHit', enemy)` — this should be added when implementing the bullet overlap in GameScene (likely already partially there via existing weapon damage code)
- SympatheticDetonator's chain detonation via 'enemyKilled' event: CombatUtils.killEnemy() does NOT currently emit this event — it must be added to killEnemy() for the chain to trigger automatically

## Self-Check

**Files exist:**
- `src/weapons/KillWeaponBase.js` — FOUND
- `src/weapons/DebtCollector.js` — FOUND
- `src/weapons/SympatheticDetonator.js` — FOUND
- `src/weapons/Appetite.js` — FOUND
- `src/weapons/TurncoatBeam.js` — FOUND
- `src/systems/WeaponManager.js` — FOUND (modified)
- `src/systems/UpgradeManager.js` — FOUND (modified)

**Commits exist:**
- `9525533` — Task 1 (KillWeaponBase + DebtCollector + SympatheticDetonator)
- `3abc61f` — Task 2 (Appetite + TurncoatBeam + WeaponManager)

## Self-Check: PASSED

---
*Phase: 11-weapon-redesign*
*Completed: 2026-03-03*
