# Phase 7: Wave Pacing & Scoring Rebalance — Research

**Researched:** 2026-03-01
**Domain:** Game design / Phaser 3 game mechanics — wave state machine, enemy spawning, boss design, background system, scoring
**Confidence:** HIGH (codebase directly verified; no external library APIs involved)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Wave Structure**
- 12 waves total: waves 1-3 (Area 1), wave 4 (Area Boss 1), waves 5-7 (Area 2), wave 8 (Area Boss 2), waves 9-11 (Area 3), wave 12 (Final Boss Alex)
- Duration: all normal waves are ~75 seconds (consistent, not escalating)
- End condition: timer-based — wave ends at 75s regardless of kill count; no penalty for not meeting any quota
- Internal escalation: spawn rate increases within a wave (slow start → swarm by end — crescendo effect)
- Boss waves (4, 8, 12): solo duel — screen clears before boss arrives, no regular enemies spawn alongside
- Between waves: brief "Wave X Clear!" text + 2-3 second pause (collect drops, breathe), then new wave announces
- Wave announcement: simple "Wave X" text fades in/out — no full-screen overlay
- Wave timer HUD: visible countdown/progress bar in HUD during normal waves
- WaveManager overhaul: rewrite as explicit state machine — states: `ANNOUNCE → ACTIVE → ESCALATE → CLEAR → BOSS → VICTORY`

**Difficulty Curve**
- Shape: linear ramp across all 12 waves — no stepped plateaus, no exponential spike
- Primary drivers: both enemy count AND composition scale together wave-to-wave
- Wave 1: no special onboarding treatment — same as any early wave in the balanced linear curve
- Target feel at wave 12 approach: challenging but fair — skilled players with good upgrades should reach the final boss intact
- Bullet speed: stays constant throughout all waves (no late-game bullet speed increase); difficulty comes from enemy count
- All 3 bosses fully designed: unique attack patterns, not just HP multipliers

**Background Zone System (full replacement)**
- Replace the current procedural tint-based ScrollingBackground entirely
- Three craftpix packs used together (all in assets/craftpix-981156-space-shooter-game-kit/):
  - `Space-shooter-game-level-map-pack/PNG/Maps/Map_0X/Layers/BG_1080x3000.png` — slow-scrolling base layer
  - `Space-vertical-game-backgrounds/PNG/Space_BG_0X/Layers/` — Planets + Stars + Meteors as mid/fast overlay layers
  - `Space-shooter-2d-game-backgrounds/PNG/Space_BG_0X/Layers/` — additional overlay variety
- Area → Map assignment:
  - Area 1 (waves 1-3): Map_01 base + BG pack 1 overlays
  - Area Boss wave 4: Map_04 base + darker overlay tint
  - Area 2 (waves 5-7): Map_02 base + BG pack 2 overlays
  - Area Boss wave 8: Map_04 base + different tint/color treatment
  - Area 3 (waves 9-11): Map_03 base + BG pack 3 overlays
  - Final Boss wave 12: Map_04 base + dramatic red/dark tint treatment
- Boss wave background variation: waves 4, 8, and 12 share Map_04 base but MUST be visually distinct via tint/overlay treatment
- Zone transition: crossfade (~1 second) during wave-clear pause
- Bullet readability fix: change enemy bullets from red to orange-yellow or acid green; remove red-dominant background configs
- Craftpix You_Win panel: adopt from `Space-shooter-game-gui/PNG/You_Win/` on results/victory screen if low effort

**Enemy Composition by Wave**
- Introduction schedule: waves 1-2 grunts only; wave 3 + zigzaggers; wave 4 area boss; wave 5 + divers; wave 6 + leaders; wave 7 + bombers; waves 7-12 all 5 types in mix
- Late wave composition (8-11): dominated by Formation Leaders + Bombers; grunts still appear but are filler
- Elite variants: keep existing 8% seeded random rate — no change to elite timing
- Scripted wave-entry formations: from wave 5+ — enemies enter in choreographed patterns (arrow V-shapes, flanking pairs, L-shapes)
- Target enemy density: 20-30 enemies simultaneously on screen in mid/late waves (Survivor.io style); current ~8 max is insufficient
- Contact-damage rushers: tune existing grunts to have a variant with `fireRate=0` — they rush straight at the player; no new enemy class needed

**Base Weapon — Density Fix**
- 3-shot spread from wave 1: main gun always fires 3 bullets in a slight fan spread as the default
- Spread angle: enough to cover a reasonable horizontal arc but not so wide that aimed shots are impossible
- Consistent across all runs: no ship selection; every run starts with this same spread

**Upgrade System Overhaul**
- Full redesign of all 40 upgrade cards — not just XP threshold tweak
- Power ceiling: upgrades should NEVER trivialize the game
- Damage caps: hard caps on playerDamage multiplier; boss HP floors that prevent sub-10-second kills
- XP/leveling frequency: benchmark Survivor.io's cadence — "frequent but not spammy" at 20-30 enemy density

**Boss Design**

Area Boss 1 — Wave 4:
- Sprite: craftpix Boss_01 (placeholder until user provides custom art)
- Difficulty: manageable — first boss encounter; 2-3 distinct attack patterns

Area Boss 2 — Wave 8:
- Sprite: craftpix Boss_02 (placeholder until user provides custom art)
- Difficulty: harder than wave 4 boss; 2-3 attack patterns, more complex

Final Boss — Wave 12: Alex
- Sprite: `assets/boss-aax.png` (1696x2496 — existing custom character asset)
- Phase structure (Dark Souls inspired):
  - Phase 1 (100% → 25% HP): intentional, readable attack sequences
  - Phase 2 trigger: at 25% HP, boss HP bar refills to full and Alex "transforms"
  - Phase 2 (full HP → 0): all attacks enhanced + at least one new pattern; visually distinct
- Visual transformation: must feel like a Dark Souls Phase 2 moment; screen impact, color shift, particle burst

**Scoring System**
- Tracks: kills, time survived, boss damage dealt, wave clears reached
- Live display: small score counter in HUD corner (always visible during play)
- Streak multiplier: kill streak boosts score per kill — e.g., 5-streak = 1.5x, 10-streak = 2x; streak reset on damage resets multiplier
- Results screen: score breakdown + letter grade (S/A/B/C) — grade shown prominently, uses craftpix You_Win/You_Lose panels
- Death behavior: permadeath — dying ends the run immediately; score is final
- Score ceiling: open-ended
- FiGGYZ World context: results screen ends with "See you tomorrow" (no replay button today)
- Backend integration: Phase 7 builds score calculation + display only; FiGGYZ World API submission is Phase 8

### Claude's Discretion

