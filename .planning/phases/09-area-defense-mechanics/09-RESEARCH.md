# Phase 9: Area Defense Mechanics - Research

**Researched:** 2026-03-02
**Domain:** Survivor-genre passive CC ability system — Phaser 4, WeaponSubsystem pattern, UpgradeManager integration
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- All passive CC abilities are **purely passive — always running** with no resource cost, no player input, no cooldown bar
- Some abilities may have an internal pulse cycle (e.g., fires every 3 seconds) but this is a design property of the ability, not a player-managed resource
- Enemy hit feedback: clear visual reaction on enemy when hit by a passive (flash, brief knockback visual) — player must be able to see the passive working
- **8–10 total passive CC abilities** in the pool — researcher determines specific abilities based on survivor-genre survey
- Abilities should cover different CC archetypes: area damage, slowing, pushing/repelling, orbiting objects, etc.
- **Full pool available every run** — variety comes from random draw order, not per-run subset locks
- **One starter passive always active from wave 1** — same every run (not randomised). Researcher/planner chooses which archetype works best as a universal starter
- Starter counts toward the 3-passive cap (player starts with 1 slot used)
- Remaining passives acquired via upgrade cards drawn at level-up — **random draw, same pool as other upgrades**
- Same levelling model as existing cards: L1/L2/L3, same card appearance removes lower level from draw pool
- **Cap at 3 active passives simultaneously** — once capped, passive cards stop appearing in draws (no swap mechanic)
- When multiple passives are active, **all effects apply simultaneously** to enemies in range
- All passive effects (including slow, push, damage) apply to **bosses as well as regular enemies** — no boss immunity

### Claude's Discretion

- Which specific ability is the starter (researcher recommends, planner implements)
- Exact passive ability names and mechanics (researcher determines from genre survey)
- How passive cards are visually distinguished in the upgrade card UI (can add category label or colour)
- Internal pulse rates if abilities use them
- Exact aura sizes and visual styling

### Deferred Ideas (OUT OF SCOPE)

- **Full upgrade card pool overhaul** (all 40 existing cards) — explicitly Phase 11
- **Weapon attack variety** (shotgun-style, short-range, single powerful shots, etc.) — Phase 11 scope
- **Swap mechanic** (trading one passive for another when capped) — deferred, simpler to filter passives from draw once capped

</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| UPGR-01 | Players have a new category of defensive passive CC abilities (force field, repelling shield, slow zone, plus upgrade cards) that handle 30-enemy rushes without performance degradation | WeaponSubsystem pattern is the correct implementation foundation; PassiveCCManager approach detailed in Architecture Patterns section |

</phase_requirements>

---

## Summary

Phase 9 introduces passive crowd-control abilities — a new category distinct from the existing weapon system. The codebase already has a nearly perfect implementation foundation: `WeaponSubsystem` is a per-frame update loop with `drawEffects()` called on a shared `aoeGraphics` context, and `WeaponManager.damageEnemiesInRadius()` already handles boss detection. The passive CC abilities will extend this architecture rather than fight it.

The genre survey of Vampire Survivors, Survivor.io, and Death Must Die reveals eight clear CC archetypes that map well to the game's tone and enemy behavior: contact aura damage (Garlic-pattern), orbiting contact bodies (Durian/King Bible-pattern), zone slow field, outward repel pulse, damage-on-pulse ring, sticky ground hazard, homing sparks, and entropy field. Not all archetypes need to be implemented — the decisions require 8–10, so research recommends 9 specific abilities below.

The critical architectural addition Phase 9 needs is a `PassiveCCManager` that (1) tracks how many passives are active for the cap check, (2) exposes `hasCapacity()` so `drawCards()` can filter passive-CC cards out once capped, and (3) wires each passive's per-frame update into the game loop. The starter passive should be **Proximity Aura** (contact damage ring around the player) — it works from wave 1, is always visible, teaches players that passives exist, and provides meaningful protection without needing to be upgraded first.

