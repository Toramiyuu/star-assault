# BALANCE-SPEC.md
**Phase 8: Balance Audit**
**Date:** 2026-03-02
**Status:** FINAL — consumed by Phase 10 (Full Combat Rebalance) and Phase 11 (Weapon Redesign)

## How to Use This Spec

Phase 10 (Full Combat Rebalance) executors: read Sections 1, 2, 3, 4, and 5. These sections document every value that needs to change in source code — exact file paths, line references, current values, and proposed target values. Section 7 lists the open questions that require developer confirmation before Phase 10 implements fixes.

Phase 11 (Weapon Redesign) executors: read Sections 1 and 5. Section 1 documents which weapon files bypass `DAMAGE_CAP` and where to add cap enforcement. Section 5 enumerates every one-shot scenario by weapon, with classifications indicating whether each scenario is a critical bug, needs a cap, is acceptable, or is by design.

---

## 1. DAMAGE_CAP Enforcement Gaps

**Overview:** `DAMAGE_CAP=60` in `src/config/constants.js` (line 13) is enforced on `playerDamage` in `PlayerStats._apply()` (`src/systems/PlayerStats.js` lines 100–103). This cap prevents the base stat from exceeding 60. However, it does **not** cap per-bullet final damage — multipliers and flat special damages are applied after the cap and bypass it entirely.

**Standard damage path (correct):**
```
PlayerStats._apply() [src/systems/PlayerStats.js line 91]
  val = base * (1 + pct) + flat
  val = Math.min(val, PLAYER.DAMAGE_CAP=60)   ← enforcement point
  scene.playerDamage = val

UpgradeManager.calculateDamage(baseDamage, isCrit) [src/systems/UpgradeManager.js line 399]
  dmg = baseDamage * this.dmgMultiplier       ← POST-CAP multiplier
  if isCrit: dmg *= 2; dmg += critDmgBonus   ← POST-CAP crit
  return Math.round(dmg)                      ← NOT re-capped
```

The following 6 damage sources bypass `DAMAGE_CAP=60`:

| Source | File | Line(s) | Current Behavior | Max Output at DAMAGE_CAP=60 base | Bypasses Cap? | Proposed Fix |
|--------|------|---------|-----------------|----------------------------------|---------------|--------------|
| PhotonDevastator R02 L2+ | `src/weapons/PhotonDevastator.js` | 24–25 | `damage = playerDamage * 3 * 1.5` | 60 * 3 * 1.5 = **270/beam** | YES | Cap final `damage` at `DAMAGE_CAP * 3` or cap boss hit at `DAMAGE_CAP` per application |
| WarpStrike P08 L3 | `src/weapons/WarpStrike.js` | 8, 37, 40 | `this.damages = {1:100, 2:150, 3:200}` applied via `damageEnemiesInRadius()` | **200 flat** (independent of playerDamage) | YES — flat value has no cap | Reduce to `{1:40, 2:60, 3:80}` or apply `Math.min(damage, DAMAGE_CAP)` |
| Bomb Drama | `src/systems/GroundDropManager.js` | 491 | `dmg = (scene.playerDamage \|\| 10) * 20` | 39 * 20 = **780 AoE** (does not hit boss directly) | YES — 20x multiplier | Does not hit boss; for enemies, cap at DAMAGE_CAP * 5 = 300, or reduce multiplier to 5 |
| Death Nova R06 L3 | `src/systems/UpgradeManager.js` | 473–501 | `damage = 80/120/200` applied to `e.getData('hp') - damage` | **200 flat** per chain explosion | YES — flat value, no cap | Reduce to `{40, 70, 100}` or apply `Math.min(damage, DAMAGE_CAP)` |
| Pulsar Shield P07 L3 | `src/scenes/GameScene.js` | 277–281 | `burstDmg = upgradeManager.pulsarBurstDamage` (80) applied via `damageEnemiesInRadius()` | **80 flat** (not multiplied by playerDamage) | YES — flat value, no cap | Reduce to 30/50/60 or scale with `playerDamage * 0.5/1.0/1.5` |
| Singularity Engine R05 + crit cascade | `src/systems/UpgradeManager.js` | 399–409 | `baseDamage * dmgMultiplier * 2 + critDmgBonus` | 39 * 2.0 * 2 + 15 = **93/bullet** (not 60 cap); at DAMAGE_CAP=60: 60 * 2.0 * 2 + 15 = **255/bullet** theoretical | YES — multiplier+crit applied post-cap | Cap `calculateDamage()` return at a max-per-bullet value (e.g., 120) |

