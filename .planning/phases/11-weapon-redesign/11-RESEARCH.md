# Phase 11: Weapon Redesign - Research

**Researched:** 2026-03-03
**Domain:** Game systems redesign — weapon architecture, upgrade card system, slot-capped roguelite progression
**Confidence:** HIGH (all findings based on direct codebase inspection)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Weapon Category Architecture**
- 3 categories: Kill (damage output), Control (changes enemy behavior), Assist (benefits the player)
- 8 distinct types per category — designed holistically as a non-overlapping roster across all three categories
- Slot cap: Max 3 *unique* types active per category. Cannot fill all 3 Kill slots with the same weapon at different levels — must be 3 different Kill weapon types
- Total max active: 9 slots (3 Kill + 3 Control + 3 Assist)
- Category definitions:
  - Kill = damage is the primary output (projectile, burst, zone — any delivery, but killing is the purpose)
  - Control = changes enemy movement or behavior (slow, repel, freeze, attract, confuse, stun)
  - Assist = benefits the player (healing, shields, traps, damage amplification, XP utility, support)

**Pre-Run Starter Selection**
- Kill weapon only: Pre-run card screen shows 3 RNG-drawn Kill weapon types; player picks 1 to start with
- Control and Assist unlock during the run via standard level-up card draws — no pre-run pick for these
- RNG draw ensures each run starts differently; no guarantee of seeing all 8 Kill types in one week

**Weapon Leveling**
- Behavior evolves per level, not just numbers: Each upgrade level adds new behavior, not just stat boosts
  - Example: Chain Shot L1 bounces 3 times → L2 bounces 5 AND splits on the last bounce → L3 splits + each split bounces again
- Same card can reappear in future draws as the next level — occupies the same slot
- Max 3 levels per weapon type

**Weapon Type Design**
- 8 Kill + 8 Control + 8 Assist types must be designed as a unified, non-overlapping roster
- The researcher should design all 24 types together to prevent category bleed
- Attack differentiation is by attack system architecture (how/where damage distributes across a dense field), NOT by aim style — all weapons auto-aim in this game
- Reference: designer proposed archetypes like chain bounce, periodic ring, contact orbit, sweep beam — these are starting points for the Kill category
- Phase 9 auras (SlowField, RepelBurst, FrostVeil) are retired and replaced by the new Control-category system
- Old weapon cards (BLUE/PURPLE/RED weapon cards) — fully replaced by the new 8 Kill types
- Simple passive stat cards (GREY/GREEN: speed, crit, magnet, damage flat, fire rate) — retained as Assist-category cards
- Old card IDs G01–G06, Gn01–Gn08 (non-weapon passives) survive with minor tuning
- Old weapon cards B01/B02/B03/B04/B07/P01/P02/P03/P08/R01/R02/R04 are replaced

**Area Defense Synergy (Control → Kill Amplification)**
- Control-category types conditionally amplify Kill weapon damage
  - Example: Chain Shot does +40% damage to Slowed enemies; FrostVeil-frozen enemies take double Sweep Beam hits
- This is the primary synergy mechanic — Control makes Kill more powerful on affected enemies
- At least 3 specific Control×Kill synergy pairs must be documented in the plan

**Balance Target**
- No hard damage cap number — the 9-slot maximum IS the balance constraint
- Per-weapon budgets are set at design time so the theoretical max (3 Kill weapons all at L3) is beatable at wave 12 difficulty without trivializing it
- Old DAMAGE_CAP=60 guideline is retired; replaced by the slot limit + per-weapon design budgets
- If stacking all 3 Kill slots at L3 trivializes the game, the enemy scaling is tuned (not the weapons)

**Build Visibility**
- Pause screen shows current active loadout: which 3 Kill / 3 Control / 3 Assist are active and at what level
- Results screen shows the final build so players can understand and recreate successful runs

### Claude's Discretion
- Build screen UI design details (layout, icons, card display) — Phase 11 planning will specify, or can be a follow-on polish phase

### Deferred Ideas (OUT OF SCOPE)
- None explicitly deferred — discussion stayed within Phase 11 scope
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| WEAPON-01 | All base weapons rebuilt for 3-category Kill/Control/Assist architecture with 8 types each and 3-unique-slot cap | Codebase audit identifies exact files to replace; WeaponManager + UpgradeManager wire pattern fully understood; existing PassiveCCManager cap pattern directly applicable |
| UPGR-01 | Upgrade card system redesigned: pre-run Kill starter selection, behavior-evolving levels, Control→Kill synergy, loadout display | UpgradeCardUI pattern documented; drawCards/applyUpgrade extension points identified; MenuScene→GameScene transition flow understood for pre-run screen insertion |
</phase_requirements>

---

## Summary

Phase 11 is a ground-up rebuild of the weapon and upgrade card system. The current codebase has 13 weapon classes (SpreadCannon, RearGuard, PlasmaBurst, SeekerDrone, TwinLaser, OrbitalCannon, BlackHole, WarpStrike, EventHorizon, PhotonDevastator, BulletStorm, NebulaRounds, plus MainGun) registered in WeaponManager's WEAPON_CLASSES map. The new architecture replaces the 12 add-on weapons (keeping only MainGun as the base gun that the pre-run Kill starter selection enhances or replaces) with 24 new weapon types across 3 categories. Additionally, the Phase 9 passive CC system (PassiveCCManager + 9 passives + passiveCCAbilities.js) is retired and replaced by the Control-category weapon system.

The existing upgrade system's architecture — WeaponSubsystem base class, WeaponManager WEAPON_CLASSES registry, UpgradeManager.drawCards/applyUpgrade, UpgradeCardUI.show — survives intact and is extended, not rewritten. The slot-cap mechanism already exists for passiveCC cards (PassiveCCManager.MAX_PASSIVES=3) and is the exact pattern to replicate for Kill/Control/Assist category caps tracked in UpgradeManager. The pre-run Kill starter screen inserts as a new Phaser Scene ("StarterSelect") that runs between MenuScene and GameScene, receiving the seeded RNG draw of 3 Kill types and passing the selected starter to GameScene.create() data.

The 24-type roster is designed below with explicit behavior-evolving levels and at least 6 Control×Kill synergy pairs. All 24 types are distinct: Kill types differ by how damage reaches dense enemy fields (bounce, ring, beam, zone, orbit, bullet); Control types differ by behavioral modification applied (slow, repel, pull, freeze, confuse/redirect, stun/stop, tether, corrode); Assist types are the surviving G01–G06 and Gn01–Gn08 stat cards reframed as the Assist category.

**Primary recommendation:** Extend the existing WeaponSubsystem/WeaponManager/UpgradeManager pipeline with category-awareness. Do not rewrite — add a `category` field to weapon cards, add `killSlots/controlSlots/assistSlots` Maps to UpgradeManager, and add a new StarterSelectScene before GameScene. The 12 old weapon classes become 8 Kill classes + 8 Control classes (new). PassiveCCManager retires; its PassiveCCBase pattern becomes the base for the new Control weapons.

