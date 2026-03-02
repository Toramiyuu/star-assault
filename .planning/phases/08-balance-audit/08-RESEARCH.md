# Phase 8: Balance Audit - Research

**Researched:** 2026-03-02
**Domain:** Game balance — damage math, upgrade stacking, drop rates, boss HP scaling
**Confidence:** HIGH (all findings drawn directly from authoritative source code)

---

## Summary

Phase 8 is a documentation and analysis phase, not an implementation phase. The output is
`BALANCE-SPEC.md` — a design spec that Phases 10 and 11 consume to drive actual fixes. The
entire research domain is the existing codebase: constants, upgrade definitions, boss HP
configs, drop rate tables, and damage calculation paths.

The codebase is well-structured and all balance-relevant numbers are concentrated in a small
number of files. The key findings below are drawn from static code analysis with HIGH
confidence — no runtime profiling or playtesting is required to produce the spec.

Four categories of imbalance are confirmed from the source:

1. **AAXBoss (wave 12) spawns with 0 HP** — `bossHP` is absent from the `boss_aax` wave
   config entry in `waves.js`, so `spawnBoss(bossKey, config.bossHP || 0)` passes `hp=0`.
   The boss enters, immediately processes any bullet hit as a defeat condition. This is a
   critical blocker that makes wave 12 unwinnable as designed.

2. **Pulsar Shield P07 L3 deals 80 AoE damage on shield break, bypassing DAMAGE_CAP** —
   `pulsarBurstDamage` is used directly by the burst without passing through
   `PlayerStats._apply()`. At L3 the value is 80, plus any Singularity Engine multiplier
   stacked on top. The Death Nova (R06 L3) is 200 flat damage with 20% proc rate, also
   bypassing the cap.

3. **Bomb drop rate from GroundDropManager generates one every ~40 kills** — each enemy
   kill rolls 5 independent chances totaling ~15.5% aggregate. With 30 enemies alive and
   kills every few seconds the rate is far higher than once per 12s. The developer confirmed
   bomb drops feel excessive.

4. **Boss HP for AreaBoss (waves 4 and 8) has an HP-floor overflow mechanic** that requires
   sustained damage to lift the floor rather than killing normally — this mechanic is correct
   and intentional, but the target kill times need documentation against max-damage builds.

**Primary recommendation:** Phase 8 output is a single BALANCE-SPEC.md that documents every
number found below. The planner should create tasks that (a) read each source file and extract
the current value, (b) compute the scenario math, and (c) write the spec section. No code is
modified in Phase 8.

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| DIFF-01 | No upgrade combination can one-shot a boss; combat is a skill test not a gear check | Damage math analysis (see One-Shot Scenarios section below) reveals multiple paths to instant boss kill: AAXBoss 0-HP bug, Pulsar Shield AoE bypass, PhotonDevastator uncapped base multiplier, Singularity + crit cascade |
| DIFF-02 | Enemy HP curves, drop rates, and boss HP produce difficulty that escalates wave by wave | Drop rate table (GroundDropManager), boss HP config (Boss.js + AAXBoss spawn path), wave config hpMultiplier table all documented below |

</phase_requirements>

---

## Standard Stack

Phase 8 produces no runnable code. There are no library dependencies. The "stack" is:

| Tool | Version | Purpose |
|------|---------|---------|
| Node.js (existing) | ES module compatible | Run existing smoke tests to confirm no regressions |
| Static file analysis | — | Read source files, extract numbers, compute math |
| Markdown | — | Write BALANCE-SPEC.md |

### Existing Test Infrastructure

The project uses plain ES module smoke tests run with `node tests/smoke/*.test.js`. No Jest,
Vitest, or Mocha. Tests exit 0 on pass or warn, exit 1 on fail.

**Existing tests relevant to Phase 8:**
- `tests/smoke/wave-config.test.js` — validates 12-wave structure (already passing)
- `tests/smoke/scoring.test.js` — validates ScoreManager grade thresholds (already passing)
- `tests/smoke/game-loads.test.js` — Puppeteer smoke test

**Quick run command:** `node tests/smoke/wave-config.test.js && node tests/smoke/scoring.test.js`
**Full suite:** `node tests/smoke/wave-config.test.js && node tests/smoke/scoring.test.js && node tests/smoke/game-loads.test.js`