**Additional bypass — TwinLaser P01 tick damage:**

| Source | File | Line(s) | Current Behavior | Max Output | Bypasses Cap? | Proposed Fix |
|--------|------|---------|-----------------|------------|---------------|--------------|
| TwinLaser P01 L3 | `src/weapons/TwinLaser.js` | 43–44 | `tickDamage = playerDamage * 1.6 * 0.5` every 100ms | 39 * 1.6 * 0.5 = **31.2/tick = 312 DPS** vs boss | PARTIAL — 0.5 factor keeps it reasonable; at DAMAGE_CAP=60: 60 * 1.6 * 0.5 = 48/tick | Acceptable; document as capped via base stat |

**Note on `damageEnemiesInRadius()` (WeaponManager.js line 184):** This function includes a special case for AAXBoss at line 188–192. WarpStrike and Pulsar Shield burst both route through this function and **do hit the AAXBoss directly**. WarpStrike L3 can deal 200 flat damage to the boss per strike. Pulsar Shield burst can deal 80 flat damage to the boss when player shield breaks near the boss.

---

## 2. Boss HP Table

| Boss | Wave | Current HP | HP Floor | Floor Overflow Needed | Current Bug | Min Shots (base dmg=10) | Min Shots (max build 39dmg, no crit) | Min Shots (max build + Singularity x2.0 + crit, 93/shot) | Target HP | Target Kill Time |
|------|------|-----------|----------|----------------------|-------------|------------------------|--------------------------------------|----------------------------------------------------------|-----------|-----------------|
| boss_01 | 4 | 800 | 200 | 1200 | None | Phase1: 60, Overflow: 120, **Total: 180** | Phase1: 16, Overflow: 31, **Total: 47** | Phase1: 4, Overflow: 13, **Total: ~17** | 800 (no change) | ~8–15s at max build — acceptable |
| boss_02 | 8 | 1500 | 300 | 2000 | None | Phase1: 120, Overflow: 200, **Total: 320** | Phase1: 31, Overflow: 52, **Total: 83** | Phase1: 7, Overflow: 22, **Total: ~29** | 1500 (no change) | ~10–20s at max build — acceptable |
| boss_aax | 12 | **0 (BUG)** | N/A | N/A | **CRITICAL: bossHP absent from waves.js → `config.bossHP \|\| 0` → hp=0 → dies on first hit** | N/A | N/A | N/A | **3000 Phase 1 + 3000 Horn Mode refill — AWAITING DEVELOPER CONFIRMATION** | 10–30s at max build (target) |

### boss_01 Kill Sequence Arithmetic

Source: `src/entities/Boss.js` lines 99–109 (`_getConfig()` for type `boss_01`)

```
maxHP:   800
hpFloor: 200
hpFloorOverflowNeeded: 1200

Phase 1 damage to reach floor: 800 - 200 = 600 damage
At base (10 dmg): 600/10 = 60 shots
At max-no-crit (39 dmg): 600/39 = 16 shots
At max+Sing+crit (93 dmg): 600/93 = 7 shots

Overflow to lift floor: 1200 damage (absorbs without HP change)
At base (10 dmg): 1200/10 = 120 shots
At max-no-crit (39 dmg): 1200/39 = 31 shots
At max+Sing+crit (93 dmg): 1200/93 = 13 shots

After floor lifts: any bullet kills (hp was at floor=200, still 0 HP path)
Total: base 180 shots | max-no-crit 47 shots | max+crit ~20 shots
```