- Boss attack pattern specifics for Area Boss 1 and 2 (researcher designs specific attacks)
- Damage cap exact thresholds (researcher recommends)
- XP leveling frequency benchmarks (researcher identifies Survivor.io cadence)
- Alex Phase 2 visual transformation details (must feel Dark Souls-esque)
- Formation scripts for wave-entry choreography from wave 5+
- Exact spread angle for 3-shot default weapon
- Exact letter grade thresholds (S/A/B/C)
- Exact streak multiplier curve

### Deferred Ideas (OUT OF SCOPE)

- Ship selection screen (3 ships with different starter weapons) — Phase 8+
- FiGGYZ World backend API integration — Phase 8
- Custom art for area bosses (waves 4 and 8) — user provides later
- Practice mode (unlimited replays) — future
- Online persistent high score visible across sessions — Phase 8
</user_constraints>

---

## Summary

Phase 7 is the largest phase in the project by scope. It is fundamentally a complete game redesign rather than an incremental polish pass. The current codebase has a functioning `WaveManager` that drives waves via a `minAlive + spawnInterval` continuous-spawn model with a time-based wave advance. The existing 15-wave config (waves.js) is entirely replaced by a new 12-wave arc. The current `ScrollingBackground` uses a 2-image procedural tint approach that is replaced wholesale by a 3-layer craftpix parallax system. The existing `ScoreManager` is already well-architected and needs surgical additions (kill-streak multiplier wired into scoring, letter-grade calculation, "See you tomorrow" results screen behavior) rather than a full rewrite.

The biggest implementation risks are: (1) the WaveManager state machine rewrite — it must handle the `BOSS` state's screen-clear requirement and the within-wave crescendo escalation simultaneously; (2) the craftpix background layer loading — there are four map sets (Map_01–04) plus two overlay packs (Space-vertical and Space-shooter-2d) each with BG/Planets/Stars/Meteors PNGs at 1080px width, all needing correct asset paths in PreloadScene; (3) the boss sprite integration for Area Boss 1 and 2 — the craftpix `Boss-spaceship-game-sprites` pack has individual frame PNGs (not spritesheets), requiring either Phaser animation construction from separate images or dynamic spritesheet assembly; and (4) the AAXBoss "Horn Mode" phase transition is already implemented as Phase 2 — the decision to refill HP at 25% and call it Phase 2 requires reworking `AAXBoss._checkPhase()` significantly.

The 3-shot default weapon change is a small but high-impact change in `firePlayerBullet()` in `GameScenePlayer.js`. The current "spread_shot" powerup already demonstrates the 3-bullet fan pattern — the default weapon simply needs to use that layout unconditionally from wave 1 (removing the single-shot fallback). The `playerSpread` stat starting at 1 would be reinterpreted to mean "3 bullets" at its minimum value, or alternatively the base `firePlayerBullet()` always emits 3 bullets ignoring the spread powerup.

**Primary recommendation:** Implement in this wave order: (P01) WaveManager state machine + wave config rewrite → (P02) 3-shot default weapon + XP/upgrade rebalance → (P03) craftpix background replacement → (P04) Area Boss 1 + Area Boss 2 implementation → (P05) Alex final boss Phase 2 redesign → (P06) scoring system + results screen overhaul.

---

## Standard Stack

### Core (no new dependencies needed)
| Component | Version | Purpose | Notes |
|-----------|---------|---------|-------|
| Phaser 4 rc6 | ^4.0.0-rc.6 | Game engine | Already installed; all APIs verified in codebase |
| Vite | ^7.3.1 | Build/dev server | No changes needed |
| ES Modules | native | Module system | `type: "module"` in package.json |

### No New npm Packages Required
All Phase 7 work is pure game logic changes within the existing Phaser 4 codebase. No new libraries are needed.

---

## Architecture Patterns

### Current WaveManager Architecture (to be replaced)

The existing `WaveManager` is a single `update()` loop with an implicit state:
- `waveElapsed` timer advances; when it hits `config.duration`, wave auto-advances
- `minAlive` enforces a floor; `spawnInterval` paces spawn bursts
- No explicit state machine — boss detection is via `config.boss` property check

**This approach cannot support** the required `ANNOUNCE → ACTIVE → ESCALATE → CLEAR → BOSS → VICTORY` states, the 2-3 second clear pause with drop collection, or within-wave crescendo escalation.

### New WaveManager State Machine Pattern

```javascript
// Source: codebase analysis — required state transitions
const WaveState = {
  IDLE: 'IDLE',
  ANNOUNCE: 'ANNOUNCE',     // "Wave X" text showing, 2s
  ACTIVE: 'ACTIVE',         // 0-50s of 75s wave; slower spawn rate
  ESCALATE: 'ESCALATE',     // 50-75s: crescendo, spawn rate doubles
  CLEAR: 'CLEAR',           // 2-3s pause after timer expires — drops collectible
  BOSS_ENTRY: 'BOSS_ENTRY', // Screen clear, boss spawns
  BOSS_ACTIVE: 'BOSS_ACTIVE', // Boss fight underway
  VICTORY: 'VICTORY',       // Wave 12 boss defeated
};
```

**State transition rules:**
- `IDLE → ANNOUNCE`: `startNextWave()` called
- `ANNOUNCE → ACTIVE`: 2-second announce timer expires
- `ACTIVE → ESCALATE`: 50 seconds elapsed in wave
- `ESCALATE → CLEAR`: 75 seconds elapsed total
- `CLEAR → ANNOUNCE` (next wave): 2.5-second clear pause expires (boss wave: `CLEAR → BOSS_ENTRY`)
- `BOSS_ENTRY → BOSS_ACTIVE`: screen is cleared, boss spawned
- `BOSS_ACTIVE → CLEAR`: boss defeated (then `CLEAR → ANNOUNCE` next wave, or `CLEAR → VICTORY`)

### Within-Wave Crescendo Escalation

The `ACTIVE → ESCALATE` transition doubles the spawn rate in the final 25 seconds:

```javascript
// In update():
const waveConfig = this.getWaveConfig();
const CRESCENDO_START = 50000; // 50s into a 75s wave

if (this.state === 'ACTIVE' && this.waveElapsed >= CRESCENDO_START) {
  this.state = 'ESCALATE';
  this._currentSpawnInterval = waveConfig.spawnInterval * 0.5; // 2x spawn rate
}
```

The current config has `spawnInterval` as the normal rate. ESCALATE halves it.

### Wave Config Data Shape (new 12-wave format)