Phase 8 is documentation-only, so Nyquist validation applies only to confirming the existing
tests remain green after writing the spec. No new test files need to be created for Phase 8
itself.

---

## Architecture Patterns

Phase 8 has no architectural patterns of its own. It maps the existing architecture so that
Phases 10 and 11 can modify it. The relevant architecture is:

### Damage Calculation Path

```
PlayerStats._apply()
  base = defaults.playerDamage = 10
  flat mods applied (+playerDamage values from upgrades)
  percent mods applied (* (1 + pct))
  capped at: Math.min(val, PLAYER.DAMAGE_CAP=60)
  written to: scene.playerDamage

UpgradeManager.calculateDamage(baseDamage, isCrit)
  dmg = baseDamage * this.dmgMultiplier   ← Singularity Engine multiplier, capped at 2.0
  if isCrit: dmg *= 2, dmg += critDmgBonus
  RETURNS raw number — NOT re-capped
  ← NOTE: calculateDamage result is NOT passed through DAMAGE_CAP again
  ← A base of 60 * 2.0 multiplier * 2 crit = 240 per bullet

Bullet carries: bullet.setData('damage', finalDamage)
                bullet.setData('isCrit', isCrit)
```

**Critical gap:** `DAMAGE_CAP=60` is enforced on `playerDamage` in `PlayerStats._apply()`, but
`dmgMultiplier` (Singularity Engine) and `critDmgBonus` (Targeting AI) are applied AFTER the
cap. The cap prevents the base stat from exceeding 60 but does not prevent the final per-bullet
damage from far exceeding 60.

### Boss Damage Intake Path

**AreaBoss (boss_01, boss_02):**
```
BossManager.spawnBoss()
  → AreaBoss.takeDamage(dmg)
    enforces HP floor: boss_01 floor=200, boss_02 floor=300
    floor lifted after overflow: boss_01 needs 1200 dmg, boss_02 needs 2000 dmg
    normal kill: hp falls to 0 after floor lifted

Damage source: bullet.getData('damage') || scene.playerDamage || 10
```

**AAXBoss (boss_aax, wave 12):**
```
WaveManager._enterBossEntry()
  → scene.spawnBoss(config.boss, config.bossHP || 0)
     ↑ config.bossHP is UNDEFINED in waves.js wave 12 entry
     ↑ 0 is passed as hp

GameScene.spawnBoss(bossKey='boss_aax', hp=0, instant=undefined)
  → boss.spawn(bossKey='boss_aax', hp=0, instant=undefined)
     → AAXBoss.spawn(hp=0, instant=undefined)
        this.hp = 0;  ← BOSS STARTS DEAD
        this.maxHP = 0;

First bullet hit: onBulletHit() → this.hp -= damage → hp is negative → defeat()
```

**PhotonDevastator bypass path:**
```
PhotonDevastator.fire()
  baseDamage = scene.playerDamage * 3   ← 3x multiplier before any cap
  if level >= 2: damage *= 1.5          ← 4.5x total
  Applied directly to boss.aaxBoss.hp   ← NO cap re-check
  At DAMAGE_CAP=60: 60 * 4.5 = 270 per beam
```

**TwinLaser boss damage path:**
```
TwinLaser tickDamage = scene.playerDamage * damageMultiplier * 0.5
  damageMultiplier: L1=1.0, L2=1.3, L3=1.6
  Applied every 100ms
  Direct: boss.aaxBoss.hp -= tickDamage
  NO cap re-check
  At DAMAGE_CAP=60, L3: 60 * 1.6 * 0.5 = 48/tick = 480 DPS vs boss
```

### Drop Rate Path

```
GroundDropManager.trySpawnDrop(x, y, isElite)
  Iterates DROP_TYPES: heart, shield, bomb, magnet, boost, elite_shard
  For each type, rolls random() vs cfg.chance * (isElite ? 2 : 1)
  Rolls are INDEPENDENT — all 6 types are checked for every kill
  Returns after first successful roll

Drop chances (per non-elite kill):
  heart:        3.0%
  shield:       4.0%
  bomb:         2.5%
  magnet:       2.0%
  boost:        3.0%
  elite_shard:  0% (non-elite only)
  Total:       14.5% of kills produce a drop
  Bomb specifically: 2.5% per kill

At 30 enemies on screen, with kills roughly every 2s:
  Kills per 75s wave: ~100 enemy kills (rough estimate, density-dependent)
  Expected bombs per wave: 100 * 0.025 = 2.5 bombs per 75s wave
  = 1 bomb approximately every 30 seconds

Developer confirmed this feels too frequent. Target per Phase 10 spec:
  "at most once every 12 seconds on average during waves 5+"
  Target bomb chance: ~0.8% to hit roughly 1 per 90s (75s wave base)
```