### boss_02 Kill Sequence Arithmetic

Source: `src/entities/Boss.js` lines 111–120 (`_getConfig()` for type `boss_02`)

```
maxHP:   1500
hpFloor: 300
hpFloorOverflowNeeded: 2000

Phase 1 to floor: 1500 - 300 = 1200 damage
At base (10): 120 shots | At max-no-crit (39): 31 shots | At max+crit (93): 13 shots

Overflow: 2000 damage
At base (10): 200 shots | At max-no-crit (39): 52 shots | At max+crit (93): 22 shots

Total: base 320 shots | max-no-crit 83 shots | max+crit ~35 shots
```

### boss_aax Bug Documentation

Source: `src/config/waves.js` lines 221–226

```javascript
// ── Wave 12: boss_aax (Final Boss Alex) ───────────────────────────────────────
{
  waveNum: 12,
  boss: 'boss_aax',
  duration: 0,
  enemies: [],
  // NOTE: bossHP field is ABSENT
}
```

Source: `src/systems/WaveManager.js` line 262

```javascript
this.scene.spawnBoss?.(config.boss, config.bossHP || 0);
//                                  ↑ config.bossHP is undefined → 0 is passed
```

Source: `src/entities/AAXBoss.js` lines 87–91

```javascript
spawn(hp, instant) {
  this.active = true;
  this.hp = hp;      // hp = 0 ← BOSS STARTS DEAD
  this.maxHP = hp;   // maxHP = 0
  ...
}
```

Source: `src/entities/AAXBoss.js` line 483

```javascript
if (this.hp <= 0) this.defeat();
// First bullet hit: this.hp -= damage → hp negative → defeat() immediately called
```

**Proposed fix (requires developer confirmation):**
- Add `bossHP: 3000` to wave 12 config in `src/config/waves.js`
- Horn Mode: `_startHornMode()` sets `boss.hp = boss.maxHP` — with fix (`maxHP=3000`), Horn Mode correctly refills to 3000
- At max-build no-crit (39 dmg): ~77 shots to defeat; at max+Singularity+crit (93/shot): ~33 shots
- Boss survives at least 5–10 seconds against any build — satisfies "10–30 second kill time" target
- **AWAITING DEVELOPER CONFIRMATION: Is 3000+3000 the right target? Should HP scale with the unused `BOSSES.HP_MULTIPLIER=100` constant?**

---

## 3. Drop Rate Table

Source: `src/systems/GroundDropManager.js` lines 12–19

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

**How rolls work:** Independent sequential checks in order: heart, shield, bomb, magnet, boost, elite_shard. First passing check produces a drop and exits. Bomb is 3rd in the sequence.

| Type | Raw Chance | Effective Chance (sequential — bomb must survive heart+shield misses) | Expected Drops Per 75s Wave (est. 100 kills) | Boss Guaranteed? | Elite Multiplier | Target Chance | Rationale |
|------|-----------|---------------------------------------------------------------------|----------------------------------------------|-----------------|-----------------|---------------|-----------|
| heart | 3.0% | 3.0% (1st check) | ~3 drops | YES (spawnBossDrops) | 2x = 6.0% | 3.0% | Already tuned |
| shield | 4.0% | 0.97 * 4.0% = 3.88% (misses heart) | ~3.9 drops | YES (spawnBossDrops) | 2x = 7.76% | 4.0% | Already tuned |
| bomb | 2.5% | 0.97 * 0.96 * 2.5% = **2.33%** | **~2.3 bombs per 75s wave** | YES (spawnBossDrops) | 2x = 4.66% | 0.8%–1.0% | Reduce per Phase 10 target |
| magnet | 2.0% | 0.97 * 0.96 * 0.975 * 2.0% ≈ 1.82% | ~1.8 drops | NO | 2x = 3.64% | 2.0% | Acceptable |
| boost | 3.0% | 0.97 * 0.96 * 0.975 * 0.98 * 3.0% ≈ 2.67% | ~2.7 drops | NO | 2x = 5.34% | 3.0% | Acceptable |
| elite_shard | 2.0% | Sequential after all above (low) | Variable | NO | Elite only | 2.0% | Acceptable |