```javascript
// New WAVE_CONFIGS array — 12 entries
// Boss waves use duration: 0 and have no spawnInterval (no regular enemies)
{
  waveNum: 4,
  boss: 'boss_01',       // craftpix Boss_01 for wave 4
  bossHP: 800,
  bossPhase: 1,          // distinguishes from wave 8 (phase 2) and 12 (Alex)
  duration: 0,
  enemies: [],           // empty — solo duel
}

// Normal wave
{
  waveNum: 1,
  duration: 75000,       // always 75s
  spawnInterval: 4000,   // ACTIVE phase interval (slow start)
  minAlive: 3,           // floor during ACTIVE phase
  enemies: [{ type: 'grunt', weight: 1 }],
  hpMultiplier: 1.0,
}
```

### Background System Replacement

**Current system (to be deleted):** `ScrollingBackground.js` uses 2 images (`bg_base`, `bg_stars`) with procedural tint applied via `setTint()`. The tint approach has no real parallax — both layers scroll at similar rates.

**New system — 3-layer craftpix parallax:**

```
Layer 0 (depth 0): Map_0X base — 1080x3000 PNG, scrolls at 0.3px/frame (very slow)
Layer 1 (depth 1): Space_BG overlay BG.png — scrolls at 0.6px/frame (medium)
Layer 2 (depth 2): Planets.png overlay — scrolls at 1.0px/frame (faster)
Layer 3 (depth 3): Stars.png overlay — scrolls at 1.5px/frame (fastest)
```

Each area uses a different Map base. The transition is a 1-second crossfade (alpha tween) during the CLEAR pause.

**Asset paths verified on disk:**
```
assets/craftpix-981156-space-shooter-game-kit/
  Space-shooter-game-level-map-pack/PNG/Maps/Map_01/Layers/BG_1080x3000.png  ✅
  Space-shooter-game-level-map-pack/PNG/Maps/Map_02/Layers/BG_1080x3000.png  ✅
  Space-shooter-game-level-map-pack/PNG/Maps/Map_03/Layers/BG_1080x3000.png  ✅
  Space-shooter-game-level-map-pack/PNG/Maps/Map_04/Layers/BG_1080x3000.png  ✅
  Space-vertical-game-backgrounds/PNG/Space_BG_01/Layers/BG.png              ✅
  Space-vertical-game-backgrounds/PNG/Space_BG_01/Layers/Planets.png         ✅
  Space-vertical-game-backgrounds/PNG/Space_BG_01/Layers/Stars.png           ✅
  Space-vertical-game-backgrounds/PNG/Space_BG_01/Layers/Meteors.png         ✅
  (same pattern for Space_BG_02, Space_BG_03, Space_BG_04)                   ✅
  Space-shooter-2d-game-backgrounds/PNG/Space_BG_01/Layers/BG.png            ✅
  (same pattern for Space_BG_02, Space_BG_03, Space_BG_04)                   ✅
```

**Boss wave tint strategy (waves 4, 8, 12 all use Map_04 base):**
- Wave 4: Map_04 + neutral overlay (Space_BG_01) — cold blue-grey
- Wave 8: Map_04 + Space_BG_02 overlay + `setTint(0x8888FF)` on base — blue-shifted cold
- Wave 12: Map_04 + Space_BG_04 overlay + `setTint(0xFF3300)` on base — dark red/purple Alex arena

**Decor layers (Decor_A, Decor_B) are optional enhancement** — can be added as a 4th/5th layer for depth but must be tested for visual noise.

### Boss Sprite Integration

**Craftpix boss sprites are individual frame PNGs** (not a spritesheet):
```
Boss-spaceship-game-sprites/PNG/Boss_01/Boss_Sprites/
  Flight_000.png ... Flight_009.png  (10 frames idle)
  Attack_01_000.png ... Attack_01_009.png  (10 frames, 4 attack variants)
  Death_000.png ... Death_009.png
```

**Pattern: Load as individual images, create Phaser Animation from keys**

```javascript
// PreloadScene — load Boss_01 frames
for (let i = 0; i <= 9; i++) {
  const n = String(i).padStart(3, '0');
  const base = 'assets/craftpix-981156-space-shooter-game-kit/Boss-spaceship-game-sprites/PNG/';
  this.load.image(`boss01_flight_${i}`, base + `Boss_01/Boss_Sprites/Flight_${n}.png`);
  this.load.image(`boss01_atk1_${i}`, base + `Boss_01/Boss_Sprites/Attack_01_${n}.png`);
  // etc for Attack_02, Attack_03, Death
}
```

**Animation from image sequence** (Phaser 4 pattern — confirmed via codebase existing animation patterns):

```javascript
// In GameScene or BossManager — create Phaser animations from image keys
this.anims.create({
  key: 'boss01_idle',
  frames: Array.from({ length: 10 }, (_, i) => ({ key: `boss01_flight_${i}` })),
  frameRate: 10,
  repeat: -1,
});
```

Note: Phaser 4's `this.anims.create()` with `{ key: textureKey }` frame objects works for individual-image animations — this is the established pattern already used for explosions in `Explosions.js`.

### Scoring System Updates

**Current ScoreManager** (HIGH confidence — directly read):
- Already tracks: kills (basic/elite/boss/mine), accuracy, survival time, perfect waves, powerups
- Missing for Phase 7: kill-streak score multiplier wired into per-kill points, wave-clear score bonus, letter grade calculation, "See you tomorrow" mode

**ScoreManager additions needed:**
```javascript
// Wire kill streak into addKill()
addKill(type, streakMultiplier = 1.0) {
  // streakMultiplier passed from kill event site
  const earned = points * this.scoreMultiplier * streakMultiplier;
  this.score += earned;
  return earned;
}

// Letter grade thresholds (researcher recommendation)
getLetterGrade() {
  const s = this.getFinalScore();
  if (s >= 50000) return 'S';
  if (s >= 30000) return 'A';
  if (s >= 15000) return 'B';
  return 'C';
}
```

**Streak multiplier curve (researcher recommendation based on Survivor.io analysis):**
- 0-4 kills: 1.0x
- 5-9 kills: 1.5x (bonus per kill = base × 1.5)
- 10-19 kills: 2.0x
- 20+ kills: 2.5x

This rewards sustained aggression without farming streaks — damage resets it.

### 3-Shot Default Weapon

**Current implementation** (`GameScenePlayer.js:firePlayerBullet`):
```javascript
// Current: single shot unless "spread_shot" powerup active
const spread = scene.powerups.has("spread_shot");
const offsets = spread ? [-30, 0, 30] : [0];
```

**New implementation — always 3 shots, spread angle independent of powerup:**
```javascript
// New: always 3-shot fan, spread angle constant
const BASE_OFFSETS = [-28, 0, 28]; // px horizontal offset
const BASE_VX_SPREAD = [-80, 0, 80]; // px/s lateral velocity spread

for (let i = 0; i < 3; i++) {
  const b = scene.playerBullets.get(
    scene.player.x + BASE_OFFSETS[i],
    scene.player.y - 50
  );
  if (!b) continue;
  b.setActive(true).setVisible(true).setScale(BULLET_SCALE);
  b.body.enable = true;
  b.setVelocity(BASE_VX_SPREAD[i], PLAYER.BULLET_SPEED);
  // ... set damage data
}
```