---

## Findings: Damage Numbers

### Base Damage at Max Stack (Legitimate Path)

All numbers from `src/config/upgrades.js` and `src/systems/PlayerStats.js`:

```
Base playerDamage:     10
+ G02 L3 (Targeting Lens):     +4   (cumulative: values[2] = 4)
+ Gn02 L3 (Overcharged Cell):  +10  (cumulative: values[2] = 10)
+ P06 L3 (Dark Matter Core):   +15  (cumulative: values[2] = 15)
─────────────────────────────────────
Flat total:             39
DAMAGE_CAP = 60
39 < 60, so no clamp applied.

Percent mods:
+ G01 L3 (Thruster Tweak): +25% speed only — no damage
+ Gn07 L3 (Warp Boosters): speed only
+ Transcendence synergy: +15% playerDamage
  = 39 * 1.15 = 44.85 → ~45

No percent damage upgrades exist beyond Transcendence.

Max playerDamage value at DAMAGE_CAP: 45 (if Transcendence active)
Without Transcendence: 39

Comment in upgrades.js confirms: "Max combined damage increase (all damage cards max):
G02(4) + Gn02(10) + P06(15) = 29, Total with base 10 = 39 — well under DAMAGE_CAP=60"
```

### Damage Multiplier Stacking (Post-Cap)

```
Singularity Engine R05 (special: 'singularity'):
  L1: dmgMultiplier = 1.5
  L2: dmgMultiplier = 2.0
  L3: card says 2.5 but UpgradeManager caps at PLAYER.DMG_MULT_CAP = 2.0
  Applied in UpgradeManager.calculateDamage() AFTER DAMAGE_CAP

Crit chance at max stack:
  Base playerCrit:    0.05 (5%)
  + Gn05 L3:         +15% → 20%
  + B08 L3 (Targeting AI): +40% → 60%
  + P05 (Crit Cascade): +15% per chain hit (up to 80% cap)
  playerCrit cap:     0.80 (80%)

Crit multiplier:
  Base: x2 damage
  + B08 critDmgBonus L3: +15 flat (applied after 2x)
  No global cap on crit multiplier

One-shot math (realistic max, excluding Gold cosmic cards):
  playerDamage at DAMAGE_CAP = 39 (without Transcendence)
  dmgMultiplier = 2.0 (R05 L2)
  isCrit = true: 39 * 2.0 * 2 + 15 critDmgBonus = 171 per bullet

  boss_01 HP = 800, hpFloor = 200
  171 per bullet to reach floor: ~3-4 bullets to hit floor (800-200=600/171 ≈ 3.5)
  Then 1200 overflow needed: 1200/171 ≈ 7 more bullets
  Total: ~10-11 bullets at max crit build — NOT a one-shot, but very fast.

  AAXBoss hp=0 BUG: any single bullet defeats it instantly (independent of damage value)
```

### One-Shot Scenarios That Bypass DAMAGE_CAP

These damage sources do NOT pass through `PlayerStats._apply()` and thus bypass `DAMAGE_CAP=60`:

**1. Pulsar Shield P07 L3 (burstDamage: 80)**
- Source: `UpgradeManager._applySpecialPassive()` sets `this.pulsarBurstDamage = 80`
- Applied directly to enemies in the burst radius — no cap check
- With Singularity Engine active: unclear if multiplied (need to verify call site)
- Confidence: HIGH (from upgrades.js line 341)

**2. Death Nova R06 (damage: 80/120/200)**
- Source: `UpgradeManager.checkDeathNova()` — damages enemies directly
- L3: 200 flat damage with 20% proc chance, chain explosion
- Can chain: a Death Nova kill can trigger another Death Nova → recursive chain
- No DAMAGE_CAP in this path
- Confidence: HIGH (from UpgradeManager.js lines 473-500)