**Primary recommendation:** Implement passive CC abilities as `WeaponSubsystem` subclasses registered in a new `PassiveCCManager`, with a `type: 'passiveCC'` field added to upgrade card definitions that the draw filter uses for cap enforcement.

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Phaser 4 | `^4.0.0-rc.6` (already installed) | Physics, graphics, tweens, input | Project is built on it; all existing systems use it |
| ES Modules | Native | Module system | Project `type: "module"` — no CommonJS |
| Vite | `^7.3.1` (already installed) | Dev server / build | No change needed |

### Supporting (already in codebase)
| API | Purpose | Where Used |
|-----|---------|------------|
| `scene.add.graphics()` | AoE ring, slow zone, orbiting body rendering | WeaponManager.aoeGraphics shared context |
| `physics.add.group` | Bullet pools, enemy group | Existing pattern — passives don't need physics groups |
| `scene.tweens.add()` | Flash effects on enemy hit | flashEnemy pattern from Phase 3 |
| `WeaponSubsystem` base class | Tick-based update + drawEffects pattern | All existing weapons |
| `WeaponManager.damageEnemiesInRadius()` | Radius damage with boss support | PlasmaBurst, BlackHole, EventHorizon |
| `WeaponManager.getEnemiesInRadius()` | Radius query without damage | EventHorizon pull logic |

**No new npm packages are required.** All needed APIs are already present.

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| WeaponSubsystem pattern | Standalone manager class | Subclass reuses all tick infrastructure; standalone would duplicate update/drawEffects calls |
| Manual position math for slow | Phaser velocity scaling | Manual is simpler — we set `body.setVelocity()` each frame already in WaveManager, so a slowFactor multiplier applied at that site is the right hook |
| Graphics-based orbiting bodies | Phaser sprites | Graphics circles render cheaper at 30-enemy density; sprites need texture management |

---

## Architecture Patterns

### Recommended Project Structure

```
src/
├── systems/
│   └── PassiveCCManager.js      # NEW — owns all passive CC instances, cap logic
├── passives/                    # NEW directory
│   ├── PassiveCCBase.js         # NEW — thin base extending WeaponSubsystem semantics
│   ├── ProximityAura.js         # Starter — contact damage ring
│   ├── CrystalOrbiters.js       # Orbiting contact objects
│   ├── SlowField.js             # Radius speed debuff
│   ├── RepelBurst.js            # Outward push pulse
│   ├── ShockRing.js             # Periodic damage pulse
│   ├── GravityWell.js           # Pull + slow combined
│   ├── FrostVeil.js             # Slow + periodic freeze flash
│   ├── ArcSentinels.js          # Homing sparks on nearby enemies
│   └── VoidShroud.js            # Damage reduction + retribution aura
└── config/
    └── passiveCCAbilities.js    # NEW — 9 card definitions, type: 'passiveCC'
```

### Pattern 1: PassiveCCBase extends WeaponSubsystem semantics

Passive CC abilities use the same `update(time, delta)` / `drawEffects(graphics, time)` contract as weapons, but they always tick (no `getInterval()` gate for continuous effects) or use their own internal pulse timer.

```javascript
// src/passives/PassiveCCBase.js
// Source: WeaponSubsystem.js pattern in this codebase
export class PassiveCCBase {
  constructor(scene, manager) {
    this.scene = scene;
    this.manager = manager; // PassiveCCManager
    this.level = 0;
    this.active = true;
  }

  setLevel(level) {
    this.level = level;
    this.onLevelChanged(level);
  }

  onLevelChanged(level) {}

  update(time, delta) {}

  drawEffects(graphics, time) {}

  onCreate() {}

  onDestroy() {}
}
```

### Pattern 2: PassiveCCManager — cap enforcement + update loop

