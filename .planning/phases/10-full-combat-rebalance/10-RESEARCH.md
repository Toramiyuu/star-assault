# Phase 10: Full Combat Rebalance - Research

**Researched:** 2026-03-02
**Domain:** Game balance, boss fight design, visual systems, audio priority, Phaser 3 animation
**Confidence:** HIGH (codebase investigation) / MEDIUM (reference game benchmarks)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Boss Fight Design (Phase 10 absorbs Phase 12)**
- Stage 4 boss: 2 HP phases
- Stage 8 boss: 3 HP phases
- Final boss (wave 12): 4 HP phases
- Each phase introduces genuinely NEW mechanics — not just speed increases. FromSoftware-inspired mobile analogs per phase shift.
- Fixed HP per boss — no adaptive scaling.
- Boss HP bar: segmented display at top of screen, each segment = one phase.
- Each boss has a unique visual identity. Final boss = AAXBoss (already unique).
- Final boss final phase: high damage output per hit, shield provides minimal protection. Not one-shot lethal, but punishing.
- Boss death: dramatic death sequence + reward screen pause + reward drops spawn.
- Boss phase transition visual: Claude's discretion.
- Boss archetype personalities per stage: Claude's discretion after FromSoftware research.

**Bomb Drop Redesign**
- Drop chance reduced from 5% — exact % is Claude's discretion via balance tuning.
- Ground drops persist until picked up or wave ends — no 10-second lifetime timer.
- New "Demolitions" upgrade card category, available from wave 1.
- 3-level cap: L1 kills 5-8 enemies, L2 kills ~15-20 enemies with larger radius, L3 screen-clearing.
- Bomb detonation drama: keep full effects (slowmo, flash, shake, ring). Keep dramatic.
- Ground drop visual: pulsing glow ring + icon label per drop type.
- Bomb detonation audio: big boom + brief audio duck on all other sounds.

**Enemy HP Curve and Density**
- HP curve shape: gentle early (waves 1-4), steep late (waves 8-12).
- HP values calibrated by density research — not arbitrary caps.
- Skew toward higher enemy density. More enemies on screen = more intense.
- Fixed wave composition — same enemy types and counts per wave for ALL players every run.
- Per-type HP philosophy: Grunts = horde fodder (low HP), Elites/leaders = deliberate threats (tank HP), Elite multiplier = 2.5x base.
- Enemy mix shifts: Waves 1-3 mostly grunts, Waves 4-7 grunts+zigzaggers+leaders, Waves 8-12 dense mix.
- HP bars float above ALL enemy sprites.
- Floating damage numbers: each hit shows number; numbers get bigger/redder with sustained rapid-fire.
- Death animations: use sprite sheet death animations from asset pack for all enemy types.
- Movement animations: use fly/movement animations from asset pack.
- Bullet variety: each enemy type fires a visually distinct bullet sprite. All bullets get glow/stroke.
- CC visual indicators: color tint + particle effect on affected enemies.

**Upgrade Balance Philosophy**
- NO hard damage caps — remove DAMAGE_CAP=60 enforcement. Balance via enemy HP and density scaling.
- All stat caps removed — enemies scale to match player power per wave.
- Upgrade cards show explicit trade-offs: green (+) and red (-) indicators with specific numbers.
- Level pips: show current and maximum level (●●○ = level 2 of 3).
- Maxed upgrades removed from pool — no longer appear after max level.
- Post-max offerings: when most/all upgrades maxed, level-up pool offers meta rewards. Defer pending research on reference game behavior.
- Synergy discovery is organic — no archetype labels on cards.

**Phase 9 CC Passive Review**
- Attract-toward-player passive: keep, flag as contextual for aura/melee builds.
- Slow CC: keep. Max slow % = Claude's discretion.
- CC visual feedback: color tint + particle effect (blue/ice for slowed; wind/whoosh trail for pushed).

**Scoring System**
- Primary scoring model: based on benchmarks (Survivor.io, Death Must Die, Vampire Survivors).
- Live score counter: visible during waves.
- Leaderboard rank: shown only at end screen.
- Boss damage counts toward score even without killing the boss.

**Sound Design**
- Audio priority mixing: boss events, player hit, level-up always heard at full volume. Enemy death sounds volume-duck during mass kills.
- Enemy death sounds per tier: Grunt = light pop, elite = crash, boss = major explosion.
- Boss phase transitions: each phase has own music track switching at HP threshold.
- Weapon audio scales with upgrades: higher fire rate upgrade = faster-sounding weapon.
- Bomb detonation audio: massive distinct blast + brief audio duck.
- Pickup sounds: XP orb = chime, heart = soft pulse, bomb = menacing clink, magnet = whoosh.

### Claude's Discretion
- Boss phase transition visual design
- Boss archetype personalities per stage (based on FromSoftware research)
- Exact bomb base drop chance (% via playtesting)
- Demolitions level 2 intermediate stats
- Max slow % for CC slow passive
- Post-max level-up pool contents (pending research)

