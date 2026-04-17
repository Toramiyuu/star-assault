# Balance Audit — 2026-04-17

**Scope:** Star Assault (Phaser 3, JavaScript). Source tables extracted live from
`src/config/weapons.js`, `src/config/waves.js`, `src/config/upgrades.js`,
`src/config/shipEvolution.js`, `src/entities/FiggyKunBoss.js`,
`src/entities/VoidWalkerBoss.js`, `src/entities/AAXBoss.js`.
Base DPS/EHP/TTK regenerated with `node calculate_dps.mjs`, `calculate_ehp.mjs`,
`calculate_combined_dps.mjs`.

---

## Summary

- **Weapons flagged:** 3 underpowered (W28, W06, W20), 1 overpowered at L1 (W23), 1 overpowered at L4 (W14)
- **Waves flagged:** 0 trivial, 2 potentially-stuck at max-level worst-case (wave 10, wave 11)
- **Upgrades flagged:** 2 dead (`STAT_CRIT`, `STAT_LIFESTEAL`), 1 dominated (`STAT_SPD` vs `STAT_DMG`)
- **Boss TTK outliers:** ALL THREE MAIN BOSSES — undershoot target bands by 3x–10x
- **CRITICAL BUG:** FiGGY-KUN `bossHP=800` in `waves.js` is ignored; entity hardcodes `1400`. Two sources of truth disagree.

---

## 1. Weapon DPS Table (base, `dmg / interval`)

| Weapon            | L1    | L2    | L3    | L4     | Rarity  |
|-------------------|-------|-------|-------|--------|---------|
| W01 Pulse Ring    | 10.00 | 22.73 | 50.00 | 91.67  | common  |
| W06 Tracker Bolts | 4.44  | 7.89  | 16.67 | 36.36  | common  |
| W10 Railgun       | 10.71 | 25.00 | 59.38 | 116.67 | rare    |
| W14 Plasma Whip   | 20.00 | 44.71 | 92.31 | 180.00 | common  |
| W18 Ricochet      | 13.33 | 26.67 | 53.33 | 92.86  | common  |
| W20 Arc Discharge | 6.67  | 13.79 | 27.27 | 47.06  | rare    |
| W23 Orbital Drones| 34.21 | 50.00 | 71.05 | 100.00 | epic    |
| W28 Nova Bomb     | 1.92  | 4.19  | 8.24  | 13.33  | common  |
| W32 Frost Pulse   | 20.00 | 30.00 | 40.00 | 50.00  | epic    |
| **Median**        | 10.71 | 25.00 | 50.00 | 91.67  | —       |

**Outlier flags (|x − median| / median):**

| Weapon | L1 ratio | L4 ratio | Verdict |
|---|---|---|---|
| W28 Nova Bomb | 0.18x | 0.15x | **UNDERPOWERED (6x below median)** at every level |
| W06 Tracker Bolts | 0.41x | 0.40x | **UNDERPOWERED (2.4x below)** every level |
| W20 Arc Discharge | 0.62x | 0.51x | **Borderline under** (rare rarity offsets slightly) |
| W32 Frost Pulse | 1.87x | 0.55x | Weak at L4 — scaling plateaus |
| W23 Orbital Drones | 3.20x | 1.09x | **OVERPOWERED at L1** (epic but dominates early) |
| W14 Plasma Whip | 1.87x | 1.96x | **Borderline OP at L4** (common rarity makes it a meta pick) |

---

## 2. Effective DPS (with known modifiers)

Base DPS ignores pierce, AoE, and uptime. Adjustments applied per the skill's Step 3 rules:

| Weapon | Multiplier | Effective L1 | Effective L4 | Notes |
|---|---|---|---|---|
| W01 Pulse Ring | × 2 pierce × ~2 targets per ring pulse = ×4 | 40 | 366 | 360° ring, cap 400px — saturates in density |
| W06 Tracker | × 1 (homing, single target) | 4.4 | 36.4 | L4 split-on-kill adds ~+30% in horde → ~47 |
| W10 Railgun | × pierce-all (estimate 3 targets avg) | 32.1 | 350 | Lock-on + pierce-all is massive in lines |
| W14 Plasma Whip | × ~3 arc targets | 60 | 540 | 3x shield damage is a further mult vs shielded enemies |
| W18 Ricochet | × pierce-all × bounce chain (1.5 avg hits) | 20 | 139 | +10% per bounce compounds |
| W20 Arc Discharge | × 4–7 chains | 26.7 → 47 L1 | 188 → 329 L4 | Continuous uptime; chain count is the DPS |
| W23 Orbital Drones | × 100% uptime × 2–5 orbs | 34.2 (2 orbs) | 100 (5 orbs) | Contact-only; requires enemy in orbit radius |
| W28 Nova Bomb | × 5 ticks (2.5s/0.5) × ~3 enemies in zone = ×15 | 28.8 | 200 | Still worst at L1–L2; competitive at L4 IF density ≥3 |
| W32 Frost Pulse | × ~4 enemies in pulse × shatter chains | 80 | 200 | Great early, falls off late due to fixed 0.5s interval |