```javascript
// src/systems/PassiveCCManager.js
// Source: WeaponManager.js pattern in this codebase
export class PassiveCCManager {
  static MAX_PASSIVES = 3;

  constructor(scene) {
    this.scene = scene;
    this.passives = new Map(); // abilityId -> PassiveCCBase instance
    this.graphics = null;
  }

  init() {
    this.graphics = this.scene.add.graphics().setDepth(14); // below aoeGraphics (15)
    // Starter passive — always active from wave 1
    this.addPassive('PA01', 1); // ProximityAura
  }

  hasCapacity() {
    return this.passives.size < PassiveCCManager.MAX_PASSIVES;
  }

  addPassive(id, level) {
    if (this.passives.has(id)) {
      this.passives.get(id).setLevel(level);
      return;
    }
    if (!this.hasCapacity()) return; // hard cap
    const Cls = PASSIVE_CC_CLASSES[id];
    if (!Cls) return;
    const p = new Cls(this.scene, this);
    p.setLevel(level);
    p.onCreate();
    this.passives.set(id, p);
  }

  update(time, delta) {
    this.graphics.clear();
    for (const p of this.passives.values()) {
      if (p.active) {
        p.update(time, delta);
        p.drawEffects(this.graphics, time);
      }
    }
  }

  destroy() {
    for (const p of this.passives.values()) p.onDestroy();
    this.passives.clear();
    this.graphics?.destroy();
  }
}
```

### Pattern 3: UpgradeManager cap filter in drawCards()

```javascript
// Additions to UpgradeManager.js drawCards()
// After filtering maxLevel, also filter capped passive CC:
const passiveCCFull = !this.scene.passiveCCManager?.hasCapacity();
const pool = UPGRADES.filter((u) => {
  // ... existing filters ...
  // Filter passive CC cards when cap is reached
  if (u.type === 'passiveCC' && passiveCCFull) return false;
  return true;
});
```

### Pattern 4: Slow field — hook into WaveManager velocity

WaveManager sets enemy velocity every frame via `enemy.body.setVelocity(...)`. The slow aura works by storing a `slowFactor` on each enemy while inside the slow radius, then WaveManager multiplies by it.

```javascript
// In SlowField.update(time, delta):
// Source: EventHorizon.js position-manipulation pattern
const player = this.scene.player;
const radius = this.getRadius();
const enemies = this.scene.enemies.getChildren();
for (const e of enemies) {
  if (!e.active) continue;
  const dx = e.x - player.x;
  const dy = e.y - player.y;
  const inRange = Math.sqrt(dx*dx + dy*dy) < radius;
  e.setData('slowFactor', inRange ? this.getSlowFactor() : 1.0);
}

// In WaveManager.updateEnemy() after calculating speed:
const slowFactor = enemy.getData('slowFactor') ?? 1.0;
const effectiveSpeed = speed * slowFactor;
enemy.body.setVelocity(Math.cos(angle) * effectiveSpeed, Math.sin(angle) * effectiveSpeed);
```

### Pattern 5: Repel burst — outward velocity impulse

```javascript
// In RepelBurst.fire(time):
// Source: BlackHole.js pull mechanic inverted
const player = this.scene.player;
const enemies = this.manager.getEnemiesInRadius(player.x, player.y, this.getRadius());
for (const e of enemies) {
  const dx = e.x - player.x;
  const dy = e.y - player.y;
  const dist = Math.sqrt(dx*dx + dy*dy) || 1;
  const nx = dx / dist;
  const ny = dy / dist;
  const impulse = this.getRepelForce();
  // Direct position offset (same approach as EventHorizon pull)
  e.x += nx * impulse;
  e.y += ny * impulse;
  // Clamp to screen bounds
  e.x = Math.max(0, Math.min(this.scene.sys.game.config.width, e.x));
  e.y = Math.max(0, Math.min(this.scene.sys.game.config.height, e.y));
}
```

### Pattern 6: Enemy hit feedback — flash timer-gate

