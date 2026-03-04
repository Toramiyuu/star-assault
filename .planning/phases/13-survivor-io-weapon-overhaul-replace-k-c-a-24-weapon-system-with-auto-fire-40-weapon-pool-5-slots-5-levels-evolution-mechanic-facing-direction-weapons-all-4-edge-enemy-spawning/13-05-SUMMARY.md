---
phase: 13-survivor-io-weapon-overhaul
plan: "05"
subsystem: weapons
tags: [weapons, directional, physics, chain-lightning, auto-fire]
dependency_graph:
  requires: ["13-01", "13-02", "13-03"]
  provides: ["W11_SpreadCannon", "W12_LaserCross", "W13_ForwardBeam", "W14_PlasmaWhip", "W15_PlasmaTorch", "W16_PlasmaOrb", "W17_SeekingDisk", "W18_RicochetRound", "W19_BeamLancer", "W20_ArcDischarge"]
  affects: ["WeaponManager.WEAPON_REGISTRY"]
tech_stack:
  added: []
  patterns:
    - "Manual velocity reflection for wall-bounce (no Phaser restitution)"
    - "visited-Set chain pattern for chain lightning"
    - "Override update() for continuous-beam weapons (W13)"
    - "delayedCall return-phase for boomerang pattern (W17)"
    - "repeating addEvent 16ms for per-frame bounce checks (W16, W18)"
key_files:
  created:
    - src/weapons/W11_SpreadCannon.js
    - src/weapons/W12_LaserCross.js
    - src/weapons/W13_ForwardBeam.js
    - src/weapons/W14_PlasmaWhip.js
    - src/weapons/W15_PlasmaTorch.js
    - src/weapons/W16_PlasmaOrb.js
    - src/weapons/W17_SeekingDisk.js
    - src/weapons/W18_RicochetRound.js
    - src/weapons/W19_BeamLancer.js
    - src/weapons/W20_ArcDischarge.js
  modified:
    - src/systems/WeaponManager.js
decisions:
  - "W13 ForwardBeam overrides update() — continuous beam, not one-shot fire(); damage accumulates via delta"
  - "W14 PlasmaWhip uses angular filter on getEnemiesInRadius results — only enemies in arc's angular sector take damage"
  - "W16/W18 bounce timer uses 16ms repeating addEvent + Phaser.Math.Clamp to prevent tunneling through walls"
  - "W17 SeekingDisk overrides bullet.update() to prevent premature out-of-bounds destroy during return arc"
  - "W20 ArcDischarge uses _getClosestEnemyTo() radius-limited search (not full scene scan) for O(n) chain"
  - "W19 BeamLancer line visual drawn in drawEffects() not fire() — persists across frames while both bullets live"
metrics:
  duration_minutes: 7
  tasks_completed: 2
  files_created: 10
  files_modified: 1
  completed_date: "2026-03-04"
---

# Phase 13 Plan 05: W11-W20 Directional & Physics Weapons Summary

**One-liner:** Ten new weapon classes — 5 facing-direction weapons (shotgun/cross/beam/whip/torch) and 5 physics-based weapons (bouncing orb/boomerang/ricochet/lancer/chain lightning) — all registered in WEAPON_REGISTRY.

## What Was Built

### Task 1: W11-W15 — Facing-Direction Weapons (commit ade0160)

All 5 weapons read `this.scene.facingAngle ?? -Math.PI/2` as their aim direction, making them respond to player movement direction.

| Weapon | Mechanic | Fire Rate L1 | Key Detail |
|--------|----------|-------------|------------|
| W11 SpreadCannon | 5-bullet fan, 40° spread | 1200ms | Count grows to 9 at L5; spread widens to 46° |
| W12 LaserCross | 4-directional X-cross bullets | 2500ms | Pierce:99 + visual glow lines fade in 300ms |
| W13 ForwardBeam | Sustained narrow beam | 200ms tick | Overrides update(); accumulates delta; kills first enemy in 60px corridor |
| W14 PlasmaWhip | Alternating L/R arc sweep | 900ms | Angular filter limits hits to current side's arc; toggle flag switches side |
| W15 PlasmaTorch | Rapid-fire ±20° cone | 120ms | Bullets auto-destroyed after 500ms for limited range feel |