**Verdict:** once AoE multipliers are applied, W28 closes the gap at L3-L4 in dense waves but remains unplayable at L1 (wave 1–4, 1.92 base DPS = 7× slower than median to clear a wave 1 grunt).

---

## 3. Wave EHP and TTK

### Wave EHP (from `calculate_ehp.mjs`)

| Wave | Total EHP | Notes |
|---|---|---|
| 1  | 600    | 40 grunts × 15 hp × 1.0 |
| 2  | 907.5  | +1.1 mult |
| 3  | 1,253  | +1.3 mult |
| 4  | —      | BOSS: FiGGY-KUN |
| 5  | 1,436  | post-boss ramp |
| 6  | 1,841  | +crimson |
| 7  | 3,146  | +bombers, 2.2× mult |
| 8  | —      | BOSS: AreaBoss 1500HP |
| 9  | 4,746  | +sentinels |
| 10 | 5,808  | |
| 11 | 8,189  | peak — 3.8× mult |
| 12 | —      | BOSS: VoidWalker/AAX |

### TTK regression (base DPS, single-weapon, ignoring AoE)

Selected cells from `balance_table.md` (regenerated this run). Highlighted rows where TTK > 60s at max level OR < 5s at level 1:

| Wave | Weapon | L1 | L4 | Flag |
|---|---|---|---|---|
| 1  | W28 | 450s | 65s   | L4 > 60s — **STUCK with only this** |
| 11 | W28 | 6141s | 895s | unplayable single-weapon |
| 11 | W06 | 955s  | 182s | worst single-weapon clear |
| 11 | W20 | 2047s | 246s | rare rarity but too slow |
| 11 | W32 | 409s  | 164s | epic rarity — expected better |

With the combined-DPS worst case (3 slots × L4 = W28+W06+W32 = 99.7 DPS), wave 11 clears in **82s** — playable but unfun; a player unlucky with upgrade picks hits a soft wall.

With best 3 (W14+W10+W23 = 396.67 DPS combined), wave 11 clears in **20.6s** — within target.

No waves are trivial (<5s at any L1 weapon). Wave 1 at W23 L1 = 17.5s (fastest).

---

## 4. Combined DPS by Ship Level (from `combined_dps.json`)

| Ship Lvl | Slots | Max Weapon Lvl | avgDPS | minDPS | maxDPS |
|---|---|---|---|---|---|
| 1 | 1 | 1 | 13.5  | 1.9   | 34.2  |
| 2 | 2 | 2 | 50.0  | 12.1  | 94.7  |
| 3 | 2 | 3 | 92.9  | 24.9  | 163.4 |
| 4 | 3 | 3 | 139.4 | 52.2  | 222.7 |
| 5 | 3 | 4 | 242.6 | 96.8  | 396.7 |
| 6 | 3 | 4 | 242.6 | 96.8  | 396.7 |

Lvl 5 and Lvl 6 are **identical** — Lvl 6 unlocks no new slots or weapon level, only a cosmetic/narrative change. This is a **dead evolution tier** from a combat-balance standpoint (`src/config/shipEvolution.js:46–53`).

---

## 5. Boss TTK (the biggest finding)

Formula: `boss_HP / combined_avgDPS_at_ship_level_for_that_wave`.