**MAX_DROPS=12** (line 24): Caps total simultaneous drops on screen — natural throttle that prevents accumulation during dense waves.

### Bomb Rate Reconciliation

**Current rate:** ~2.33% effective per-kill bomb chance. At 100 kills per 75s wave: ~2.3 bombs from enemy kills + 1 guaranteed from boss drops = **~3.3 bombs per boss wave**.

**Phase 10 requirement states:** "at most once every 12s" = ~6.25 bombs per 75s wave. This is **more bombs than current**, not fewer.

**RECONCILIATION QUESTION FOR DEVELOPER:** The Phase 10 spec says "at most once every 12s" which implies ~6 per wave. But developer reported bombs feel "too frequent." These contradict each other. Possible causes:
1. Developer's subjective experience is from boss-wave guaranteed drops (3 bosses at waves 4/8/12 each guarantee 1 bomb)
2. Elite enemies with 2x multiplier push effective rate higher during elite-dense waves
3. The "once every 12s" requirement was aspirational / a ceiling, not a floor

**Recommendation for Phase 10:** Do NOT reduce per-kill bomb chance below 2.5% (already low). Instead, consider removing bomb from `spawnBossDrops()` (`src/systems/GroundDropManager.js` line 89) or restricting guaranteed boss bomb to one specific boss. Developer confirmation required.

---

## 4. Upgrade Stacking Audit

### 4a. Cumulative-Values Pattern

**Background:** The `_removeUpgradeValues()` / `_applyUpgradeValues()` pattern in `UpgradeManager.js` (lines 186–196) means that upgrading from L1 to L2 removes the L1 value and adds the L2 value. The **net delta** is `L2 value - L1 value`. If upgrade values are simple increments `{1, 2, 3}`, L1→L2 nets only `+1`, not `+2`. If values are cumulative totals `{1, 3, 6}`, L1→L2 nets `3-1=+2`, matching the label. All flat upgrades must use cumulative totals.

| Card ID | Card Name | Stat | Current Values (L1/L2/L3) | Net Delta (L1→L2 / L2→L3) | Cumulative? | Bug? | Proposed Fix |
|---------|-----------|------|--------------------------|--------------------------|------------|------|--------------|
| G02 | Targeting Lens | playerDamage | 1 / 2 / 4 | +1 / +2 | YES — cumulative totals | NO | No change needed |
| Gn02 | Overcharged Cell | playerDamage | 3 / 6 / 10 | +3 / +4 | YES — cumulative totals | NO | No change needed |
| Gn03 | Combat Stims | playerFireRate | 0.2 / 0.4 / 0.6 | +0.2 / +0.2 | YES — cumulative totals | NO | No change needed |
| Gn04 | Micro Shield | playerShield | 1 / 3 / 6 | +2 / +3 | YES — cumulative totals (fixed in Phase 7) | NO | Already fixed |
| G03 | Reactor Tick | playerCooldown | 0.05 / 0.10 / 0.15 | +0.05 / +0.05 | YES — cumulative totals | NO | No change needed |
| G04 | Gravity Coil | playerMagnet | 20 / 40 / 60 | +20 / +20 | YES — cumulative totals | NO | No change needed |
| Gn05 | Lucky Stars | playerCrit | 0.05 / 0.10 / 0.15 | +0.05 / +0.05 | YES — cumulative totals | NO | No change needed |
| Gn06 | Ion Refractor | playerPierce | 1 / 2 / 3 | +1 / +1 | YES — cumulative totals | NO | No change needed |
| Gn08 | Max HP Upgrade | playerMaxHP | 1 / 2 / 3 | +1 / +1 | YES — cumulative totals | NO | No change needed |
| B05 | Chrono Capacitor | playerCooldown | 0.20 / 0.35 / 0.50 | +0.15 / +0.15 | YES — cumulative totals | NO | No change needed |
| **B06** | **Void Shield** | **playerShield** | **2 / 3 / 4** | **+1 / +1** | **NO — simple increments** | **YES — BUG** | **Change to {2, 5, 9}: net L1=+2, L2→+3, L3→+4** |
| P06 | Dark Matter Core | playerDamage + playerFireRate | 5 / 10 / 15 (dmg) + 0.3 / 0.6 / 1.0 (rate) | +5 / +5 (dmg) + 0.3 / 0.4 (rate) | YES — cumulative totals (fixed in Phase 7) | NO | Already fixed |
| G06 | Lucky Charm | playerLuck | 2 / 4 / 7 | +2 / +3 | YES — cumulative totals | NO | No change needed |