### Deferred Ideas (OUT OF SCOPE)
- Phase 12 "Boss Battle Redesign" slot — redundant; Phase 10 implements full boss mechanics.
- Weapon archetype system (laser, shotgun, sniper, rocket/missile, aura/melee, mage branches) — Phase 11 scope.
- 6 build archetype definitions — research task for Phase 11 planning.
- Endless mode — belongs in its own phase after core loop complete.
- Player sprite/movement animations.
- Near-miss / dodge meter (PRD Chunk E).
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| DIFF-01 | Enemy difficulty curve produces fair and escalating challenge | HP calibration table, density benchmarks, crossover analysis from Phase 8 BALANCE-SPEC |
| DIFF-02 | Boss HP floors, one-shot prevention, damage source audit | Phase 8 BALANCE-SPEC Sections 1-5 document all specific code locations to fix |
| UPGR-01 | Upgrade balance philosophy — no runaway stacking, fair progression | Remove DAMAGE_CAP (user decision), enemy scaling compensates, cumulative values pattern |
</phase_requirements>

---

## Summary

Phase 10 is the largest phase in this milestone and absorbs Phase 12 scope. It covers six distinct domains: (1) boss phase mechanics with FromSoftware-inspired design, (2) bomb drop system redesign with a new Demolitions upgrade tree, (3) enemy HP/density calibration, (4) upgrade balance philosophy shift (remove DAMAGE_CAP, balance via enemy scaling), (5) visual systems (per-type bullet sprites, death animations, CC tints), and (6) audio priority mixing with music track switching per boss phase.

**Critical upstream artifact:** `.planning/phases/08-balance-audit/BALANCE-SPEC.md` documents every source file, line number, current value, and proposed fix for all damage cap bypass issues. Phase 10 executors MUST read this spec first. The spec also identifies the AAXBoss 0-HP bug (critical — boss dies on first hit), the Void Shield B06 cumulative-values bug, and a bomb drop rate reconciliation question.

**CONTEXT.md divergence from ROADMAP:** The ROADMAP Phase 10 success criteria reference DAMAGE_CAP=60 enforcement. The CONTEXT.md overrides this: remove DAMAGE_CAP entirely, balance via enemy HP/density scaling instead. The CONTEXT.md is authoritative.

**Primary recommendation:** Split Phase 10 into 7-9 focused plans, organized by domain (boss mechanics, bomb/drops, HP calibration, upgrade UI/balance, visual systems, audio, integration). Each domain is independent enough to run in parallel waves.

---

## Standard Stack

### Core (existing — no new dependencies needed)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Phaser 3 | ^3.x (existing) | Game engine — animation, physics, tweens | Already in use throughout codebase |
| Vite | existing | Build system | Already configured |
| node.js | existing | Test runner (smoke tests) | Smoke tests in `tests/smoke/` |

### Animation Pattern (established in Phase 3.1/7)
- **Individual PNG frame pattern**: load each frame as `this.load.image(key, path)` in PreloadScene.
- **Manual animation**: swap `sprite.setTexture(key)` via `this.time.addEvent()` or `scene.time.now` delta comparison.
- **No Phaser animation API**: `this.anims.create()` does NOT work for multi-key individual PNGs. Use manual timer approach.
- This is already confirmed working for Boss_01/Boss_02 animations (Phase 07-04) and AAXBoss (Phase 07-05).

**Key insight:** Boss_01 and Boss_02 already have their sprite animation frames loaded in PreloadScene and their attack patterns implemented in Boss.js. Boss_03 frames exist in the asset pack but are NOT loaded or wired. AAXBoss uses custom assets (boss-aax.png, expressions.png, enteringhornmode.png, deathanimation.png).

---

## Architecture Patterns

### Pattern 1: Individual PNG Frame Animation (ESTABLISHED)
**What:** Load each animation frame as a separate image key, swap textures via timer.
**When to use:** All craftpix animations in this project.
**Example (from PreloadScene.js lines 154-170):**
```javascript
// Preload
for (let i = 0; i <= 9; i++) {
  const n = String(i).padStart(3, '0');
  this.load.image(`boss01_flight_${i}`, BOSS_BASE + `Boss_01/Boss_Sprites/Flight_${n}.png`);
  this.load.image(`boss01_atk1_${i}`, BOSS_BASE + `Boss_01/Boss_Sprites/Attack_01_${n}.png`);
}

// Animation update (in boss update loop)
this.animTimer += delta;
if (this.animTimer > 80) {  // ~12fps
  this.animFrame = (this.animFrame + 1) % 10;
  this.sprite.setTexture(`${this._prefix}_${this._animSet}_${this.animFrame}`);
  this.animTimer = 0;
}
```

### Pattern 2: Boss HP Phase State Machine (ESTABLISHED in Boss.js)
**What:** Track phase via `_phase` property, check HP thresholds in `takeDamage()`, call `_startPhaseN()` on threshold.
**When to use:** For boss phase transitions. Already used in Boss.js for boss_01 (2 phases) and boss_02 (3 phases).
**Example pattern (from Boss.js):**
```javascript
takeDamage(amount) {
  const newHP = Math.max(this._hpFloor, this.hp - amount);
  this.hp = newHP;

  // Check phase transitions
  if (this._phase === 1 && this.hp <= this._cfg.phase2HP) {
    this._phase = 2;
    this._onPhase2Start();
  }
}

_onPhase2Start() {
  // New attack pattern registration, visual flash, music switch
  this._animSet = 'atk2';
  this.scene.audio?.playBossPhaseTransition();
}
```