| Boss | Wave | Ship Lvl | Actual HP | Computed TTK | Target | Delta |
|---|---|---|---|---|---|---|
| FiGGY-KUN | 4 | 2 (trigger: wave 5 → 3, so wave 4 = still 2) | **1400** (entity) | **28.0s** | 30–60s | −7% — **OK** |
| FiGGY-KUN | 4 | 2 | **800** (config) | 16.0s | 30–60s | **−47% UNDERSHOOT** |
| AreaBoss (boss_02) | 8 | 4 (trigger: wave 7→4) | 1500 | **10.8s** | 45–90s | **−76% CRITICAL UNDERSHOOT** |
| VoidWalker (final) | 12 | 6 | 2200 | **9.1s** | 90–180s | **−90% CRITICAL UNDERSHOOT** |
| AAXBoss (final alt) | 12 | 6 | (grep: `this.hp = hp` set by caller; `waves.js` passes 2200) | 9.1s | 90–180s | **−90%** |

**Critical finding 1:** FiGGY-KUN has TWO conflicting HP values — `src/config/waves.js:135` says `bossHP: 800`, `src/entities/FiggyKunBoss.js:48-49` hardcodes `maxHP = 1400`. `WaveManager.js:695` calls `spawnBoss(config.boss, config.bossHP || 0, ...)` — the BossManager may or may not override the entity's hardcoded value depending on path (`_startFiggyFightFromGate` uses the entity constructor default). This is a **data-integrity bug**, not just a balance issue.

**Critical finding 2:** At max player power (ship lvl 6, combined 242 avgDPS, 396 maxDPS), the final boss at 2200 HP lasts 5.5–9s. That is a 10× miss against the 90–180s target band from the skill spec. Either boss HP must multiply by ~10× for the final fight, or the target band needs updating.

---

## 6. Upgrade Value Ratios

Passive upgrades only (weapon upgrades are already covered above). For an average build with combined DPS ≈ 150 at ship lvl 4:

| Upgrade | Max gain | Rarity weight | Δ per level (avg) | delta_DPS | value_ratio | Verdict |
|---|---|---|---|---|---|---|
| STAT_DMG (+damage) | +60% | 12 | +20% | 30 | **2.50** | Best passive |
| STAT_HP (+maxHP) | +45% | 12 | +15% | — (EHP, not DPS) | N/A | Essential |
| STAT_SPD (+speed) | +30% | 10 | +10% | ~5 (dodge value) | 0.50 | Weak in offensive comp |
| STAT_SHIELD | +75% | 8 | +25% | EHP only | N/A | Good for EHP |
| **STAT_CRIT** | +15% crit | 8 | +5% | 150 × 0.05 × (2-1) = 7.5 | **0.94** | Below DMG at equal rarity |
| **STAT_LIFESTEAL** | +6% | 4 | +2% | 150 × 0.02 = 3 heal/s | 0.75 | **Epic rarity, mid gain → DEAD** |

**Findings:**

- **STAT_CRIT (`upgrades.js:200-212`)** caps at +15% crit but default `critMult` is never defined in `constants.js` — effective crit multiplier is 2x (standard assumption), giving an effective +15% DPS. `STAT_DMG` gives +60%. **At equal rarity (both 8 and 12), DMG strictly dominates CRIT 4:1.** Additionally, `needsWeapon: ['W01', 'W06', 'W10', 'W18']` gates it to 4 of 9 weapons — a player not running any of these sees CRIT as a dead card.
- **STAT_LIFESTEAL (`upgrades.js:214-224`)** is **epic rarity** (rarity weight 4) but only heals 2%/4%/6% of damage. At combined DPS ≈ 150, that's 3/6/9 HP/s — paltry compared to STAT_HP's +45% max HP. **Dominated by STAT_HP at lower rarity.**
- **STAT_SPD** gives only 10%/20%/30% and has no interaction with DPS — in a survivors-style game with a 4x enemy density cap, speed is less valuable than damage that clears the density.

**Rarity-weight sanity:** `RARITY_WEIGHTS = { common: 10, rare: 6, epic: 3 }` (upgrades.js:14). Epic upgrades are 3.3× rarer than common — LIFESTEAL at 4 HP/s is not 3× more impactful than STAT_HP at +45% max. Inversion.

---

## 7. Economy Curve

Credit rewards from `src/config/waves.js` (per-enemy comments) + `bossCredit`:

| Wave | Earned (wave) | Cumulative | Notes |
|---|---|---|---|
| 1  | 400   | 400    | 40 grunts × 10 CR |
| 2  | 600   | 1,000  | |
| 3  | 800   | 1,800  | |
| 4  | 200   | 2,000  | FiGGY-KUN defeat bonus |
| 5  | 990   | 2,990  | |
| 6  | 950   | 3,940  | |
| 7  | 1,320 | 5,260  | |
| 8  | 400   | 5,660  | AreaBoss defeat bonus |
| 9  | 1,544 | 7,204  | |
| 10 | 1,620 | 8,824  | |
| 11 | 1,896 | 10,720 | |
| 12 | 800   | 11,520 | final boss |