### Task 2: W16-W20 — Physics & Chain Weapons + WeaponManager Registration (commit 697333f)

| Weapon | Mechanic | Fire Rate L1 | Key Detail |
|--------|----------|-------------|------------|
| W16 PlasmaOrb | Bouncing ball, 3 pierce | 3500ms | 16ms repeating timer reflects velocity at screen edges; 2 orbs at L4+ |
| W17 SeekingDisk | Fire → 800ms → return | 2000ms | delayedCall reverses velocity toward player; bullet.update() overridden |
| W18 RicochetRound | Random-dir bounce, pierce:999 | 1800ms | Pierce count resets on bounce so same enemies re-hittable; 2 bullets at L5 |
| W19 BeamLancer | Dual parallel pierce bullets | 2800ms | drawEffects() draws visual line between live bullet pair; 3rd center at L5 |
| W20 ArcDischarge | Chain lightning, visited-Set | 3000ms | Chains 3-8 enemies; CHAIN_RANGE 250px limits hops; onEvolution() extends chains |

### WeaponManager Update

Added 10 import statements (lines 31-41) and replaced W11-W20 stubs in WEAPON_REGISTRY with real classes. Build passes cleanly (98 modules, no errors).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing Feature] W16 PlasmaOrb uses `Phaser.Math.Clamp` for position correction**
- **Found during:** Task 2
- **Issue:** Without clamping orb position after velocity reflection, the orb could repeatedly re-trigger the wall check on next tick (stuck bouncing at wall)
- **Fix:** Added `Phaser.Math.Clamp` after velocity flip to ensure orb moves 1px away from wall margin
- **Files modified:** src/weapons/W16_PlasmaOrb.js
- **Commit:** 697333f

**2. [Rule 2 - Missing Feature] W18 RicochetRound resets pierceCount on bounce**
- **Found during:** Task 2
- **Issue:** Without resetting pierce count, enemies near a wall could never be re-hit on the return bounce (pierce budget already spent on the way in)
- **Fix:** `bullet.setData('pierceCount', 0)` after each wall bounce — canonical Runetracer behavior
- **Files modified:** src/weapons/W18_RicochetRound.js
- **Commit:** 697333f

**3. [Rule 1 - Bug] W20 ArcDischarge kill sequencing**
- **Found during:** Task 2
- **Issue:** Plan spec called `killEnemy(current)` inline mid-loop. Since `killEnemy` calls `enemy.destroy()`, reading `current.x/y` for `prev` position on next iteration would fail (destroyed object)
- **Fix:** Capture killed enemy reference, advance loop vars, then `delayedCall(0, ...)` to fire `killEnemy` after loop var extraction
- **Files modified:** src/weapons/W20_ArcDischarge.js
- **Commit:** 697333f

## Self-Check

### Created Files Exist
- `src/weapons/W11_SpreadCannon.js` — FOUND
- `src/weapons/W12_LaserCross.js` — FOUND
- `src/weapons/W13_ForwardBeam.js` — FOUND
- `src/weapons/W14_PlasmaWhip.js` — FOUND
- `src/weapons/W15_PlasmaTorch.js` — FOUND
- `src/weapons/W16_PlasmaOrb.js` — FOUND
- `src/weapons/W17_SeekingDisk.js` — FOUND
- `src/weapons/W18_RicochetRound.js` — FOUND
- `src/weapons/W19_BeamLancer.js` — FOUND
- `src/weapons/W20_ArcDischarge.js` — FOUND

### Commits Exist
- ade0160 — feat(13-05): implement W11-W15 facing-direction weapon classes — FOUND
- 697333f — feat(13-05): implement W16-W20 physics/chain weapons, register W11-W20 in WeaponManager — FOUND

### Build Status
- `npm run build` — PASSES (98 modules, 0 errors)

## Self-Check: PASSED