---

## Existing Codebase Audit

### What Survives Unchanged
| Item | File | Status |
|------|------|--------|
| WeaponSubsystem base class | `src/weapons/WeaponSubsystem.js` | KEEP — new weapons extend it |
| WeaponManager infrastructure | `src/systems/WeaponManager.js` | EXTEND — add category slot tracking |
| UpgradeManager.drawCards/applyUpgrade | `src/systems/UpgradeManager.js` | EXTEND — add category filter logic |
| UpgradeCardUI | `src/ui/UpgradeCardUI.js` | EXTEND — add category badge display |
| PlayerStats (all 12+ stats) | `src/systems/PlayerStats.js` | KEEP — no changes needed |
| MainGun (base player gun) | `src/weapons/MainGun.js` | KEEP — pre-run starter augments/replaces it |
| G01–G06, Gn01–Gn08 passive stat cards | `src/config/upgrades.js` | KEEP — become Assist category |
| B05/B06/B08 (Chrono Capacitor, Void Shield, Targeting AI) | `src/config/upgrades.js` | KEEP — become Assist |
| P04/P05/P06/P07 (Quantum Phase, Crit Cascade, Dark Matter Core, Pulsar Shield) | `src/config/upgrades.js` | KEEP — become Assist |
| R03/R05/R06 (Undying, Singularity, Death Nova) | `src/config/upgrades.js` | KEEP — become Assist |
| G05/Gn04/Gn08 (Hull Patch, Micro Shield, Max HP) | `src/config/upgrades.js` | KEEP — become Assist |
| Au01–Au04 GOLD cosmics | `src/config/upgrades.js` | KEEP — transcend categories |
| DEMO-01 | `src/config/upgrades.js` | KEEP — becomes Assist |
| PauseMenu | `src/ui/PauseMenu.js` | EXTEND — add loadout panel |
| ResultsScene | `src/scenes/ResultsScene.js` | EXTEND — add build summary |
| MenuScene | `src/scenes/MenuScene.js` | EXTEND — add StarterSelectScene trigger |

### What Is Replaced (Old Weapon Cards)
| Old ID | Name | Replacement |
|--------|------|-------------|
| B01 | Spread Cannon | Kill-K01: Chain Shot |
| B02 | Rear Guard | Kill-K02: Scatter Burst |
| B03 | Plasma Burst | Kill-K03: Pulse Ring |
| B04 | Seeker Drone | Kill-K04: Seeker Swarm |
| B07 | Nebula Rounds | Kill-K05: Void Lance |
| P01 | Twin Laser | Kill-K06: Sweep Beam |
| P02 | Orbital Cannon | Kill-K07: Orbital Striker |
| P03 | Black Hole Grenade | Kill-K08: Nova Bomb |
| P08 | Warp Strike | (merged into K08 concept; retired) |
| R01 | Event Horizon | (Control-C01: Gravity Well replaces this) |
| R02 | Photon Devastator | (merged into K06 concept; retired) |
| R04 | Bullet Storm | (Assist-era card; retired — too similar to K01) |

### What Is Retired (Phase 9 passiveCC System)
| Item | File | Fate |
|------|------|------|
| PassiveCCManager | `src/systems/PassiveCCManager.js` | RETIRE — delete or keep as dead code initially |
| PassiveCCBase | `src/passives/PassiveCCBase.js` | REPURPOSE as ControlWeaponBase |
| PA01 ProximityAura | `src/passives/ProximityAura.js` | RETIRE — no Control equivalent (proximity damage is Kill) |
| PA02 CrystalOrbiters | `src/passives/CrystalOrbiters.js` | RETIRE — Kill-K07 covers orbital damage |
| PA03 SlowField | `src/passives/SlowField.js` | REPURPOSE as Control-C01 SlowField |
| PA04 RepelBurst | `src/passives/RepelBurst.js` | REPURPOSE as Control-C02 RepelBurst |
| PA05 ShockRing | `src/passives/ShockRing.js` | RETIRE — K03 Pulse Ring covers this |
| PA06 GravityWell/VoidTendrils | `src/passives/GravityWell.js` | REPURPOSE as Control-C03 Gravity Pull |
| PA07 FrostVeil | `src/passives/FrostVeil.js` | REPURPOSE as Control-C04 Frost Veil |
| PA08 ArcSentinels | `src/passives/ArcSentinels.js` | RETIRE — Kill behavior |
| PA09 VoidShroud/EntropyShield | `src/passives/VoidShroud.js` | RETIRE — reaction mechanic, fits Assist |
| passiveCCAbilities.js | `src/config/passiveCCAbilities.js` | RETIRE — replaced by new card definitions |
| PASSIVE_CC_ABILITIES import in upgrades.js | `src/config/upgrades.js` | REMOVE import |
| upgradeManager.ownedUpgrades.set('PA01', 1) | `src/scenes/GameScene.js` | REMOVE — passiveCC starter logic gone |

---

## The 24-Weapon Roster

### Kill Category — 8 Types (How Damage Reaches Dense Enemy Fields)

**Design principle:** Kill weapons differ by *attack architecture* — the geometric/timing shape of how damage distributes. All are auto-aimed. All are player-owned subsystems registered in WeaponManager.

| ID | Name | Architecture | Base Cooldown |
|----|------|-------------|---------------|
| K01 | Chain Shot | Projectile that bounces between enemies | 800ms |
| K02 | Scatter Burst | Point-blank AoE burst (replaces main gun briefly) | 2500ms |
| K03 | Pulse Ring | Expanding ring from player position | 3000ms |
| K04 | Seeker Swarm | Homing projectiles targeting nearest enemies | 4000ms |
| K05 | Void Lance | Long piercing beam shot (single axis) | 1200ms |
| K06 | Sweep Beam | Rotating laser that sweeps 360°/partial arc | Continuous |
| K07 | Orbital Striker | Orbiting satellite fires independently | 2000ms/orbit |
| K08 | Nova Bomb | Delayed AoE detonation with visible telegraph | 6000ms |

**Behavior-evolving levels (all K types):**

**K01 Chain Shot:**
- L1: Fires 1 projectile that bounces between 3 nearest enemies (4 hits total including first)
- L2: Bounces 5 enemies AND the last bounce spawns 2 fragment projectiles that travel straight
- L3: Fragments also bounce (max 2 additional bounces each); chain reaction possible at 30+ enemy density

**K02 Scatter Burst:**
- L1: 360° burst of 8 projectiles at 300px range, 1.5× player damage each
- L2: 12 projectiles, 350px range; each projectile leaves a 0.5s damage cloud
- L3: 16 projectiles, 400px range; clouds chain-ignite adjacent clouds (up to 3 chains)

**K03 Pulse Ring:**
- L1: Expanding cyan ring from player, 200px max radius, damages on contact
- L2: Two rings in sequence (0.3s apart), outer ring at 280px
- L3: Triple ring; enemies hit by 2nd or 3rd ring take double damage (escalating punishment for clusters)