### Pattern 3: Segmented Boss HP Bar (NEW for Phase 10)
**What:** HUD boss HP bar divided into N segments, one per phase. Each segment has a distinct color. Segment "breaks" when that phase ends.
**When to use:** All three area bosses per CONTEXT.md.
**Implementation:** Modify `src/systems/HUD.js showBossHP()` to accept phase count parameter; draw N segment fill areas with hairline dividers.

### Pattern 4: Upgrade Card UI — Green/Red Trade-off Display (NEW for Phase 10)
**What:** Each upgrade card shows green (+) benefit and red (-) cost/trade-off explicitly with specific numbers.
**Current state:** UpgradeCardUI.js shows description text only. No trade-off split.
**Implementation:** Add `pros` and `cons` fields to upgrade config; UpgradeCardUI renders two-column layout with colored text.

### Pattern 5: Enemy Bullet Variety per Faction (ESTABLISHED pattern, NEW application)
**What:** Each enemy faction fires its own bullet sprite key instead of a single shared texture.
**Current state:** All enemies use same bullet via `fireEnemyBullet()` in GameScene.js (line 213) with `setTintFill(0xFFAA00)`.
**Available assets:**
- Enemy (faction: 'enemy'): `Ship_Effects_Sprites/Shot_001-005.png` → load as `cp_enem_shot_0` through `cp_enem_shot_4`
- Pirate (faction: 'pirate'): `Ship_Effects_Sprites/Fire_Shot_001-005.png` → load as `cp_pir_shot_0` through `cp_pir_shot_4`
- UFO (faction: 'ufo'): `Ship_Effects_Sprites/Shot_001-005.png` → load as `cp_ufo_shot_0` through `cp_ufo_shot_4`
- Boss_01: `Effects_Sprites/Shot_001-008.png`, Boss_02: `Effects_Sprites/Shot_001-008.png`
**Implementation:** In `fireEnemyBullet()`, read `enemy.getData('faction')`, set bullet texture to `cp_${faction}_shot_0` (static, single frame, or slow animation). Add Phaser postFX glow or Graphics overlay.

### Pattern 6: CC Visual Tint + Particle (NEW for Phase 10)
**What:** Blue tint + ice particle on slowed enemies; wind/trail particles on repelled enemies.
**Current state:** PassiveCCManager applies CC effects but no visual feedback on enemy sprites.
**Implementation:** In PassiveCCManager when applying slow → call `enemy.setTintFill(0x44aaff)` + spawn a looping particle; on slow expire → `enemy.clearTint()` + stop particle.