The "Dual Burner" upgrade (Gn01) grants `playerSpread: +1/+2/+3` — this adds 1/2/3 additional bullets. With the new 3-shot default, Gn01 now adds shots 4/5/6 rather than shots 2/3/4. The Spread Cannon (B01) weapon becomes a wider-fan variant on top of the 3-shot base. The "spread_shot" powerup system (`PowerUpManager.js`) should be deprecated or repurposed — it predates the upgrade system.

**Important:** `scoreManager.shotsFired++` currently fires once per `firePlayerBullet()` call, but with 3 bullets being shot per call, tracking should either remain per-salvo (1 count = 1 trigger) or switch to per-bullet counting. Per-salvo is simpler and avoids making accuracy tracking harder. Recommend keeping per-salvo.

### XP and Upgrade Rebalance

**Current XP thresholds** (XPManager.getThreshold()):
```javascript
return 50 + this.level * 20;
// Level 0→1: 50 XP
// Level 5→6: 150 XP
// Level 10→11: 250 XP
```

**Current XP per enemy kill:**
- grunt: 5, zigzagger: 12, diver: 15, formation_leader: 30, bomber: 20

**Target density:** 20-30 enemies on screen at mid/late waves. At ~75s waves with escalating spawns, a mid-wave player kills roughly 15-20 enemies/minute (some escape off-screen). At 5 XP per grunt with 15 kills in early waves, that's 75 XP in ~minute 2 — the current threshold of 50 means leveling is already fast with grunts only. At 20-30 on screen with a 3-shot weapon and AoE upgrades, kill rate could be 30-50/minute.

**Researcher recommendation for Survivor.io-style cadence:** Level every 45-60 seconds in early waves, every 30-45s in mid waves (more enemies to kill), every 20-30s in late waves. This gives approximately 1 level per wave in early game, 2-3 levels per wave in mid/late game.

```javascript
// Recommended new thresholds:
getThreshold() {
  // Levels 1-5: 120 XP each (one wave worth of kills at early density)
  // Levels 6-10: 180 XP each
  // Levels 11+: 250 + (level-10) * 30 XP (slows gracefully)
  if (this.level < 5) return 120;
  if (this.level < 10) return 180;
  return 250 + (this.level - 10) * 30;
}
```

**Damage cap recommendation:** Hard cap `playerDamage` at 60 (base 10, max 50 additional from upgrades). Boss HP floors: Boss 1 = 500 HP minimum kill time 15s, Boss 2 = 1000 HP minimum kill time 20s, Alex Phase 1 = 2000 HP, Alex Phase 2 = 2500 HP (refills on transition). At damage cap 60 with max fire rate (~8.0x) that's 10 bullets/second × 60 = 600 DPS. Alex Phase 1 at 2000 HP = 3.3s minimum — add Phase 1's phase-change requirement and the boss is meaningful.

However, at damage cap 60, DPS with TwinLaser continuous fire at max upgrade would be much higher. The cap needs to apply to the `dmgMultiplier` from Singularity Engine (R05) specifically — it's the most dangerous one-shot enabler. Recommendation: cap `dmgMultiplier` at 2.0x regardless of upgrade level, and cap boss HP below at the values above.

### Boss Attack Patterns (researcher designs)

#### Area Boss 1 — Wave 4 (craftpix Boss_01)

Boss_01 is a skull-shaped mechanical boss with articulated wings and jaw. Use the `Flight` animation for idle, `Attack_01` for patterns.

**Pattern design (3 attacks, escalating):**

1. **Wing Barrage** (Phase 1 only — 100% to 50% HP):
   - Boss sweeps left-right slowly across top 20% of screen
   - Fires 2 angled shots from each wing tip simultaneously (4 bullets per sweep pass, aimed slightly toward player position)
   - Fires every 1.5s
   - Player must dodge by moving laterally

2. **Jaw Cannon** (Phase 1 and 2 — any HP):
   - Boss stops movement for 0.8s (telegraph — jaw animation plays `Attack_02`)
   - Fires 5 bullets in a 90-degree arc downward from center
   - Fires every 3s

3. **Swoop** (Phase 2 only — below 50% HP):
   - Boss dives rapidly from top to 60% screen height (y=1152) in 1.0s
   - Fires a dense horizontal spray of 8 bullets at apex of dive
   - Returns to top over 1.5s
   - Interval: every 6s; immediately after swoop, jaw fires once

**HP:** Boss 1 = 800 HP. Phase 2 trigger at 50% HP (400 HP).

#### Area Boss 2 — Wave 8 (craftpix Boss_02)

Boss_02 is a larger warship-style boss (different sprite sheet structure — also has Flight/Attack_01-04/Death frames).

**Pattern design (3 attacks, more complex than Boss 1):**

1. **Laser Grid** (all phases):
   - Boss holds position; fires 3 consecutive aimed laser-like bullet streams at player position (not simultaneous — sequential with 0.3s delay each)
   - Fires every 2.5s
   - Player must move during the 0.3s gaps between streams

2. **Missile Salvo** (Phase 2+ only — below 66% HP):
   - Boss fires 6 homing missiles (slow turn rate 45°/s) in a spread arc
   - Missiles travel for 4s then self-destruct
   - Fires every 5s
   - Forces player to either outrun or shoot down missiles (with piercing upgrades)

3. **Bombardment Dive** (Phase 3 only — below 33% HP):
   - Boss charges to screen center (y=960), fires a 12-bullet ring burst
   - Returns to top
   - Interval: every 7s

**HP:** Boss 2 = 1500 HP. Phase 2 at 66% HP (1000 HP), Phase 3 at 33% HP (500 HP).

#### Final Boss Alex — Wave 12

**Current implementation** (`AAXBoss.js` + split files): Already has 4 phases (ratio > 0.75 = phase 1, etc.), Horn Mode at 25% HP (a full HP refill that already exists as `triggerHornModeTransition()`). The Horn Mode IS the Phase 2 transition the user wants. The `cutsceneActive` flag handles the transition moment.

**Current attack methods in AAXBossAttacks.js:** `fireLasers()`, `fireMouthSpread()`, `fireSpiralBurst()`, `fireScreamBlast()` — these are the building blocks.

**The problem:** current patterns fire randomly based on timers, not in readable sequences. The redesign makes patterns feel choreographed.

**New Phase 1 attack rhythm (100% → 25% HP):**

Phase 1 should feel like a dance with a readable pattern:

1. **Laser Cross** — `fireLasers()` fires 2 wing lasers sweeping toward screen center, then back (already implemented, needs timing adjustment to feel slower/more readable)
2. **Mouth Spread** — `fireMouthSpread()` fires downward fan of 5 bullets — fires only after laser sequence completes (sequential, not simultaneous)
3. **Telegraphed Dive** — existing dive mechanic (`_updateDive()`) with extended 0.8s warning window

**Phase 1 rhythm (repeat cycle every ~8s):**
- 0s: Laser Cross (2.5s duration)
- 2.5s: Pause (0.5s — readable gap)
- 3.0s: Mouth Spread (fires 2 bursts, 0.8s apart)
- 3.8s: Pause (1.2s)
- 5.0s: Dive warning → dive → return (3.0s total)
- 8.0s: Repeat

**New Phase 2 (Horn Mode — HP refills, more intense):**

The `triggerHornModeTransition()` already fires a cutscene. After it completes, the Phase 2 attack set activates.

**Phase 2 additions on top of Phase 1:**
- Spiral Burst (`fireSpiralBurst()`) activates — this didn't exist in Phase 1
- Scream Blast (`fireScreamBlast()`) fires at end of every third cycle
- Laser sweeps accelerate (interval 2500ms vs 3500ms in Phase 1)
- Dive recovery is shorter (1.0s vs 1.5s)
- **New: "Horn Beam" pattern** — at Phase 2, boss fires two converging beams from horn tips that slowly sweep toward screen center; player must pass between them or dodge behind boss

**Visual transformation for Phase 2 trigger (at 25% HP):**
1. Boss HP reaches 25% — `_checkPhase()` calls `triggerHornModeTransition()`
2. Screen goes dark (alpha overlay 0.7, 500ms)
3. Camera shake (600ms, 0.025)
4. Boss sprite swaps to horn-mode frames (already implemented)
5. Screen flash white (200ms)
6. New color aura — red/purple glow replaces existing aura (update `updateAura()`)
7. "TRANSFORMATION" text flies in for 2s
8. HP bar refills to 100% (already implemented in Horn Mode code)

This is all achievable with existing `AAXBossEffects.js` `announcePhase()` and `updateAura()` patterns.

### Results Screen Overhaul

**Craftpix You_Win panel contents** (verified on disk):
```
Space-shooter-game-gui/PNG/You_Win/
  Window.png     — main results window panel
  Header.png     — "YOU WIN" header image
  Play_BTN.png   — replay button (NOT used — FiGGYZ World "see you tomorrow" context)
  Score.png      — score display element
  Star_01.png, Star_02.png, Star_03.png — rating stars
```