**Findings:**

- **Boss rewards lag horde rewards.** Wave 4 boss (200 CR) < wave 3 horde (800). Wave 8 boss (400 CR) < wave 7 horde (1320). Bosses should feel lucrative given the risk — they currently feel like a _penalty_ wave (no elite bonuses, no horde clear).
- Shop/scrapyard prices were not grepped in this pass (requires `src/ui/ScrapyardPanel.js` and `src/entities/MerchantShip.js` price-table extraction — out of scope for this audit without their exports). **Follow-up action:** verify that cumulative credits at wave 5–6 allow at least one meaningful scrapyard purchase.

---

## 8. Power-Spike Map

`combined_avgDPS / wave_EHP` across waves (using ship level active at that wave per `EVOLUTION_TRIGGERS`):

| Wave | Ship Lvl | avg combined DPS | Wave EHP | DPS/EHP ratio |
|---|---|---|---|---|
| 1  | 1 | 13.5  | 600   | 0.0225 |
| 2  | 2 | 50.0  | 907.5 | 0.0551 ← **+2.45× spike** |
| 3  | 2 | 50.0  | 1,253 | 0.0399 |
| 5  | 3 | 92.9  | 1,436 | 0.0647 ← **+1.62× spike** |
| 6  | 3 | 92.9  | 1,841 | 0.0505 |
| 7  | 4 | 139.4 | 3,146 | 0.0443 ← −12% dip (bombers arrive) |
| 9  | 5 | 242.6 | 4,746 | 0.0511 ← **+1.15×** |
| 10 | 5 | 242.6 | 5,808 | 0.0418 |
| 11 | 6 | 242.6 | 8,189 | 0.0296 ← **−29% cliff** (no Lvl-6 DPS bump) |

**Findings:**

- Wave 2 spike (player gains 2nd weapon slot + L2 unlock) is the biggest power jump of the run — the "feels-great" moment. OK.
- Wave 11 is the worst-feeling wave: EHP jumps 41% (5808→8189) but ship lvl 6 gives the player ZERO DPS increase over lvl 5. This is the "wall" players report when they describe "impossible at wave 8–11" — not a DPS deficit, a scaling misalignment. **Fix: Lvl 6 should unlock a 4th weapon slot, or the L4 cap should lift to L5 for 1 weapon.**

---

## 9. Outliers (Concrete Deltas)

### Must-fix

1. **`src/entities/FiggyKunBoss.js:48-49`** — `this.maxHP = 1400; this.hp = 1400;` conflicts with **`src/config/waves.js:135`** `bossHP: 800`. Pick one source of truth. Recommended: accept `hp` as a constructor arg, default to `1400`, and let `waves.js` override it. Update `waves.js:135` to `bossHP: 1400`.

2. **`src/config/weapons.js:110-115`** — W28 Nova Bomb: `dmg:10, interval:5.2` at L1 = 1.92 DPS. Even with AoE ×15, that's 29 effective at L1 which is below median. Change L1 to `{ dmg: 18, interval: 3.5 }` (DPS 5.14 base, ~77 effective) OR halve intervals:
   ```
   L1: interval 5.2 → 2.5
   L2: interval 4.3 → 2.0
   L3: interval 3.4 → 1.7
   L4: interval 3.0 → 1.5
   ```

3. **`src/config/weapons.js:74-79`** — W06 Tracker Bolts: L1 DPS 4.44 (41% of median). Change L1 `dmg: 2 → dmg: 4` (DPS 8.89, close to median 10.71).

### Should-fix

4. **`src/config/waves.js:185`** — AreaBoss `bossHP: 1500` → recommend `bossHP: 8500` (target TTK ≈ 60s at ship lvl 4 combined 139.4 DPS).

5. **`src/config/waves.js:241`** — VoidWalker `bossHP: 2200` → recommend `bossHP: 25000` (target TTK ≈ 105s at ship lvl 6 avg 242 DPS — midpoint of 90–180s band). If boss has phases/invulnerability windows that reduce effective DPS, scale down proportionally.