```javascript
// Source: Phase 3 flashEnemy() timer-gate pattern (STATE.md)
// Use existing scene.flashEnemy() if available, or replicate:
function flashEnemyCC(scene, enemy) {
  const existing = enemy.getData('_ccFlashTimer');
  if (existing) {
    existing.remove();
  }
  enemy.setTint(0xffffff);
  const t = scene.time.delayedCall(80, () => {
    if (enemy.active) enemy.clearTint();
    enemy.setData('_ccFlashTimer', null);
  });
  enemy.setData('_ccFlashTimer', t);
}
```

### Pattern 7: Orbiting contact bodies (CrystalOrbiters)

```javascript
// Source: OrbitalCannon.js orbiting satellite pattern
// Orbiting bodies are Graphics circles (not sprites) — cheaper at density
// Orbit player at fixed radius; on each frame, check if any enemy overlaps body
// If overlap: deal contact damage, flash enemy
const bodies = []; // array of {angle, radius, size, lastHit}
// In update(): for each body, reposition by player + cos/sin angle
// For each enemy, distance check body position — if < body.size + collision_r: damage+flash
```

### Anti-Patterns to Avoid

- **Adding physics bodies to passive CC objects:** Phaser physics for orbiting/aura objects creates unnecessary overhead at 30-enemy density. Use manual distance math instead (same approach as EventHorizon, BlackHole).
- **Creating new Graphics objects per frame:** The shared `aoeGraphics` context (or a dedicated `passiveCCGraphics`) is cleared and redrawn each frame — this is the established pattern. Do NOT `new Graphics()` inside `update()`.
- **Storing slowFactor in a separate data structure outside the enemy:** The `enemy.setData('slowFactor', ...)` approach is critical. If SlowField is destroyed, reset all enemy slowFactors to 1.0 in `onDestroy()`.
- **Applying boss velocity manipulation via body.setVelocity:** Boss movement is NOT handled by WaveManager's `updateEnemy()`. Boss slow must be applied to the boss's own velocity system (AreaBoss/AAXBoss) separately. The user constraint says bosses are affected — verify in planner which boss movement methods to hook.
- **Using `upgradePaused` check to skip passive CC update:** The weapon system already skips update during `cutscenePlaying`. Passives should also skip during cutscenes but should NOT skip during `upgradePaused` — the card selection screen is already handling pause state.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Radius queries | Custom spatial grid | `WeaponManager.getEnemiesInRadius()` | Already boss-aware, tested at 30-enemy density |
| Radius damage | Custom damage loop | `WeaponManager.damageEnemiesInRadius()` | Handles boss vs regular enemy routing, XP, drops, kill streak |
| Enemy flash on CC hit | Custom tint timer | Phase 3 `_ccFlashTimer` guard pattern (STATE.md) | Timer cancellation prevents stacking at high pulse rates |
| Draw loop wiring | Manual `scene.update()` override | PassiveCCManager.update() called in GameScene.update() | Consistent with weaponManager.update() call site |
| Orbiting position math | Physics joints | Manual `cos(angle) * radius` + player.x/y | Zero overhead, matches OrbitalCannon.js exactly |

**Key insight:** The game already has push, pull, damage-radius, per-frame visual effects, and enemy velocity manipulation implemented. Phase 9 composes these existing primitives — it does not re-implement them.

---

## Recommended Ability Pool (9 Abilities)

Based on genre survey of Vampire Survivors (Garlic, King Bible, Santa Water, Runetracer), Survivor.io (Durian/Caltrops orbiting bounce, area damage), and Death Must Die (Time Field slow, World Freeze, Vortex):

