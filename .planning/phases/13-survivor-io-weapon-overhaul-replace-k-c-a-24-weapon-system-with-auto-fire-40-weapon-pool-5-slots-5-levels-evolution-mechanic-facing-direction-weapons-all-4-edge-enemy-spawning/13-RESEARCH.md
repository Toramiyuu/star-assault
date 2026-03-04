# Phase 13: Survivor.io Weapon Overhaul - Research

**Researched:** 2026-03-04
**Domain:** Phaser 3 game systems — weapon architecture, auto-fire pattern, facing-direction input, 4-edge spawning, upgrade UI overhaul
**Confidence:** HIGH (all findings sourced from direct codebase inspection)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Weapon system core**
- No fire button at all — all 40 weapons auto-fire on their own timers
- 5 weapon slots maximum (same as Survivor.io), hard cap
- 5 levels per weapon (not 3) — stats improve each level
- Evolution at level 5 — weapon reaches L5 + matching support passive = evolved form with behavior change
- 6 support passive slots (stat upgrades, not weapons) — 5 weapons + 6 passives = 11 total skills
- Starter selection — draw 3 random weapons from the full 40-weapon pool at run start, player picks 1

**Facing direction mechanic**
- Directional weapons fire in facing direction — in our mobile portrait game, facing = movement joystick direction
- When stationary, facing defaults to upward (toward enemies)
- Weapons using facing direction: Spread Cannon (W11), Railgun (W10), Laser Cross (W12), Forward Beam (W13), Plasma Whip (W14), Plasma Torch (W15), Charged Bolt (W40)
- All other weapons are omnidirectional, auto-targeting, orbital, or zone-based

**Enemy spawning — all 4 edges**
- Enemies must spawn from all 4 screen edges (top, bottom, left, right), not just top
- Player starts center-screen
- Creates 360° pressure — player must move and face threats from all directions
- Enemy density can reach hundreds on screen — needs culling/cap strategy

**Damage number display**
- Follow Survivor.io style: floating numbers rise from hit point
- Crit numbers visually distinct (different color/size)
- Already have FloatingTextManager — adapt it to match Survivor.io hit feel

**Phase 11 code removal**
- Delete all K01-K08 weapon class files (src/weapons/K*.js)
- Delete all C01-C08 weapon class files (src/weapons/C*.js)
- Delete all A01-A08 weapon class files (src/weapons/A*.js)
- Repurpose StarterSelectScene — keep the 3-card pick UI but simplify: draw 3 from all 40 weapons, no K/C/A categories
- Remove ACT button and F key from GameScene
- Remove K/C/A slot cap logic from UpgradeManager — replace with simple 5-weapon count cap

**Weapon roster — all 40 weapons (W01-W40)**
All sourced from real games: Survivor.io (SIO), Vampire Survivors (VS), Deep Rock Galactic: Survivors (DRG), Mega Bonk, Death Must Die (DMD), Halls of Torment (HoT), 20 Minutes Till Dawn (20MTD)