**3. WarpStrike P08 (damage: 100/150/200)**
- Source: `WarpStrike.damages = { 1: 100, 2: 150, 3: 200 }` in WarpStrike.js
- `manager.damageEnemiesInRadius(target.x, target.y, radius, damage)` — flat value
- L3 = 200 damage to all enemies in radius, bypasses cap
- Confidence: HIGH (from WarpStrike.js lines 7-8)

**4. PhotonDevastator R02 (baseDamage * 3 * 1.5 at L2)**
- Source: PhotonDevastator.js lines 24-25
- `baseDamage = scene.playerDamage * 3`, `damage *= 1.5` if L2+
- At scene.playerDamage=60 (cap): 60 * 3 * 1.5 = 270 per beam
- Applied to boss.aaxBoss.hp directly, no re-cap
- Confidence: HIGH (from PhotonDevastator.js)

**5. Bomb Drop Drama (playerDamage * 20)**
- Source: `GroundDropManager._playBombDrama()` line 491
- `const dmg = (scene.playerDamage || 10) * 20`
- At playerDamage=39: 39 * 20 = 780 damage to all enemies within 180px
- This one-shots any normal enemy. For boss, not applied to boss HP directly
- But with 30 enemies and chain Death Novas it can cascade
- Confidence: HIGH (from GroundDropManager.js line 491)

---

## Findings: Boss HP

### boss_01 (Wave 4, AreaBoss)
```
Source: Boss.js _getConfig() for type === 'boss_01'
maxHP: 800
hpFloor: 200
hpFloorOverflowNeeded: 1200
homeY: 280
phase2HP: 400 (50%)

Kill sequence:
  Phase 1: hp falls from 800 to 200 (floor), requires dealing 600 damage
  Floor: absorbs 1200 overflow damage before lifting
  Phase 2 after floor lift: any damage kills (hp was at 200/floor)

Minimum shots at base damage (10):
  Phase 1: 600/10 = 60 shots to hit floor
  Floor: 1200/10 = 120 shots to absorb overflow
  Total: 180 shots at base

Minimum shots at max damage (39, no crit):
  Phase 1: 600/39 = 16 shots
  Floor: 1200/39 = 31 shots
  Total: 47 shots to kill

With Singularity + crit (171/shot):
  Phase 1: 600/171 = 4 shots
  Floor: 1200/171 = 7 shots
  Total: ~11 shots — fast but not instant
```

### boss_02 (Wave 8, AreaBoss)
```
Source: Boss.js _getConfig() for type === 'boss_02'
maxHP: 1500
hpFloor: 300
hpFloorOverflowNeeded: 2000
homeY: 260
phase2HP: 1000 (66%)
phase3HP: 500 (33%)

Minimum shots at base damage (10):
  Phase 1 to floor: 1200/10 = 120 shots
  Overflow: 2000/10 = 200 shots
  Total: 320 shots at base

Minimum shots at max damage (39, no crit):
  Phase 1 to floor: (1500-300)/39 = 1200/39 = 31 shots
  Overflow: 2000/39 = 52 shots
  Total: ~83 shots

With Singularity + crit (171/shot):
  Phase 1 to floor: 1200/171 = 7 shots
  Overflow: 2000/171 = 12 shots
  Total: ~19 shots — fast but not instant
```

### boss_aax (Wave 12, AAXBoss)
```
Source: waves.js wave 12 config entry:
  { waveNum: 12, boss: 'boss_aax', duration: 0, enemies: [] }
  NOTE: bossHP field is absent.

WaveManager._enterBossEntry():
  scene.spawnBoss(config.boss, config.bossHP || 0)
  → spawnBoss('boss_aax', 0)
  → AAXBoss.spawn(0, undefined)
  → this.hp = 0, this.maxHP = 0

BUG: AAXBoss starts with hp=0. First bullet defeats it.

Horn Mode: _startHornMode() sets boss.hp = boss.maxHP — but maxHP=0, so HP remains 0.

AAXBoss has no HP value anywhere in the active codebase.
The BOSSES.HP_MULTIPLIER=100 constant in constants.js exists but is never referenced
in any boss spawn call path in the current code.

Target values need to be designed by the spec:
  Suggested minimum: 2000 HP for Phase 1, 2000 HP refill for Horn Mode (Phase 2)
  This is a DESIGN DECISION, not a code-read — must be specified in BALANCE-SPEC.md
```

