---
name: phaser-invariants
description: Cross-file sanity invariants audit for Star Assault (Phaser 3). Use when the user asks for an invariants check, sanity check, cross-file audit, data integrity audit, pre-release sanity pass, or when a gameplay bug cannot be reproduced by reading a single file. Catches bugs where each file looks correct in isolation but two files disagree (velocity caps vs force sources, config HP vs hardcoded HP, display stats vs subsystem tuning, radius vs range, missing listener/tween cleanup, incomplete scene shutdown).
---

# Phaser Invariants Audit (Star Assault)

## Purpose

Find bugs that are invisible in single-file code review because they come from **two files disagreeing**. Each file is internally consistent. The bug lives between them.

This skill exists because we shipped bugs like:

- **Gravity well impotent**: `src/scenes/GameScenePlayer.js` set `body.setMaxVelocity(320)`. `src/systems/GravityWellManager.js` computes orbit velocities up to 345 and slingshot up to 450. The physics body clamped below the forces — the well looked like it worked, but the player never actually accelerated past the cap.
- **FiGGY boss HP mismatch**: `src/config/waves.js` declared `bossHP: 800`. `src/entities/FiggyKunBoss.js` hardcoded `this.maxHP = 1400` in its constructor. Two sources of truth. The designer tuned the wrong one.
- **Display lied to the player**: `src/config/weapons.js` WEAPON_STATS is used only by the upgrade UI. `src/weapons/W*.js` owns the real `_damages[]`, `_counts[]`, `_intervals[]`. Players saw stats they never actually got.

## When to invoke

- Before a release build
- After editing anything in `src/config/`, `src/systems/`, `src/entities/*Boss.js`, or `src/weapons/W*.js`
- When a gameplay bug ("this force doesn't work", "this boss is too tanky", "upgrade card lies") can't be explained by reading one file
- After adding a new manager to `GameScene.js`
- After adding a new weapon or boss

## The six invariant categories

Run each category as its own audit. Report findings with severity:

- **P0** — breaks a gameplay system outright (gravity well silently capped, boss unreachable, crash on scene stop)
- **P1** — player-visible incorrectness (wrong HP, wrong damage displayed, leaked listener causing double-fire)
- **P2** — cleanup/robustness issue that won't bite in the happy path but will eventually (missing `events.off` on a specific path)

---

### 1. Velocity caps vs force sources

**Invariant:** `player.body.maxVelocity` must be greater than or equal to the maximum velocity that any force-applying system intends to produce. If not, the force is silently clamped and the system is broken.

**Force sources to audit:**

- `src/systems/GravityWellManager.js` — orbit velocity and slingshot velocity
- `src/systems/TimeDilationManager.js` — any velocity boosts
- `src/systems/ShieldSurfManager.js` — dash/surge impulses
- `src/passives/*.js` — movement speed modifiers
- `src/scenes/GameSceneCollisions.js` — knockback from hits
- Any `setVelocity`, `setAcceleration`, or direct `body.velocity.*` write applied to the player

**Audit commands:**

```bash
# Find all max-velocity clamps on the player
rg -n "setMaxVelocity|body\.maxVelocity" src/scenes src/entities src/systems

# Find every force source that writes to player velocity
rg -n "setVelocity|setAcceleration|body\.velocity\s*[.=]|applyForce|setDrag" src/systems src/passives src/scenes

# Extract numeric constants from GravityWellManager for the cap comparison
rg -n "ORBIT_|SLINGSHOT_|MAX_VEL|_SPEED\s*=|velocity\s*=" src/systems/GravityWellManager.js src/systems/TimeDilationManager.js src/systems/ShieldSurfManager.js
```

**Check:** For every force system, confirm its maximum output velocity ≤ the smallest `setMaxVelocity` currently active on the player body. If any force is larger, that's P0.

---

### 2. Config vs entity HP / damage

**Invariant:** For every boss and every wave-configured enemy, the authoritative HP/damage number appears in exactly one place. If both `src/config/waves.js` and the entity class specify it, they must match.

**Files to cross-check:**

- `src/config/waves.js` — `bossHP`, `bossDamage`, wave enemy HP/damage entries
- `src/entities/FiggyKunBoss.js`
- `src/entities/AAXBoss.js`
- `src/entities/VoidWalkerBoss.js`
- `src/entities/Boss.js` (base class — check it honors the config)
- `src/entities/Enemy.js` + `src/entities/EnemyBehaviors.js`

**Audit commands:**