**B06 Void Shield Bug Detail (Source: `src/config/upgrades.js` lines 238–241):**

```javascript
// CURRENT (BUG):
levels: [
  { label: '+2 Shield, recharge 8s', values: { playerShield: 2 } },   // L1: net +2 ✓
  { label: '+3 Shield, recharge 6s', values: { playerShield: 3 } },   // L2: net +1 ✗ (label says +3)
  { label: '+4 Shield, recharge 4s', values: { playerShield: 4 } },   // L3: net +1 ✗ (label says +4)
],

// PROPOSED FIX (cumulative totals):
levels: [
  { label: '+2 Shield, recharge 8s', values: { playerShield: 2 }, rechargeTime: 8000 },   // net +2
  { label: '+3 Shield, recharge 6s', values: { playerShield: 5 }, rechargeTime: 6000 },   // net +3
  { label: '+4 Shield, recharge 4s', values: { playerShield: 9 }, rechargeTime: 4000 },   // net +4
],
```

Note: After fix, B06 L3 + Gn04 L3 = base 1 + B06(4 net) + Gn04(6 net - 1 start = 5 net) = 10 total, capped at playerShield cap=8. This is acceptable.

### 4b. Fire Rate Stacking

Source: `src/systems/PlayerStats.js` (CAPS object, line 18–30), `src/config/upgrades.js` (Gn03, P06)

```
Base playerFireRate: 1.0
Gn03 L3 (Combat Stims): +0.6 → total 1.6
P06 L3 (Dark Matter Core): +1.0 → total 2.6
Kill streak bonus: +2.5% per kill, max +50% = +1.3 at 20-kill streak
  Combined: 2.6 + 1.3 = 3.9 (streak bonus is additive flat, not multiplicative)

playerCooldown cap: 0.60 = 60% cooldown reduction
Combined effective rate: 3.9 / (1 - 0.6) = 9.75 effective, but playerFireRate caps at 8.0

Maximum achievable: 8.0 (capped) → cap is effective
```

**Finding:** No stacking issue. Fire rate cap of 8.0 is enforced in `PlayerStats._apply()` and prevents runaway stacking.

### 4c. Shield Stacking

Source: `src/systems/PlayerStats.js` (CAPS: playerShield=8), `src/config/upgrades.js` (Gn04, B06)

```
Default playerShield: 1
Gn04 L3 (Micro Shield, cumulative values 1/3/6):
  L1: +1 (total 2), L2: net +2 (total 3), L3: net +3 (total 4) — 4 shield total with Gn04 only

B06 L3 (Void Shield, CURRENT BUG values 2/3/4):
  L1: +2 (total 6), L2: net +1 (bug, total 7), L3: net +1 (bug, total 8)

B06 L3 (Void Shield, PROPOSED FIX values 2/5/9):
  L1: +2 (total 6), L2: net +3 (total 9 → capped at 8), L3: net +4 (total 12 → capped at 8)

Max effective shield: 8 (capped at playerShield cap=8) regardless of fix
```