6. **`src/config/shipEvolution.js:46-53`** — Ship Lvl 6 is a combat no-op. Either:
   - Change `weaponSlots: 3 → 4`, OR
   - Add a new `weaponMaxLevel: 5` and extend `WEAPON_STATS[*].levels` with a 5th level (more work).

7. **`src/config/upgrades.js:214-224`** — STAT_LIFESTEAL rarity mismatch. Either bump values to 5%/10%/15% or drop rarity to `rare` (weight 6 → 8).

8. **`src/config/upgrades.js:200-212`** — STAT_CRIT needs `critMult` definition in `constants.js` and higher gain. Proposed: remove `needsWeapon` gate (makes it dead for 55% of weapons) and change values to `{ playerCrit: 0.08 }` per level.

### Suggestions (value ratio)

9. **`src/config/waves.js:132-138,181-188,237-244`** — Boss rewards. FiGGY-KUN 200 CR → 500 CR. AreaBoss 400 → 800. VoidWalker 800 → 1500. Bosses should be the economic peak of the run.

10. **`src/config/weapons.js:116-121`** — W32 Frost Pulse: fixed `interval: 0.5` at all levels is why DPS plateaus. Proposed: `L4 interval: 0.5 → 0.35` (50 → 71 DPS).

---

## 10. Suggested Diff Hunks

```diff
--- a/src/config/weapons.js
+++ b/src/config/weapons.js
@@ -74,7 +74,7 @@ export const WEAPON_STATS = {
   W06: { name: 'Tracker Bolts', levels: [
-    { dmg: 2, interval: 0.45, special: '1 homing dart, rapid-fire' },
+    { dmg: 4, interval: 0.45, special: '1 homing dart, rapid-fire' },
     { dmg: 3, interval: 0.38, special: '2 homing darts' },
     { dmg: 5, interval: 0.3, special: '3 homing darts' },
     { dmg: 8, interval: 0.22, special: 'SWARM: 5 darts, split on kill' },
   ]},
@@ -110,10 +110,10 @@ export const WEAPON_STATS = {
   W28: { name: 'Nova Bomb', levels: [
-    { dmg: 10, interval: 5.2, special: '10 DMG/tick, 90px, 2.5s burn' },
-    { dmg: 18, interval: 4.3, special: '18 DMG/tick, 115px, 3s burn' },
-    { dmg: 28, interval: 3.4, special: '28 DMG/tick, 145px, 3.5s burn' },
-    { dmg: 40, interval: 3.0, special: '40 DMG/tick ×2 bombs, 175px, 4s' },
+    { dmg: 10, interval: 2.5, special: '10 DMG/tick, 90px, 2.5s burn' },
+    { dmg: 18, interval: 2.0, special: '18 DMG/tick, 115px, 3s burn' },
+    { dmg: 28, interval: 1.7, special: '28 DMG/tick, 145px, 3.5s burn' },
+    { dmg: 40, interval: 1.5, special: '40 DMG/tick ×2 bombs, 175px, 4s' },
   ]},
@@ -116,7 +116,7 @@ export const WEAPON_STATS = {
   W32: { name: 'Frost Pulse', levels: [
     { dmg: 10, interval: 0.5, special: 'SHATTER (10 dmg), 30% slow' },
     { dmg: 15, interval: 0.5, special: 'SHATTER (15 dmg), 50% slow' },
     { dmg: 20, interval: 0.5, special: 'SHATTER (20 dmg), freeze @ 3' },
-    { dmg: 25, interval: 0.5, special: 'SHATTER (25 dmg), instant freeze' },
+    { dmg: 25, interval: 0.35, special: 'SHATTER (25 dmg), instant freeze' },
   ]},
```

```diff
--- a/src/config/waves.js
+++ b/src/config/waves.js
@@ -132,7 +132,7 @@ export const WAVE_CONFIGS = [
   {
     waveNum: 4,
     boss: 'boss_01',
-    bossHP: 800,
-    bossCredit: 200,
+    bossHP: 1400,   // matches FiggyKunBoss.js hardcoded default
+    bossCredit: 500,
     enemies: [],
@@ -182,8 +182,8 @@ export const WAVE_CONFIGS = [
   {
     waveNum: 8,
     boss: 'boss_02',
-    bossHP: 1500,
-    bossCredit: 400,
+    bossHP: 8500,
+    bossCredit: 800,
     enemies: [],
@@ -238,8 +238,8 @@ export const WAVE_CONFIGS = [
   {
     waveNum: 12,
     boss: 'void_walker',
-    bossHP: 2200,
-    bossCredit: 800,
+    bossHP: 25000,
+    bossCredit: 1500,
     enemies: [],
```