```bash
# Pull every HP/damage declaration from config
rg -n "bossHP|bossDamage|enemyHP|enemyDamage|hp:|damage:|maxHP" src/config/waves.js src/config

# Pull every hardcoded HP/damage/maxHP in entity constructors
rg -n "this\.(maxHP|hp|damage|contactDamage)\s*=" src/entities

# Look for the pattern "= <number>" — literal hardcoded stat instead of config read
rg -n "this\.(maxHP|hp|damage)\s*=\s*\d" src/entities
```

**Check:** If the base class reads from `waveConfig.bossHP` and a subclass overwrites `this.maxHP` to a literal, the override wins and the config is a lie. That's P1 at minimum — P0 if the number seen in playtests diverges from the design document.

**Fix pattern:** The entity should accept HP/damage via constructor args sourced from `waves.js`. If an override is intentional (e.g., phase-specific), comment it explicitly: `// Intentional: FiGGY ignores config HP because of phase-scaled health pool`.

---

### 3. Display stats vs subsystem tuning

**Invariant:** `src/config/weapons.js` (WEAPON_STATS, shown on upgrade cards and starter-select UI) must match the real values in `src/weapons/W*.js` (the actual combat code).

**Files to cross-check:**

- `src/config/weapons.js` — `WEAPON_STATS`, level-indexed arrays for damage/count/interval/radius
- `src/weapons/W01_PulseRing.js`, `W06_TrackerBolts.js`, `W10_Railgun.js`, `W14_PlasmaWhip.js`, `W18_RicochetRound.js`, `W20_ArcDischarge.js`, `W23_OrbitalDrones.js`, `W28_NovaBomb.js`, `W32_FrostCross.js`, `W34_InfernoTrail.js` — `_damages`, `_counts`, `_intervals`, `_radii`, `_durations`
- Legacy: `MainGun.js`, `SpreadCannon.js`, `TwinLaser.js`, `SeekerDrone.js`, `OrbitalCannon.js`, `PlasmaBurst.js`, `NebulaRounds.js`, `RearGuard.js`, `BulletStorm.js`, `PhotonDevastator.js`, `BlackHole.js`, `EventHorizon.js`, `WarpStrike.js`, `BulletStorm.js`

**Audit commands:**

```bash
# Dump WEAPON_STATS from config
rg -n "damage|count|interval|radius|duration" src/config/weapons.js

# Dump the real tuning arrays from each weapon
rg -n "_damages\s*=|_counts\s*=|_intervals\s*=|_radii\s*=|_durations\s*=" src/weapons
```

**Check:** For each weapon ID, the per-level arrays in `WEAPON_STATS` must match the arrays in its `W*.js` file element-for-element. Any mismatch is P1 — the upgrade card displays a lie.

**If the UI is intentionally simplified** (e.g., shows only one scalar for a weapon with vector stats), the simplification must be a lossless summary, not a different number. Document the transform.

---

### 4. Radius / range vs arena constraints

**Invariant:** Player weapon effective ranges must reach the positions where bosses/enemies spend most of their time. Otherwise the fight is unwinnable with that weapon.

**Example of the failure mode:** `W32_FrostCross.js` has a 300 px aura. `FiggyKunBoss.js` maintains an orbit distance of 550 px in its ranged phase. Frost Cross cannot hit the boss in that phase. That's P1 (build-dependent softlock).

**Files to cross-check:**

- Weapon radii/ranges in `src/weapons/W*.js` and `src/weapons/*.js`
- Boss movement bounds in `src/entities/*Boss.js` + `AAXBossAttacks.js`, `AAXBossHornMode.js`, `FiggyKunBoss.js` phase configs
- Arena size in `src/systems/ArenaManager.js`, `src/systems/BossArenaManager.js`
- Orbit/keepaway distances in `src/entities/EnemyBehaviors.js`

**Audit commands:**

```bash
# Weapon ranges/radii
rg -n "range|radius|_radii|AURA_|REACH|MAX_DIST" src/weapons

# Boss orbit / phase distances
rg -n "orbitDistance|ORBIT_|keepAway|phaseDistance|minDist|maxDist" src/entities src/entities/*Boss*

# Arena bounds
rg -n "arenaRadius|ARENA_|bounds|width:|height:" src/systems/ArenaManager.js src/systems/BossArenaManager.js
```

**Check:** For each weapon × boss phase combination, is there at least one weapon per starter that can land damage? Short-range aura weapons (Frost Cross, Inferno Trail, Plasma Whip) must either have a mechanic that pulls enemies into range or the boss must have a close-quarters phase. P2 individually, P1 if a whole starter build is locked out.