**Finding:** Shield stacking is bounded by `playerShield cap=8`. Void Shield recharges to full every 4s (L3) — this is very strong but intentionally designed. Developer reduced default shield from 3 to 1 to compensate.

---

## 5. One-Shot Scenario Catalogue

Scenarios that can near-instantly or instantly defeat a boss:

| Scenario | Cards Required | Per-Shot/Tick Damage | Shots to Kill boss_01 (800HP+floor) | Shots to Kill boss_02 (1500HP+floor) | AAXBoss (post-fix 3000 HP) | Classification |
|----------|---------------|---------------------|-------------------------------------|--------------------------------------|---------------------------|----------------|
| **AAXBoss 0-HP Bug** | Any single bullet | Any damage | N/A | N/A | **1 bullet = instant kill** | **CRITICAL BUG** |
| PhotonDevastator R02 L2 vs AAXBoss | R02 (L2) | 60 * 3 * 1.5 = **270/beam** | Does not damage AreaBoss directly | Does not damage AreaBoss directly | 3000/270 = **12 beams** (~30s at 2.5s interval) | ACCEPTABLE (post-fix) |
| Singularity Engine + crit cascade | R05 L2 + B08 L3 + Gn05 L3 | 39 * 2.0 * 2 + 15 = **93/bullet** | Phase1:7, Overflow:13 = ~20 shots | Phase1:13, Overflow:22 = ~35 shots | 3000/93 = ~32 shots | ACCEPTABLE — not one-shot |
| Death Nova R06 L3 chain | R06 L3 | **200 flat AoE** per chain | Not applicable to boss directly (enemies.getChildren() only, see UpgradeManager.js line 484) | Not applicable | Not applicable | BY DESIGN — enemy-only AoE; does NOT hit bosses |
| Bomb Drama at max density | Ground drop | 39 * 20 = **780 AoE** within 180px (GroundDropManager.js line 491) | Does NOT hit boss — scene.enemies.getChildren() only | Does NOT hit boss | Does NOT hit boss | ACCEPTABLE — wave clear only |
| WarpStrike P08 L3 vs AAXBoss | P08 L3 | **200 flat** via damageEnemiesInRadius → hits aaxBoss | Hits AreaBoss only via physics overlap — WarpStrike does NOT route through AreaBoss.takeDamage() | Same | 3000/200 = **15 strikes** (~75s at 5s interval) | NEEDS CAP — 200 is too high flat damage; reduce to 80 |
| Pulsar Shield P07 L3 on shield break vs AAXBoss | P07 L3 | **80 flat** via damageEnemiesInRadius → hits aaxBoss | Via damageEnemiesInRadius — not AreaBoss.takeDamage() | Same | 3000/80 = 38 bursts (player must break shield 38 times — impractical) | ACCEPTABLE — requires repeated shield breaks |
| TwinLaser P01 L3 DPS | P01 L3 | 39 * 1.6 * 0.5 = **31.2/tick** = 312 DPS | Does NOT damage AreaBoss directly — only aaxBoss.hp (TwinLaser.js lines 91–101) | Same — boss-type dependent | 3000 HP / 312 DPS = **~9.6 seconds** | NEEDS CAP — 9.6s is fast; cap tick at DAMAGE_CAP * 0.5 = 30 |
| Cosmic: SUPERNOVA FORM Au02 | Au02 | +500% playerDamage → 39 * 6.0 = 234, capped at DAMAGE_CAP=60... wait: `stats.addPercent('playerDamage', 5.0)` → 10 * 6.0 = 60, base 10 + 50% = 60 → exactly at cap | 60/60 = 1 shot per normal enemy; boss needs floor traversal | Same | 3000/60 * 2.0 Sing * 2 crit + 15 = 255/shot; 3000/255 = 12 shots | BY DESIGN — cosmic card, 20s duration |