```diff
--- a/src/config/shipEvolution.js
+++ b/src/config/shipEvolution.js
@@ -46,7 +46,7 @@ export const SHIP_LEVELS = [
     level: 6,
     textureKey: 'cp_player_lv6',
     scale: 0.113,
-    weaponSlots: 3,
+    weaponSlots: 4,
     weaponMaxLevel: 4,
     label: 'MK-VI Omega',
   },
```

```diff
--- a/src/config/upgrades.js
+++ b/src/config/upgrades.js
@@ -200,11 +200,10 @@ export const UPGRADES = [
   {
     id: 'STAT_CRIT', name: '+Crit Chance',
     type: 'passive', category: 'weapon',
     rarity: 'rare', weight: 8,
     maxLevel: 3,
     description: 'Higher chance for critical hits',
-    needsWeapon: ['W01', 'W06', 'W10', 'W18'],
     levels: [
-      { stat: '+5% Crit', values: { playerCrit: 0.05 } },
-      { stat: '+5% Crit', values: { playerCrit: 0.10 } },
-      { stat: '+5% Crit', values: { playerCrit: 0.15 } },
+      { stat: '+8% Crit', values: { playerCrit: 0.08 } },
+      { stat: '+8% Crit', values: { playerCrit: 0.16 } },
+      { stat: '+8% Crit', values: { playerCrit: 0.24 } },
     ],
@@ -214,10 +213,10 @@ export const UPGRADES = [
     id: 'STAT_LIFESTEAL', name: 'Life Steal',
     type: 'passive', category: 'defense',
-    rarity: 'epic', weight: 4,
+    rarity: 'rare', weight: 8,
     maxLevel: 3,
     description: 'Heal HP for damage dealt',
     levels: [
-      { stat: '+2% Life Steal', values: { playerLifeSteal: 0.02 } },
-      { stat: '+2% Life Steal', values: { playerLifeSteal: 0.04 } },
-      { stat: '+2% Life Steal', values: { playerLifeSteal: 0.06 } },
+      { stat: '+5% Life Steal', values: { playerLifeSteal: 0.05 } },
+      { stat: '+5% Life Steal', values: { playerLifeSteal: 0.10 } },
+      { stat: '+5% Life Steal', values: { playerLifeSteal: 0.15 } },
     ],
```

---

## 11. Verification Plan After Applying Deltas

1. Re-run all four scripts:
   ```bash
   node calculate_dps.mjs          > weapon_dps.json
   node calculate_ehp.mjs          > wave_ehp.json
   node calculate_combined_dps.mjs > combined_dps.json
   node generate_balance_table.mjs > balance_table.md
   ```
2. Diff new `balance_table.md` against pre-change baseline — confirm:
   - W28 L1 TTK on wave 1 drops from 450s → ~140s base (9s effective with AoE).
   - W06 L1 TTK on wave 1 drops from 155s (approx) → ~68s.
3. Play the game — `npm run dev` — and:
   - Die-check FiGGY-KUN at wave 4 (target 28–40s).
   - Die-check AreaBoss at wave 8 (target 55–75s).
   - Die-check VoidWalker at wave 12 (target 95–120s).
4. Screenshot HUD timer at each boss start/defeat; record actual TTK.
5. If actual TTK deviates > 30% from predicted, investigate boss phase timing (AreaBoss has `phase2MaxHP` / `phase3MaxHP` that may gate additional HP not counted in base).

---

## 12. Known Gaps in This Audit

- Boss `phase2MaxHP` / `phase3MaxHP` values in `src/entities/Boss.js:268-298` are all `null` for the three AreaBoss configs — but AAXBoss and FiGGY-KUN have phase thresholds encoded in behavior, not HP refills. Treated as single HP bars in this pass.
- Scrapyard/Merchant pricing not extracted — economy earned/spend ratio is **one-sided** in this report.
- Synergy bonuses from `src/config/synergies.js` not applied to combined-DPS calculations.
- Upgrade weight changes ripple through `UpgradeManager.triggerCardSelection()` (`src/systems/UpgradeManager.js`) which applies luck + near-miss bonuses; those modifiers not modelled here.
- Crit multiplier (`critMult`) not found in `constants.js` — value assumed at 2× for calculations. Verify or add.

Follow-up audit pass should close these gaps.