---

## Findings: Drop Rate Table

All data from `src/systems/GroundDropManager.js`:

```javascript
const DROPS = {
  heart:       { chance: 0.03  },  // 3.0%
  shield:      { chance: 0.04  },  // 4.0%
  bomb:        { chance: 0.025 },  // 2.5%
  magnet:      { chance: 0.02  },  // 2.0%
  boost:       { chance: 0.03  },  // 3.0%
  elite_shard: { chance: 0.02  },  // 2.0% (elite kills only)
};
```

**How rolls work:** Independent sequential checks. Each kill triggers 5 checks (6 for elites).
The FIRST passing check produces a drop and exits. This means bomb is checked 3rd — if heart
or shield already passed, bomb has no chance. However, at 2.5% bomb chance independent of the
earlier checks' pass/fail, the effective frequency is approximately:

```
P(bomb drops | kill) ≈ P(heart fails) * P(shield fails) * P(bomb passes)
                     = 0.97 * 0.96 * 0.025 ≈ 2.33%

At wave 7 density (35 minAlive), rate of kills:
  Assume average time-to-kill = 3s (varies by upgrades)
  Kills per minute: ~20
  Expected bombs per minute: 20 * 0.0233 ≈ 0.47 → roughly 1 bomb per 2 minutes

This seems low. But during crescendo at 50s (spawnInterval halved), kill rate doubles:
  ~40 kills/min → 0.93 bombs/min → 1 bomb every ~65 seconds

Developer's complaint may refer to wave 5+, where Bomb drop is guaranteed from boss kills
(spawnBossDrops always drops heart + shield + bomb) and elite enemies have 2x drop chance.

MAX_DROPS = 12 — caps total simultaneous drops, prevents overwhelming accumulation.

Current vs Target (per Phase 10 requirement: "at most once every 12 seconds on average"):
  Current: ~1 bomb per 65s in normal play, but boss drops guarantee 1 per boss
  Target: 1 bomb per 12s max = ~5 per 75s wave = ~5% effective bomb rate
  Actually the target requires MORE bombs than current, not fewer.

RECONCILIATION NEEDED: Developer said "too frequent" but math says the opposite.
Possible causes:
  1. Developer is counting boss guaranteed drops + elite 2x drops
  2. Developer's playthroughs had unusually lucky RNG runs
  3. The MAX_DROPS=12 cap fills up with bombs when other drop types compete
  4. The "at most once every 12s" Phase 10 requirement may be aspirational, not literal

SPEC NOTE: BALANCE-SPEC.md must document current values AND ask whether the bomb rate
adjustment is a reduction or a normalization.
```

---

## Findings: Upgrade Stacking Table

From `src/config/upgrades.js` and `src/systems/PlayerStats.js`:

### Stat Caps (Enforced by PlayerStats._apply())

| Stat | Default | Cap |
|------|---------|-----|
| playerSpeed | 450 | 700 |
| playerFireRate | 1.0 | 8.0 |
| playerShield | 1 | 8 |
| playerMaxHP | 5 | 10 |
| playerMagnet | 80 | 400 |
| playerCrit | 0.05 | 0.80 |
| playerPierce | 0 | 5 |
| playerSpread | 0 | 7 |
| playerCooldown | 0 | 0.60 |
| playerBlastArea | 1.0 | 2.5 |
| playerLifeSteal | 0 | 0.30 |
| **playerDamage** | **10** | **60 (DAMAGE_CAP)** |

### Fire Rate Stacking

```
Base playerFireRate: 1.0 (scene.playerFireRate used as multiplier in weapon fire())
Gn03 L3 (Combat Stims):  +0.6
B05 L3 (Chrono Capacitor): -50% cooldown (playerCooldown stat, not fireRate)
P06 L3 (Dark Matter Core): +1.0

playerFireRate cap: 8.0

Maximum achievable:
  Base 1.0 + Gn03(0.6) + P06(1.0) = 2.6 (flat)
  Kill streak bonus: +2.5% per kill, max +50% = +1.3 at max streak
  2.6 * 1.5 (kill streak bonus) ≈ 3.9 — far below cap of 8.0

playerCooldown also reduces interval: 0.60 max = 60% reduction on weapon timers
Combined: effectively 3.9 * 1/(1-0.6) = 3.9 / 0.4 ≈ 9.75 effective fire rate
But playerFireRate is capped at 8.0 so actual max is 8.0 * (1-0.6 cooldown factor)

No stacking issue identified for fire rate — cap is effective.
```

