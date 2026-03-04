---
phase: 13-survivor-io-weapon-overhaul
plan: "04"
subsystem: weapons
tags: [weapons, auto-fire, survivor-io, W01-W10, WeaponSubsystem]
dependency_graph:
  requires:
    - "13-01"  # WeaponSubsystem base class
    - "13-02"  # WEAPON_REGISTRY stubs in WeaponManager
  provides:
    - "W01-W10 fully functional weapon classes"
    - "10 real entries replacing WeaponStub in WEAPON_REGISTRY"
  affects:
    - src/systems/WeaponManager.js
    - src/weapons/ (10 new files)
tech_stack:
  added: []
  patterns:
    - "WeaponSubsystem extension — getBaseInterval() + fire() per weapon"
    - "5-entry level arrays (1-5) for all scalable stats"
    - "onEvolution() hook for post-L5+passive behavior change"
    - "manager.damageEnemiesInRadius() for AoE weapons"
    - "manager.getClosestEnemy() for auto-targeting weapons"
    - "scene.facingAngle read in W10_Railgun for directional firing"
    - "drawEffects(graphics) for per-frame visual effects (W05, W09)"
    - "update() override pattern for non-timer weapons (W02 PlasmaAura)"
key_files:
  created:
    - src/weapons/W01_PulseRing.js
    - src/weapons/W02_PlasmaAura.js
    - src/weapons/W03_IonStrike.js
    - src/weapons/W04_ExtinctionPulse.js
    - src/weapons/W05_Repulsor.js
    - src/weapons/W06_TrackerBolts.js
    - src/weapons/W07_SmartRifle.js
    - src/weapons/W08_SeekerWand.js
    - src/weapons/W09_PhantomNeedles.js
    - src/weapons/W10_Railgun.js
  modified:
    - src/systems/WeaponManager.js
decisions:
  - "W02 PlasmaAura overrides update() directly (not fire()) — aura damage accumulator must run every frame, not on a shared-timer basis"
  - "W03 IonStrike uses scene.add.graphics() temp overlay for lightning bolt (not aoeGraphics which clears each frame)"
  - "W07 SmartRifle uses scene.time.delayedCall chaining for burst shots — avoids fire() being called again before burst completes"
  - "W10 Railgun reads scene.facingAngle ?? -PI/2 — default upward, no undefined check needed (13-03 established facingAngle init)"
  - "W05 Repulsor and W09 PhantomNeedles use drawEffects() for expanding ring and spark visuals — called every frame via WeaponManager.update()"
metrics:
  duration: "5 min"
  completed_date: "2026-03-04"
  tasks_completed: 2
  files_created: 10
  files_modified: 1
---

# Phase 13 Plan 04: W01-W10 Weapon Implementations Summary

**One-liner:** W01-W10 weapon classes implemented — omnidirectional ring (W01), contact aura (W02), lightning strike (W03), screen wipe (W04), knockback pulse (W05), homing darts (W06), HP-targeting burst rifle (W07), rapid seeker (W08), melee needles (W09), facing-direction railgun (W10) — all registered in WEAPON_REGISTRY.

## What Was Built

10 new weapon class files in `src/weapons/`, each extending `WeaponSubsystem` with:
- `getBaseInterval()` returning a 5-entry level array
- `fire(time)` with level-indexed stats
- `onEvolution()` hook for post-L5+passive behavior changes
- All registered in `WeaponManager.WEAPON_REGISTRY` replacing `WeaponStub`

### Weapon Summary

| ID | Name | Type | Fire Rate (L1-L5) | Key Mechanic |
|----|----|----|----|-----|
| W01 | PulseRing | Omnidirectional | 600-300ms | 8/8/12/12/16 bullet ring |
| W02 | PlasmaAura | Aura/contact | 1000-200ms tick | No bullets — radius damage per tick |
| W03 | IonStrike | Auto-target | 4000-2000ms | Random enemy lightning bolt |
| W04 | ExtinctionPulse | Full-screen | 12000-6000ms | 2000px AoE + camera flash |
| W05 | Repulsor | Utility | 2000-900ms | Pure knockback, no damage |
| W06 | TrackerBolts | Auto-target | 1800-600ms | 1/1/2/2/3 darts at nearest enemy |
| W07 | SmartRifle | Auto-target | 2200-900ms | Highest-HP lock + burst 2/2/3/3/4 |
| W08 | SeekerWand | Auto-target | 600-200ms | Single bullet at nearest enemy |
| W09 | PhantomNeedles | Melee AoE | 800-350ms | 120-170px range burst + sparks |
| W10 | Railgun | Directional | 2500-1000ms | scene.facingAngle, pierce:99 |

### WeaponManager Changes

Added 10 import statements and replaced 10 `WeaponStub` entries in `WEAPON_REGISTRY`:

```javascript
// Before: ['W01', WeaponStub], ... (all 10)
// After:  ['W01', W01_PulseRing], ['W02', W02_PlasmaAura], ... through W10
```

W11-W40 remain as `WeaponStub` — to be replaced by plans 13-05 through 13-07.

## Deviations from Plan

### Auto-fixed Issues

None. Plan executed exactly as written.

### Implementation Notes

**W02 PlasmaAura** overrides `update(time, delta)` rather than `fire()` because the aura requires a per-frame damage accumulator. The base class `update()` has a fire-on-interval pattern that doesn't suit accumulator logic. Override returns `getBaseInterval() = 99999` so the inherited timer never fires.

**W03 IonStrike** uses `scene.add.graphics()` with a 150ms `delayedCall` destroy for the lightning bolt visual — `aoeGraphics` is cleared every frame by `WeaponManager.update()` before `drawEffects()` is called, making it unsuitable for the temporary bolt overlay. This matches the existing `spawnMuzzleFlash()` pattern in WeaponManager.

**W07 SmartRifle** chains `scene.time.delayedCall(i * 120)` per burst shot. If the weapon fires again before the burst completes (impossible at current intervals of 900-2200ms vs 4-shot burst of 360ms), the second burst runs concurrently — acceptable behavior.

## Commits

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | W01-W05 omnidirectional weapons | 0c55860 | 5 new weapon files |
| 2 | W06-W10 + WeaponManager registration | 8f6ebad | 5 new weapon files + WeaponManager.js |

## Self-Check: PASSED

All 10 weapon files exist on disk. Both task commits verified in git log.

| Check | Result |
|-------|--------|
| src/weapons/W01_PulseRing.js | FOUND |
| src/weapons/W02_PlasmaAura.js | FOUND |
| src/weapons/W03_IonStrike.js | FOUND |
| src/weapons/W04_ExtinctionPulse.js | FOUND |
| src/weapons/W05_Repulsor.js | FOUND |
| src/weapons/W06_TrackerBolts.js | FOUND |
| src/weapons/W07_SmartRifle.js | FOUND |
| src/weapons/W08_SeekerWand.js | FOUND |
| src/weapons/W09_PhantomNeedles.js | FOUND |
| src/weapons/W10_Railgun.js | FOUND |
| Commit 0c55860 (W01-W05) | FOUND |
| Commit 8f6ebad (W06-W10 + WeaponManager) | FOUND |
| npm run build | PASSED (88 modules) |