| ID | Name | Archetype | Mechanic | Rarity | Starter? |
|----|------|-----------|----------|--------|---------|
| PA01 | Proximity Aura | Contact damage ring | Continuous circular aura around player that deals damage on contact; ring pulses visually | GREEN | **YES** |
| PA02 | Crystal Orbiters | Orbiting contact bodies | 2-3 crystal shards orbit player at ~100px; any enemy they touch takes damage + knockback | GREEN | no |
| PA03 | Slow Field | Zone slow | Visible zone around player slows all enemies inside by 40-60%; purely defensive | GREEN | no |
| PA04 | Repel Burst | Outward push pulse | Every 4-6 seconds: pushes all enemies in radius outward ~150px; visible shockwave ring | BLUE | no |
| PA05 | Shock Ring | Periodic damage pulse | Every 3-4 seconds: brief expanding damage ring (same visual as PlasmaBurst but player-centric) | BLUE | no |
| PA06 | Void Tendrils | Pull + damage | Periodic gravity well at player position that pulls AND damages enemies simultaneously | BLUE | no |
| PA07 | Frost Veil | Slow + visual ice zone | Slow field variant with cyan/blue tint; at L3 adds a freeze flash (brief enemy movement stop ~0.5s) | PURPLE | no |
| PA08 | Arc Sentinels | Homing damage sparks | Every 5s: fires 3-5 small sparks that home into nearest enemies and deal small damage | PURPLE | no |
| PA09 | Entropy Shield | Damage aura + retribution | Reduces contact damage to player by 10-15% (absorbed by the aura); aura grows larger as player takes hits | RED | no |

**Starter recommendation: PA01 Proximity Aura**
Rationale: It is always visible (player always has enemies nearby), requires no level to be useful, teaches the passive CC concept immediately at wave 1, and has a satisfying upgrade path (radius + damage). It matches the Garlic archetype from Vampire Survivors which is universally considered the best starter-ability design in the genre.

### Card Upgrade Levels

Each passive CC ability follows the same L1/L2/L3 structure as existing upgrades. Example:

```javascript
// src/config/passiveCCAbilities.js
{
  id: 'PA01', name: 'Proximity Aura', rarity: 'GREEN', type: 'passiveCC',
  maxLevel: 3,
  levels: [
    { label: 'Damage aura 120px, 8 DMG/s', auraRadius: 120, dps: 8 },
    { label: 'Damage aura 160px, 14 DMG/s', auraRadius: 160, dps: 14 },
    { label: 'Damage aura 200px, 22 DMG/s', auraRadius: 200, dps: 22 },
  ],
  description: 'A persistent energy field damages any enemy that enters your personal space.',
}
```

Note: values must be **cumulative totals** (not deltas) to match the remove-old-add-new pattern — however, since passives don't use the `_removeUpgradeValues()` stat path, the PassiveCCManager simply reads the current level's config directly via `this.level`.

### Visual Distinction in Card UI

Add `type: 'passiveCC'` to card definitions. In `UpgradeCardUI.js`, `TYPE_COLORS` and `TYPE_LETTERS` already use `type` to pick icon color and letter. Add:

```javascript
const TYPE_COLORS  = { ..., passiveCC: 0x00ffaa };   // teal — distinct from passive (blue)
const TYPE_LETTERS = { ..., passiveCC: 'A' };         // A for Aura
```

This gives passive CC cards a teal "A" badge, distinguishing them from blue "P" passive stat cards at a glance.

---

## Common Pitfalls

### Pitfall 1: Slow field not resetting on SlowField destroy
**What goes wrong:** If SlowField is somehow removed mid-run, enemies retain their `slowFactor` data key, permanently moving at 40% speed.
**Why it happens:** `setData('slowFactor', ...)` persists on the enemy game object indefinitely.
**How to avoid:** SlowField's `onDestroy()` must iterate all active enemies and call `e.setData('slowFactor', 1.0)`.
**Warning signs:** Enemies moving in slow motion after a card reset scenario.