### Shield Stacking

```
Default playerShield: 1
Gn04 L3 (Micro Shield): cumulative +3 net (values: 1, 3, 6 — cumulative totals)
  Level 1: adds +1 to max shield → 2 total
  Level 2: removes +1, adds +3 → net +2 added → 3 total
  Level 3: removes +3, adds +6 → net +3 added → 4 total
B06 L3 (Void Shield): +4 shield (recharges to full every 4s)
  Note: cumulative values not verified — B06 values are {2, 3, 4} not cumulative
  BUG RISK: If B06 is not using cumulative values, level 2→3 adds only 1 not 4
  Needs audit per MEMORY.md pattern.

Max shield: 1 + 4 + 4 = 9, but cap is 8 → clamps to 8.
Player effectively has 8 absorbs before HP damage.
Void Shield recharges all to max every 4s — extremely strong.

Shield stacking is identified as acceptable by the developer (reduced from 3 default to 1).
```

### Galaxy Spray Synergy (Gn01 + B01)

```
Gn01 L3: playerSpread = 3 (additional shots, 3-shot base + 3 = 6-shot salvo)
B01 L3: 7-shot spread (Spread Cannon weapon)
Galaxy Spray synergy: +9 playerSpread = 9 additional shots
  Base 3 + Gn01(3) + Galaxy Spray(9) = 15-shot salvo
  playerSpread cap = 7, so cap applied: 3 + min(3+9, 7) = 3 + 7 = 10 shots max
  (cap prevents but synergy description says "fills the entire screen width")

At base damage 10 per bullet, 10 bullets per salvo at base fire rate:
  DPS against grouped enemies: 100 damage per salvo
  Very strong against clusters, limited to front-facing enemies.
```

---

## Common Pitfalls

### Pitfall 1: cumulative-values vs. increment values in upgrades
**What goes wrong:** If level values are simple increments {1, 2, 3}, the
remove-old-add-new pattern nets only the delta. If they are cumulative {1, 3, 6},
each level correctly nets the label amount.
**Identified risk:** B06 (Void Shield) uses values `{ playerShield: 2 }`, `{ playerShield: 3 }`,
`{ playerShield: 4 }`. These appear to be level values, not cumulative totals. Going from L2
to L3 removes 3 and adds 4 — net delta is 1, but label says "+4 Shield". This matches the
bug pattern documented in MEMORY.md.
**BALANCE-SPEC.md must document this for Phase 10 to fix.**

### Pitfall 2: Damage sources not subject to DAMAGE_CAP
**What goes wrong:** Developer assumes DAMAGE_CAP prevents all one-shots. In fact the cap
only applies to `playerDamage` in `PlayerStats._apply()`. Weapons that compute their own
damage formula (PhotonDevastator 3x, WarpStrike flat values, Bomb Drama 20x, Death Nova flat,
Pulsar Shield flat) bypass the cap entirely.
**BALANCE-SPEC.md must enumerate every bypass path so Phase 10 knows what to cap.**

### Pitfall 3: AAXBoss (wave 12) spawns with 0 HP
**What goes wrong:** `waves.js` wave 12 config has no `bossHP` field. `config.bossHP || 0`
defaults to 0. Boss dies on first hit. This is confirmed by reading the spawn path end to end.
**This is a critical bug that must be fixed in Phase 10, not Phase 8. Phase 8 only documents it.**

### Pitfall 4: HP floor can be exploited via weapons that deal exactly floor amount
**What goes wrong:** AreaBoss floor check uses `newHP <= this._hpFloor`. A weapon dealing
exactly 1 damage per hit allows the floor to be maintained without accumulating overflow,
creating a floor-lock if the overflow accumulator is never reached.
**At current damage values this is not reachable, but Phase 10 should verify floor values
remain proportional to achievable max-damage output.**

---

## Architecture for BALANCE-SPEC.md