---

### 5. Timer / listener / tween cleanup completeness

**Invariant:** Every `events.on` has a matching `events.off`. Every `tweens.add` on a destroyable target either uses `onComplete` self-removal or is tracked in a list that gets `.forEach(t => t.remove())` on shutdown. Every `time.addEvent` is tracked and removed on scene stop.

**Why this matters:** GameScene is restarted on death and on wave-complete. Leaked listeners cause double-fire (shoot twice per click, HUD shows two values, sounds layer). Leaked tweens target destroyed sprites and throw.

**Audit commands:**

```bash
# Every listener registration — count per file
rg -c "events\.on|\.on\(" src/systems src/scenes src/entities src/weapons

# Every matching removal — count per file
rg -c "events\.off|\.off\(|removeAllListeners|removeListener" src/systems src/scenes src/entities src/weapons

# Tweens not using onComplete self-cleanup
rg -n "tweens\.add\(" src/systems src/entities src/weapons | rg -v "onComplete"

# Timers
rg -n "time\.addEvent|time\.delayedCall" src/systems src/entities src/weapons
```

**Check:** For each file where `.on` count > `.off` count, open the file and confirm there's a `destroy()` / `shutdown()` method that calls `removeAllListeners()` or removes each listener by handler reference. Mismatch without a cleanup method is P1.

**Anti-pattern to flag:** `this.scene.events.on('update', this.update, this)` without a matching `off` in a destroy method. This is the #1 double-fire source.

---

### 6. Scene lifecycle state mirror

**Invariant:** For every manager constructed in `GameScene.create()`, there is a symmetric teardown in `GameScene.shutdown()` or the manager's own `destroy()` that:

- removes every listener the manager added
- destroys every sprite / graphics / particle emitter the manager created
- clears every `Phaser.Time.TimerEvent` the manager scheduled
- nulls out references the GameScene holds so GC can reclaim

**Files:**

- `src/scenes/GameScene.js` — the manager wiring site
- Every `src/systems/*Manager.js` — each needs a `destroy()` (or equivalent) that undoes `init`

**Audit commands:**

```bash
# Find every manager instantiated in GameScene
rg -n "new\s+\w+Manager" src/scenes/GameScene.js

# Check each manager has a destroy / shutdown method
for mgr in src/systems/*Manager.js; do
  echo "=== $mgr ==="
  rg -c "destroy|shutdown" "$mgr"
done

# Find sprites / graphics / emitters created in managers
rg -n "this\.add\.(sprite|image|graphics|particles|container|text)" src/systems
```

**Check:** A manager that creates sprites but has no `destroy()` method — or has one that doesn't iterate and destroy those sprites — is P1 (memory leak + stale-reference crash on scene restart). A manager whose `destroy()` doesn't call `scene.events.off` for every `scene.events.on` it added is P1 (double-fire on restart).

**Pattern to enforce:** every manager has:

```js
destroy() {
  // 1. remove listeners
  this.scene.events.off('update', this.update, this);
  // 2. destroy owned sprites
  this.owned.forEach(s => s.destroy());
  this.owned.length = 0;
  // 3. remove timers
  if (this.timer) { this.timer.remove(); this.timer = null; }
  // 4. null references
  this.scene = null;
}
```

---

## Output format

Produce a markdown report at the end:

```markdown
# Phaser Invariants Audit — <date>

## P0 (blocking)
- [category N] `file:line` — one-line description. Fix: ...

## P1 (player-visible wrong or leak)
- [category N] `file:line` — one-line description. Fix: ...

## P2 (cleanup / robustness)
- [category N] `file:line` — one-line description. Fix: ...

## Clean categories
- Category X: no findings
- Category Y: no findings

## Recommended next step
<one sentence: highest-priority fix and whether it needs a /spec or a quick fix>
```

No emojis. No filler. Every finding must cite `file:line`. If a finding requires a judgment call (e.g., is a display/subsystem divergence intentional?), include the ambiguity and ask the user rather than guess.

## Runtime verification

After any fix, the work is not done until you actually run the game and verify:

- P0 velocity fix → run gravity well scene, confirm player reaches the expected orbit/slingshot speed
- P1 HP fix → start the affected wave, check the boss dies in the expected time window
- P1 display fix → open upgrade UI, screenshot the card, verify it now matches the weapon's real output
- P1 cleanup fix → die + restart the scene, confirm no double-fire / no exceptions in devtools console

Per CLAUDE.md: prove the code works. Don't claim done without running it.