**K04 Seeker Swarm:**
- L1: 2 homing projectiles per cycle, target 2 nearest enemies, 5s cooldown
- L2: 3 homing projectiles per 4s; if target dies mid-flight, redirects to next nearest
- L3: 4 homing projectiles per 3s; on target kill, each missile splits into 2 mini-seekers (non-homing, 50% damage)

**K05 Void Lance:**
- L1: Full-height piercing beam shot (screen width) in aim direction, 2× player damage, 1.2s cooldown
- L2: Fires 3 lances in tight fan (0° ±12°) simultaneously
- L3: After fan fires, 0.3s later fires a horizontal sweep of the 3 lances (side-to-side 180° arc)

**K06 Sweep Beam:**
- L1: Continuous laser rotates 60°/s, 360px range; damages on contact (replaces TwinLaser)
- L2: Sweep speed increases to 90°/s; beam width doubles
- L3: Two counter-rotating beams at 120°/s; enemies hit by both beams take 3× damage

**K07 Orbital Striker:**
- L1: 1 satellite orbiting at 140px, fires at nearest enemy every 2s
- L2: 2 satellites at 140px and 180px; fire alternately every 1.5s each
- L3: 3 satellites; when 2+ satellites hit the same enemy within 0.5s, their next shots form a coordinated triple volley

**K08 Nova Bomb:**
- L1: Launches a bomb that flies to highest-density enemy cluster, detonates after 1.5s telegraph (yellow glow), 300px AoE
- L2: 2 bombs per cycle (targets 2 densest clusters), 350px AoE each
- L3: 3 bombs; if any bomb overlaps another's AoE on detonation, they chain-trigger (all remaining detonate simultaneously)

---

### Control Category — 8 Types (How Enemy Behavior Changes)

**Design principle:** Control weapons change what enemies *do* (position, speed, facing, targeting). They do NOT deal significant direct damage. Each has a named behavioral status effect that Kill weapons can synergize with.

| ID | Name | Behavioral Effect | Status Name |
|----|------|-----------------|-------------|
| C01 | Slow Field | Reduces enemy speed in persistent zone | "Slowed" |
| C02 | Repel Burst | Pushes enemies outward periodically | "Repelled" |
| C03 | Gravity Pull | Draws enemies inward toward player | "Pulled" |
| C04 | Frost Veil | Reduces speed more aggressively; triggers freeze pulse | "Frozen" |
| C05 | Scramble Wave | Temporarily reverses enemy movement direction | "Scrambled" |
| C06 | Tether Net | Links nearby enemies — one dies, others take partial damage | "Tethered" |
| C07 | Corrosion Cloud | Reduces enemy resistance; next hit deals amplified damage | "Corroded" |
| C08 | Stasis Pulse | Briefly stops all enemy movement and firing | "Stasis" |

**Behavior-evolving levels (all C types):**

**C01 Slow Field** (repurposed from PA03 SlowField):
- L1: 150px radius persistent slow zone around player; 40% speed reduction; status = "Slowed"
- L2: 200px radius; 55% slow; visual indicator on all Slowed enemies (blue tint)
- L3: 250px radius; 70% slow; after 4s in Slow zone, enemy becomes "Frozen" (stopped) for 1s then resumes

**C02 Repel Burst** (repurposed from PA04 RepelBurst):
- L1: Shockwave pulse every 6s, 160px range, pushes enemies 100px outward; status = "Repelled" (2s duration on affected)
- L2: Every 5s, 200px range, 150px push; Repelled enemies are vulnerable (take +15% damage)
- L3: Every 4s, 250px range, 200px push; Repelled enemies that collide with arena edges take 30 damage

**C03 Gravity Pull** (repurposed from PA06 GravityWell):
- L1: Periodic pull every 5s, 180px radius, attracts enemies toward player center; status = "Pulled" (1.5s)
- L2: Every 4s, 220px radius; Pulled enemies are grouped — AOE weapons hitting the cluster deal +20% damage
- L3: Every 3s, 260px radius; Pull compresses enemies into a 40px tight cluster for 0.8s (extreme AoE multiplier window)

**C04 Frost Veil** (repurposed from PA07 FrostVeil):
- L1: Persistent aura 160px; 50% slow; status = "Frozen" (replaces "Chilled" — any enemy in range is Frozen-light)
- L2: 200px; 65% slow; fully stopped enemies every 8s for 0.8s
- L3: 240px; 75% slow; fully stopped every 6s for 1.2s; Frozen enemies are crystalline (visible crystal tint), shatter on kill releasing 3 mini-XP orbs

**C05 Scramble Wave:**
- L1: Every 8s, broadcasts a directional confusion pulse 200px range; enemies reverse movement for 2s; status = "Scrambled"
- L2: Every 6s, 240px; Scrambled enemies also fire bullets in wrong direction (away from player) for duration
- L3: Every 5s, 280px; Scrambled enemies collide with each other (taking 15 damage per collision); stunning ripple effect

**C06 Tether Net:**
- L1: Every 7s, fires a net that links up to 4 nearest enemies in 200px cluster; when 1 dies, others take 30% of kill damage; status = "Tethered"
- L2: Every 5s, links up to 6 enemies; 40% shared damage; tether visible as cyan lines between enemies
- L3: Every 4s, links up to 8 enemies; 50% shared damage; tethered cluster pulls together (slight gravity effect toward centroid)

**C07 Corrosion Cloud:**
- L1: Player shots leave corrosion cloud at impact point, 60px radius, 3s duration; enemies in cloud are "Corroded" — take +25% damage from all sources
- L2: Cloud radius 80px, 4s; Corroded enemies leave mini-clouds on death (1s duration, 40px radius)
- L3: Cloud radius 100px, 5s; Corroded enemies take +40% damage; Corroded status spreads to adjacent enemies within 60px every 2s

**C08 Stasis Pulse:**
- L1: Every 10s, emits a pulse that stops ALL enemy movement and firing for 1.5s; status = "Stasis" (universal stop)
- L2: Every 8s; 2s stasis duration; enemies exit stasis stunned for 0.5s (cannot fire immediately)
- L3: Every 6s; 2.5s stasis; enemies in stasis take 2× damage from all Kill weapons during stasis window

---

### Assist Category — 8 Types (Player Benefit)

**Design principle:** These are the SURVIVING stat cards from the old system, reframed as Assist category. No new Assist weapons are needed — the existing G/Gn/B05/B06/B08/P04–P07/R03/R05/R06 cards are all Assist-type. The Assist category also absorbs DEMO-01.

The 8 Assist "types" for slot-cap purposes are grouped by functional role, not individual card IDs:

| Assist Slot Group | Cards in Group | Description |
|------------------|----------------|-------------|
| A1: Speed/Mobility | G01, Gn07 | playerSpeed increases |
| A2: Damage (Flat) | G02, Gn02, P06 | playerDamage flat increases |
| A3: Fire Rate | G03, Gn03, B05 | playerCooldown / playerFireRate |
| A4: Defense (HP/Shield) | G05, Gn04, Gn08, B06, R03 | HP/Shield/Invuln |
| A5: Crit System | Gn05, B08, P05 | crit chance, crit DMG, cascade |
| A6: Piercing/Spread | Gn01, Gn06 | playerPierce, playerSpread |
| A7: Special Passives | R05, R06, P07, P04 | Singularity, Death Nova, Pulsar, QuantumPhase |
| A8: Utility | G04, G06, DEMO-01 | Magnet, Luck, Demolitions |

**Slot cap for Assist:** Player can hold max 3 unique Assist *slot groups* simultaneously. Within a group, leveling up the same card is allowed (it's one slot). Taking G01 AND Gn07 would consume only 1 Assist slot (same group). This prevents mobility-stacking or crit-stacking filling all 3 Assist slots.

**IMPORTANT NOTE FOR PLANNER:** The Assist slot-group system requires a groupId field in the card definitions, and UpgradeManager must track which Assist group IDs are active (max 3). This is more complex than Kill/Control (which track by unique weapon type ID).

---

## Control × Kill Synergy Pairs

The following pairs are the **primary synergy mechanic**. When both the Control and Kill weapon are active, the Kill weapon applies bonus damage to enemies bearing the Control weapon's status effect. This is NOT a separate system — it is a conditional damage multiplier applied in the Kill weapon's `fire()` method, checked via `enemy.getData('statusEffect')`.

| # | Control Type | Status Tag | Kill Type | Synergy Bonus | Design Intent |
|---|-------------|-----------|-----------|---------------|---------------|
| 1 | C01 Slow Field | "Slowed" | K01 Chain Shot | +40% damage to Slowed targets per bounce | Chain shot gets more value per bounce in a packed slow zone |
| 2 | C04 Frost Veil | "Frozen" | K06 Sweep Beam | Sweep hits Frozen enemies twice (double damage tick) | Beam passes through stationary cluster twice |
| 3 | C03 Gravity Pull | "Pulled" | K03 Pulse Ring | Pulse Ring radius shrinks 30% but damage doubles (tight cluster = overkill) | Pull compresses, ring detonates cluster |
| 4 | C07 Corrosion Cloud | "Corroded" | K05 Void Lance | Lance pierces Corroded enemies deal 3× instead of 2× | Lane of Corroded enemies become execution targets |
| 5 | C08 Stasis Pulse | "Stasis" | K08 Nova Bomb | Nova Bomb detonation during Stasis window: no scatter (enemies can't dodge) + +50% AoE radius | Set up stasis, drop bombs into the motionless crowd |
| 6 | C02 Repel Burst | "Repelled" | K02 Scatter Burst | Repelled enemies moving outward collide with Scatter projectiles at longer range (+50% projectile range) | Repel pushes into scatter's effective zone |

**Implementation approach:** Enemy status effect is stored via `enemy.setData('statusEffect', 'Slowed')` and `enemy.setData('statusEffectExpiry', timestamp)`. Kill weapon `fire()` reads `e.getData('statusEffect')` and applies conditional multiplier. Status effects have TTLs and are cleared by WaveManager or enemy destroy.

---

## Architecture Patterns

### Pattern 1: Category Slot Tracking in UpgradeManager

UpgradeManager gains three new Maps alongside `ownedUpgrades`:

```javascript
// In UpgradeManager constructor:
this.killSlots = new Map();    // weaponId -> level (max 3 unique entries)
this.controlSlots = new Map(); // weaponId -> level (max 3 unique entries)
this.assistGroups = new Map(); // groupId -> {level, cardIds[]} (max 3 unique entries)
```

`drawCards()` filters the pool using category-aware slot checks:

```javascript
// In drawCards() filter:
if (u.category === 'kill') {
  const ownedKill = this.ownedUpgrades.get(u.id) || 0;
  const killFull = this.killSlots.size >= 3;
  if (killFull && ownedKill === 0) return false; // new kill type not allowed when full
}
if (u.category === 'control') {
  const ownedCtrl = this.ownedUpgrades.get(u.id) || 0;
  const ctrlFull = this.controlSlots.size >= 3;
  if (ctrlFull && ownedCtrl === 0) return false;
}
if (u.category === 'assist') {
  const ownedAssist = this.ownedUpgrades.get(u.id) || 0;
  const groupId = u.assistGroup;
  const assistFull = this.assistGroups.size >= 3;
  if (assistFull && !this.assistGroups.has(groupId) && ownedAssist === 0) return false;
}
```

`applyUpgrade()` updates the slot maps after applying:

```javascript
if (upgrade.category === 'kill') {
  this.killSlots.set(id, newLevel);
  this.scene.weaponManager?.addWeapon(id, newLevel);
}
if (upgrade.category === 'control') {
  this.controlSlots.set(id, newLevel);
  this.scene.controlManager?.addControl(id, newLevel);
}
if (upgrade.category === 'assist') {
  const groupId = upgrade.assistGroup;
  this.assistGroups.set(groupId, { level: newLevel, cardId: id });
}
```

### Pattern 2: New Card Structure with Category Field

New cards add a `category` field and behavior-describing `levels[]`:

```javascript
// Kill weapon card example:
{
  id: 'K01',
  name: 'Chain Shot',
  category: 'kill',           // NEW FIELD
  rarity: 'BLUE',
  type: 'weapon',
  weaponId: 'K01',
  maxLevel: 3,
  levels: [
    { label: 'Bounces 3 enemies', behaviorTag: 'bounce_3', values: {} },
    { label: 'Bounces 5 + splits', behaviorTag: 'bounce_5_split', values: {} },
    { label: 'Split bounces too', behaviorTag: 'bounce_5_split_chain', values: {} },
  ],
  description: 'Projectile ricochets between enemies, gaining power with each target.',
}

// Control weapon card example:
{
  id: 'C01',
  name: 'Slow Field',
  category: 'control',        // NEW FIELD
  rarity: 'GREEN',
  type: 'control',            // new TYPE_LETTERS entry needed
  weaponId: 'C01',
  maxLevel: 3,
  levels: [
    { label: 'Slow 40% in 150px', statusEffect: 'Slowed', values: {} },
    { label: 'Slow 55% in 200px, blue tint', statusEffect: 'Slowed', values: {} },
    { label: 'Slow 70% in 250px + freeze', statusEffect: 'Frozen', values: {} },
  ],
  description: 'A drag field slows enemies. At L3, slowed enemies eventually freeze.',
}

// Assist card example (surviving card with new field):
{
  id: 'G01',
  name: 'Thruster Tweak',
  category: 'assist',         // NEW FIELD added to existing card
  assistGroup: 'A1',          // NEW FIELD for slot-group tracking
  rarity: 'GREY',
  type: 'passive',
  // ... rest unchanged
}
```

### Pattern 3: ControlManager (mirrors WeaponManager for Control weapons)

Control weapons need their own manager to separate them from Kill weapons. The PassiveCCManager pattern is the exact model — Control weapons use PassiveCCBase's lifecycle (`onCreate`, `update`, `drawEffects`, `onDestroy`) but routed through a new `ControlManager` instead:

```javascript
// src/systems/ControlManager.js
export class ControlManager {
  static MAX_CONTROLS = 3;

  constructor(scene) {
    this.scene = scene;
    this.controls = new Map(); // id -> ControlWeaponBase instance
    this.graphics = null;
  }

  init() {
    this.graphics = this.scene.add.graphics().setDepth(14);
  }

  addControl(id, level) {
    if (this.controls.has(id)) {
      this.controls.get(id).setLevel(level);
      return;
    }
    if (this.controls.size >= ControlManager.MAX_CONTROLS) return;
    // ... same as PassiveCCManager.addPassive()
  }

  update(time, delta) {
    this.graphics.clear();
    for (const c of this.controls.values()) {
      c.update(time, delta);
      c.drawEffects(this.graphics, time);
    }
  }
}
```

The `ControlWeaponBase` class is a renamed copy of `PassiveCCBase` with an added `applyStatusEffect(enemy, effectName, duration)` helper.

### Pattern 4: StarterSelectScene

A new Phaser scene inserted between MenuScene and GameScene. It receives the seed from MenuScene and draws 3 RNG Kill weapon types for the player to pick:

```javascript
// src/scenes/StarterSelectScene.js
export class StarterSelectScene extends Scene {
  constructor() { super('StarterSelect'); }

  create(data) {
    const seed = data?.seed;
    const devMode = data?.dev || false;
    const random = createSeededRandom(seed); // same seed, same draws every same day

    // Draw 3 unique kill weapon IDs from K01-K08
    const allKill = ['K01','K02','K03','K04','K05','K06','K07','K08'];
    const offered = this._drawThree(allKill, random);

    this._showStarterCards(offered, (chosenId) => {
      this.scene.start('Game', { seed, dev: devMode, starterKill: chosenId });
    });
  }
}
```

GameScene.create() reads `data.starterKill` and calls `weaponManager.addWeapon(data.starterKill, 1)` + `upgradeManager.killSlots.set(data.starterKill, 1)` before the countdown.

**Scene registration:** Register StarterSelectScene in main.js alongside existing scenes.

**MenuScene change:** Instead of `this.scene.start('Game', {seed, dev})`, call `this.scene.start('StarterSelect', {seed, dev})`.

### Pattern 5: Status Effect Application

All status effects are stored on enemy game objects via Phaser's `setData()`:

```javascript
// In ControlWeaponBase helper (shared method):
applyStatusEffect(enemy, effect, durationMs) {
  enemy.setData('statusEffect', effect);
  enemy.setData('statusEffectExpiry', this.scene.time.now + durationMs);
}

// Kill weapon checking status at fire time:
fire(time) {
  this.scene.enemies.getChildren().forEach((e) => {
    if (!e.active) return;
    const status = e.getData('statusEffect');
    const expiry = e.getData('statusEffectExpiry') || 0;
    const isActive = status && this.scene.time.now < expiry;

    let damage = this.baseDamage;
    if (isActive && status === 'Slowed' && this.id === 'K01') {
      damage *= 1.4; // +40% to Slowed targets
    }
    // ...
  });
}
```

Status effects expire naturally — no cleanup needed beyond TTL comparison.

### Pattern 6: Loadout Display in PauseMenu

PauseMenu._buildUI() currently builds a 640×500 panel with volume sliders. The loadout panel extends this below the existing controls:

```javascript
// In PauseMenu._buildUI(), after sliders:
_buildLoadout() {
  const upgradeManager = this._scene.upgradeManager;
  const categories = [
    { label: 'KILL', slots: upgradeManager.killSlots },
    { label: 'CONTROL', slots: upgradeManager.controlSlots },
    { label: 'ASSIST', slots: upgradeManager.assistGroups },
  ];
  // Render 3 columns, 3 rows each, showing name + level pips
}
```

ResultsScene receives `data.build = { killSlots, controlSlots, assistGroups }` from GameScenePlayer's playerDeath/victory flow and renders a "YOUR BUILD" section below the score breakdown.

### Pattern 7: UpgradeCardUI Category Badge

UpgradeCardUI already has `TYPE_COLORS` and `TYPE_LETTERS`. Add:

```javascript
const CATEGORY_COLORS = { kill: 0xff3333, control: 0x00ccff, assist: 0x44ff88 };
const CATEGORY_LABELS = { kill: 'KILL', control: 'CONTROL', assist: 'ASSIST' };
```

The card's icon zone uses the category color instead of the type color for the background circle, and a small `[K]` / `[C]` / `[A]` badge renders in the top-left of the card below the band.

---

## Recommended Project Structure Changes

```
src/
├── weapons/          # Kill weapon classes (new K01-K08)
│   ├── WeaponSubsystem.js      # KEEP — base class unchanged
│   ├── MainGun.js              # KEEP
│   ├── ChainShot.js            # NEW (K01)
│   ├── ScatterBurst.js         # NEW (K02)
│   ├── PulseRing.js            # NEW (K03, based on PlasmaBurst.js pattern)
│   ├── SeekerSwarm.js          # NEW (K04, based on SeekerDrone.js pattern)
│   ├── VoidLance.js            # NEW (K05)
│   ├── SweepBeam.js            # NEW (K06, based on TwinLaser.js pattern)
│   ├── OrbitalStriker.js       # NEW (K07, based on OrbitalCannon.js pattern)
│   ├── NovaBomb.js             # NEW (K08)
│   └── [old weapon files]      # DELETE after migration
├── controls/         # NEW FOLDER — Control weapon classes
│   ├── ControlWeaponBase.js    # NEW (copy of PassiveCCBase + status effect helper)
│   ├── SlowField.js            # NEW C01 (based on passives/SlowField.js)
│   ├── RepelBurst.js           # NEW C02 (based on passives/RepelBurst.js)
│   ├── GravityPull.js          # NEW C03 (based on passives/GravityWell.js)
│   ├── FrostVeil.js            # NEW C04 (based on passives/FrostVeil.js)
│   ├── ScrambleWave.js         # NEW C05
│   ├── TetherNet.js            # NEW C06
│   ├── CorrosionCloud.js       # NEW C07
│   └── StasisPulse.js          # NEW C08
├── systems/
│   ├── WeaponManager.js        # EXTEND — update WEAPON_CLASSES map to K01-K08
│   ├── ControlManager.js       # NEW — mirrors PassiveCCManager for Control weapons
│   ├── UpgradeManager.js       # EXTEND — add killSlots/controlSlots/assistGroups
│   ├── PassiveCCManager.js     # RETIRE (delete or stub)
│   └── [others unchanged]
├── config/
│   ├── upgrades.js             # REWRITE weapon section; keep assist cards; add category field
│   ├── passiveCCAbilities.js   # RETIRE (delete or empty)
│   └── synergies.js            # REWRITE — replace card-pair synergies with Control×Kill pairs
├── scenes/
│   ├── StarterSelectScene.js   # NEW
│   ├── MenuScene.js            # EXTEND — start StarterSelect not Game
│   ├── GameScene.js            # EXTEND — consume starterKill, remove PA01 init
│   └── ResultsScene.js         # EXTEND — add build summary
└── ui/
    ├── UpgradeCardUI.js        # EXTEND — category badge
    └── PauseMenu.js            # EXTEND — loadout panel
```

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Status effect timing | Custom timer objects | `enemy.setData('statusEffectExpiry', scene.time.now + ms)` | Phaser data store already on every enemy game object; TTL check in fire() is one line |
| Control weapon lifecycle | New event system | Extend `PassiveCCBase` / rename to `ControlWeaponBase` | The `onCreate/update/drawEffects/onDestroy` pattern is already proven and matches ControlManager's loop exactly |
| Slot cap enforcement | Complex slot registry | Map.size < 3 guard in drawCards() | The passiveCC system already does this with `passiveCCFull && alreadyOwned === 0` — copy the pattern |
| StarterSelectScene UI | Separate overlay system | Use `UpgradeCardUI.show()` directly or clone its card rendering | The same 940×400 card layout works for Kill starter picks — avoids a second card system |
| Behavior-evolving levels | Separate level state machines | `behaviorTag` field in level data; `onLevelChanged(level)` reads it | WeaponSubsystem already calls `onLevelChanged` on setLevel — each class switches behavior internally |
| Cross-category synergy | Global event bus | `enemy.getData('statusEffect')` checked in Kill weapon fire() | Zero infrastructure needed — just a data key read |

---

## Common Pitfalls

### Pitfall 1: Forgetting to Remove PA01 Pre-Init
**What goes wrong:** GameScene.create() currently does `upgradeManager.ownedUpgrades.set('PA01', 1)` and `passiveCCManager.init()` which registers PA01. If PassiveCCManager is removed but these lines remain, the game crashes.
**Why it happens:** GameScene wires the old starter passive explicitly.
**How to avoid:** When retiring PassiveCCManager, remove both the `passiveCCManager.init()` call and the `ownedUpgrades.set('PA01', 1)` line from GameScene.create(). Replace with the new starterKill logic.
**Warning signs:** `TypeError: this.scene.passiveCCManager is null` in console.

### Pitfall 2: Assist Card Group Boundaries
**What goes wrong:** Two speed cards (G01 and Gn07) both added, both consumed separate Assist slots, leaving only 1 slot for everything else.
**Why it happens:** If Assist slot tracking is by card ID instead of by group ID, two cards in the same group each count as a separate slot.
**How to avoid:** Assist slot tracking MUST use `assistGroup` (A1–A8) as the key, not the card ID. `assistGroups.has('A1')` returns true whether G01 or Gn07 was picked first.
**Warning signs:** Player cannot pick 3 distinct Assist types — slots fill after 2.

### Pitfall 3: Cumulative Values Bug in New Cards
**What goes wrong:** A new Kill weapon card has `values: { playerDamage: 5 }` at L2. UpgradeManager removes L1 values and adds L2 values, resulting in net delta of 5 (correct). But if L1 also had `values: { playerDamage: 5 }`, the net is 0.
**Why it happens:** The remove-old/add-new pattern requires cumulative totals for flat stat cards. This is documented in project memory.
**How to avoid:** Kill/Control weapon cards should have `values: {}` (empty) — all behavior changes are in `behaviorTag` / `onLevelChanged()`, not in PlayerStats. Only Assist cards use `values` with cumulative totals (existing cards are already correct).
**Warning signs:** Level-up grants "+5 DMG" in label but game damage doesn't increase.

### Pitfall 4: Status Effect Stacking from Multiple Control Weapons
**What goes wrong:** Player has both C01 (Slow) and C04 (Frost). Both call `enemy.setData('statusEffect', ...)`. The second write overwrites the first, losing the first status.
**Why it happens:** Single `statusEffect` data key per enemy — last writer wins.
**How to avoid:** Use a **priority order**: Frozen > Slowed > Pulled > Repelled > other. Control weapons check `current priority < new priority` before overwriting. Or use two separate data keys: `statusEffect` (primary) and `statusEffect2` (secondary). Kill weapons check both. The priority approach is simpler.
**Warning signs:** C01 Slow synergy with K01 stops working when C04 Frost is also active.

### Pitfall 5: WeaponManager WEAPON_CLASSES Registry Miss
**What goes wrong:** New Kill weapon K03 class created but not added to `WEAPON_CLASSES` map in WeaponManager.js. `addWeapon('K03', 1)` silently does nothing (no error thrown — `if (!WeaponClass) return`).
**Why it happens:** WeaponManager has a hard-coded registry that must be manually updated.
**How to avoid:** After writing each new Kill weapon class, immediately add it to WEAPON_CLASSES. Smoke test includes a check that all K01–K08 IDs are resolvable.
**Warning signs:** Kill weapon card picked but no visible weapon effect in game.

### Pitfall 6: StarterSelectScene Seed Drift
**What goes wrong:** StarterSelectScene uses `createSeededRandom(seed)` but then passes it to GameScene somehow. GameScene also calls `createSeededRandom(seed)` fresh. The seeded random is now consumed differently in StarterSelectScene vs GameScene, making GameScene's seeded behavior inconsistent.
**Why it happens:** StarterSelectScene must not pass the random *object* to GameScene — it passes only the `starterKill` string. GameScene creates its own random from seed as before.
**How to avoid:** StarterSelectScene creates its own `createSeededRandom(seed)` for the 3-draw, passes only `starterKill: chosenId` to GameScene.create(). GameScene's random is independent.
**Warning signs:** Wave spawn patterns change between identical seeds.

### Pitfall 7: UpgradeCardUI Header Text Still Says "CHOOSE AN UPGRADE"
**What goes wrong:** StarterSelectScene reuses UpgradeCardUI.show() or similar, but the header still says "CHOOSE AN UPGRADE" instead of "CHOOSE YOUR STARTING WEAPON".
**How to avoid:** Either: (a) pass an optional `headerText` param to `UpgradeCardUI.show()`, or (b) StarterSelectScene renders its own card UI (clone the card-rendering pattern without the class). Option (b) is simpler and avoids coupling.

---

## Code Examples

### Existing Pattern: WeaponSubsystem + WeaponManager Registry (HIGH confidence — direct codebase)

```javascript
// Adding K01 ChainShot to WeaponManager:
// src/weapons/ChainShot.js
import { WeaponSubsystem } from './WeaponSubsystem.js';
export class ChainShot extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this.bounceCount = 3;
    this.splitOnLast = false;
    this.splitBounces = false;
  }
  onLevelChanged(level) {
    // Behavior evolves — not just numbers:
    if (level >= 3) {
      this.bounceCount = 5;
      this.splitOnLast = true;
      this.splitBounces = true;
    } else if (level >= 2) {
      this.bounceCount = 5;
      this.splitOnLast = true;
      this.splitBounces = false;
    } else {
      this.bounceCount = 3;
      this.splitOnLast = false;
      this.splitBounces = false;
    }
  }
  getBaseInterval() { return 800; }
  fire(time) {
    const player = this.scene.player;
    if (!player?.active) return;
    const target = this.getClosestEnemy();
    if (!target) return;
    this._chainToEnemy(player.x, player.y, target, this.bounceCount, new Set());
  }
  _chainToEnemy(fromX, fromY, enemy, bouncesLeft, visited) {
    if (!enemy || !enemy.active || visited.has(enemy)) return;
    visited.add(enemy);
    // Synergy check: +40% damage to Slowed enemies
    const status = enemy.getData('statusEffect');
    const expiry = enemy.getData('statusEffectExpiry') || 0;
    const isSlowed = status === 'Slowed' && this.scene.time.now < expiry;
    const dmg = this.manager.calculateDamage() * (isSlowed ? 1.4 : 1.0);
    // Deal damage, visual effects...
    let hp = (enemy.getData('hp') || 0) - dmg;
    enemy.setData('hp', hp);
    if (hp <= 0) { /* killEnemy */ }
    // Find next bounce target
    if (bouncesLeft > 1) {
      const next = this._findNextBounceTarget(enemy.x, enemy.y, visited);
      this._chainToEnemy(enemy.x, enemy.y, next, bouncesLeft - 1, visited);
    } else if (this.splitOnLast && bouncesLeft === 1) {
      this._spawnSplitFragments(enemy.x, enemy.y);
    }
  }
}

// In WeaponManager.js WEAPON_CLASSES:
import { ChainShot } from '../weapons/ChainShot.js';
const WEAPON_CLASSES = {
  MAIN: MainGun,
  K01: ChainShot,
  // ... K02-K08
};
```

### Existing Pattern: drawCards() Category Filter (HIGH confidence — direct extension)

```javascript
// In UpgradeManager.drawCards() — extend existing filter:
const pool = UPGRADES.filter((u) => {
  // [existing rarity/wave/maxLevel filters remain]

  // NEW: Kill slot cap
  if (u.category === 'kill') {
    const owned = this.ownedUpgrades.get(u.id) || 0;
    if (this.killSlots.size >= 3 && owned === 0) return false;
  }
  // NEW: Control slot cap
  if (u.category === 'control') {
    const owned = this.ownedUpgrades.get(u.id) || 0;
    if (this.controlSlots.size >= 3 && owned === 0) return false;
  }
  // NEW: Assist group slot cap
  if (u.category === 'assist' && u.assistGroup) {
    const owned = this.ownedUpgrades.get(u.id) || 0;
    const groupOwned = this.assistGroups.has(u.assistGroup);
    if (this.assistGroups.size >= 3 && !groupOwned && owned === 0) return false;
  }
  return true;
});
```

### Existing Pattern: PassiveCCBase Lifecycle (HIGH confidence — used as ControlWeaponBase template)

```javascript
// src/controls/ControlWeaponBase.js
export class ControlWeaponBase {
  constructor(scene, manager) {
    this.scene = scene;
    this.manager = manager;
    this.level = 0;
    this.active = true;
  }
  setLevel(level) { this.level = level; this.onLevelChanged(level); }
  onLevelChanged(level) {}
  update(time, delta) {}
  drawEffects(graphics, time) {}
  onCreate() {}
  onDestroy() {}

  // NEW helper: apply status effect to enemy
  applyStatusEffect(enemy, effectName, durationMs) {
    const PRIORITY = { Stasis: 5, Frozen: 4, Scrambled: 3, Slowed: 2, Pulled: 1, Repelled: 0 };
    const current = enemy.getData('statusEffect');
    const currentPriority = PRIORITY[current] ?? -1;
    const newPriority = PRIORITY[effectName] ?? 0;
    if (newPriority >= currentPriority) {
      enemy.setData('statusEffect', effectName);
      enemy.setData('statusEffectExpiry', this.scene.time.now + durationMs);
    }
  }
}
```

---

## State of the Art

| Old Approach | New Approach | When Changed | Impact |
|--------------|--------------|--------------|--------|
| Uncapped weapon stacking (B01–R04) | 3-unique-slot cap per category | Phase 11 | Forces meaningful build choices; prevents "stack everything" trivialization |
| DAMAGE_CAP = 60 (removed in Phase 10) | No number cap — slot count IS the constraint | Phase 11 | Cleaner design; damage budget enforced at weapon design time |
| PassiveCCManager (3 passiveCC slots) | ControlManager (3 control slots) | Phase 11 | Same architecture, different category; PA01 starter passive → Kill starter selection |
| PA01 always-on starter passive | Pre-run Kill starter selection (3 RNG options) | Phase 11 | Creates "what will I get today?" run variety |
| Stat inflation levels (+X% per level) | Behavior evolution levels (new mechanic per level) | Phase 11 | Each level-up feels like a meaningful unlock, not just a number |
| Synergies via upgrades.js SYNERGIES[] pairs | Inline status-effect synergy in Kill weapon fire() | Phase 11 | No separate synergy config needed; Control×Kill is implicit via enemy data |
| All upgrades in UPGRADES[] undifferentiated | UPGRADES[] with `category` field; slot tracking in UpgradeManager | Phase 11 | Enables category-aware draw filtering |

**Retired concepts:**
- `PassiveCCManager`: replaced by `ControlManager`
- `PASSIVE_CC_ABILITIES` import in upgrades.js: removed
- `B01/B02/B03/B04/B07/P01/P02/P03/P08/R01/R02/R04` weapon cards: replaced by K01–K08
- `passiveCCFull` check in drawCards: replaced by `killSlots.size >= 3` etc.
- `PA01` as always-on starter: replaced by pre-run Kill selection

---

## Open Questions

1. **Does MainGun survive or get replaced by the starter Kill weapon?**
   - What we know: Context says "pre-run Kill starter selection" + "replace the unstructured stack everything model." MainGun fires the base 3-shot spread which was an old mechanic.
   - What's unclear: Should the starter Kill weapon ADD to MainGun (player has both), or should the starter Kill weapon functionally replace it?
   - Recommendation: Treat it as replacement at the level of card architecture — the starter Kill weapon IS the player's primary weapon. MainGun can remain as the base gun that fires when no Kill weapons are active, or it can be suppressed when a Kill weapon replaces it (similar to how R02 PhotonDevastator sets `mainGunOverride`). This decision belongs in the plan, not research.

2. **How are Gold cosmic cards (Au01–Au04) categorized?**
   - What we know: Au01–Au04 are GOLD type:'cosmic' and are not weapon/passive/CC. The `drawCards` filter allows them from wave 5+.
   - What's unclear: Do they consume an Assist slot? Do they bypass slot limits?
   - Recommendation: Gold cosmics bypass all slot caps (they are run-enders/game-changers). Add `category: 'cosmic'` and skip them in all slot-cap filters.

3. **What happens when all 3 Kill slots are filled but the player still levels up?**
   - What we know: drawCards() already handles pool exhaustion via META_REWARDS fallback.
   - What's unclear: If all Kill AND Control AND Assist slots are full (9/9), and player keeps leveling up, only L2/L3 upgrades of owned weapons appear. If those are also maxed, only META_REWARDS show.
   - Recommendation: This is an edge case handled by the existing META_REWARDS fallback. No new logic needed.

4. **DEMO-01 integration into Assist group A8?**
   - What we know: DEMO-01 is type:'demolitions' with special handling in applyUpgrade(). It doesn't use PlayerStats modify().
   - What's unclear: Should DEMO-01 require an Assist slot, or is it slot-exempt like cosmics?
   - Recommendation: Include in Assist group A8 (Utility), requiring 1 of 3 Assist slots. This makes Demolitions a real trade-off choice.

---

## Validation Architecture

nyquist_validation is enabled.

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Node.js smoke tests (puppeteer) — no test framework installed |
| Config file | None — scripts run directly: `node tests/smoke/[file].js` |
| Quick run command | `node tests/smoke/weapon-redesign.test.js` |
| Full suite command | `node tests/smoke/game-loads.test.js && node tests/smoke/weapon-redesign.test.js` |
| Estimated runtime | ~12 seconds (8s wait for canvas + 3s Phaser init + checks) |

**Note:** All existing tests use the puppeteer + Phaser window.__GAME__ pattern. No jest/vitest/mocha is installed. Tests run against a live dev server (`npm run dev`). Tests warn (exit 0) rather than fail when Phase 11 is not yet implemented, matching the established project test pattern.

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| WEAPON-01 | K01–K08 Kill weapons register in WeaponManager without JS errors | smoke | `node tests/smoke/weapon-redesign.test.js` | ❌ Wave 0 gap |
| WEAPON-01 | killSlots.size <= 3 enforced after player picks 3 Kill weapons | smoke | `node tests/smoke/weapon-redesign.test.js` | ❌ Wave 0 gap |
| WEAPON-01 | C01–C08 Control weapons register in ControlManager without JS errors | smoke | `node tests/smoke/weapon-redesign.test.js` | ❌ Wave 0 gap |
| WEAPON-01 | controlSlots.size <= 3 enforced after player picks 3 Control weapons | smoke | `node tests/smoke/weapon-redesign.test.js` | ❌ Wave 0 gap |
| WEAPON-01 | PassiveCCManager removal: no JS errors referencing passiveCCManager | smoke | `node tests/smoke/weapon-redesign.test.js` | ❌ Wave 0 gap |
| UPGR-01 | StarterSelectScene loads without JS errors | smoke | `node tests/smoke/weapon-redesign.test.js` | ❌ Wave 0 gap |
| UPGR-01 | UpgradeManager.killSlots / controlSlots / assistGroups Maps exist | smoke | `node tests/smoke/weapon-redesign.test.js` | ❌ Wave 0 gap |
| UPGR-01 | Loadout panel renders in PauseMenu without JS errors | manual | Cannot automate — requires user interaction to open pause | manual-only (tap pause button) |
| UPGR-01 | ResultsScene receives and displays build summary | smoke | `node tests/smoke/results-scene.test.js` (extend existing) | ✅ exists (needs build data extension) |

### Nyquist Sampling Rate
- **Minimum sample interval:** After every committed task → run: `node tests/smoke/weapon-redesign.test.js`
- **Full suite trigger:** Before merging final task of any plan wave: `node tests/smoke/game-loads.test.js && node tests/smoke/weapon-redesign.test.js`
- **Phase-complete gate:** Full suite green before `/gsd:verify-work` runs
- **Estimated feedback latency per task:** ~12 seconds

### Wave 0 Gaps (must be created before implementation)

- [ ] `tests/smoke/weapon-redesign.test.js` — covers WEAPON-01 + UPGR-01: checks no JS errors, verifies UpgradeManager has killSlots/controlSlots/assistGroups, verifies K01 is registered in WeaponManager.WEAPON_CLASSES (via page.evaluate), verifies StarterSelectScene is registered. Uses warn-not-fail pattern on missing implementation.

*(Existing tests: game-loads.test.js, passive-cc.test.js — passive-cc.test.js will need update to warn instead of fail when PassiveCCManager is removed in Phase 11)*

---

## Sources

### Primary (HIGH confidence)
- Direct codebase inspection: `src/systems/UpgradeManager.js` — drawCards/applyUpgrade/slot logic
- Direct codebase inspection: `src/systems/WeaponManager.js` — WEAPON_CLASSES registry, addWeapon, spawnBullet
- Direct codebase inspection: `src/weapons/WeaponSubsystem.js` — base class lifecycle
- Direct codebase inspection: `src/weapons/PlasmaBurst.js` — ring weapon pattern (K03 template)
- Direct codebase inspection: `src/weapons/TwinLaser.js` — beam weapon pattern (K06 template)
- Direct codebase inspection: `src/systems/PassiveCCManager.js` — slot cap pattern (ControlManager template)
- Direct codebase inspection: `src/passives/PassiveCCBase.js` — lifecycle pattern (ControlWeaponBase template)
- Direct codebase inspection: `src/config/upgrades.js` — all card IDs, surviving vs replaced
- Direct codebase inspection: `src/config/passiveCCAbilities.js` — Control weapon repurpose candidates
- Direct codebase inspection: `src/scenes/GameScene.js` — PA01 init, system wiring, create() flow
- Direct codebase inspection: `src/scenes/MenuScene.js` — scene transition entry point
- Direct codebase inspection: `src/ui/UpgradeCardUI.js` — card layout, TYPE_COLORS, show() API
- Direct codebase inspection: `src/ui/PauseMenu.js` — existing pause panel structure
- Direct codebase inspection: `src/scenes/ResultsScene.js` — data flow from GameScene
- Direct codebase inspection: `tests/smoke/passive-cc.test.js` — test pattern (warn-not-fail)
- Direct codebase inspection: `package.json` — no test framework; puppeteer only
- Direct codebase inspection: `.planning/phases/11-weapon-redesign/11-CONTEXT.md` — locked decisions

### Secondary (MEDIUM confidence)
- `tests/smoke/*.js` — cross-referenced for consistent warn-not-fail pattern across 7 existing tests

### Tertiary (LOW confidence)
- None — all findings are directly from codebase

---

## Metadata

**Confidence breakdown:**
- Existing codebase audit (what survives/retires): HIGH — direct file inspection
- 24-weapon roster design: HIGH for structure, MEDIUM for balance values (tuning is empirical)
- Architecture patterns (extension approach): HIGH — directly modeled on existing patterns
- Control×Kill synergy implementation: HIGH — status effect via enemy.setData() is proven pattern
- StarterSelectScene flow: HIGH — follows existing scene transition pattern exactly
- Validation architecture: HIGH — matches existing smoke test pattern exactly

**Research date:** 2026-03-03
**Valid until:** 2026-04-03 (stable codebase — no external library changes expected)