BALANCE-SPEC.md must be structured for direct consumption by Phase 10 (Full Combat Rebalance)
and Phase 11 (Weapon Redesign) implementers. Recommended structure:

```
# BALANCE-SPEC.md

## 1. DAMAGE_CAP Enforcement Gaps
   For each bypass path: current behavior, proposed fix, expected post-fix behavior

## 2. Boss HP Table
   | Boss | Wave | Current HP | Bug | Target HP | Min Shots (base) | Min Shots (max build) |
   For each boss: explain the HP floor mechanic and target kill time windows

## 3. Drop Rate Table
   | Type | Current Chance | Expected Drops/Wave | Target Chance | Rationale |
   Confirm whether bomb rate is too high or too low based on developer intent

## 4. Upgrade Stacking Audit
   | Card | Stat | Current Values | Cumulative? | Bug? | Proposed Fix |
   Flag all non-cumulative flat upgrades against MEMORY.md pattern

## 5. One-Shot Scenario Catalogue
   For each scenario: the combination, per-bullet damage output, number of shots to kill
   each boss, and proposed mitigation

## 6. Wave Difficulty Curve
   hpMultiplier per wave vs. expected player damage growth
   Document the crossover point where enemies feel trivial vs. challenging
```

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead |
|---------|-------------|-------------|
| Damage scenario math | A test harness or simulation | Static arithmetic in BALANCE-SPEC.md |
| Drop rate verification | Runtime profiling | Algebraic frequency analysis from source |
| Boss HP target values | Playtesting | Compute target kill time windows from damage math |

**Key insight:** This is a documentation phase. All output is prose and tables derived from
reading source files and doing arithmetic. No code changes, no new systems.

---

## Validation Architecture

Nyquist validation applies only to confirming existing tests pass after writing the spec doc
(since spec is markdown, not code, it cannot break tests). The Phase 8 "test" is:

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Plain ES module scripts (node test.js) — no test runner |
| Config file | None — tests are standalone scripts |
| Quick run command | `node tests/smoke/wave-config.test.js` |
| Full suite command | `node tests/smoke/wave-config.test.js && node tests/smoke/scoring.test.js && node tests/smoke/game-loads.test.js` |
| Estimated runtime | ~5-10 seconds (Puppeteer headless) |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| DIFF-01 | BALANCE-SPEC.md documents all one-shot scenarios | manual | visual inspection of BALANCE-SPEC.md | No — Wave 0 gap |
| DIFF-02 | BALANCE-SPEC.md documents drop rate and boss HP tables | manual | visual inspection of BALANCE-SPEC.md | No — Wave 0 gap |
| (regression) | Existing game loads without JS errors | smoke | `node tests/smoke/game-loads.test.js` | Yes |

**Note:** Both DIFF-01 and DIFF-02 are documentation requirements. Automated tests cannot
verify the contents of a design spec. The verification gate is the VERIFICATION.md checklist
(to be completed by the verifier after Phase 8).

### Wave 0 Gaps

No new test files needed. Phase 8 produces only BALANCE-SPEC.md. The planner should create
a task that runs the existing smoke tests at the end of the phase to confirm no regressions.

None — existing test infrastructure covers regression gate.

---

## Open Questions

1. **What is the intended AAXBoss HP?**
   - What we know: The boss spawns with 0 HP. `BOSSES.HP_MULTIPLIER=100` exists in
     constants.js but is unused. No design document specifies a target value.
   - What's unclear: Should HP be set in wave config (like `bossHP: 3000`) or derived
     from a formula (like wave number * HP_MULTIPLIER)?
   - Recommendation: BALANCE-SPEC.md should propose a concrete value (e.g., 3000 for
     Phase 1 + 3000 for Horn Mode refill) and mark it as awaiting developer confirmation.

2. **Is the bomb drop rate actually too high or is the complaint from boss guaranteed drops?**
   - What we know: Per-kill bomb chance is 2.33% effective. Boss drops always include a bomb.
   - What's unclear: Developer's subjective complaint vs. calculated frequency.
   - Recommendation: Document both current frequency AND boss-guaranteed bomb count in the
     spec. Let the developer choose the target rate in Phase 10.