**Key Finding — Death Nova vs Boss:** `checkDeathNova()` in `UpgradeManager.js` line 484 iterates `this.scene.enemies.getChildren()` — this is the regular enemies group, not the boss. Death Nova does **NOT** apply to bosses. Classification: BY DESIGN.

**Key Finding — WarpStrike vs AreaBoss:** `WarpStrike.fire()` calls `manager.damageEnemiesInRadius()` which checks `this.scene.boss?.aaxBoss?.sprite === e` (WeaponManager.js line 188). This routes to `aaxBoss.hp -= damage` — it hits AAXBoss but NOT AreaBoss (boss_01/boss_02), which uses Phaser physics overlap. WarpStrike L3 (200 flat) hitting the AAXBoss post-fix (3000 HP) takes 15 strikes at 5s interval = 75s. Not a one-shot but still bypasses DAMAGE_CAP.

---

## 6. Wave Difficulty Curve

Source: `src/config/waves.js` (WAVE_CONFIGS, ENEMY_TYPES), `src/systems/WaveManager.js` (ENEMY_SCALES)

**Enemy base HP values:**
- grunt: 20 HP
- zigzagger: 30 HP
- diver: 40 HP
- formation_leader: 80 HP (+ 2 shield absorbs)
- bomber: 100 HP (+ 2 shield absorbs)

**hpMultiplier application:** Applied to base HP at spawn. Elite modifier (8% chance) = 2.5x HP on top of wave multiplier.

| Wave | hpMultiplier | Grunt Effective HP | Formation Leader Effective HP | Bomber Effective HP | Min Shots (grunt, base 10dmg) | Min Shots (grunt, max-no-crit 39dmg) | Notes |
|------|-------------|-------------------|-------------------------------|--------------------|-----------------------------|---------------------------------------|-------|
| 1 | 1.0 | 20 | N/A | N/A | 2 | 1 | Grunts only |
| 2 | 1.1 | 22 | N/A | N/A | 3 | 1 | +10% rushers |
| 3 | 1.2 | 24 | N/A | N/A | 3 | 1 | + Zigzaggers |
| 4 | BOSS | — | — | — | — | — | boss_01 |
| 5 | 1.4 | 28 | N/A | N/A | 3 | 1 | + Divers |
| 6 | 1.6 | 32 | 128 | N/A | 4 | 1 | + Formation Leaders |
| 7 | 1.8 | 36 | 144 | 180 | 4 | 1 | + Bombers; all 5 types |
| 8 | BOSS | — | — | — | — | — | boss_02 |
| 9 | 2.0 | 40 | 160 | 200 | 4 | 2 | Heavy leader + bomber |
| 10 | 2.1 | 42 | 168 | 210 | 5 | 2 | |
| 11 | 2.2 | 44 | 176 | 220 | 5 | 2 | Max density (45 minAlive) |
| 12 | BOSS | — | — | — | — | — | boss_aax |

**Crossover point analysis:**

At base player damage (10), grunts take 2–5 shots across all waves. Grunt HP scales from 20 to 44 (2.2x), but player upgrades can reach 39 damage (3.9x base) by wave 7+. Grunts become 1-shot at any meaningful build. Formation leaders (80 HP * 1.6 = 128 HP at wave 6) start requiring 4+ shots at base damage but 1-4 shots at upgraded damage — they never feel truly tanky.

**Player expected damage by wave (rough estimate based on upgrade frequency):**
- Wave 1: 10 base
- Wave 3: 13–20 (1-2 upgrades)
- Wave 5–7: 20–35 (3-5 upgrades)
- Wave 9–11: 35–45 (near cap, Transcendence possible)

**Finding:** The wave HP multiplier curve (1.0→2.2 over 11 waves) is a 2.2x increase. Player damage can grow 3.9x (base 10 → max 39). Player damage outpaces enemy HP scaling after wave 5, meaning the game becomes easier to clear in later normal waves once upgrades accumulate. This is mitigated by density (45 minAlive, 350ms spawn interval at wave 11) — enemies overwhelm through numbers, not individual toughness.