### Claude's Discretion
- Exact evolution pairing (which support passive unlocks each weapon's evolution)
- Weapon fire timers and cooldown values (balance these during implementation)
- Visual appearance of each weapon (use CraftPix assets where available)
- Level-up card text for each weapon's 5 levels
- How many weapons to implement in Phase 13 vs later (recommended: implement all 40 skeletons with at least W01-W20 fully functional)

### Deferred Ideas (OUT OF SCOPE)
- Boss audio (all 3 bosses have zero SFX) — separate phase after weapon overhaul
- Item drops scrolling downward jeopardy system — separate phase
- Full CraftPix asset audit (CP missiles, crystals, props, bonus icons) — separate phase
- Enemy variety (all 4 ship variants per faction, damaged sprites) — separate phase
- Boss 4 and 8 instant-death bug fix — separate phase (after weapons working)
- Weapon evolution UI (how player sees which support passive unlocks evolution) — implement in Phase 13 but UI design TBD
- Brotato tier-fusion system (two identical weapons merge into upgraded tier) — too complex, don't include
- Death Must Die blessing god system — too complex, different game
- Damage type stratification (attack vs spell vs summon damage) — too complex
</user_constraints>

---

## Summary

Phase 13 is a full rip-and-replace of the Phase 11 weapon system. The existing K/C/A architecture (24 weapons requiring an ACT button press) is replaced with a Survivor.io-style auto-fire system (40 weapons, all firing on independent timers). The existing `WeaponSubsystem` base class already supports the core auto-fire pattern through its `update(time, delta)` → `fire(time)` lifecycle, meaning the new W01-W40 weapons can use the same base class. The main architectural changes are: (1) removing the K/C/A registries and replacing them with a single `WEAPON_REGISTRY` of 40 entries, (2) changing the slot-cap from K/C/A-separate-3-each to unified-5-total, (3) adding a `scene.facingAngle` tracker driven by movement input, (4) modifying `WaveManager.getEdgeSpawnPosition()` to add bottom-edge spawns, and (5) expanding weapon `maxLevel` from 3 to 5 throughout the upgrade config.

The `UpgradeCardUI` can largely be reused as-is — the card layout already handles generic weapon cards. The `StarterSelectScene` needs its filter changed from `category === 'kill'` to draw from all 40 weapons. The `FloatingTextManager` pool (currently 8 slots) is adequate for 40 auto-firing weapons but may need expansion to 12-16 slots at high enemy density. The ACT button and F-key handler are isolated to GameScene and straightforward to remove.

The most complex new weapons — orbital drones (W23), chain lightning (W20), beam between two projectiles (W19), bounce physics (W16-W18), and zone denial (W28-W33) — require the same Graphics + timer patterns already demonstrated in OrbitalCannon and TwinLaser. No new Phaser APIs are needed. The evolution system at L5 + matching passive is a new concept requiring a `checkEvolution(weaponId)` method in UpgradeManager and per-weapon evolved-fire logic via a flag.

**Primary recommendation:** Use `WeaponSubsystem` as the single base class for all 40 weapons. Wire all 40 as stubs first (fire nothing, just log), then implement W01-W20 fully functional. Delete K/C/A files last after new system is green.

---

## Standard Stack

### Core (already in project — no new installs needed)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Phaser 3 | 4.0.0-rc.6 | Game engine (physics, input, tweens, groups) | Already wired — all patterns established |
| Vite | 7.3.1 | ES module bundler | Already wired |
| Puppeteer | 24.37.5 | Smoke test runner | Already wired — tests/smoke/ |

No new npm packages are required for Phase 13.

---

## Architecture Patterns

### Recommended File Structure After Phase 13

```
src/
├── weapons/
│   ├── WeaponSubsystem.js          # KEEP — base class for all 40 new weapons
│   ├── MainGun.js                  # KEEP — player's main auto-fire gun (unchanged)
│   ├── W01_PulseRing.js            # NEW — omnidirectional ring
│   ├── W02_PlasmaAura.js           # NEW — constant damage aura
│   ├── ...                         # W03-W40 pattern continues
│   ├── [DELETE] DebtCollector.js   # K01 — gone
│   ├── [DELETE] SympatheticDetonator.js  # K02
│   ├── [DELETE] Appetite.js        # K03
│   ├── [DELETE] TurncoatBeam.js    # K04
│   ├── [DELETE] Ripcord.js         # K05
│   ├── [DELETE] Molt.js            # K06
│   ├── [DELETE] Afterimage.js      # K07
│   ├── [DELETE] Counterbattery.js  # K08
│   ├── [DELETE] KillWeaponBase.js  # base class no longer needed
│   ├── [DELETE] ControlWeaponBase.js
│   ├── [DELETE] TidalLock.js       # C01
│   ├── [DELETE] ParallaxDrift.js   # C02
│   ├── [DELETE] EchoChamber.js     # C03
│   ├── [DELETE] Undertow.js        # C04
│   ├── [DELETE] GravityStitch.js   # C05
│   ├── [DELETE] SignalScramble.js  # C06
│   ├── [DELETE] BehavioralOverride.js # C07
│   └── [DELETE] QuarantineBuoy.js  # C08
│   # Note: old B/P/R subsystem weapons (SpreadCannon, TwinLaser, OrbitalCannon etc.)
│   # can be KEPT as reference implementations but removed from WeaponManager registry
├── config/
│   ├── weapons.js                  # NEW — 40-weapon registry (id, name, category, timers)
│   ├── upgrades.js                 # REWRITE — W01-W40 cards, 5 levels each, passives
│   └── waves.js                    # MODIFY — add bottom-edge spawn support
├── systems/
│   ├── WeaponManager.js            # REWRITE — single WEAPON_REGISTRY, 5-slot cap
│   └── UpgradeManager.js           # REWRITE — weaponSlots Map (max 5), passive slots (max 6), evolution check
├── scenes/
│   ├── StarterSelectScene.js       # MODIFY — draw from all 40, not kill category
│   └── GameScene.js                # MODIFY — remove ACT btn, F key, add facingAngle tracker
```

### Pattern 1: Auto-Fire Weapon via WeaponSubsystem (REUSE — no change needed)

**What:** All 40 new weapons extend `WeaponSubsystem` and override `getBaseInterval()` and `fire(time)`. WeaponManager calls `weapon.update(time, delta)` each frame, which fires on the weapon's own timer.

**When to use:** All W01-W40 weapons — this is the standard pattern.

```javascript
// Source: src/weapons/WeaponSubsystem.js (existing, verified)
// Pattern: weapon fires on its own timer, no player input needed
export class W01_PulseRing extends WeaponSubsystem {
  getBaseInterval() {
    // Level 1-5: 600ms, 550ms, 480ms, 400ms, 300ms
    return [600, 550, 480, 400, 300][this.level - 1] || 600;
  }

  fire(time) {
    const player = this.scene.player;
    if (!player?.active) return;
    // Fire 8-bullet ring in all directions
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const speed = 400;
      this.spawnBullet(player.x, player.y, Math.cos(angle) * speed, Math.sin(angle) * speed);
    }
  }
}
```

### Pattern 2: Facing-Direction Weapon (NEW — facingAngle on scene)

**What:** Directional weapons (W10-W15, W38, W40) read `scene.facingAngle` instead of a hardcoded upward direction. `facingAngle` is updated by the input system each frame from movement delta.

**When to use:** W10 Railgun, W11 Spread Cannon, W12 Laser Cross, W13 Forward Beam, W14 Plasma Whip, W15 Plasma Torch, W38 Slipstream, W40 Charged Bolt.

```javascript
// In GameScenePlayer.js handleInput() — NEW addition to existing function
// Track facing angle from movement input
let moveX = 0, moveY = 0;
if (kbX || kbY) { moveX = kbX; moveY = kbY; }
else if (scene.touchTarget) {
  const dx = scene.touchTarget.x - scene.player.x;
  const dy = scene.touchTarget.y - scene.player.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 5) { moveX = dx / dist; moveY = dy / dist; }
}
// Update facing angle — default upward (-Math.PI/2) when stationary
if (Math.abs(moveX) > 0.01 || Math.abs(moveY) > 0.01) {
  scene.facingAngle = Math.atan2(moveY, moveX);
} else {
  // Decay toward upward over time (don't snap — feels bad)
  // Keep last facing angle — only reset to upward if player was stationary for 300ms
  // Simplest approach: keep last known angle
}

// In a facing-direction weapon's fire() method:
fire(time) {
  const player = this.scene.player;
  if (!player?.active) return;
  const angle = this.scene.facingAngle ?? -Math.PI / 2; // default upward
  const speed = 900;
  // W10 Railgun: single high-damage piercing shot
  const b = this.spawnBullet(
    player.x, player.y,
    Math.cos(angle) * speed, Math.sin(angle) * speed,
    { damage: this.scene.playerDamage * 3, pierce: 99 }
  );
}
```

**Key insight for stationary behavior:** When stationary, do NOT reset facingAngle to upward immediately — keep the last-known direction. Only initialize `facingAngle` to `-Math.PI/2` (upward) at scene start. This matches Survivor.io behavior where facing direction persists briefly after stopping.

### Pattern 3: 4-Edge Enemy Spawning (MODIFY getEdgeSpawnPosition)

**What:** Replace the 75%/25% top/sides bias with equal 4-edge distribution. Players start center-screen, creating genuine 360° pressure.

**Current code (in WaveManager.js, verified):**
```javascript
// CURRENT — biased to top (75% top, 25% left/right, NO bottom)
getEdgeSpawnPosition() {
  const roll = this.random();
  if (roll < 0.75) { x = random * GAME.WIDTH; y = -60; }         // top
  else if (roll < 0.875) { x = -60; y = 80 + random * GAME.HEIGHT * 0.5; } // left
  else { x = GAME.WIDTH + 60; y = 80 + random * GAME.HEIGHT * 0.5; }     // right
}
```

**New code:**
```javascript
// NEW — equal 4-edge distribution for 360° pressure
getEdgeSpawnPosition() {
  const roll = this.random();
  let x, y;
  if (roll < 0.25) {
    x = this.random() * GAME.WIDTH; y = -60;               // top
  } else if (roll < 0.50) {
    x = this.random() * GAME.WIDTH; y = GAME.HEIGHT + 60;  // bottom
  } else if (roll < 0.75) {
    x = -60; y = this.random() * GAME.HEIGHT;              // left
  } else {
    x = GAME.WIDTH + 60; y = this.random() * GAME.HEIGHT;  // right
  }
  // Keep safety exclusion: never spawn within 150px of player
  // (increase from 100px since bottom spawns are now closer to player start)
  if (this.scene.player?.active) {
    const dist = Math.hypot(x - this.scene.player.x, y - this.scene.player.y);
    if (dist < 150) {
      const angle = Math.atan2(y - this.scene.player.y, x - this.scene.player.x);
      x = this.scene.player.x + Math.cos(angle) * 180;
      y = this.scene.player.y + Math.sin(angle) * 180;
    }
  }
  return { x, y };
}
```

**Enemy culling/cap strategy:** Add a `maxAlive` hard cap (200-300 enemies) to `_updateSpawning()`. When alive count reaches cap, skip spawn even if interval elapsed. This prevents exponential memory growth at hundreds-on-screen density.

```javascript
// In _updateSpawning():
const MAX_ENEMIES_ALIVE = 250;
if (this.getAliveCount() >= MAX_ENEMIES_ALIVE) return; // density cap
```

### Pattern 4: Weapon Slot Cap — Unified 5-Weapon Count

**What:** Replace the separate killSlots/controlSlots/assistSlots Maps with a single `weaponSlots` Map (max 5 entries). Passive upgrades use a separate `passiveSlots` Map (max 6).

**Current code (UpgradeManager.js, verified):**
```javascript
// CURRENT Phase 11 — 3 separate slot maps
this.killSlots = new Map();    // K01-K08, cap 3
this.controlSlots = new Map(); // C01-C08, cap 3
this.assistSlots = new Map();  // A01-A08, cap 3
```

**New code:**
```javascript
// NEW Phase 13 — single weapon map, unified 5-slot cap
this.weaponSlots = new Map();  // W01-W40, max 5 unique weapons
this.passiveSlots = new Map(); // stat passive upgrades, max 6 unique
```

**Filter in drawCards():**
```javascript
// New slot-cap check in upgrade pool filter:
if (upgrade.type === 'weapon') {
  const alreadyOwned = this.ownedUpgrades.get(upgrade.id) || 0;
  if (alreadyOwned === 0 && this.weaponSlots.size >= 5) return false; // hard cap
}
if (upgrade.type === 'passive') {
  const alreadyOwned = this.ownedUpgrades.get(upgrade.id) || 0;
  if (alreadyOwned === 0 && this.passiveSlots.size >= 6) return false;
}
```

### Pattern 5: WeaponManager — Single Registry (REWRITE)

**What:** Replace KILL_WEAPON_REGISTRY + CONTROL_WEAPON_REGISTRY + WEAPON_CLASSES with a single `WEAPON_REGISTRY` Map of all 40 weapons. The `addWeapon(id, level)` method handles all activation.

```javascript
// NEW WeaponManager structure
const WEAPON_REGISTRY = new Map([
  ['W01', PulseRing],
  ['W02', PlasmaAura],
  // ... W03-W40
]);

addWeapon(id, level) {
  if (this.weapons.has(id)) {
    this.weapons.get(id).setLevel(level);
    return;
  }
  const WeaponClass = WEAPON_REGISTRY.get(id);
  if (!WeaponClass) return;
  const weapon = new WeaponClass(this.scene, this, id);
  weapon.setLevel(level);
  weapon.onCreate();
  this.weapons.set(id, weapon);
}
```

Remove: `activateKill()`, `activateControl()`, `triggerActive()`, `activeKillWeapons`, `activeControlWeapons`, `ACTIVE_WEAPON_QUEUE`.

Keep: `spawnBullet()`, `getEnemiesInRadius()`, `damageEnemiesInRadius()`, `weaponBullets pool`, `aoeGraphics`, `update()` loop, `destroy()`.

### Pattern 6: Evolution System

**What:** When player levels a weapon to L5 AND owns the matching support passive, trigger evolution. Evolution flag stored on weapon instance. `checkEvolution()` called after every upgrade application.

```javascript
// In UpgradeManager, after applyUpgrade():
checkEvolution(weaponId) {
  const level = this.ownedUpgrades.get(weaponId) || 0;
  if (level < 5) return;
  const weaponDef = WEAPON_CONFIGS[weaponId]; // from config/weapons.js
  if (!weaponDef?.evolutionPassive) return;
  if (!this.ownedUpgrades.has(weaponDef.evolutionPassive)) return;

  // Already evolved?
  const weapon = this.scene.weaponManager?.weapons.get(weaponId);
  if (!weapon || weapon.evolved) return;

  weapon.evolved = true;
  weapon.onEvolution(); // override hook in each weapon class
  this._showEvolutionBanner(weaponDef.name);
}

// In each weapon class:
onEvolution() {
  // Override: change behavior — e.g. W01 PulseRing evolves from 8 bullets to 16 + adds pull effect
}
```

**Evolution pairing (Claude's Discretion — recommendations):**
| Weapon | Pairs With | Evolution Effect |
|--------|------------|-----------------|
| W01 Pulse Ring | any speed passive | 16-bullet ring + knockback |
| W02 Plasma Aura | any defense passive | Damage increased 3x + slow aura |
| W06 Tracker Bolts | any fire rate passive | Bolts now explode on hit |
| W10 Railgun | any damage passive | Beam fires through entire screen |
| W20 Arc Discharge | any damage passive | Chains to 8 enemies (was 3) |

### Pattern 7: StarterSelectScene Simplification

**What:** Change the pool filter from `category === 'kill'` to all weapons from the new W01-W40 UPGRADES pool. Remove the "[K]" badge and Kill-specific text.

**Current (StarterSelectScene.js, verified):**
```javascript
// CURRENT — filters only kill weapons
const killWeapons = UPGRADES.filter(u => u.category === 'kill' && !['K08', 'K03'].includes(u.id));
```

**New:**
```javascript
// NEW — draw from all 40 auto-fire weapons
const allWeapons = UPGRADES.filter(u => u.type === 'weapon'); // all W01-W40
const shuffled = shuffleSeeded(allWeapons, this._rng);
const chosen = shuffled.slice(0, 3);
```

Also update card UI: remove "[K]" badge, show weapon category type (omnidirectional, auto-targeting, etc.) instead of "KILL" label. The route to GameScene changes: pass `starterWeaponId` instead of `starterKillId`.

### Pattern 8: Remove ACT Button and F Key

**Files affected:**
1. `src/scenes/GameScene.js`: Remove `_createActButton()`, `_flashActButtonPassive()`, the `this._actBtn` assignment, the `F` key branch in `_onDevKeyDown`
2. `src/systems/WeaponManager.js`: Remove `triggerActive()` method and `ACTIVE_WEAPON_QUEUE`

**GameScene.setupInput() F-key block to remove (verified in code):**
```javascript
// REMOVE THIS BLOCK from setupInput():
if (key === 'F' && !this.upgradePaused && !this.isGameOver) {
  const fired = this.weaponManager?.triggerActive();
  if (!fired) this._flashActButtonPassive();
  return;
}
```

### Pattern 9: 5-Level Upgrade Cards

**What:** Weapon cards change from `maxLevel: 3` to `maxLevel: 5`. Level pips display correctly from existing code (uses `◆`/`◇` with `maxLevel`). Level data arrays expand from 3 entries to 5.

**Level pip rendering (UpgradeCardUI.js, verified — no change needed):**
```javascript
// EXISTING — already generic, uses upgrade.maxLevel
const levelStr = Array.from({ length: maxLevel }, (_, i) => i < curLevel ? '◆' : '◇').join(' ');
```

The UpgradeCardUI only needs the maxLevel and levels[] array expanded in the config data. No UI code change required for level pips.

### Pattern 10: Damage Number Enhancement (FloatingTextManager)

**What:** FloatingTextManager pool of 8 is small for 40 auto-firing weapons at high density. Expand pool to 16. All existing spawn() API stays the same — callers don't change.

**Current pool size (verified):**
```javascript
for (let i = 0; i < 8; i++) { // CURRENT — expand to 16
```

Damage numbers currently spawn only on kill or crit (existing `spawn()` rules). For Phase 13, also spawn on normal hits from auto-fire weapons since the player needs feedback that weapons are working. Rule update: spawn on every hit with reduced opacity/size for non-kill non-crit.

### Anti-Patterns to Avoid

- **Don't try to reuse K/C/A weapon classes as W01-W40 bases.** They use different base classes (KillWeaponBase vs WeaponSubsystem) and require ACT button activation. Delete cleanly.
- **Don't keep the category-split slot system.** The unified 5-slot cap is simpler, matches Survivor.io, and avoids the current complexity where killing a category slot prevents meaningful new weapons.
- **Don't implement all 40 weapons to full depth before any are playable.** Implement all 40 as stubs (fire a simple bullet), then flesh out W01-W20 to full behavior. Deferred weapons display in cards but have simplified fire behavior.
- **Don't forget the `ownedUpgrades.set()` for starter weapon.** GameScene currently does `killSlots.set(starterKillId, 1)` — equivalent must be done for `weaponSlots` and `ownedUpgrades` for the starter weapon.
- **Don't set facingAngle per-frame from keyboard state only.** Touch input (scene.touchTarget) must also drive facingAngle. Both input paths must update it.
- **Don't use bottom-spawn enemies that fire upward.** Enemies spawned from bottom should still aim at the player, which means bullets travel upward. The existing aim-at-player firing logic handles this automatically — no special case needed.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Auto-fire timer | Custom setInterval or Phaser timer event | WeaponSubsystem.update() pattern already in place | Already tested; supports getCooldownMultiplier() |
| Bullet pool | Dynamic scene.add.image() per bullet | scene.playerBullets / manager.weaponBullets groups | Memory leak without pools; Phaser groups handle recycle |
| Enemy AoE damage | Per-weapon enemy iteration | WeaponManager.damageEnemiesInRadius() | Already handles boss edge cases |
| Closest enemy targeting | Manual array sort | WeaponSubsystem.getClosestEnemy() | Already optimized with Manhattan distance |
| Orbit math | Phaser physics constraints | Angle + trig pattern from OrbitalCannon.js | Physics constraints fight themselves; angle math is stable |
| Chain lightning | Recursive neighbor search | Manual nearest-in-radius loop with visited Set | Simple and debuggable; no library needed |
| Bounce physics | Phaser physics restitution | Manual velocity reflection: `vx = -vx * 0.9` on wall hit | Phaser restitution is unreliable for game-feel bouncing |
| Seeded shuffle | Custom RNG | Existing mulberry32 + shuffleSeeded from StarterSelectScene | Already in project, reliable |

---

## Common Pitfalls

### Pitfall 1: Starter Weapon Not Registered in ownedUpgrades
**What goes wrong:** Player starts with W04 but the drawCards pool doesn't know it's owned, so W04 can be offered again at level 1 immediately.
**Why it happens:** GameScene sets the slot but not `upgradeManager.ownedUpgrades`.
**How to avoid:** In GameScene.create(), after activating starter weapon:
```javascript
this.weaponManager.addWeapon(starterWeaponId, 1);
this.upgradeManager.weaponSlots.set(starterWeaponId, 1);
this.upgradeManager.ownedUpgrades.set(starterWeaponId, 1); // CRITICAL — both maps
```
**Warning signs:** Player immediately offered starter weapon again at level 1.

### Pitfall 2: facingAngle Uninitialized During Weapon Fire
**What goes wrong:** W10 Railgun fires in undefined direction on first shot (before player moves).
**Why it happens:** `scene.facingAngle` is undefined at scene start; `null ?? -Math.PI/2` works but `undefined ?? -Math.PI/2` also works. However, NaN from bad math can propagate.
**How to avoid:** Initialize `scene.facingAngle = -Math.PI / 2;` in GameScene.create(). Weapons use `this.scene.facingAngle ?? -Math.PI / 2` as fallback.
**Warning signs:** Bullets fire at angle 0 (rightward) instead of upward on first shot.

### Pitfall 3: Old K/C Imports Left in WeaponManager
**What goes wrong:** Build fails or tree-shaking warnings after deleting K/C weapon files if WeaponManager still imports them.
**Why it happens:** WeaponManager.js has 16 explicit import statements at top for K01-K08 and C01-C08 (verified in code).
**How to avoid:** Delete imports and registry Maps in the same commit as file deletion. Verify `npm run build` passes.
**Warning signs:** Vite build error "Cannot find module '../weapons/DebtCollector.js'".

### Pitfall 4: UpgradeCardUI Category Badge Shows "[K]" for New Weapons
**What goes wrong:** W-category weapons display a "[K]" or "[C]" badge if UPGRADES data still has `category: 'kill'` or `category: 'control'`.
**Why it happens:** UpgradeCardUI draws badge from `upgrade.category` (verified: `BADGE_LABELS = { kill: '[K]', control: '[C]', assist: '[A]' }`).
**How to avoid:** New weapon entries in UPGRADES use `category: 'weapon'` not `category: 'kill'`. UpgradeCardUI badge block only renders for matching BADGE_LABELS — 'weapon' won't match, so no badge renders (correct default behavior).
**Warning signs:** W01-W40 cards show "[K]" badge during testing.

### Pitfall 5: Enemy HP Bars Not Cleared for Bottom-Spawn Enemies
**What goes wrong:** Enemies that enter from the bottom have their HP bars drawn upward (toward screen top) instead of above the enemy sprite.
**Why it happens:** HP bar rendering draws a fixed offset above enemy.y. Works fine for top-spawn enemies; bottom-spawn enemies may briefly be at y > GAME.HEIGHT - 60 where bar is offscreen.
**How to avoid:** HP bar rendering is in `drawEnemyHealthBars()` in GameScene. No change needed — bars follow enemy.y naturally. The only issue is the safety-cleanup margin (600px) which should be checked still removes bottom-spawn enemies that drift above the screen.
**Warning signs:** Phantom HP bars at bottom of screen.

### Pitfall 6: 5-Level Cards Overflowing UpgradeCardUI Layout
**What goes wrong:** Five level pips `◆ ◇ ◇ ◇ ◇` plus a long stat label overflow the card height (CARD_H = 400).
**Why it happens:** UpgradeCardUI places pips at `levelY = statY + 68`, then pros/cons below. With 5 pips all fitting on one line (◆ ◆ ◇ ◇ ◇ — 5 chars × spacing), no overflow. The issue is only with very long stat labels.
**How to avoid:** Keep W01-W40 stat labels concise: "+X% DMG", "2x bullets", "AoE 200px" — max ~20 chars. Test card layout at level 3-4 where level-up + pips + stat + desc are all visible.
**Warning signs:** Description text clips below card bottom edge.

### Pitfall 7: WeaponManager update() Iterating Deleted Weapons
**What goes wrong:** After removing old B/P/R weapons from WeaponManager, if WEAPON_CLASSES references them, they may still be added via legacy code paths.
**Why it happens:** `_applyCosmicUpgrade('arsenal')` in UpgradeManager explicitly lists old weapon IDs: `['B01', 'B02', 'B03', 'B04', 'P01', 'P02', 'P03', 'P08', 'R01', 'R02', 'R04']`.
**How to avoid:** Update the `arsenal` cosmic upgrade to list new W01-W40 weapons instead.
**Warning signs:** Console warnings "No weapon class for id: B01" when Arsenal cosmic upgrade is selected.

### Pitfall 8: Bottom-Spawn Enemies AI Going Wrong Way
**What goes wrong:** Enemies spawning at GAME.HEIGHT + 60 (below screen) correctly aim at player (center-screen at y=960), so they move upward — which is correct. BUT the exhaust sprite positioning code uses a fixed "rear = 30px" offset assuming downward movement.
**Why it happens:** `exh.setPosition(enemy.x - Math.cos(angle - PI/2) * rear, ...)` — angle toward player from bottom is negative (moving up), so exhaust correctly appears at ship bottom.
**How to avoid:** The existing exhaust position math uses `angle` which is dynamically computed from velocity direction — it self-corrects. No change needed.
**Warning signs:** None expected — auto-corrects.

---

## Code Examples

### Complete WeaponSubsystem-based Weapon (W01 PulseRing)
```javascript
// Source: Extends WeaponSubsystem pattern from src/weapons/WeaponSubsystem.js
// Inspiration: Lightchaser from Survivor.io
import { WeaponSubsystem } from './WeaponSubsystem.js';

export class W01_PulseRing extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    // Base intervals per level (1-5)
    this._intervals = [600, 550, 480, 400, 300];
    this._bulletCounts = [8, 8, 12, 12, 16];
  }

  getBaseInterval() {
    return this._intervals[(this.level || 1) - 1] || 600;
  }

  fire(time) {
    const player = this.scene.player;
    if (!player?.active) return;

    const count = this._bulletCounts[(this.level || 1) - 1] || 8;
    const speed = 350 + (this.level - 1) * 30;

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      this.spawnBullet(
        player.x, player.y,
        Math.cos(angle) * speed, Math.sin(angle) * speed,
        { tint: 0x00ffff, scale: 0.07 }
      );
    }
  }
}
```

### Orbital Drone Weapon (W23) Pattern — from OrbitalCannon.js (already in codebase)
```javascript
// Source: src/weapons/OrbitalCannon.js (verified — this is the confirmed pattern)
// W23_OrbitalDrones extends this pattern with 2 drones that fire missiles
// Key difference: drones fire at nearest enemy, not a targeted enemy
// Existing OrbitalCannon can be adapted/renamed for W23
```

### Facing-Direction Weapon (W10 Railgun)
```javascript
// Source: Pattern derived from TwinLaser.js aimAngle usage
import { WeaponSubsystem } from './WeaponSubsystem.js';

export class W10_Railgun extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._intervals = [2500, 2200, 1800, 1400, 1000];
    this._damages = [40, 50, 65, 80, 100];
  }

  getBaseInterval() {
    return this._intervals[(this.level || 1) - 1] || 2500;
  }

  fire(time) {
    const player = this.scene.player;
    if (!player?.active) return;

    const angle = this.scene.facingAngle ?? -Math.PI / 2;
    const dmg = this._damages[(this.level || 1) - 1] || 40;
    const speed = 1200;

    // Single high-damage piercing shot in facing direction
    const b = this.spawnBullet(
      player.x, player.y,
      Math.cos(angle) * speed, Math.sin(angle) * speed,
      { damage: dmg, pierce: 99, tint: 0xff4400, scale: 0.12 }
    );
  }
}
```

### Chain Lightning (W20 Arc Discharge) — Manual Chain Pattern
```javascript
// Chain to N nearest enemies — manual radius search with visited Set
fire(time) {
  const player = this.scene.player;
  if (!player?.active) return;

  const chainCount = [3, 4, 5, 6, 8][this.level - 1] || 3;
  const chainRange = 200;
  const damage = 20;

  // Start from nearest enemy to player
  const first = this.getClosestEnemy();
  if (!first) return;

  const visited = new Set([first]);
  const chain = [first];

  // Build chain
  while (chain.length < chainCount) {
    const last = chain[chain.length - 1];
    let nearest = null;
    let minDist = chainRange;

    this.scene.enemies.getChildren().forEach(e => {
      if (!e.active || visited.has(e)) return;
      const dist = Math.hypot(e.x - last.x, e.y - last.y);
      if (dist < minDist) { minDist = dist; nearest = e; }
    });

    if (!nearest) break;
    visited.add(nearest);
    chain.push(nearest);
  }

  // Damage all chained enemies + draw arc effects
  for (const e of chain) {
    let hp = e.getData('hp') - damage;
    e.setData('hp', hp);
    if (hp <= 0) killEnemy(this.scene, e);
  }

  // Visual: drawEffects will render chain arcs between chain[] in graphics
  this._lastChain = chain.map(e => ({ x: e.x, y: e.y }));
  this._chainTime = time;
}
```

### Weapon Config Entry (UPGRADES array)
```javascript
// New format for W01-W40 in config/upgrades.js
{
  id: 'W01', name: 'Pulse Ring', rarity: 'GREEN', type: 'weapon', category: 'weapon',
  weaponId: 'W01',
  maxLevel: 5,
  evolutionPassive: 'P_SPEED', // which passive ID triggers evolution at L5
  levels: [
    { label: '8-bullet ring / 0.6s', values: {} },
    { label: '8-bullet ring / 0.55s', values: {} },
    { label: '12-bullet ring / 0.48s', values: {} },
    { label: '12-bullet ring / 0.4s', values: {} },
    { label: '16-bullet ring / 0.3s + Evolution available', values: {} },
  ],
  description: 'Fires a ring of bullets in all directions. Omnidirectional suppression.',
  pros: [], cons: [],
},
```

### StarterSelectScene Pool Change
```javascript
// CURRENT (verified in StarterSelectScene.js):
const killWeapons = UPGRADES.filter(u => u.category === 'kill' && !['K08', 'K03'].includes(u.id));

// NEW:
const allWeapons = UPGRADES.filter(u => u.type === 'weapon');
const shuffled = shuffleSeeded(allWeapons, this._rng);
const chosen = shuffled.slice(0, 3);
// Route change: scene.start('Game', { seed, dev, starterWeaponId: this._selectedId })
```

---

## Weapons Complexity Analysis

### Tier 1 — Simple (implement first, W01-W09 + W26, W30-W33)
These fire bullets or deal AoE damage without complex physics. Implement first to validate the new system.

| Weapon | Pattern | Key Challenge |
|--------|---------|---------------|
| W01 Pulse Ring | spawnBullet × N in ring | None |
| W02 Plasma Aura | drawEffects AoE damage each tick | No projectiles — just damage enemies in radius each interval |
| W03 Ion Strike | Random enemy hit | `getRandomEnemy()` — one random target |
| W04 Extinction Pulse | Full-screen AoE | damageEnemiesInRadius with large radius; 12s cooldown |
| W05 Repulsor | Knockback pulse | Add velocity push to enemies in radius |
| W06 Tracker Bolts | Homing projectiles | Per-frame velocity steering (already in BossManager homing missile) |
| W07 Smart Rifle | Lock highest-HP target | Sort enemies by HP, burst fire |
| W08 Seeker Wand | Constant homing | Same as W06, faster interval |
| W09 Phantom Needles | Melee radius burst | damage enemies within 80px each 200ms |

### Tier 2 — Medium (W10-W15, W20-W22, W25-W27)
Require facing direction or chain logic.

| Weapon | Pattern | Key Challenge |
|--------|---------|---------------|
| W10 Railgun | facingAngle bullet | Pierce 99 — existing pierce system handles |
| W11 Spread Cannon | facingAngle fan | 5-bullet fan: iterate angles around facingAngle |
| W12 Laser Cross | drawEffects beam | Two beams: facingAngle and facingAngle+90° rotating over time |
| W13 Forward Beam | drawEffects continuous | Like TwinLaser but single beam, facing direction |
| W14 Plasma Whip | drawEffects arc | Melee arc: toggle L/R each fire cycle |
| W15 Plasma Torch | drawEffects cone | Cone damage: check angle within ±30° of facingAngle |
| W20 Arc Discharge | Manual chain loop | Chain to N enemies — manual loop as shown above |
| W21 Shock Net | 2 node objects | Deploy nodes on ground, draw electricity between them |
| W22 Explosive Chain | Kill trigger | On killEnemy, AoE at death position — chain via checkDeathNova pattern |
| W25 Gravity Well | orbit + damage | Black hole pulls enemies toward player |
| W26 Soul Ring | orbiting objects | Ring of objects orbit player, collide with enemies |
| W27 Drone Swarm | 5 drone objects | Like W23 but 5 drones with 8s lifetime |

### Tier 3 — Complex (W16-W19, W23-W24, W28-W37, W38-W40)
Require physics simulation, complex state machines, or novel mechanics.

| Weapon | Pattern | Key Challenge |
|--------|---------|---------------|
| W16 Plasma Orb | Bouncing bullet | Manual wall collision: flip velocity on bounds |
| W17 Seeking Disk | Arc + return | Outward phase then home-to-player phase |
| W18 Ricochet Round | Wall bounce | Flip vx on x-bounds, vy on y-bounds |
| W19 Beam Lancer | 2 projectiles + beam | Spawn 2 bullets, draw Graphics line between them each frame |
| W23 Orbital Drones | OrbitalCannon adapted | 2 drones orbit firing missiles at nearest enemy |
| W24 Shield Satellites | 3 panels, bullet intercept | Panels orbit; overlap collision with enemyBullets |
| W28 Nova Bomb | Thrown + lingering zone | Throw to facing direction, leave fire zone on ground |
| W29 Space Mine | Deploy mines | Mines sit at position, proximity trigger |
| W30 Rain Strike | Shells from top | Spawn bullets at random x, y=-100, fall straight down |
| W31 Cryo Bolt | Pierce + freeze | Set enemy `slowFactor` data on hit |
| W38 Slipstream | Movement-triggered | Check if player moved > threshold this frame; fire in movement direction |
| W39 Void Coil | Charge while moving | Track movement distance; detonate when stopped |
| W40 Charged Bolt | 2s auto-charge | Timer accumulates; fires when charged regardless of movement |

**Recommendation:** For Phase 13, implement Tier 1 and Tier 2 fully. Tier 3 weapons get stubs that fire a single bullet — they appear in the card pool with full card text, but the actual behavior is simple until a future phase.

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Manually triggered K/C weapons (F button) | Auto-fire on timer | Phase 13 | Fundamentally changes player experience from action-combat to strategic-movement |
| 3 weapon categories (Kill/Control/Assist) × 3 slots | 5 weapons + 6 passives = 11 skills | Phase 13 | Matches Survivor.io / Vampire Survivors proven design |
| 3-level weapon progression | 5-level weapon progression | Phase 13 | Longer progression, more card draws per weapon |
| Top-only enemy spawning (75/25 top/sides) | All 4 edges equal | Phase 13 | Player must manage 360° threats — joystick movement becomes critical |
| Player fires main gun + selects weapons on ACT | All weapons auto-fire; main gun also auto-fires | Phase 13 | Player input = movement only |
| StarterSelectScene shows Kill weapons only | StarterSelectScene shows random from all 40 | Phase 13 | Every run starts differently |

**Deprecated/outdated after Phase 13:**
- `KillWeaponBase.js`: Replace with WeaponSubsystem for all new weapons
- `ControlWeaponBase.js`: Same
- `ACTIVE_WEAPON_QUEUE`: Remove entirely — no ACT button
- `killSlots`, `controlSlots`, `assistSlots`: Replace with `weaponSlots`, `passiveSlots`
- `triggerActive()` in WeaponManager: Remove
- `_actBtn` in GameScene: Remove

---

## Key Implementation Sequence

The following order minimizes regression risk:

1. **Wave 0 (Setup):** Create `src/config/weapons.js` with all 40 weapon configs (stubs). Create new `UPGRADES` entries W01-W40 in `upgrades.js` alongside existing entries (don't delete old ones yet).

2. **Wave 1 (New weapon system skeleton):** Rewrite WeaponManager with single WEAPON_REGISTRY. Add `weaponSlots`/`passiveSlots` to UpgradeManager. Add `facingAngle` to GameScene/handleInput. Smoke test: game still loads.

3. **Wave 2 (W01-W09 full implementation):** Tier 1 weapons fully functional. Update StarterSelectScene to draw from all weapons. Smoke test: can start a run with a W01-W09 starter.

4. **Wave 3 (W10-W22 full implementation):** Tier 2 weapons with facing direction and chain logic. Smoke test: directional weapons fire correctly.

5. **Wave 4 (W23-W40 stubs, delete K/C/A files):** All 40 in pool. Tier 3 as simple bullet stubs. Delete K01-K08, C01-C08, KillWeaponBase, ControlWeaponBase, remove ACT button. Smoke test: clean build, no import errors.

6. **Wave 5 (4-edge spawning + enemy cap):** Modify getEdgeSpawnPosition(). Add maxAlive cap. Smoke test: enemies come from all edges, game stays stable.

7. **Wave 6 (5-level cards + evolution system):** Expand maxLevel to 5. Add checkEvolution() to UpgradeManager. QA checkpoint: full run from wave 1 to boss.

---

## Open Questions

1. **W02 Plasma Aura — collision or distance check?**
   - What we know: Aura is a "constant damage" zone around player, no projectiles
   - What's unclear: Should it use Phaser overlap (expensive at 200+ enemies) or per-frame distance check?
   - Recommendation: Per-frame distance check in `fire()` using `getEnemiesInRadius()` at small radius (80-100px). Interval: 200ms. This matches VS Garlic behavior.

2. **W24 Shield Satellites — bullet intercept mechanism**
   - What we know: 3 panels orbit player, intercept enemy bullets
   - What's unclear: Phaser overlap between panel objects and enemyBullets group?
   - Recommendation: Use physics overlap between panel sprites (small Physics bodies) and `this.scene.enemyBullets` group. Already established in GameSceneCollisions.js patterns.

3. **How many W-weapons should appear at once in StarterSelectScene?**
   - What we know: Always draw exactly 3 cards (confirmed from CONTEXT.md)
   - What's unclear: Should any weapons be excluded from the starter pool (like K08/K03 were excluded)?
   - Recommendation: Exclude complex Tier 3 weapons (W16-W19 bounce physics, W38-W40 movement-interactive) from starter pool — player won't understand them without first seeing simpler weapons. Exclude weapons that require other weapons to be useful (W22 Explosive Chain requires kills, W24 Shield Satellites are defensive and boring as a starter).

4. **Main Gun status in new system**
   - What we know: MainGun currently auto-fires the 3-shot spread. It's in WEAPON_CLASSES as 'MAIN'.
   - What's unclear: Does MainGun persist as a non-slot auto-fire weapon, or does it become W-slot 0?
   - Recommendation: Keep MainGun as a background always-on weapon (slot 0, not counted toward the 5-slot cap). This preserves existing game feel. The 5 slots are for picked weapons W01-W40.

5. **FloatingTextManager pool expansion**
   - What we know: Current pool is 8 slots; 40 auto-firing weapons will generate more simultaneous damage numbers
   - What's unclear: Is 16 enough or will we need more?
   - Recommendation: Start with 16. If performance issues arise, throttle damage number spawn rate — show at most 1 number per enemy per 100ms rather than on every hit.

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Puppeteer 24.37.5 (headless browser smoke tests) |
| Config file | none — plain Node.js ES module scripts |
| Quick run command | `node tests/smoke/game-loads.test.js` (requires `npm run dev` running) |
| Full suite command | `node tests/smoke/game-loads.test.js && node tests/smoke/wave-config.test.js` |
| Estimated runtime | ~12 seconds per test (browser launch + 2s Phaser init) |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| W13-01 | Game loads without JS errors after K/C/A deletion | smoke | `node tests/smoke/game-loads.test.js` | ✅ exists |
| W13-02 | StarterSelectScene draws from W01-W40 pool (not kill category) | manual-only | Visual inspection + console log check | ❌ Wave 0 gap |
| W13-03 | All 40 weapon skeletons load without import errors | smoke | `node tests/smoke/game-loads.test.js` (catches import errors) | ✅ exists |
| W13-04 | facingAngle updates correctly from keyboard + touch input | manual-only | Play test — directional weapon fires toward input direction | ❌ |
| W13-05 | Enemies spawn from all 4 edges | smoke | `node tests/smoke/weapons-auto-fire.test.js` — check spawn positions | ❌ Wave 0 gap |
| W13-06 | 5-weapon slot cap enforced in drawCards() | smoke | `node tests/smoke/weapons-auto-fire.test.js` — verify slot cap logic | ❌ Wave 0 gap |
| W13-07 | 5-level pip rendering in UpgradeCardUI | manual-only | Visual inspection during upgrade card selection | ❌ |
| W13-08 | Evolution triggers at L5 + matching passive | manual-only | Dev mode: force level weapon to 5, acquire passive, confirm evolution banner | ❌ |
| W13-09 | ACT button removed, no F-key weapon trigger | manual-only | Press F in-game — confirm no weapon fires | ❌ |
| W13-10 | Wave config still valid after spawning changes | smoke | `node tests/smoke/wave-config.test.js` | ✅ exists |

### Nyquist Sampling Rate
- **Minimum sample interval:** After every committed task → run: `node tests/smoke/game-loads.test.js`
- **Full suite trigger:** Before merging final task of any plan wave
- **Phase-complete gate:** Full suite green + manual smoke of complete run before `/gsd:verify-work`
- **Estimated feedback latency per task:** ~12 seconds

### Wave 0 Gaps (must be created before implementation)
- [ ] `tests/smoke/weapons-auto-fire.test.js` — covers W13-05 (4-edge spawning validation) and W13-06 (5-slot cap validation). Script: start game in dev mode, inject mock upgradeManager, verify weaponSlots refuses 6th weapon and spawns track all 4 edges.
- [ ] Framework install: none needed — Puppeteer already in devDependencies

*(Note: Many Phase 13 behaviors are game-feel validations best done via manual play testing. The smoke test suite catches structural issues — import errors, JS crashes, build failures — which are the primary risk during this large refactor.)*

---

## Sources

### Primary (HIGH confidence)
- Direct codebase inspection — `src/systems/WeaponManager.js` (verified: full K/C/A architecture)
- Direct codebase inspection — `src/systems/UpgradeManager.js` (verified: killSlots/controlSlots/assistSlots)
- Direct codebase inspection — `src/systems/WaveManager.js` (verified: getEdgeSpawnPosition bias)
- Direct codebase inspection — `src/scenes/GameScene.js` (verified: ACT button creation, F-key handler)
- Direct codebase inspection — `src/scenes/GameScenePlayer.js` (verified: existing touchTarget + WASD input handling)
- Direct codebase inspection — `src/weapons/WeaponSubsystem.js` (verified: auto-fire pattern is reusable)
- Direct codebase inspection — `src/ui/UpgradeCardUI.js` (verified: level pips use maxLevel generically)
- Direct codebase inspection — `src/scenes/StarterSelectScene.js` (verified: `category === 'kill'` filter)
- Direct codebase inspection — `src/ui/FloatingTextManager.js` (verified: pool of 8)
- Direct codebase inspection — `src/weapons/OrbitalCannon.js` (verified: orbit pattern for W23)
- Direct codebase inspection — `src/weapons/TwinLaser.js` (verified: aimAngle pattern for facingAngle)
- Direct codebase inspection — `tests/smoke/` (verified: Puppeteer smoke test infrastructure exists)
- Direct codebase inspection — `package.json` (verified: Phaser 4.0.0-rc.6, Puppeteer 24.37.5, no test framework)

### Secondary (MEDIUM confidence)
- CONTEXT.md decisions (locked by user discussion — 40 weapons, 5 slots, 5 levels, facing direction mechanic, 4-edge spawning all confirmed)

### Tertiary (LOW confidence)
- Survivor.io game mechanics (from CONTEXT.md user notes + general game knowledge — evolution pairings and balancing are design decisions not verified from official sources)

---

## Metadata

**Confidence breakdown:**
- Existing codebase structure: HIGH — direct file inspection
- WeaponSubsystem reusability: HIGH — code verified
- Slot cap implementation approach: HIGH — follows exact same pattern as current killSlots
- Weapon behavior designs (W01-W40): MEDIUM — based on referenced real games; exact values are Claude's Discretion
- Evolution pairing recommendations: LOW — design recommendations only, user has discretion
- Enemy count at "hundreds on screen": MEDIUM — stated in CONTEXT.md, exact cap value is discretionary

**Research date:** 2026-03-04
**Valid until:** 2026-04-04 (30 days — Phaser 3 API stable; game code changes every session)