### Pattern 7: Post-Max Upgrade Pool
**What:** When all upgrades are maxed, offer meta rewards (generic powerup items or score bonuses).
**Reference game behavior (research finding):**
- Vampire Survivors: When items are maxed, removes them from pool. With all 8 items + 6 accessories maxed, golden eggs (permanent small stat bonuses) appear. Highly coveted end-game items.
- Death Must Die: Blessing rarity can still increase past max level via special rarity-upgrade offers.
- Survivor.io: Presents item rerolls and treasure chest rewards when main pool exhausted.
**Recommendation (Claude's discretion):** When pool has ≤2 available upgrades: add 3 "meta reward" cards — permanent score multiplier (+10% final score), instant kill-streak reset bonus (+500 points + full shield), and HP regen (+1 HP). These are one-time rewards, not upgrade levels.

---

## Boss Phase Design (FromSoftware Mobile Analogs)

### FromSoftware Boss Philosophy (HIGH confidence — training data)
Key mechanics that translate to mobile vertical shooters:

1. **Phase-switch visual signal**: Dramatic cutscene/flash moment when boss enters new phase. Player knows something changed.
2. **New attack pattern, not just speed**: Each phase introduces a NEW move type, not just existing attacks faster.
3. **HP bar segmentation**: Segmented health bars communicate phase structure before player experiences it.
4. **Telegraphed attacks**: Charge-up animations / color change / warning sound before high-damage attack.
5. **"Fury Mode" equivalent**: Final phase = boss goes into frenzy with maximum aggression (Dark Souls 3 Gael, Elden Ring Malenia phase 2).
6. **Arena hazard introduction**: Summons, environmental hazards, bullet patterns that change the playfield.
7. **Phase transition invulnerability**: Brief moment boss becomes invulnerable during transformation — creates dramatic pause.

### Boss_01 (Wave 4, 2 HP Phases) — "The Broodmother"
**Visual identity:** Boss_01 from craftpix — skull/jaw/wing mechanical spider-ship. Archetype: predator lying in wait, then going berserk.

**ALREADY IMPLEMENTED (Phase 07-04):**
- Phase 1 (100%-50%): Wing Barrage — sweep + 4 aimed bullets every 1500ms, Jaw Cannon — 5-bullet fan every 3000ms
- Phase 2 (<50%): adds Swoop — dive to y~1100, horizontal spray, return every 6000ms

**Phase 10 additions (make phases feel MORE distinct):**
- Phase 1: add shield regeneration glow (brief flash every 10s — not shield pips, just visual intimidation)
- Phase 2 trigger: dramatic 400ms screen flash (white), 2s pause with boss rage animation (`atk3` set), play boss_phase_transition.mp3
- Phase 2: add Wing Barrage rate increase (1500ms → 900ms), Jaw Cannon gets 8 bullets (was 5)
- Phase 2 visual: boss gets red tint overlay (0xff4444, alpha 0.3) for entire phase
- Death: full Death_000-009 animation sequence, then dramatic death drop + Boss reward screen

### Boss_02 (Wave 8, 3 HP Phases) — "The Admiral"
**Visual identity:** Boss_02 from craftpix — heavy warship/carrier. Archetype: methodical tactician who calls in reinforcements.

**ALREADY IMPLEMENTED (Phase 07-04):**
- All phases: Laser Grid — 3 sequential aimed shots every 2500ms
- Phase 2 (<66%): Missile Salvo — 6 homing bullets every 5000ms
- Phase 3 (<33%): Bombardment Dive — 12-ring burst every 7000ms

**Phase 10 additions:**
- Phase 2 trigger: screen flash (orange), 1.5s pause with atk2 animation, play boss_phase2.mp3
- Phase 3 trigger: screen flash (deep red + camera shake), 2s freeze, boss drops to y_center, play boss_phase3.mp3, spawn 3 minion enemies (grunts from sides) to accompany boss
- Phase 3 boss becomes immune to damage during 2s minion spawn sequence (forces player to choose between boss and minions)
- Death: Death_000-009 sequence + 3 reward drops

### AAXBoss (Wave 12, 4 HP Phases) — "Alex"
**CRITICAL BUG (from Phase 8 BALANCE-SPEC):** `config.bossHP || 0` causes boss to die on first hit. Fix: add `bossHP: 3000` to wave 12 config in `src/config/waves.js`.

**Existing implementation (Phase 07-05):**
- Phase 1: 8-second rhythm attack cycle (Horn Beam pattern)
- Phase 2: Dark Souls transformation at 25% HP (Horn Mode — hp refills to maxHP)
- Horn Mode has enhanced attacks

**Phase 10 additions (4 HP phases total):**
- **Phase 1** (100%-66%): Current Phase 1 behavior (8s rhythm cycle). HP = 3000.
- **Phase 2** (66%-33%): After floor traversal, trigger phase flash (purple) + new attack: "Satellite Rain" — 8 bullets spawning from screen edges converging on player position (not player-aimed, spawn-at-player-location-with-2s-delay). Music: boss_phase2.mp3.
- **Phase 3** (33%-Horn Mode trigger): Horn Mode entry (already implemented). Music: boss_phase3.mp3. Attack set gains "Cross-beam" — horizontal + vertical line sweep that moves across the screen.
- **Phase 4** (Horn Mode Phase 2 after 50% Horn HP): "FURY" — all attack intervals halved, every bullet gets glow tint (red 0xff0000), no safe zones. Music: boss_phase4.mp3 (most intense track).
- **HP bar**: 4 segments displayed at top. AAXBossHUD already exists — extend to show segmented bar.

---

## Bomb Drop System Redesign

### Current State (from BALANCE-SPEC Section 3)
- Bomb effective chance: ~2.33% per kill
- `spawnBossDrops()` guarantees 1 bomb per boss wave
- `MAX_DROPS=12` caps simultaneous screen drops
- Current: ~2.3 bombs per 75s wave from kills + 1 from boss = ~3.3 bombs per boss wave
- BALANCE-SPEC finding: Per-kill rate is already LOW. The saturation feeling comes from boss guaranteed drops.

### Phase 10 Fix Strategy
1. **Reduce per-kill bomb chance:** 2.5% → 1.0% (still produces ~1 bomb per wave from kills alone)
2. **Remove bomb from `spawnBossDrops()`** — boss drops: heart + shield + XP cluster (no bomb)
3. **Ground drops persist until picked up or wave ends** (remove 10s timer from GroundDropManager)
4. **MAX_DROPS**: Keep at 12, or reduce to 8 to keep screen less cluttered with persisting drops

### Demolitions Upgrade Tree (NEW)
**Location:** New card category in `src/config/upgrades.js`, type: `'demolitions'`
**Card pool entry:** Wave 1+, all runs (no gate)

```javascript
// Demolitions tree (DEMO-01, DEMO-02, DEMO-03)
DEMO-01: { name: 'Demolitions L1', description: 'Bomb kills 5-8 enemies in radius', values: { demoLevel: 1 } }
DEMO-02: { name: 'Demolitions L2', description: 'Bomb kills 15-20 enemies, +50% radius', values: { demoLevel: 2 } }
DEMO-03: { name: 'Demolitions L3', description: 'SCREEN CLEAR — bomb destroys all on-screen enemies', values: { demoLevel: 3 } }
```

**Bomb detonation logic change** (GroundDropManager.js):
- Read `scene.upgradeManager?.getDemoLevel?.() || 0`
- Level 0 (no upgrade): kills enemies within 180px (current behavior)
- Level 1: kills 5-8 random enemies within 250px
- Level 2: kills enemies within 450px, up to 20
- Level 3: `scene.enemies.getChildren().forEach(e => killEnemy(e))` — full screen clear

---

## Enemy HP Calibration

### Density Benchmarks (MEDIUM confidence — training data + web research)
Reference game enemy density at wave equivalent to mid-game:
- **Vampire Survivors (mid-game ~10 min):** 40-60 enemies on screen simultaneously. Screen feels chaotic.
- **Survivor.io (stage 5-7):** 20-40 enemies active. More controlled but intense.
- **Death Must Die:** 30-50 active, varied sizes.

**Target for Star Assault (from CONTEXT.md):** "More enemies on screen" — wave 11 target 40-50 simultaneous enemies.

### Current State (from BALANCE-SPEC Section 6)
Wave 11: minAlive=45, spawnInterval=350ms. HP multiplier 2.2x. Player damage can reach 39 at max no-cap.

**Phase 8 finding:** Player damage (39 max) outpaces enemy HP scaling (2.2x = 44 max grunt HP) from wave 5+. Grunts become 1-shot kills at any meaningful build. Formation leaders (176 HP at wave 11) still require deliberate targeting.

### Phase 10 HP Calibration (removing DAMAGE_CAP, rebalancing via enemy HP)
**Philosophy change:** Remove DAMAGE_CAP=60. Remove DMG_MULT_CAP=2.0. Allow player to grow powerful. Enemy HP must scale to make late waves still challenging.

**New HP targets** (Claude's discretion per CONTEXT.md):
| Wave | hpMultiplier | Grunt HP | Zigzagger HP | Diver HP | Formation Leader HP | Bomber HP |
|------|-------------|----------|-------------|---------|-------------------|---------|
| 1 | 1.0 | 20 | - | - | - | - |
| 2 | 1.1 | 22 | - | - | - | - |
| 3 | 1.2 | 24 | 36 | - | - | - |
| 4 | BOSS | - | - | - | - | - |
| 5 | 1.5 | 30 | 45 | 60 | - | - |
| 6 | 2.0 | 40 | 60 | 80 | 160 | - |
| 7 | 2.5 | 50 | 75 | 100 | 200 | 250 |
| 8 | BOSS | - | - | - | - | - |
| 9 | 3.0 | 60 | 90 | 120 | 240 | 300 |
| 10 | 3.5 | 70 | 105 | 140 | 280 | 350 |
| 11 | 4.0 | 80 | 120 | 160 | 320 | 400 |
| 12 | BOSS | - | - | - | - | - |

**Rationale:** Base player damage = 10. At wave 11, grunt HP=80 requires 8 shots at base (CONTEXT.md target: "4 hits" was under old DAMAGE_CAP). With upgraded damage the grunts die in 2-3 hits. Formation leaders require deliberate sustained focus (320 HP / 10 = 32 shots, or 32/30 ~= 1 second at max upgraded fire rate — still a threat). Bombers (400 HP) require the most commitment.

**Note on BALANCE-SPEC vs CONTEXT.md conflict:** The ROADMAP success criteria say "wave 12 enemies require at least 4 hits at base damage." The CONTEXT.md removes DAMAGE_CAP and says balance via enemy scaling. These are reconciled: at base 10 damage, grunt at wave 11 (80 HP) needs 8 hits. This exceeds the 4-hit floor. Formation leaders require 32 hits. The 4-hit target is easily met.

### Wave Composition (Fixed per CONTEXT.md)
Wave composition must be DETERMINISTIC per wave — same for all players. Current implementation uses weighted random via `this.random` (seeded) — this is correct. No changes needed to composition logic.

---

## Upgrade Balance Philosophy Changes

### Removing DAMAGE_CAP
**Files to modify:**
- `src/config/constants.js`: Remove `DAMAGE_CAP: 60` and `DMG_MULT_CAP: 2.0` from PLAYER object.
- `src/systems/PlayerStats.js`: Remove `Math.min(val, DAMAGE_CAP)` enforcement in `_apply()`.
- `src/systems/UpgradeManager.js`: Remove `DMG_MULT_CAP` enforcement on `dmgMultiplier`.
- `src/config/upgrades.js`: No cap changes needed — upgrade values are already calibrated.

**Compensation:** Enemy HP table above provides natural difficulty floor. Players feel powerful without infinite trivializing.

### Void Shield B06 Bug Fix (from BALANCE-SPEC Section 4a)
```javascript
// CURRENT (BUG): values are simple increments, not cumulative
levels: [
  { label: '+2 Shield, recharge 8s', values: { playerShield: 2 } },
  { label: '+3 Shield, recharge 6s', values: { playerShield: 3 } },  // net +1, label says +3
  { label: '+4 Shield, recharge 4s', values: { playerShield: 4 } },  // net +1, label says +4
],

// FIX (cumulative totals):
levels: [
  { label: '+2 Shield, recharge 8s', values: { playerShield: 2 }, rechargeTime: 8000 },
  { label: '+3 Shield, recharge 6s', values: { playerShield: 5 }, rechargeTime: 6000 },
  { label: '+4 Shield, recharge 4s', values: { playerShield: 9 }, rechargeTime: 4000 },
],
```

### Upgrade Card UI: Green/Red Trade-off Display
**Current:** `description` field is a single string (e.g., "Increases fire rate by 20%").
**New format:** Add `pros: ['+20% fire rate']` and `cons: ['-5% damage per bullet']` fields to upgrade level config.
**Rendering:** UpgradeCardUI renders two columns below description; pros in green (0x00ff00), cons in red (0xff3333).
**Scope note:** Only new Demolitions cards require pros/cons initially. Existing 40 cards can be updated in Phase 11 (Weapon Redesign scope) — Phase 10 adds the rendering capability but doesn't backfill all cards.

### Level Pip Display
**Current:** UpgradeCardUI shows level as dot-indicator. Verify max level dots are visible.
**If not already showing max-level pips:** Add maxLevel dots (unfilled) alongside current level dots.

### Maxed Upgrades Removed from Pool
**Current state:** `UpgradeManager.drawCards()` already filters by level < maxLevel (see `alreadyOwned < upgrade.levels.length`).
**VERIFY:** Confirm existing filter works correctly. This may already be implemented.

---

## Visual Systems

### Asset Inventory (HIGH confidence — direct filesystem investigation)

**Enemy faction bullet sprites available:**
- Enemy faction: `Enemy-spaceship-game-sprites/PNG/Ship_Effects_Sprites/Shot_001-005.png` (5 frames)
- Pirate faction: `Pirate-spaceship-game-sprites/PNG/Ship_Effects_Sprites/Fire_Shot_001-005.png` (5 frames)
- UFO faction: `Ufo-spaceship-game-sprites/PNG/Ship_Effects_Sprites/Shot_001-005.png` (5 frames)
- Boss bullets (already loaded): Boss_01/Effects_Sprites/Shot_001-008.png, Boss_01/Effects_Sprites/Laser_000-009.png

**Enemy death animations available:**
- Enemy faction: `Enemy-spaceship-game-sprites/PNG/Ships_Sprites/Explosion/Ship_0{1-6}_Explosion_000-008.png` (9 frames per ship type)
- Pirate faction: `Pirate-spaceship-game-sprites/PNG/Ship_Sprites/Explosion/Ship_0{1-6}_Explosion_000-007.png` (8 frames)
- UFO faction: `Ufo-spaceship-game-sprites/PNG/Ships_Sprites/Explosion/Ship_0{1-?}_Explosion_000-008.png`

**Enemy movement animations available:**
- Exhaust animations: Already loaded (Phase 3.1). Pattern: `cp_{faction}_exh_${i}`.
- These ARE the movement animations (continuous exhaust cycling).

**Existing Phase 3.1 explosions:** Already loading Explosion frames (`cp_ufo_expl_0-6`, `cp_pir_expl_0-6`, `cp_enem_expl_0-6`). These are the 7-frame explosion sequences used for death particles in GameSceneCollisions.

**Faction-to-enemy-type mapping (from waves.js):**
- grunt → faction: 'ufo'
- zigzagger → faction: 'pirate'
- diver → faction: 'pirate'
- formation_leader → faction: 'enemy'
- bomber → faction: 'enemy'

**Bullet loading plan:**
Load in PreloadScene, follow existing pattern:
```javascript
// Enemy faction shot sprites (for formation_leader, bomber bullets)
for (let i = 1; i <= 5; i++) {
  const n = String(i).padStart(3, '0');
  this.load.image(`cp_enem_shot_${i}`, ENM + `Ship_Effects_Sprites/Shot_${n}.png`);
  this.load.image(`cp_pir_shot_${i}`, PIR + `Ship_Effects_Sprites/Fire_Shot_${n}.png`);
  this.load.image(`cp_ufo_shot_${i}`, UFO + `Ship_Effects_Sprites/Shot_${n}.png`);
}
```

**Bullet assignment in fireEnemyBullet() / fireDiveSpread() / fireAimedBullet():**
```javascript
// Read faction from enemy.getData('faction'), use shot_1 as static frame
const faction = enemy.getData('faction') || 'ufo';
const shotKey = `cp_${faction}_shot_1`;
if (this.textures.exists(shotKey)) {
  b.setTexture(shotKey).clearTint();
} else {
  b.setTintFill(0xFFAA00); // fallback
}
```

### Floating Damage Number Enhancement (per CONTEXT.md)
**Current:** FloatingTextManager in Phase 4. Already shows damage numbers on kill/crit events.
**Enhancement needed:** Numbers get "bigger and redder with sustained rapid-fire hits."
**Implementation:** Track hit timestamp + count per enemy (`enemy.setData('rapidFireHits', n)`). In collision handler, increment on hit, decay on frame. Scale + red tint the FloatingText based on rapidFireHits count.

### CC Visual Feedback
**Current PassiveCCManager:** Applies slowFactor to enemies via WaveManager. No visual feedback on enemy sprites.
**Implementation plan:**
- In `PassiveCCBase._applyCC(enemy)`: `enemy.setTintFill(0x4499ff)` (blue-tint for slow), spawn small particle emitter at enemy position.
- In `PassiveCCBase._removeCC(enemy)`: `enemy.clearTint()`, stop particle emitter.
- Repel/push: wind-trail particle via `scene.add.particles()` at enemy position, lifespan 200ms.
- **Caution:** `setTintFill()` overwrites existing faction tint on enemy sprite. Check for conflicts with damaged sprite swap tint logic.

### Boss HP Bar — Segmented Display
**Current:** `HUD.showBossHP(current, max)` draws a single fill bar.
**New:** `HUD.showBossHP(current, max, phases)` where `phases=2/3/4`. Draw hairline dividers at `1/N`, `2/N` positions.
**Visual:** Each segment slightly different shade. Active phase is full opacity, completed (emptied) phases are dimmed.

---

## Audio Systems

### Boss Phase Music Switching
**Current:** AudioManager has boss track. Single track during boss fight.
**New requirement:** Each boss phase has own music track. Switch at HP threshold crossing.
**Audio file requirements:**
- `boss_phase1.mp3`, `boss_phase2.mp3`, `boss_phase3.mp3`, `boss_phase4.mp3` (4 tracks for AAXBoss)
- For Boss_01/Boss_02: 2-3 tracks each
- Crossfade on phase switch: existing AudioManager crossfade capability can be reused.
**Implementation:** In boss `_onPhaseNStart()`, call `scene.audio.crossfadeToTrack('boss_phaseN')`.

### Audio Priority Mixing
**Current:** No priority system. All sounds compete.
**New requirement:** Boss events, player hit, level-up = full volume. Enemy death volume-duck during mass kills.
**Implementation:**
- Add `priority` property to audio play calls: `{priority: 'high' | 'normal' | 'low'}`
- Track concurrent sound count. When >8 simultaneous sounds: duck `low` priority sounds to 0.3 volume.
- `low` priority: enemy death sounds (grunt).
- `normal`: weapon fire, bullets, enemy behavior sounds.
- `high`: boss attacks, player damage, level-up, phase transitions.
**Note:** Web Audio API volume ramp takes ~100ms. Use Phaser `Sound.setVolume(v)` with tween.

### Weapon Audio Scaling with Upgrades
**Current:** AudioManager plays same weapon sounds regardless of upgrade level.
**Implementation:** In AudioManager, when playing weapon fire sound, check `scene.upgradeManager?.getFireRateMultiplier()`. At multiplier >= 2.0: play `weapon_fast` variant if it exists, else play standard sound at higher pitch (`sound.setDetune(300)`).

### Pickup Sound Variety
**Current:** Single pickup sound for all drops.
**Status:** Phase 5 implemented contextual pickup sounds. VERIFY this is already working (SND-02 was marked complete in REQUIREMENTS.md).

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Audio priority system | Custom audio bus architecture | Simple priority flag + volume tween | Web Audio API bus is complex; simple volume duck achieves same UX |
| Sprite sheet packing | Custom atlas generator | Individual PNG pattern (already established) | Project already uses this pattern; adding TexturePacker = new tooling dependency |
| Boss phase state machine | Complex FSM library | Simple `_phase` integer + if-chain (existing pattern) | Already works for Boss.js; consistent with codebase |
| Damage numbers scaling | Physics-based text simulation | Simple font size ramp on rapidFireHits counter | Minimal complexity, same visual effect |

---

## Common Pitfalls

### Pitfall 1: DAMAGE_CAP removal breaks balance assumptions
**What goes wrong:** Removing the cap while leaving enemy HP at old values makes ALL enemies trivially die to upgraded players from wave 1.
**How to avoid:** Update enemy HP table SIMULTANEOUSLY with removing the cap. Both changes must be in the same plan or the game becomes unplayable mid-execution.
**Warning signs:** Grunts dying in 1 hit at wave 7+ with any upgrade.

### Pitfall 2: setTintFill() conflicts between CC and damage tint
**What goes wrong:** CC passive applies blue tint via `setTintFill()`. When enemy reaches 50% HP, the damaged sprite swap overwrites faction-correct appearance. When CC expires, `clearTint()` may remove a legitimate color state.
**How to avoid:** Use a tint stack: `enemy.setData('tintStack', [])`. Push CC tint, pop on expire. Apply highest-priority tint each frame.
**Warning signs:** Enemy sprites flickering between colors during CC application.

### Pitfall 3: Boss phase transition during HP floor mechanic
**What goes wrong:** Boss.js HP floor (`_atHpFloor`) means HP stays stuck at `hpFloor` value during overflow absorb. If phase trigger is checked against `this.hp < phaseHP` AND boss is stuck at floor, phase transition fires at wrong time.
**How to avoid:** Check phase transitions only when `!this._atHpFloor` or use a separate `_phaseTriggered[N]` boolean flag.
**Warning signs:** Boss entering phase 2 while still absorbing floor overflow.

### Pitfall 4: Individual PNG animation "loading gap"
**What goes wrong:** If boss frame key doesn't exist in Phaser texture cache, `setTexture(key)` silently resets to __MISSING texture. Animation appears to freeze.
**How to avoid:** Verify frame counts match loaded frames. Boss_01/02 load 0-9 (10 frames), so max animFrame must be 9.
**Warning signs:** Boss sprite shows a white square or last frame frozen.

### Pitfall 5: AAXBoss 0-HP bug must be fixed FIRST
**What goes wrong:** If any plan executes boss phase logic for AAXBoss before fixing the 0-HP bug, the boss still instantly dies on first hit.
**How to avoid:** Fix `waves.js` `bossHP: 3000` as Wave 0 or first task of AAXBoss plan.
**Warning signs:** AAXBoss dies immediately on wave 12 without any attack cycle.

### Pitfall 6: Persisting ground drops + MAX_DROPS cap interaction
**What goes wrong:** Removing the 10s lifetime timer means drops accumulate. At high density waves with many kills, `MAX_DROPS=12` cap is hit fast, preventing new drops from spawning.
**How to avoid:** Consider reducing `MAX_DROPS` to 8 when persistence is enabled, OR make persistence wave-bounded (drops expire when wave ends, not after 10s).
**Warning signs:** No drops spawning on late waves despite kills.

---

## Open Questions

1. **AAXBoss HP value**: Use `bossHP: 3000` (BALANCE-SPEC recommendation) or scale by `BOSSES.HP_MULTIPLIER=100`? Research: the constant is currently unused. 3000 base HP is reasonable for 4-phase design. At max build (~80 damage no DAMAGE_CAP), 3000 HP = ~37 shots. RECOMMENDATION: 3000 Phase 1 HP, Horn Mode refills to 3000 (existing behavior). 4th phase (Horn Phase 2) doesn't need HP refill — just attack escalation. Developer confirmation not required — use 3000.

2. **Post-max upgrade pool**: When all ~40 upgrades are maxed (rare in a 12-wave run), offer 3 meta rewards (score multiplier, instant shield refill + score bonus, HP +1). This is Claude's discretion — implementing without user confirmation needed.

3. **Bomb drama audio duck**: "Brief audio duck on all other sounds" — use 400ms tween from 1.0 to 0.3 volume, hold 600ms, ramp back to 1.0. Total: 1000ms duck window. This is Claude's discretion.

4. **WarpStrike L3 vs AAXBoss** (from BALANCE-SPEC Section 7 Q4): WarpStrike hits AAXBoss via `damageEnemiesInRadius()`. At 3000 HP boss, WarpStrike L3 (200 flat) every 5s = 200 DPS — significant but not one-shot. RECOMMENDATION: Reduce WarpStrike values to `{60, 100, 140}` max — no DAMAGE_CAP anymore, but still reasonable. This is Claude's discretion.

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Node.js smoke tests (no framework) |
| Config file | No config — run directly with `node tests/smoke/test.js` |
| Quick run command | `node tests/smoke/wave-config.test.js` |
| Full suite command | `node tests/smoke/game-loads.test.js && node tests/smoke/scoring.test.js && node tests/smoke/wave-config.test.js && node tests/smoke/passive-cc.test.js` |
| Estimated runtime | ~2-5 seconds for all smoke tests |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| DIFF-01 | Enemy HP calibration produces correct values per wave | unit | `node tests/smoke/wave-config.test.js` | ✅ yes (extend) |
| DIFF-02 | AAXBoss spawns with 3000 HP (not 0) | unit | `node tests/smoke/wave-config.test.js` | ✅ yes (extend) |
| UPGR-01 | Upgrade pool excludes maxed cards; Demolitions card draws correctly | unit | `node tests/smoke/passive-cc.test.js` | ✅ yes (extend) |

### Nyquist Sampling Rate
- **Minimum sample interval:** After every committed task → run: `node tests/smoke/wave-config.test.js`
- **Full suite trigger:** Before merging final task of any plan wave
- **Phase-complete gate:** Full suite green before `/gsd:verify-work` runs
- **Estimated feedback latency per task:** ~3 seconds

### Wave 0 Gaps
- [ ] `tests/smoke/wave-config.test.js` — extend to validate: aaxBoss HP=3000, grunt HP wave-11=80, Demolitions card exists in UPGRADES array
- [ ] `tests/smoke/boss-phases.test.js` — NEW: validate boss phase threshold triggers (Boss_01 phase2 at 400 HP, Boss_02 phase3 at 500 HP, AAXBoss phase2 at 2000 HP)

---

## Sources

### Primary (HIGH confidence)
- Direct codebase investigation: `src/config/waves.js`, `src/entities/Boss.js`, `src/scenes/PreloadScene.js`, `src/systems/WaveManager.js`, `src/config/upgrades.js`, `src/systems/PlayerStats.js`
- Phase 8 BALANCE-SPEC: `.planning/phases/08-balance-audit/BALANCE-SPEC.md` — exhaustive damage audit
- Phase 9 CONTEXT/SUMMARY: confirmed PassiveCCManager is fully implemented and wired
- Asset inventory: direct `find` commands on `assets/craftpix-981156-space-shooter-game-kit/`

### Secondary (MEDIUM confidence)
- FromSoftware boss design patterns: training knowledge (pre-2025, stable design canon)
- Reference game density benchmarks: training knowledge + web search cross-reference
- Phaser 3 animation system: official docs + established project pattern from Phase 3.1/7

### Tertiary (LOW confidence)
- Post-max upgrade pool behavior in Vampire Survivors/Death Must Die: web search confirmed general pattern (golden eggs in VS, rarity upgrades in DMD) but project implementation is Claude's discretion

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — no new dependencies, all existing Phaser 3 patterns
- Architecture: HIGH — all patterns established in prior phases; direct code confirmation
- Boss design: MEDIUM — FromSoftware analogs are training knowledge; exact implementation is Claude's discretion
- HP calibration: MEDIUM — density benchmarks from training data; exact values are estimates
- Asset inventory: HIGH — direct filesystem investigation confirms all sprites exist

**Research date:** 2026-03-02
**Valid until:** 2026-04-01 (stable — game engine and asset pack don't change)