### Pitfall 2: Passive CC cards appearing after cap with 0 capacity
**What goes wrong:** Player already has 3 passives; a PA card appears in draw. Player selects it. `addPassive()` silently does nothing. Player loses a level-up.
**Why it happens:** The cap filter in `drawCards()` is only applied correctly if `hasCapacity()` is called with the state at time of draw, not time of selection.
**How to avoid:** Filter in `drawCards()` as shown in Pattern 3. Do not rely on `applyUpgrade()` to guard — the guard must be at draw time.
**Warning signs:** Player gets 4 passives or level-ups produce empty result.

### Pitfall 3: Boss velocity not affected by slow field
**What goes wrong:** Slow Field has no effect on bosses even though the constraint says all effects apply to bosses.
**Why it happens:** Boss movement does not go through `WaveManager.updateEnemy()`. AreaBoss and AAXBoss have their own velocity systems.
**How to avoid:** Planner must identify the boss velocity call sites and pass `slowFactor` through. Research flagged this as needing per-boss investigation — see Open Questions.
**Warning signs:** Slow field visual appears over boss but boss speed is unchanged.

### Pitfall 4: Per-frame Graphics.clear() on shared context
**What goes wrong:** Multiple passive effects clobber each other's drawings if they each call `.clear()` on the shared graphics object.
**Why it happens:** `clear()` wipes the entire Graphics context.
**How to avoid:** PassiveCCManager owns a single `graphics` instance, calls `.clear()` once at the top of its `update()`, then each passive's `drawEffects()` only calls drawing commands (no `.clear()`). This mirrors WeaponManager exactly.
**Warning signs:** Some passive visuals intermittently disappear (the last-to-draw wins).

### Pitfall 5: Orbiting body collision at high enemy density causes frame spike
**What goes wrong:** CrystalOrbiters checks all 30 enemies against all 3 orbiting bodies every frame = 90 distance checks. Fine. But if naive implementation also calls `damageEnemiesInRadius()` separately for each body, that's 3 × O(n) = 90 checks again.
**Why it happens:** Code duplication between visual and damage checks.
**How to avoid:** Single pass: for each body, for each enemy, check distance once — if in range, damage + flash. Do not call `damageEnemiesInRadius()` which is a separate full-list scan.
**Warning signs:** Frame drops at wave 7+ (30 enemies).

### Pitfall 6: Starter passive not created before first `drawCards()` call
**What goes wrong:** `drawCards()` filters passive CC cards if cap is reached. If PassiveCCManager is initialized with starter PA01 after `UpgradeManager` queries it, first level-up card draw may show PA01 as available.
**Why it happens:** Initialization order: PassiveCCManager.init() must run before first XP level-up triggers.
**How to avoid:** Initialize PassiveCCManager in `GameScene.create()` before `showCountdown()`, same as `weaponManager.init()`.

---

## Code Examples

Verified patterns from codebase:

### Radius query (getEnemiesInRadius — boss-aware)
```javascript
// Source: WeaponManager.js:162-182
getEnemiesInRadius(cx, cy, radius) {
  const result = [];
  this.scene.enemies.getChildren().forEach((e) => {
    if (!e.active) return;
    const dx = e.x - cx;
    const dy = e.y - cy;
    if (Math.sqrt(dx * dx + dy * dy) < radius) result.push(e);
  });
  const boss = this.scene.boss;
  if (boss?.active && boss.aaxBoss?.sprite?.active) {
    const bx = boss.aaxBoss.sprite.x - cx;
    const by = boss.aaxBoss.sprite.y - cy;
    if (Math.sqrt(bx * bx + by * by) < radius) result.push(boss.aaxBoss.sprite);
  }
  return result;
}
```

### Pull toward point (position offset, same approach for repel with negated direction)
```javascript
// Source: EventHorizon.js:36-48
const dt = delta / 1000;
for (const e of enemies) {
  const dx = this.vortexX - e.x;
  const dy = this.vortexY - e.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist < 1) continue;
  const nx = dx / dist;
  const ny = dy / dist;
  e.x += nx * strength * dt;
  e.y += ny * strength * dt;
}
```