**Grade display approach:** Use `Star_01/02/03.png` for A/B/C grades (1/2/3 stars) and a custom text element for "S" grade (stars can't express 4/5 stars without additional assets). Alternatively, ignore the star assets and draw the letter grade as large bold text overlaid on the `Window.png` panel.

**Recommended results screen layout:**
1. `You_Win/Window.png` or `You_Lose/Window.png` as background panel
2. Large letter grade "S" / "A" / "B" / "C" centered — color coded (S=gold, A=green, B=blue, C=grey)
3. Score breakdown lines (existing pattern from ResultsScene.showBreakdown())
4. "See you tomorrow!" text instead of "TAP TO CONTINUE" — no retry button in daily-play mode
5. Small "Return to Menu" link (tap anywhere)

**Anti-patterns to avoid:**
- Do NOT add a "Retry" or "Play Again" button — the FiGGYZ World daily engagement model requires permadeath with one attempt per day
- Do NOT show "best score" comparison (no persistent storage in Phase 7 — that's Phase 8 backend)

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Parallax scrolling 3 layers | Custom velocity math for each layer | Phaser image tiles + manual y-increment per-frame | Existing ScrollingBackground.update() already works this way — just add more images |
| Boss animated sprite from frames | Custom animation driver | `this.anims.create()` + `{ key: 'img_key' }` frames | Already used for explosion sequences in Explosions.js |
| Boss HP floor enforcement | Clamping in every damage path | Single `Math.max(FLOOR, newHP)` in `onBulletHit()` | One change point in AAXBoss and each AreaBoss |
| Letter grade calculation | Complex scoring formula | Simple threshold table in ScoreManager | 4 thresholds is not complex — keep it simple |
| Wave timer countdown display | Custom timer widget | Extend existing `HUD.js` with a `setWaveTimer()` method | HUD already draws custom graphics in create() |
| Within-wave crescendo | Separate escalation config object | Single flag `_inCrescendo` + halved `spawnInterval` | State machine tracks it; no second config needed |

---

## Common Pitfalls

### Pitfall 1: Boss Wave Screen Clear Race Condition
**What goes wrong:** Boss wave starts, `startNextWave()` begins destroying existing enemies, but WaveManager's continuous spawn timer (`spawnElapsed`) fires one more enemy spawn before the kill-all sweep completes.
**Why it happens:** `update()` runs every frame; the `enemies.getChildren().forEach(destroy)` in the clear step and the spawn check happen in the same `update()` frame window.
**How to avoid:** Set a `_clearingScreen` flag in the `BOSS_ENTRY` state that short-circuits the entire spawn logic block. Only unset it once the delayed boss spawn fires.
**Warning signs:** Boss spawns alongside 1-3 straggler enemies in wave 4/8/12.

### Pitfall 2: Boss Sprite Animation — Phaser 4 vs Phaser 3 Animation API
**What goes wrong:** `this.anims.create()` with `frames` array of `{ key }` objects works in Phaser 3 but may differ in Phaser 4 rc6.
**Why it happens:** Phaser 4 is still release-candidate; animation API has minor differences from v3.
**How to avoid:** The existing codebase does NOT use `this.anims.create()` for frame-by-frame animations — it manually advances frames via `setTexture()` in update loops (see `_updateAnimation()` in `AAXBoss.js` and exhaust frame cycling in `WaveManager.js`). Use the **manual frame cycling pattern** that is already proven to work:
```javascript
// Proven pattern from AAXBoss._updateAnimation():
this.animTimer += delta;
if (this.animTimer > 1000 / fps) {
  this.animTimer = 0;
  this.animFrame = (this.animFrame + 1) % frames.length;
  this.sprite.setTexture(`boss01_flight_${this.animFrame}`);
}
```
**Warning signs:** Boss sprite shows blank/error texture; console warning about missing animation key.

### Pitfall 3: 1080x3000 Background Image Memory
**What goes wrong:** Loading four 1080x3000 PNG files (Map_01–04) simultaneously causes GPU memory spike on mobile.
**Why it happens:** 1080x3000 × 4 bytes (RGBA) = ~12.4MB per image; all 4 maps loaded simultaneously = ~50MB GPU texture memory.
**How to avoid:** Only load the maps needed for the active/next area. Use a lazy-load pattern: when wave CLEAR triggers for wave 3→4 transition, `this.load.image()` + `this.load.start()` the next map, then swap on completion. Alternatively, load all 4 maps during PreloadScene and accept the memory cost — for desktop this is fine; for mobile, lazy-load.
**Decision:** Given this is a web game likely played on desktop/mid-range mobile, load all 4 map textures in PreloadScene. Flag as a performance concern if load time exceeds 3s on mobile.
**Warning signs:** Mobile browser tab crash on start; loading screen hangs >5s.

### Pitfall 4: Wave Timer HUD — `waveElapsed` vs Real Time
**What goes wrong:** The wave timer display shows remaining seconds based on `waveElapsed` ms, but `waveElapsed` only increments when `waveActive === true` and `!scene.isGameOver`. If the upgrade card selection pauses `scene.time`, `waveElapsed` stops — but so does the displayed countdown. This is correct behavior but looks wrong to players (timer freezes during card selection).
**How to avoid:** This is intentional — wave time should not count during card selection. Document it in HUD behavior and ensure the timer display reflects `waveElapsed` not `Date.now()`.
**Warning signs:** Timer jumps forward unexpectedly after card selection.

### Pitfall 5: Enemy Formation Scripts — Spawn Position Math
**What goes wrong:** V-formation spawns that try to position enemies in a triangle pattern off the top edge calculate positions outside `getEdgeSpawnPosition()`, resulting in enemies spawning inside the visible area (jarring pop-in).
**Why it happens:** Formation positions are relative offsets from a spawn point, not all from the edge.
**How to avoid:** Formation spawns define a lead position on the edge, then fan enemies BEHIND the edge (negative y values for top-edge formations). They enter the screen as a coherent group:
```javascript
// V-formation entering from top
const leadX = random() * GAME.WIDTH;
const spacing = 80;
positions = [
  { x: leadX, y: -60 },              // lead
  { x: leadX - spacing, y: -140 },   // left wing
  { x: leadX + spacing, y: -140 },   // right wing
  { x: leadX - spacing*2, y: -220 }, // outer left
  { x: leadX + spacing*2, y: -220 }, // outer right
];
```
**Warning signs:** Enemies appear mid-screen instantaneously instead of flying in.

### Pitfall 6: `firePlayerBullet()` Spread — scoreManager.shotsFired Double-Count
**What goes wrong:** If `scoreManager.shotsFired++` is incremented once per bullet instead of once per trigger, a 3-shot salvo counts as 3 shots fired, which makes accuracy tracking meaningless (3 hits from 3 bullets in 1 salvo = 100% accuracy for the salvo).
**How to avoid:** Keep `shotsFired++` outside the bullet loop (once per trigger/salvo). Only the bullet count in the loop changes.

### Pitfall 7: `upgradePaused` and Wave State Machine Timer
**What goes wrong:** The WaveManager state machine uses `this.waveElapsed += delta` in every `update()` call. When `upgradePaused` is true, `scene.time.paused = true` is set, which stops ALL scene timers — including the WaveManager's `update()` pathway via the game loop. This means `waveElapsed` correctly pauses. However, any `scene.time.delayedCall()` used for state transitions (e.g., the CLEAR pause countdown) will also freeze.
**Why it happens:** `scene.time.paused` halts Phaser's TimeStep entirely.
**How to avoid:** Use `delta`-based accumulation (as already done with `waveElapsed`) rather than `delayedCall()` for all WaveManager state transitions. Only the CLEAR pause timer needs special treatment — use a `clearPauseElapsed` counter in `update()`.

### Pitfall 8: Old WAVE_CONFIGS Array Length Mismatch
**What goes wrong:** Current `waves.js` has 15 wave configs. Some code paths check `this.currentWave <= WAVE_CONFIGS.length` — after rewrite to 12 waves, waves 13+ would fall through to `generateEscalationConfig()` if any dev tools accidentally push past wave 12.
**How to avoid:** Add a guard in `startNextWave()`: if `this.currentWave > 12`, call `triggerVictory()` immediately. Remove `generateEscalationConfig()` entirely — it's no longer needed.

---

## Code Examples

### WaveManager State Machine Skeleton

```javascript
// Source: codebase analysis of existing WaveManager.js + state machine pattern
const WaveState = {
  IDLE: 'IDLE', ANNOUNCE: 'ANNOUNCE', ACTIVE: 'ACTIVE',
  ESCALATE: 'ESCALATE', CLEAR: 'CLEAR',
  BOSS_ENTRY: 'BOSS_ENTRY', BOSS_ACTIVE: 'BOSS_ACTIVE', VICTORY: 'VICTORY',
};

export class WaveManager {
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;
    this.currentWave = 0;
    this.state = WaveState.IDLE;
    this.waveElapsed = 0;
    this.clearElapsed = 0;
    this.spawnElapsed = 0;
    this._currentSpawnInterval = 4000;
    this._inCrescendo = false;
    this._lastDelta = 16;
  }

  update(time, delta) {
    this._lastDelta = delta;
    if (this.scene.isGameOver) return;
    if (this.scene.upgradePaused) return; // time.paused handles this, but guard anyway

    switch (this.state) {
      case WaveState.ACTIVE:
      case WaveState.ESCALATE:
        this._updateSpawning(time);
        this._updateWaveTimer(delta);
        break;
      case WaveState.CLEAR:
        this._updateClearPause(delta);
        break;
      case WaveState.BOSS_ENTRY:
        // waiting for boss spawn (handled by delayedCall)
        break;
      case WaveState.BOSS_ACTIVE:
        // boss fight managed by BossManager — WaveManager waits for onBossDefeated()
        break;
    }
  }

  _updateWaveTimer(delta) {
    const config = this.getWaveConfig();
    this.waveElapsed += delta;

    // Crescendo trigger at 50s
    if (!this._inCrescendo && this.waveElapsed >= 50000) {
      this._inCrescendo = true;
      this.state = WaveState.ESCALATE;
      this._currentSpawnInterval = Math.max(400, config.spawnInterval * 0.5);
    }

    // Wave end at 75s
    if (this.waveElapsed >= 75000) {
      this._enterClearState();
    }
  }

  _updateClearPause(delta) {
    this.clearElapsed += delta;
    if (this.clearElapsed >= 2500) {
      this.clearElapsed = 0;
      this.startNextWave();
    }
  }
}
```

### 3-Shot Default Weapon

```javascript
// Source: GameScenePlayer.js firePlayerBullet() — modified for 3-shot default
export function firePlayerBullet(scene) {
  scene.scoreManager.shotsFired++; // per salvo, not per bullet

  // Base: always 3-shot fan spread
  const BASE_OFFSETS = [-28, 0, 28];
  const BASE_VX = [-80, 0, 80];

  // Additional shots from upgrades (playerSpread starts at 0 in new config — 3 is the floor)
  const extraShots = Math.max(0, (scene.playerSpread || 0));
  const totalShots = 3 + extraShots;

  // Fan out evenly based on total shot count
  for (let i = 0; i < totalShots; i++) {
    const spreadFraction = totalShots > 1 ? (i / (totalShots - 1) - 0.5) : 0;
    const ox = spreadFraction * 80;
    const vx = spreadFraction * 200;
    const b = scene.playerBullets.get(scene.player.x + ox, scene.player.y - 50);
    if (!b) continue;
    b.setActive(true).setVisible(true).setScale(BULLET_SCALE);
    b.body.enable = true;
    b.setVelocity(vx, PLAYER.BULLET_SPEED);
    b.body.setSize(b.width * 0.4, b.height * 0.6);
    // Pass damage data (for upgrade system)
    const dmg = scene.playerDamage || 10;
    const crit = Math.random() < (scene.playerCrit || 0.05);
    b.setData('damage', crit ? dmg * 2 : dmg);
    b.setData('isCrit', crit);
    b.setData('pierce', scene.playerPierce || 0);
    b.setData('pierceCount', 0);
    b.update = function () {
      if (this.y < -50) { this.setActive(false).setVisible(false); this.body.enable = false; }
    };
  }
  scene.audio.playShoot();
}
```

### Craftpix Background Loader (PreloadScene additions)

```javascript
// Source: verified asset paths on disk
const CP_BASE = 'assets/craftpix-981156-space-shooter-game-kit/';
const MAP_BASE = CP_BASE + 'Space-shooter-game-level-map-pack/PNG/Maps/';
const VBG_BASE = CP_BASE + 'Space-vertical-game-backgrounds/PNG/';

// Load all 4 map bases
for (let m = 1; m <= 4; m++) {
  const id = String(m).padStart(2, '0');
  this.load.image(`cp_map_${m}_base`, MAP_BASE + `Map_${id}/Layers/BG_1080x3000.png`);
}

// Load vertical BG overlays for 3 areas (Space_BG_01, 02, 03 for areas 1-3)
for (let b = 1; b <= 3; b++) {
  const id = String(b).padStart(2, '0');
  const folder = VBG_BASE + `Space_BG_${id}/Layers/`;
  this.load.image(`cp_vbg_${b}_bg`,      folder + 'BG.png');
  this.load.image(`cp_vbg_${b}_planets`, folder + 'Planets.png');
  this.load.image(`cp_vbg_${b}_stars`,   folder + 'Stars.png');
  this.load.image(`cp_vbg_${b}_meteors`, folder + 'Meteors.png');
}
```

### Letter Grade Display

```javascript
// Source: ResultsScene.js design pattern
getLetterGrade(score) {
  if (score >= 50000) return { grade: 'S', color: '#FFD700' }; // gold
  if (score >= 30000) return { grade: 'A', color: '#44FF44' }; // green
  if (score >= 15000) return { grade: 'B', color: '#4488FF' }; // blue
  return { grade: 'C', color: '#888888' }; // grey
}

// In ResultsScene.create():
const { grade, color } = getLetterGrade(finalScore);
this.add.text(GAME.WIDTH / 2, 500, grade, {
  fontFamily: 'Arial',
  fontSize: '240px',
  color,
  fontStyle: 'bold',
  stroke: '#000000',
  strokeThickness: 8,
}).setOrigin(0.5);
```

---

## State of the Art

| Old Approach | New Approach | Change Required | Impact |
|--------------|-------------|-----------------|--------|
| `ScrollingBackground` — procedural tint on 2 static images | 4-layer craftpix parallax per area | Rewrite ScrollingBackground.js | Visual depth; distinct area identity |
| Implicit wave state (flag + elapsed timer) | Explicit state machine with 8 states | Rewrite WaveManager.js | Enables clear pause, boss entry, crescendo |
| Single-shot main gun (or spread_shot powerup) | 3-shot fan always-on default | Modify firePlayerBullet() | Density-survivable weapon from wave 1 |
| 15-wave open-ended config | 12-wave defined arc with 3 bosses | Replace waves.js entirely | Clear narrative structure |
| AAXBoss Phase 2 at 25% HP (Horn Mode — existing) | Horn Mode retained + Alex Phase 2 is the dramatic refill moment | Enhance triggerHornModeTransition() | Satisfying Dark Souls moment |
| BossManager generic boss (only boss_aax used) | BossManager supports 3 distinct boss types | Add Area Boss 1 + 2 implementations | Each boss feels unique |
| ResultsScene — plain text layout, retry button | Craftpix You_Win panel + letter grade + "See you tomorrow" | Rewrite ResultsScene | Emotional endpoint for daily play |
| ScoreManager — accuracy multiplier only | Kill-streak multiplier + wave-clear bonus + grade | Extend ScoreManager | Rewards aggression style |

**Deprecated/outdated in Phase 7:**
- `generateEscalationConfig()` in waves.js — remove entirely (open-ended escalation replaced by fixed 12-wave arc)
- `ZONES` array in ScrollingBackground.js — entire file replaced
- `bg_base` and `bg_stars` texture keys — replaced by craftpix map keys (PreloadScene.preload() must remove old loads)
- "spread_shot" powerup in PowerUpManager — superseded by 3-shot default + upgrade system

---

## Open Questions

1. **Boss_01 and Boss_02 sprite dimensions**
   - What we know: Files exist at `Boss-spaceship-game-sprites/PNG/Boss_01/Boss_Sprites/Flight_000.png` through `Flight_009.png`, etc.
   - What's unclear: Actual pixel dimensions not checked. If frames are very large (e.g. 800x800), scale factor needs tuning.
   - Recommendation: Read dimensions during PreloadScene create and compute scale dynamically (same as AAXBoss pattern: `const scale = 280 / Math.max(src.width, src.height)`)

2. **`Space-shooter-2d-game-backgrounds` vs `Space-vertical-game-backgrounds` usage**
   - What we know: Both packs have `BG.png + Planets.png + Stars.png + Meteors.png` layers for 4 variants each. CONTEXT.md says to use both packs together.
   - What's unclear: Whether to use them for different area layers (one pack = slow layer, other pack = fast layer) or as alternatives.
   - Recommendation: Use `Space-vertical-game-backgrounds` for the mid-layer (planets, area identity), use `Space-shooter-2d-game-backgrounds` for a fast stars layer. This gives 5 total layers with true depth at the cost of 8 more texture loads. Alternatively, use only `Space-vertical-game-backgrounds` for simplicity (4 layers total). Recommend 4-layer approach first.

3. **`playerSpread` semantics with 3-shot default**
   - What we know: PlayerStats has `playerSpread` default = 1, cap = 7. Gn01 (Dual Burner) adds 1/2/3 to playerSpread.
   - What's unclear: If base weapon fires 3 shots regardless, should `playerSpread` now represent "additional shots beyond 3" or remain "total-spread-minus-1"?
   - Recommendation: Redefine `playerSpread` default = 0. The 3-shot is hardcoded into `firePlayerBullet()`. `playerSpread` = additional shots from upgrades (0-4 additional shots cap → max 7 total = 3 base + 4 from upgrades). Update Gn01 description accordingly.

4. **"See you tomorrow" — hard enforcement vs soft suggestion**
   - What we know: FiGGYZ World is a daily play engagement tool. Results screen says "See you tomorrow."
   - What's unclear: Phase 7 has no backend. Should Phase 7 implement localStorage "played today" gating, or just show the message with a passive "Return to Menu" tap?
   - Recommendation: Phase 7 = soft. Just remove the retry button and show "See you tomorrow" text. No localStorage gating in Phase 7 — that's a Phase 8 enforcement concern tied to the backend daily token.

---

## Validation Architecture

`nyquist_validation` is `true` in `.planning/config.json` — this section is required.

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Plain ES module scripts (no jest/vitest) — established in Phase 04-00 |
| Config file | None — scripts run via `node tests/smoke/script.js` |
| Quick run command | `node tests/smoke/game-loads.test.js` |
| Full suite command | `node tests/smoke/game-loads.test.js && node tests/smoke/audio-sfx.test.js` |
| Estimated runtime | ~15-20 seconds (Puppeteer headless browser launch) |

### Phase Requirements → Test Map

Phase 7 requirements are predominantly visual/runtime behaviors verified through manual play or puppeteer smoke tests. The game has no pure logic unit-testable modules that run outside Phaser.

| Area | Behavior | Test Type | Automated Command | File Exists? |
|------|----------|-----------|-------------------|-------------|
| WaveManager state | Game loads and wave 1 starts without error | smoke | `node tests/smoke/game-loads.test.js` | ✅ yes |
| Wave config | 12 waves exist in WAVE_CONFIGS array | static analysis | `node tests/smoke/wave-config.test.js` | ❌ Wave 0 gap |
| Score grades | getLetterGrade() returns correct grade for score thresholds | unit | `node tests/smoke/scoring.test.js` | ❌ Wave 0 gap |
| Bullet spread | firePlayerBullet() fires 3 bullets minimum | manual-only | Play wave 1, observe | N/A — no Phaser headless unit test possible |
| Boss waves 4/8/12 | Boss waves have empty regular enemy config | static analysis | `node tests/smoke/wave-config.test.js` | ❌ Wave 0 gap |
| Background assets | All craftpix background textures load without 404 | smoke | extend game-loads.test.js | ✅ exists (extend) |
| Results screen | ResultsScene renders grade without crash | smoke | `node tests/smoke/game-loads.test.js` (extend to navigate to results) | ❌ Wave 0 gap |

### Nyquist Sampling Rate
- **Minimum sample interval:** After every committed task → run: `node tests/smoke/game-loads.test.js`
- **Full suite trigger:** Before final plan wave merge — run both smoke tests
- **Phase-complete gate:** Full suite green + manual play-through to wave 3 and boss wave 4
- **Estimated feedback latency per task:** ~15-20 seconds (Puppeteer headless)

### Wave 0 Gaps (must be created before implementation)

- [ ] `tests/smoke/wave-config.test.js` — validates WAVE_CONFIGS array: 12 waves total, boss waves at 4/8/12, all normal waves have `duration: 75000`, no `generateEscalationConfig` usage
- [ ] `tests/smoke/scoring.test.js` — validates ScoreManager: `getLetterGrade()` returns S/A/B/C at correct thresholds, streak multiplier curve correct, `addKill()` with streak param returns scaled points
- [ ] `tests/smoke/results-scene.test.js` — Puppeteer: launch game, artificially trigger ResultsScene via URL params, verify no console errors and grade text is visible

---

## Sources

### Primary (HIGH confidence)
- Direct codebase read: `src/systems/WaveManager.js` — current state machine, spawn logic, boss detection
- Direct codebase read: `src/config/waves.js` — current 15-wave config, ENEMY_TYPES, generateEscalationConfig
- Direct codebase read: `src/config/constants.js` — SCORING constants, PLAYER/ENEMIES config
- Direct codebase read: `src/systems/ScoreManager.js` — scoring API, breakdown structure
- Direct codebase read: `src/systems/ScrollingBackground.js` — current zone/tint system
- Direct codebase read: `src/systems/BossManager.js` — boss spawn, attack, defeat patterns
- Direct codebase read: `src/entities/AAXBoss.js` + linked files — Phase 1-4 attack system, Horn Mode
- Direct codebase read: `src/scenes/GameScenePlayer.js` — firePlayerBullet, current spread logic
- Direct codebase read: `src/scenes/ResultsScene.js` — current layout, breakdown display
- Direct codebase read: `src/systems/PlayerStats.js` — stat defaults, caps
- Direct codebase read: `src/systems/XPManager.js` — XP thresholds, orb values
- Direct codebase read: `src/config/upgrades.js` — all 40 upgrade cards
- Direct disk scan: craftpix asset directories — verified all file paths cited in CONTEXT.md exist on disk

### Secondary (MEDIUM confidence)
- Project memory (MEMORY.md) — established design decisions from previous phases, upgrade bug patterns
- CONTEXT.md — user decisions from Phase 7 context session (authoritative for this phase)

### Tertiary (LOW confidence)
- Researcher inference on Survivor.io leveling cadence — not directly measured, based on design knowledge of the genre; recommend user validation during playtesting

---

## Metadata

**Confidence breakdown:**
- WaveManager rewrite pattern: HIGH — current code fully read, state machine design is mechanical translation
- Craftpix background asset paths: HIGH — all paths verified on disk
- Boss sprite integration pattern: HIGH — proven `setTexture()` frame-cycling pattern already in AAXBoss
- XP threshold recommendation: MEDIUM — inferred from density math, needs playtesting validation
- Letter grade thresholds: MEDIUM — researcher design recommendation, adjust post-playtest
- Boss attack patterns: MEDIUM — researcher design, no external source; grounded in existing attack building blocks
- Alex Phase 2 Dark Souls inspiration: MEDIUM — Horn Mode transition already exists; the enhancement is well-scoped

**Research date:** 2026-03-01
**Valid until:** 2026-04-01 (stable codebase — 30-day window)