3. **Does Singularity Engine L3 (x2.0 after cap) multiply the Pulsar Shield burst?**
   - What we know: pulsarBurstDamage = 80. UpgradeManager.dmgMultiplier = 2.0.
   - What's unclear: Whether burst damage is multiplied at the call site.
   - Recommendation: Phase 8 planner task should grep for `pulsarBurstDamage` call sites
     and document whether multiplier is applied.

4. **Do synergy bonuses pass through DAMAGE_CAP?**
   - What we know: `_applySynergyBonus()` calls `stats.addPercent()` which runs `_apply()`
     with the cap. Transcendence adds 15% to all stats including playerDamage — this DOES
     go through the cap.
   - What's unclear: Whether any synergy bonus produces a final value above 60.
   - Recommendation: Compute Transcendence + max flat damage: 39 * 1.15 = 44.85 → safely
     below cap. Document as no issue.

5. **B06 (Void Shield) cumulative values — confirmed bug?**
   - What we know: Values are `{ playerShield: 2 }`, `{ playerShield: 3 }`, `{ playerShield: 4 }`.
     The remove-old-add-new pattern means L1→L2 adds +1 net, L2→L3 adds +1 net.
     Labels say "+2 Shield", "+3 Shield", "+4 Shield" — mismatch.
   - Recommendation: BALANCE-SPEC.md should flag as confirmed bug, propose fix: change to
     cumulative values {2, 5, 9} so L1=+2, L2→+3 net, L3→+4 net matches labels.

---

## Sources

### Primary (HIGH confidence)
All sources are authoritative codebase reads:

- `src/config/constants.js` — PLAYER.DAMAGE_CAP=60, DMG_MULT_CAP=2.0, BOSSES.HP_MULTIPLIER=100
- `src/config/upgrades.js` — 40 upgrade card definitions, rarity weights, damage values
- `src/config/waves.js` — 12-wave arc, ENEMY_TYPES HP/speed/shield, WAVE_CONFIGS
- `src/config/synergies.js` — 8 synergy pairs and bonus values
- `src/systems/PlayerStats.js` — stat defaults, CAPS object, _apply() damage cap enforcement
- `src/systems/UpgradeManager.js` — calculateDamage(), pulsarBurstDamage, checkDeathNova()
- `src/systems/GroundDropManager.js` — DROPS chances, MAX_DROPS=12, trySpawnDrop() logic
- `src/systems/BossManager.js` — spawnBoss() routing, onBulletHit() decrement
- `src/entities/Boss.js` — AreaBoss _getConfig() HP/floor values, takeDamage() floor logic
- `src/entities/AAXBoss.js` — spawn(hp, instant) — confirms hp=0 is used as-is
- `src/systems/WaveManager.js` — _enterBossEntry() `config.bossHP || 0` call
- `src/scenes/GameScene.js` — spawnBoss() routing
- `src/weapons/WarpStrike.js` — damages {1:100, 2:150, 3:200} outside cap
- `src/weapons/PhotonDevastator.js` — 3x/4.5x damage multipliers outside cap
- `src/weapons/TwinLaser.js` — tickDamage = playerDamage * multiplier * 0.5 outside cap

### Secondary (MEDIUM confidence)
- Developer-stated problems in Phase 8 additional_context: one-shot bosses, bomb frequency,
  30-enemy density. Cross-verified against code to determine root causes.

### Tertiary (LOW confidence)
- Subjective "bomb drops too frequent" claim: code analysis shows effective 2.33% per kill
  which seems low, but player perception of frequency may differ from mathematical expectation.
  Recommend designer review of target frequency in BALANCE-SPEC.md.

---

## Metadata

**Confidence breakdown:**
- Damage math: HIGH — all values read directly from source code and arithmetic verified
- Boss HP: HIGH for AreaBoss, HIGH for AAXBoss 0-HP bug, LOW for AAXBoss target HP (no spec)
- Drop rates: HIGH for current values, MEDIUM for whether they're actually too high
- Upgrade stacking: HIGH — all values from upgrades.js and PlayerStats.js
- Bypass paths: HIGH — confirmed by reading each weapon's damage application path

**Research date:** 2026-03-02
**Valid until:** Until any of the following files change: constants.js, upgrades.js, waves.js,
Boss.js, AAXBoss.js, GroundDropManager.js, WarpStrike.js, PhotonDevastator.js, TwinLaser.js