### Orbiting satellite position
```javascript
// Source: OrbitalCannon.js:55-65
const angleOffset = (i * Math.PI * 2) / count;
const angle = this.orbitAngle + angleOffset;
sat.x = player.x + Math.cos(angle) * this.orbitRadius;
sat.y = player.y + Math.sin(angle) * this.orbitRadius;
```

### Expanding ring visual
```javascript
// Source: PlasmaBurst.js:43-65
const progress = elapsed / 500; // 0 to 1
const currentRadius = burst.maxRadius * progress;
const alpha = 1 - progress;
graphics.lineStyle(3, 0x00ffff, alpha);
graphics.strokeCircle(burst.x, burst.y, currentRadius);
```

### GameScene.update() call site pattern for new system
```javascript
// Source: GameScene.js:453-493
update(time, delta) {
  if (this.isGameOver) return;
  if (this.upgradePaused) return;
  // ...
  if (!this.cutscenePlaying) {
    this.weaponManager.update(time, delta);
    // ADD: this.passiveCCManager.update(time, delta);
  }
  // ...
}
```

### applyUpgrade() hook for passiveCC type
```javascript
// Source: UpgradeManager.js:118-176 — pattern to follow
applyUpgrade(id) {
  const upgrade = UPGRADES.find((u) => u.id === id); // will search passiveCCAbilities too
  // ...
  if (upgrade.type === 'passiveCC') {
    const currentLevel = this.ownedUpgrades.get(id) || 0;
    const newLevel = currentLevel + 1;
    this.scene.passiveCCManager?.addPassive(id, newLevel);
    this.ownedUpgrades.set(id, newLevel);
    return;
  }
  // ... existing handling
}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Per-enemy Graphics objects for HP bars | Single shared Graphics, redraw each frame | Phase 3 | Passives must follow same pattern — one shared Graphics context |
| Sprite-based XP orbs | Manual array + Graphics drawn circles | v4 expansion | Orbiting CC bodies should also use Graphics circles, not sprites |
| Weapons all as isolated systems | WeaponSubsystem base class + WeaponManager | v4 expansion | Passives mirror this pattern via PassiveCCBase + PassiveCCManager |

**Deprecated/outdated:**
- Using `physics.add.group` for non-physics objects: passives should NOT use Phaser physics groups for their visual elements; manual position math is the project standard for AoE/orbiting effects.

---

## Open Questions

1. **Boss slow field application**
   - What we know: AreaBoss and AAXBoss have their own velocity systems outside of WaveManager.updateEnemy()
   - What's unclear: Whether boss movement velocity is accessible via `body.setVelocity()` the same way enemies are (AreaBoss is likely a Phaser sprite with physics, AAXBoss may move differently)
   - Recommendation: Planner must read AreaBoss.js and AAXBoss spawn logic; if boss uses `body.setVelocity` per-frame, add slowFactor read there; if boss uses tweens/paths, slow field must pause/modify the tween timeScale

2. **Upgrade card source consolidation**
   - What we know: UPGRADES array in upgrades.js is the single source for drawCards() pool
   - What's unclear: Best approach — merge passiveCCAbilities.js into upgrades.js vs. import and spread at top of upgrades.js
   - Recommendation: Import and spread in upgrades.js (`export const UPGRADES = [...existingUpgrades, ...PASSIVE_CC_UPGRADES]`) to keep the new file isolated and Phase 11 cleanable

3. **PA09 Entropy Shield damage reduction hook**
   - What we know: Player damage is applied in GameScene.damagePlayer()
   - What's unclear: Whether PassiveCCManager should expose a `getDamageReduction()` method called by damagePlayer(), or whether this ability is out of scope for Phase 9
   - Recommendation: Keep Entropy Shield scoped to visual aura + retribution damage only at L1-L2; damage reduction as a stat is Phase 11 territory. L3 can be damage retribution only (enemy in range takes damage when player takes damage).

---

## Validation Architecture

> nyquist_validation is true in .planning/config.json

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Puppeteer (plain ES module scripts) |
| Config file | none — scripts run via `node tests/smoke/filename.test.js` |
| Quick run command | `node tests/smoke/passive-cc.test.js` |
| Full suite command | `node tests/smoke/game-loads.test.js && node tests/smoke/passive-cc.test.js` |
| Estimated runtime | ~10-12 seconds (requires dev server on localhost:5173) |

### Phase Requirements -> Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| UPGR-01 | Starter passive (PA01) is active from wave 1 | smoke | `node tests/smoke/passive-cc.test.js` — checks `scene.passiveCCManager.passives.size >= 1` | ❌ Wave 0 gap |
| UPGR-01 | passiveCCManager present on GameScene, no JS errors | smoke | `node tests/smoke/game-loads.test.js` | ✅ exists (extend) |
| UPGR-01 | 3-passive cap enforced: 4th passive card does not appear | smoke (manual-assisted) | `node tests/smoke/passive-cc.test.js` — inject 3 passives via devtools, check drawCards output | ❌ Wave 0 gap |
| UPGR-01 | Game runs without frame drops at 30-enemy density | manual | Play wave 7+ with all 3 passives active; observe no visible stutter | manual-only |

### Nyquist Sampling Rate
- **Minimum sample interval:** After every committed task → run: `node tests/smoke/game-loads.test.js`
- **Full suite trigger:** Before merging final task of any plan wave → run passive-cc.test.js
- **Phase-complete gate:** Both smoke tests green before `/gsd:verify-work` runs
- **Estimated feedback latency per task:** ~10-12 seconds

### Wave 0 Gaps (must be created before implementation)
- [ ] `tests/smoke/passive-cc.test.js` — Puppeteer smoke test that: (1) navigates to dev server with `?dev=1` seed, (2) waits for canvas, (3) queries `window.__GAME__.scene.scenes` for GameScene, (4) checks `passiveCCManager.passives.size >= 1` (starter is active), (5) warns (not fails) on cap enforcement since that requires upgrade injection
- [ ] No framework install needed — Puppeteer already in devDependencies

---

## Sources

### Primary (HIGH confidence)
- Codebase read — `WeaponSubsystem.js`, `WeaponManager.js`, `EventHorizon.js`, `OrbitalCannon.js`, `PlasmaBurst.js`, `BlackHole.js` — all architecture patterns verified directly from source
- Codebase read — `UpgradeManager.js`, `upgrades.js` — card system, draw/apply/cap patterns verified
- Codebase read — `GameScene.js` — update loop order, initialization sequence, damagePlayer hook sites
- Codebase read — `WaveManager.js` lines 573-655 — enemy velocity set sites for slow hook

### Secondary (MEDIUM confidence)
- Vampire Survivors wiki (fandom.com) — Garlic aura CC archetype, knockback mechanics
- Survivor.io wiki/guides — Durian orbiting mechanic confirmed as "bouncing object" not "orbiting"; Caltrops evolution with spinning spikes
- Death Must Die community guides (2024) — Time Field slow mechanic, World Freeze periodic aura, Vortex pull-on-dash

### Tertiary (LOW confidence)
- Multiple genre guides on "best survivor builds" — general pattern that contact-damage aura is the universally effective starter (needs playtest validation in this specific game's enemy speed/density context)

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — codebase read directly; no new packages needed
- Architecture: HIGH — WeaponSubsystem/Manager pattern is the exact right model; all extension points verified
- Ability pool: MEDIUM — survivor genre archetypes are well-researched but exact stats (radius, DPS, pulse rates) are design hypotheses requiring playtest
- Pitfalls: HIGH — all pitfalls derived from existing STATE.md documented bugs (flash stacking, Graphics.clear() scope, boss velocity separation)

**Research date:** 2026-03-02
**Valid until:** 2026-04-01 (stable codebase; 30-day validity reasonable)
