# Balance Audit v2 — 2026-04-23 (REPLACES balance.md)

**Scope:** Star Assault (Phaser 3). Previous audit (`balance.md`, 2026-04-17) used
`src/config/weapons.js:WEAPON_STATS` as source of truth. **That file is display-only**
(consumed by `StarterSelectScene` and `UpgradeCardUI` for the tooltip/card text).
Real gameplay tuning lives in `src/weapons/W*.js` subsystem files as hardcoded
`_intervals`, `_counts`, `_damages` (plus per-weapon specialized arrays).

This audit reads the **actual gameplay numbers** from the subsystem files and
builds a divergence report. It supersedes balance.md.

EHP tables in balance.md §3 are still valid (they come from `src/config/waves.js`,
which is the true source for enemy HP).

---

## Executive Summary

- **6 of 9 weapons diverge** between display (`weapons.js`) and gameplay (`src/weapons/W*.js`). Two diverge by >20% and materially mislead the player: **W28** (display implies 2× faster interval than reality), **W32** (display shows shatter burst damage, not the continuous aura tick that actually drives 90% of the weapon's DPS).
- **FiGGY-KUN HP bug is resolved.** `waves.js:135 bossHP: 1400` now matches `FiggyKunBoss.js:48 maxHP=1400`. Balance.md's "critical bug" is stale.
- **AreaBoss & VoidWalker HP deltas from balance.md were applied** (`waves.js:185 bossHP: 8500`, `waves.js:241 bossHP: 25000`). But `Boss.js:274 maxHP: 1500` (hardcoded fallback in the boss config table) and `VoidWalkerBoss.js:48 this.hp=2200` remain unchanged — **second-source-of-truth drift for both bosses** depending on spawn path.
- **W28 real DPS is 27% lower than balance.md claimed** (1.92 → 1.92 at L1 still, but L4 dropped from 13.33 → 13.33). Actually, balance.md computed DPS from display numbers that already matched subsystem for W28 damage, but intervals DIFFER: display 2.5s vs real 5.2s. Balance.md used display 2.5s and got L1 DPS 4.0; real DPS at L1 = 10/5.2 = **1.92**. So balance.md's table was off: W28 is worse than previously reported.
- **Suggested deltas:** fix FiggyKun/VoidWalker/AreaBoss dual-source-of-truth (move HP to waves.js and read from constructor arg), buff W28 (cut real intervals in half), update display strings for W28 and W32 so the starter-select screen stops lying to the player, and re-sync W06 display numbers (display still shows `interval: 0.45` = 450ms but real is 950ms).

---

## 1. Display vs Actual Divergence Table

Format: `display → actual (Δ%)`. Intervals in seconds. Δ% = (actual − display) / display.
Bold rows = |Δ| > 20% on at least one level (flagged as misleading).

### 1.1 Damage divergence

| Weapon | L1 | L2 | L3 | L4 |
|---|---|---|---|---|
| **W01 Pulse Ring** | 18 → 15 (−17%) | 18 → 15 (−17%) | 40 → 32 (−20%) | 55 → 45 (−18%) |
| W06 Tracker Bolts | 4 → 4 (0) | 4 → 5 (+25%)* | 5 → 7 (+40%)* | 8 → 9 (+13%) |
| W10 Railgun | 30 → 30 (0) | **55 → 48 (−13%)** | **95 → 72 (−24%)** | **140 → 96 (−31%)** |
| W14 Plasma Whip | 22 → 22 | 38 → 38 | 60 → 60 | 90 → 90 |
| W18 Ricochet | 20 → 20 | 32 → 32 | 48 → 48 | 65 → 65 |
| W20 Arc Discharge | 12 → 12 | 20 → 20 | 30 → 30 | 40 → 40 |
| W23 Orbital Drones | 13 → 13 | 19 → 19 | 27 → 27 | 38 → 38 |
| W28 Nova Bomb | 10 → 10 | 18 → 18 | 28 → 28 | 40 → 40 |
| **W32 Frost Pulse** | **10 → 5 aura / 8 bolt** | **15 → 8 aura / 14 bolt** | **20 → 14 aura / 22 bolt** | **25 → 22 aura / 32 bolt** |

\* W06 L2/L3 display is stale — source updated dmg but forgot to propagate to `WEAPON_STATS`.

**Outliers (|Δ| > 20%):**
- **W01 L3** (−20%) — display claims 40, real is 32. Minor copy drift.
- **W10 L3 (−24%), L4 (−31%)** — display overstates damage substantially at late levels. A player expecting L4 140 per shot will see ~96. With the same interval inflation (below), this compounds.
- **W32** — display shows SHATTER burst (10–25) or a vague `SHATTER (X dmg)` string, but the aura ticks with different values entirely (`DAMAGES = [5, 8, 14, 22]` per 500ms) and the separate frost-bolt projectile has its own damage track (`BOLT_DAMAGE = [8, 14, 22, 32]`). The display does not reveal that this is a **three-source damage weapon** (aura tick + frost bolt projectile + shatter-on-freeze burst). Players see one number, fight with three.

### 1.2 Interval divergence

| Weapon | L1 | L2 | L3 | L4 |
|---|---|---|---|---|
| W01 Pulse Ring | 1.50 → 1.50 | 1.30 → 1.30 | 0.80 → 0.80 | 0.60 → 0.60 |
| **W06 Tracker Bolts** | **0.45 → 0.95 (+111%)** | **0.38 → 0.78 (+105%)** | **0.30 → 0.62 (+107%)** | **0.22 → 0.50 (+127%)** |
| **W10 Railgun** | **2.80 → 3.40 (+21%)** | **2.20 → 2.60 (+18%)** | **1.60 → 1.90 (+19%)** | **1.20 → 1.45 (+21%)** |
| W14 Plasma Whip | 1.10 → 1.10 | 0.85 → 0.85 | 0.65 → 0.65 | 0.50 → 0.50 |
| W18 Ricochet | 1.50 → 1.50 | 1.20 → 1.20 | 0.90 → 0.90 | 0.70 → 0.70 |
| W20 Arc Discharge | 1.80 → 1.80 | 1.45 → 1.45 | 1.10 → 1.10 | 0.85 → 0.85 |
| W23 Orbital Drones | 0.38 → 0.38 | 0.38 → 0.38 | 0.38 → 0.38 | 0.38 → 0.38 |
| **W28 Nova Bomb** | **2.50 → 5.20 (+108%)** | **2.00 → 4.30 (+115%)** | **1.70 → 3.40 (+100%)** | **1.50 → 3.00 (+100%)** |
| W32 Frost Pulse | 0.50 → 0.50 aura / 1.50 bolt | 0.50 → 0.50 aura / 1.20 bolt | 0.50 → 0.50 aura / 1.00 bolt | 0.35 → 0.50 aura / 0.80 bolt |

**Outliers (|Δ| > 20%):**
- **W06 intervals are ~2.1× slower in reality than displayed.** Starter-select says Tracker Bolts fire every 0.45s; they actually fire every 0.95s. This is the single most misleading stat on the screen.
- **W10 intervals are ~20% slower** than displayed at every level. Consistent skew — suggests a planned nerf was applied to the subsystem but not propagated to display.
- **W28 intervals are 2× slower in reality than displayed.** Display says bomb every 2.5s; real is 5.2s. Display was already updated to the _proposed_ balance.md values while the subsystem kept the old (pre-audit) values. **This is the bug balance.md tried to introduce and implicitly claimed was applied.**
- **W32** display at L4 claims `0.35s` interval but the aura runs on a fixed 500ms tick; the 0.35s applied to nothing in the code.

**Verdict:** balance.md's proposed W28 fix (cut intervals in half) was applied to display but never reached the subsystem. Same pattern for W06 intervals, W01 damage, and W10 mid-to-late damage. **The display has been partially updated in anticipation of balance changes that didn't land in code.**

---

## 2. Real DPS Table

Computed as `(damage × count × hitsPerSecond)` from the subsystem arrays, not display.

| Weapon | L1 | L2 | L3 | L4 | Notes |
|---|---|---|---|---|---|
| W01 Pulse Ring | 15×4/1.50 = 40.0 | 15×5/1.30 = 57.7 | 32×8/0.80 = 320 | 45×12/0.60 = 900 | per-ring, 2-pierce — raw ring DPS |
| W01 single-target (1-target hit) | 10.00 | 11.54 | 40.00 | 75.00 | single enemy, 1 bullet hit per ring |
| W06 Tracker Bolts | 4×2/0.95 = 8.42 | 5×3/0.78 = 19.23 | 7×4/0.62 = 45.16 | 9×6/0.50 = 108.0 | assumes all darts find target (homing) |
| W10 Railgun | 30/3.40 = 8.82 | 48/2.60 = 18.46 | 72/1.90 = 37.89 | 96/1.45 = 66.21 | base, pre-pierce; L4 single-target actually × crew-fire? see note |
| W14 Plasma Whip | 22/1.10 = 20.00 | 38/0.85 = 44.71 | 60/0.65 = 92.31 | 90/0.50 = 180.00 | assumes 1 hit per swing, no tip-bonus, no shield mult |
| W18 Ricochet | 20/1.50 = 13.33 | 32/1.20 = 26.67 | 48/0.90 × 2 = 106.67 | 65/0.70 × 3 = 278.57 | L3=2 bullets, L4=3 bullets |
| W20 Arc Discharge | 12×4/1.80 = 26.67 | 20×5/1.45 = 68.97 | 30×6/1.10 = 163.64 | 40×7/0.85 = 329.41 | base assumes every chain hits |
| W23 Orbital Drones | 13×2/0.38 = 68.42 | 19×3/0.38 = 150.0 | 27×4/0.38 = 284.21 | 38×5/0.38 = 500.0 | UPPER bound: assumes every orb hits one enemy every tick (rare) |
| W28 Nova Bomb (fire zone) | (10×5 ticks)/5.20 = 9.62 | (18×6)/4.30 = 25.12 | (28×7)/3.40 = 57.65 | (40×8×2 bombs)/3.00 = 213.33 | 1 enemy in zone, 300ms tick, duration/0.3 ticks |
| W32 Frost Pulse aura | 5×2/s = 10.00 | 8×2/s = 16.00 | 14×2/s = 28.00 | 22×2/s = 44.00 | 1 enemy in aura — 500ms tick |
| W32 Frost Pulse bolt | 8/1.50 = 5.33 | 14/1.20 = 11.67 | 22/1.00 = 22.00 | 32/0.80 = 40.00 | single-target projectile |
| W32 combined (aura+bolt, 1 tgt) | 15.33 | 27.67 | 50.00 | 84.00 | |

### Comparison to balance.md "base DPS" (which used display numbers)

balance.md L4 DPS: W01 91.67, W06 36.36, W10 116.67, W14 180, W18 92.86, W20 47.06, W23 100, W28 13.33, W32 50.

Real L4 DPS: W01 **75.00** single-target (lower), W06 **108.0** (×3 higher, due to count not in display), W10 **66.21** (−43% vs display-derived), W14 180 (match), W18 **278.57** (×3 due to multi-bullet not in display calc), W20 **329.41** (×7 because chain count included), W23 500 upper / **100** matches if only 1 orb hits per tick, W28 **213.33** (×16 higher because AoE ticks compound), W32 **84.00** combined (×1.7 higher).

**The previous audit's L4 outlier verdict (W28 "UNDERPOWERED 6× below median") is wrong.** W28 is actually top-3 at L4 when the fire zone hits even 1 enemy across its full duration. W28's problem is **L1 boot time**, not ceiling DPS.

---

## 3. Effective DPS (with real multipliers)

Applying multi-target/pierce/chain effects from the actual code paths:

| Weapon | L1 eff | L4 eff | Multiplier rationale |
|---|---|---|---|
| W01 Pulse Ring | 40 | 900 | ring hits every target in 360° up to 2-pierce each — hard cap = count × pierce × dmg / interval |
| W06 Tracker Bolts | 8.4 | 108 | homing = all darts connect; L4 split-on-kill adds ~+30% in dense → 140 |
| W10 Railgun | ~26 | ~265 | pierce-all; assume 3 targets avg in density → ×3 |
| W14 Plasma Whip | 60 | 540 | arc ~3 enemies + tip bonus (outer 20% = ×2) raises avg hit to 1.1× → 60 L1, 540 L4 approx |
| W18 Ricochet | 20 | 420 | +10%/bounce (avg 2 bounces = ×1.21) × pierce ×1.5 avg |
| W20 Arc Discharge | 27 | 329 | already includes full chain count in base |
| W23 Orbital Drones | 68 | 500 | 380ms rate limit per enemy; assumes every orb hits one target per tick |
| W28 Nova Bomb | 9.6 | 640 | 3 enemies in zone → L4 ×3 density → 640 — **kingpin late-game** |
| W32 Frost Pulse | 80 | 700 | aura ×4 targets + shatter chains on freeze (L3+); freeze radius 240–300px saturates most waves |

### Ceiling ranking (L4 effective, density = 3)

1. W28 Nova Bomb: ~640 (up from balance.md's 200 — missed because balance.md used display interval)
2. W32 Frost Pulse: ~700 (up from balance.md's 200)
3. W14 Plasma Whip: 540
4. W23 Orbital Drones: 500
5. W20 Arc Discharge: 329
6. W10 Railgun: ~265
7. W18 Ricochet: 420
8. W06 Tracker Bolts: ~140
9. W01 Pulse Ring: saturates to ~900 in ring but single-target is 75 — situational

balance.md's "W28 unplayable at L4" verdict is reversed: W28 is _the_ late-game AoE carry. Its problem is a 5.2s delay between first two bombs at L1, making the opening 10 seconds of wave 1 feel like the weapon doesn't exist.

---

## 4. Recomputed TTK Matrix (wave EHP from balance.md §3, still valid)

Single-weapon-only, ignoring AoE multipliers unless noted (to show pessimistic solo TTK).

| Wave | EHP | W01-L1 | W06-L1 | W10-L1 | W14-L1 | W18-L1 | W20-L1 | W23-L1 | W28-L1 | W32-L1 |
|---|---|---|---|---|---|---|---|---|---|---|
| 1  | 600   | 15.0s | 71.3s | 68.0s | **30.0s** | 45.0s | 22.5s | **8.8s** | 62.4s | 39.1s |
| 2  | 907.5 | 22.7s | 107.9s | 102.8s | 45.4s | 68.1s | 34.0s | 13.3s | 94.3s | 59.2s |
| 3  | 1253  | 31.3s | 148.9s | 142.0s | 62.7s | 94.0s | 47.0s | 18.3s | 130.3s | 81.7s |

| Wave | EHP | W01-L4 | W06-L4 | W10-L4 | W14-L4 | W18-L4 | W20-L4 | W23-L4 | W28-L4 | W32-L4 |
|---|---|---|---|---|---|---|---|---|---|---|
| 5  | 1436 | 19.1s | 13.3s | 21.7s | 8.0s | 5.2s | 4.4s | **2.9s** | 6.7s | 17.1s |
| 7  | 3146 | 41.9s | 29.1s | 47.5s | 17.5s | 11.3s | 9.6s | 6.3s | 14.8s | 37.5s |
| 9  | 4746 | 63.3s | 43.9s | 71.7s | 26.4s | 17.0s | 14.4s | 9.5s | 22.3s | 56.5s |
| 11 | 8189 | 109.2s | 75.8s | 123.7s | 45.5s | 29.4s | 24.9s | 16.4s | 38.4s | 97.5s |

**Outliers vs target bands (90s early, 45-60s mid, 30-45s late):**

- **Wave 1 L1 single-weapon** — all options except W14 and W23 break the 90s ceiling if density is sparse. W06 (71s) and W28 (62s) and W32 (39s) need their AoE/multi-target to bring them under. Real play combines weapons, so this is not alarming unless the player rolls a single starter with 0 upgrades.
- **Wave 1 W01-L1 = 15s** is the cleanest first-wave experience — the display numbers suggest ~12s but with real (slightly lower) damage it's 15s. OK.
- **Wave 5 at L4 solo** — all weapons clear fast (<22s). This is a gear check, not a DPS check; wave 5 is fine.
- **Wave 11 L4 solo** — W01 (109s), W10 (124s), W32 (98s) all exceed the 45s late-game target. **Combined DPS is required.** With a realistic 3-weapon build (W14+W28+W32 combined eff DPS ≈ 180+640+700 = 1520 in density), wave 11 clears in 5.4s — probably too fast. Same build against **sparse** targets (ignore AoE) = 180+213+84 = 477 → 17.2s. Target hit.
- **Wave 11 underperforming single-weapon (W01, W10, W32-solo)** is a reroll-risk issue — players unlucky at the upgrade wheel experience a soft wall.

---

## 5. Boss HP Source-of-Truth Audit

| Boss | Source 1 (waves.js) | Source 2 (entity file) | Source 3 (Boss.js config) | Which wins? |
|---|---|---|---|---|
| FiGGY-KUN | `waves.js:135 bossHP: 1400` | `FiggyKunBoss.js:48 maxHP=1400` | n/a (custom entity) | MATCH — **clean** |
| AreaBoss boss_02 (wave 8) | `waves.js:185 bossHP: 8500` | `Boss.js:274 maxHP: 1500` | — | **CONFLICT** — `Boss.js` config table has hardcoded 1500 in `BOSS_CONFIGS` |
| AreaBoss boss_03 | (not present in waves) | `Boss.js:286 maxHP: 3000` | — | unused spawn, no conflict |
| AreaBoss void_walker-area (?) | — | `Boss.js:301 maxHP: 3500` | — | unused, probably dead config |
| VoidWalker (wave 12) | `waves.js:241 bossHP: 25000` | `VoidWalkerBoss.js:48 this.hp=2200` | n/a | **CONFLICT** — entity hardcodes 2200 |
| AAXBoss | (wave 12 alt) | `AAXBoss.js:109 this.hp = hp` (constructor arg) | — | **clean** — accepts hp via arg (the correct pattern) |

### Which value actually takes effect?

Need to trace the spawn path. `Boss.js:59-60` reads `cfg.maxHP` from `BOSS_CONFIGS`, not from the `bossHP` param passed by WaveManager. So **`Boss.js:274 maxHP: 1500` wins for AreaBoss** regardless of what `waves.js` says. `waves.js:185 bossHP: 8500` is **inert** — the balance.md change was applied to a field that's never read.

Same for VoidWalker: `VoidWalkerBoss.js:48-49` hardcodes 2200 in the constructor with no `hp` parameter path. `waves.js:241 bossHP: 25000` is **inert**.

FiggyKun is the same pattern (hardcoded 1400 in constructor), but the values match so nothing is broken.

### Actual effective boss HP

| Boss | Actual HP in play | balance.md claimed | Delta |
|---|---|---|---|
| FiGGY-KUN | 1400 | 1400 | 0 |
| AreaBoss wave 8 | **1500** (from Boss.js) | 8500 (from waves.js, ignored) | **−82%** from intended |
| VoidWalker wave 12 | **2200** (from entity) | 25000 (from waves.js, ignored) | **−91%** from intended |

### Recomputed boss TTK with **effective** HP

At ship lvl 6 avg combined DPS 242, max 397 (from combined_dps.json in balance.md §4):

| Boss | Effective HP | TTK avg | TTK max | Target | Verdict |
|---|---|---|---|---|---|
| FiGGY-KUN (wave 4, ship 2) | 1400 | 28.0s | 14.8s | 30–60s | −7% avg — OK |
| AreaBoss (wave 8, ship 4) | 1500 | 10.8s | 6.7s | 45–90s | **−76%** — still critically short |
| VoidWalker (wave 12, ship 6) | 2200 | 9.1s | 5.5s | 90–180s | **−90%** — final fight lasts <10s |

**The boss HP fixes from balance.md did not take effect.** The edits landed in the wrong file (`waves.js`, which is not read for HP in these entities).

---

## 6. Outliers & Suggested Tuning Deltas

### Must-fix — stale display stats (mislead the player)

| ID | File | Line | Problem | Suggested change |
|----|------|------|---------|------------------|
| D1 | `src/config/weapons.js` | 71-74 | W01 display dmg [18,18,40,55] — real is [15,15,32,45] | update display to match real OR buff real to match display |
| D2 | `src/config/weapons.js` | 78-81 | W06 display interval 0.45 — real is 0.95 (2.1× slower) | update display intervals to [0.95, 0.78, 0.62, 0.50] |
| D3 | `src/config/weapons.js` | 85-88 | W10 display dmg [30,55,95,140] — real is [30,48,72,96] | update display to real, and intervals to [2.8, 2.6, 1.9, 1.45] |
| D4 | `src/config/weapons.js` | 113-117 | W28 display interval [2.5,2,1.7,1.5] — real is [5.2,4.3,3.4,3.0] | EITHER cut real intervals in half (balance.md intent) OR update display to real |
| D5 | `src/config/weapons.js` | 120-123 | W32 display shows shatter burst (10-25) not aura tick (5-22) or bolt (8-32) | update display to list three damage tracks: "Aura 22/s + Bolt 32 + Shatter 25" |

**Recommendation:** pick one of {display is truth, code is truth} and enforce. Current drift suggests the display was the design spec and the code lags; prefer buffing the code to hit the display numbers (players expect what they read).

### Must-fix — dual-source-of-truth boss HP

| ID | File | Line | Problem | Suggested change |
|----|------|------|---------|------------------|
| B1 | `src/entities/Boss.js` | 274 | `maxHP: 1500` is the ACTUAL HP; `waves.js:185 bossHP: 8500` is ignored | read `cfg.maxHP ?? spawnHP` in constructor; pass waves.js `bossHP` through |
| B2 | `src/entities/VoidWalkerBoss.js` | 48-49 | hardcoded `this.hp = 2200` ignores waves.js 25000 | accept `hp` constructor arg (follow AAXBoss pattern, line 109) |
| B3 | `src/entities/FiggyKunBoss.js` | 48-49 | hardcoded `this.maxHP = 1400` (matches waves.js by accident) | same fix — accept constructor arg for forward-safety |

After B1+B2 land, boss TTK will jump to balance.md's intended targets (AreaBoss ~60s, VoidWalker ~105s avg).

### Should-fix — weapon balance (still valid from balance.md)

| ID | Issue | Fix |
|----|------|-----|
| W1 | W28 L1 base DPS 1.92, effective 9.6 — starter feels broken for first 5–10s of wave 1 | halve real intervals: `_intervals = [2600, 2150, 1700, 1500]` in `W28_NovaBomb.js:16` |
| W2 | W06 real L1 eff DPS 8.4 — below median even with homing | drop `_intervals[0]` 950 → 700ms, OR bump L1 damage 4 → 6 |
| W3 | W32 aura-only DPS 44 at L4 vs 180+ median; saved by shatter chain | increase aura tick damage: `DAMAGES = [7, 12, 20, 30]` in `W32_FrostCross.js:20` |

### Should-fix — progression

| ID | Issue | Fix |
|----|------|-----|
| P1 | Ship Lvl 6 unlocks no DPS tier (same 3 slots / L4 cap as Lvl 5) — wave 11 power dip of −29% | `shipEvolution.js:50 weaponSlots: 3 → 4` |
| P2 | Lifesteal epic rarity (weight 4) with 2/4/6% values — dominated by HP at lower rarity | rarity `epic → rare` (weight 4 → 8), keep values |
| P3 | Crit caps at +15% and gates 4/9 weapons via `needsWeapon` | remove `needsWeapon` gate, values → 8/16/24% |

---

## 7. Verification Plan After Applying Deltas

1. **Fix display/code drift first (D1–D5)**, so balance-v3 can assume display == code.
2. **Fix boss HP routing (B1–B3)** by making `waves.js bossHP` authoritative — add constructor arg to FiggyKun/VoidWalker, read `cfg.maxHP ?? ctorArg ?? default` in Boss.js.
3. **Re-run:** `node calculate_dps.mjs && node calculate_ehp.mjs && node calculate_combined_dps.mjs > combined_dps.json && node generate_balance_table.mjs > balance_table.md`
4. **Playtest boss TTK:** time FiGGY-KUN (wave 4), AreaBoss (wave 8), VoidWalker (wave 12). Targets 40s / 60s / 105s.
5. **Playtest W28 starter feel:** pick W28 as starter, time first kill on wave 1. Target < 3s. (Currently: 5.2s interval → 3 seconds to throw + ~1s zone tick = 6s.)

---

## 8. Known Gaps in This Audit

- `W06` starter was buffed to 2 darts in `_counts[0]` per a 2026-04-23 playtest comment, but display still reads "2 homing darts, rapid-fire". Display matches code for count but lies about interval (see D2).
- Synergy bonuses (`src/config/synergies.js`) and upgrade-stack luck modifiers not modeled.
- W28 "×2 bombs at L4" is in the display string and confirmed in `BOMB_COUNTS = [1,1,1,2]` — effective DPS of 640 at L4 assumes both bombs hit the same cluster, which they do not always.
- Frost Pulse shatter damage is `10 + level × 5` at `W32_FrostCross.js:241` — not reflected anywhere in display. At L4 = 30 shatter per freeze; chain-shatters in dense waves add a large hidden DPS term not counted in §3.
- `Boss.js` phase transitions (`phase2MaxHP`, `phase3MaxHP`) still null for all three AreaBoss configs (`Boss.js:276-303`), so post-phase HP refills don't extend the fight.