**Recommendation for Phase 10:** HP multipliers are acceptable. The difficulty driver in late waves should be density and elite enemies (2.5x HP, 8% chance) rather than base HP inflation. Document as intentional design.

---

## 7. Open Questions for Developer

These items require design decisions, not just code fixes. Phase 10 executors must get developer confirmation before implementing.

1. **AAXBoss target HP (proposed 3000+3000):** The proposed value is 3000 HP for Phase 1 and 3000 HP refill on Horn Mode entry. Rationale: at max-build no-crit (39 dmg), takes ~77 shots; at max+Singularity+crit (93/shot), takes ~33 shots; with PhotonDevastator (270/beam), takes ~12 beams at 2.5s = ~30 seconds. Is 3000+3000 the correct target, or should it use `BOSSES.HP_MULTIPLIER=100` (exists in constants.js but currently unused)?

2. **Bomb drop rate — is the complaint about boss guaranteed drops?** Current per-kill bomb rate is ~2.33% effective (~2.3 bombs per 75s wave). The Phase 10 requirement says "at most once every 12s" which implies ~6 per wave — MORE than current. Developer said bombs feel "too frequent." Possible cause: boss guaranteed drops add 1 bomb per boss (waves 4/8/12). Should the fix be removing bomb from `spawnBossDrops()` rather than reducing per-kill chance?

3. **Death Nova chain — confirmed does NOT apply to bosses.** `checkDeathNova()` iterates `scene.enemies.getChildren()` (not boss sprite). No action needed for boss balance. Confirm this is correct behavior — or should Death Nova deal reduced damage to bosses?

4. **WarpStrike L3 hits AAXBoss (200 flat via damageEnemiesInRadius):** This bypasses DAMAGE_CAP. At 3000 HP boss, WarpStrike L3 every 5s = 200 DPS which is significant but not a one-shot. Proposed: reduce WarpStrike damage to `{40, 60, 80}` to scale with DAMAGE_CAP. Developer should confirm whether WarpStrike is intended as a boss damage tool.

5. **PhotonDevastator damage vs AAXBoss (270/beam):** At post-fix 3000 HP, PhotonDevastator L2 at 270/beam takes ~12 beams (~30 seconds). Is this acceptable as a "power weapon" that bypasses the per-bullet cap? Or should it be capped at `playerDamage * 3` (no L2 1.5x multiplier) = 117/beam, taking 26 beams (~65 seconds)?

---

## Appendix: Stat Caps Reference

Source: `src/systems/PlayerStats.js` lines 18–30

| Stat | Default | Cap |
|------|---------|-----|
| playerDamage | 10 | 60 (DAMAGE_CAP) |
| playerFireRate | 1.0 | 8.0 |
| playerSpeed | 450 | 700 |
| playerShield | 1 | 8 |
| playerMaxHP | 5 | 10 |
| playerMagnet | 80 | 400 |
| playerCrit | 0.05 | 0.80 |
| playerPierce | 0 | 5 |
| playerSpread | 0 | 7 |
| playerCooldown | 0 | 0.60 |
| playerBlastArea | 1.0 | 2.5 |
| playerLifeSteal | 0 | 0.30 |

Note: `playerDamage` appears twice — it is also subject to CAPS (same value as DAMAGE_CAP=60). Both caps are enforced in the same `_apply()` loop (lines 96–103). The DAMAGE_CAP is the authoritative cap for player damage.

---

## Appendix: Synergy Bonus Cap Status

Source: `src/config/synergies.js` — Transcendence synergy: `allStatsPercent: 0.15` (15% to all stats)

At max flat damage (39) with Transcendence: `39 * 1.15 = 44.85 → ~45`. Below DAMAGE_CAP=60. **No cap violation from Transcendence synergy.** All other synergies are special passives, not flat damage bonuses.
