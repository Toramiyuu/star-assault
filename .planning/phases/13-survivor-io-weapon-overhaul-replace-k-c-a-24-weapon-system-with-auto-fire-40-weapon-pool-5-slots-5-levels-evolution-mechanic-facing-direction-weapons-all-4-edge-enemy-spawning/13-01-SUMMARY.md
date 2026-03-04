---
phase: 13-survivor-io-weapon-overhaul
plan: 01
subsystem: WeaponManager
tags: [weapons, cleanup, foundation, survivor-io]
dependency_graph:
  requires: []
  provides:
    - src/config/weapons.js (WEAPON_CONFIGS: 40-weapon registry)
    - src/systems/WeaponManager.js (WEAPON_REGISTRY: 40 stub entries, addWeapon/removeWeapon)
  affects:
    - src/systems/UpgradeManager.js (calls activateKill/activateControl — now no-ops)
    - src/scenes/GameScene.js (calls triggerActive — now no-op returning false)
tech_stack:
  added: []
  patterns:
    - WEAPON_REGISTRY Map pattern (id -> WeaponSubsystem subclass)
    - WeaponStub inline class (getBaseInterval=99999, fire=no-op)
    - Legacy LEGACY_WEAPON_CLASSES bridge (MAIN/B-series/P-series/R-series still live)
    - Backward-compat no-op stubs for Phase 11 K/C/A API
key_files:
  created:
    - src/config/weapons.js
  modified:
    - src/systems/WeaponManager.js
decisions:
  - "Keep activateKill/activateControl/triggerActive as no-op stubs (not deleted) to prevent build errors from GameScene.js and SandboxScene.js call sites during Phase 13 migration"
  - "Keep empty activeKillWeapons/activeControlWeapons Maps on WeaponManager to prevent null-checks in GameScene.js from throwing at runtime"
  - "LEGACY_WEAPON_CLASSES bridge retained: MainGun + B/P/R-series weapons still functional until Phase 13 weapon plans replace them with W-series"
  - "WEAPON_REGISTRY exported from WeaponManager.js so plans 13-04 through 13-07 can import and replace stub entries without touching WeaponManager internals"
  - "getClosestEnemy() moved from WeaponSubsystem to WeaponManager to avoid duplication — already existed in both; manager version retained"
metrics:
  duration: 6 min
  completed: "2026-03-04"
  tasks: 2
  files: 19
---

# Phase 13 Plan 01: Weapon Overhaul Foundation Summary

**One-liner:** Deleted 18 Phase 11 K/C/A weapon class files and rewrote WeaponManager with a clean WEAPON_REGISTRY Map (40 stub entries W01-W40) as the foundation for the Survivor.io auto-fire weapon system.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Delete K/C/A weapon files, create src/config/weapons.js | 35c78ea | 19 files (18 deleted + 1 created) |
| 2 | Rewrite WeaponManager.js with single WEAPON_REGISTRY | ca780f3 | 1 file modified |

## What Was Built

### Task 1: src/config/weapons.js

New file exporting `WEAPON_CONFIGS` with all 40 weapons W01-W40:

- **W01-W05**: Omnidirectional/Aura (Pulse Ring, Plasma Aura, Ion Strike, Extinction Pulse, Repulsor)
- **W06-W09**: Auto-targeting (Tracker Bolts, Smart Rifle, Seeker Wand, Phantom Needles)
- **W10-W15**: Facing direction (Railgun, Spread Cannon, Laser Cross, Forward Beam, Plasma Whip, Plasma Torch)
- **W16-W19**: Bounce/physics (Plasma Orb, Seeking Disk, Ricochet Round, Beam Lancer)
- **W20-W22**: Chain/arc (Arc Discharge, Shock Net, Explosive Chain)
- **W23-W27**: Orbital/summon (Orbital Drones, Shield Satellites, Gravity Well, Soul Ring, Drone Swarm)
- **W28-W33**: Zone/area denial (Nova Bomb, Space Mine, Rain Strike, Cryo Bolt, Frost Cross, Phase Trap)
- **W34-W37**: Status/DoT (Inferno Trail, Chakram, EMP Burst, Poison Mist)
- **W38-W40**: Movement-interactive (Slipstream, Void Coil, Charged Bolt)

Evolution pairings assigned: W01->PS01, W02->PS02, W06->PS03, W10->PS04, W20->PS04. All others: null.

### Task 2: WeaponManager.js Rewrite

- **Removed**: 16 K01-K08 / C01-C08 import statements
- **Removed**: KILL_WEAPON_REGISTRY, CONTROL_WEAPON_REGISTRY, ACTIVE_WEAPON_QUEUE
- **Removed**: Real implementations of activateKill(), activateControl(), triggerActive()
- **Added**: `WEAPON_REGISTRY` exported Map (W01-W40 -> WeaponStub)
- **Added**: `WeaponStub` inline class extending WeaponSubsystem (getBaseInterval=99999, fire=no-op)
- **Updated**: addWeapon() resolves from WEAPON_REGISTRY first, then LEGACY_WEAPON_CLASSES
- **Updated**: removeWeapon() unchanged signature, still functional
- **Updated**: update() loop — no longer iterates activeKillWeapons/activeControlWeapons
- **Kept**: weaponBullets pool (80 bullets), spawnBullet(), getEnemiesInRadius(), damageEnemiesInRadius(), getClosestEnemy()
- **Kept**: Backward-compat no-op stubs for activateKill/Control/triggerActive and empty Maps for activeKillWeapons/activeControlWeapons

## Verification Results

- `ls src/weapons/DebtCollector.js` -> PASS: K weapons deleted
- 40-weapon count check -> PASS: 40 weapons W01-W40
- `npm run build` -> PASS: zero errors, built in ~30s
- No import references to deleted files

## Deviations from Plan

### Auto-fixed Issues

None — plan executed exactly as written.

### Design Decisions Made During Execution

1. **Backward-compat stubs retained** (not in original plan wording): activateKill(), activateControl(), triggerActive() kept as no-op console.warn stubs rather than deleted outright. This prevents GameScene.js (lines 101, 221, 555-566) and SandboxScene.js from throwing "TypeError: is not a function" during Phase 13 migration while those files are updated in later plans.

2. **LEGACY_WEAPON_CLASSES bridge**: The plan said to remove WEAPON_CLASSES but GameScene/UpgradeManager still use MAIN/B/P/R weapon IDs through WeaponManager.addWeapon(). Renamed to LEGACY_WEAPON_CLASSES (still functional) — these will be phased out as W-series weapons replace them in Plans 13-04 through 13-07.

3. **Empty activeKillWeapons/activeControlWeapons Maps**: Kept as empty Maps on WeaponManager to prevent GameScene.js lines 628-629 from throwing null reference errors during cleanup.

## Self-Check: PASSED

| Check | Result |
|-------|--------|
| src/config/weapons.js exists | FOUND |
| src/systems/WeaponManager.js exists | FOUND |
| Commit 35c78ea exists | FOUND |
| Commit ca780f3 exists | FOUND |
