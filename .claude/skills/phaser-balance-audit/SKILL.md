---
name: phaser-balance-audit
description: Audit combat and progression balance for Star Assault (Phaser 3 top-down space shooter). Computes DPS per weapon-level, enemy EHP per wave, TTK matrices, upgrade value ratios, and economy curves from the data-driven registries in src/config/. Flags dominated weapons, power spikes, dead upgrades, and tuning outliers. Trigger on any request involving balance, DPS, TTK, time-to-kill, weapon balance, weapon tuning, enemy HP, enemy scaling, boss difficulty, boss HP, upgrade economy, upgrade value, progression curve, XP curve, credit economy, wave pacing, damage scaling, meta weapons, dead upgrades, or requests like "is W28 underpowered?" / "retune weapon X" / "compare weapons at level 3".
---

# Phaser Balance Audit (Star Assault)

Numeric balance audit for the Star Assault codebase. This skill operates on the concrete data registries in `src/config/` and extends the existing `calculate_*.mjs` scripts at the repo root. It is not a generic balance guide — every path, symbol, and file below is specific to this project.

## 0. Known display/gameplay divergences (READ FIRST)

Star Assault has TWO sources of weapon numbers, and they are NOT the same:

- **Gameplay (authoritative):** `src/weapons/W*.js` subsystem files contain hardcoded arrays — `this._damages = [...]`, `this._counts = [...]`, `this._intervals = [...]` (intervals are in **milliseconds**). This is what the runtime actually uses to fire projectiles and deal damage.
- **Display (cosmetic):** `src/config/weapons.js` `WEAPON_STATS` contains `{ dmg, interval }` per level. This is only read by `StarterSelectScene` and `UpgradeCardUI` to render player-facing text. Intervals here are typically in **seconds**.

Players SEE the display numbers but the game PLAYS the subsystem numbers. All DPS, TTK, and balance computations MUST use the subsystem files. `WEAPON_STATS` is used only to detect divergence between what the player is promised and what actually happens. Do not trust any prior audit that used `WEAPON_STATS` alone — it measured the UI, not the game.

## 1. When to Use

Invoke this skill when the user:

- Asks whether a weapon, enemy, boss, or upgrade feels too strong or too weak.
- Requests a DPS, TTK, EHP, or economy table.
- Wants to tune wave difficulty, boss HP, or upgrade pick rates.
- Asks "which weapons are dominated", "which upgrades are dead", or "where does the player power-spike".
- Changes any file in `src/config/weapons.js`, `src/config/waves.js`, `src/config/upgrades.js`, `src/config/shipEvolution.js`, or `src/config/constants.js` and wants a regression check.
- Reports a playthrough that felt "too easy at wave 5" or "impossible at wave 8".

Do NOT invoke this skill for visual, juice, or subjective feel questions — those belong to `juice-review` / `playtest-checklist`.

## 2. Inputs to Collect

Read these exact files in this order. Do not guess — the export names listed here are verified.

### Combat data

| File | Role | Exports / Shape | What it holds |
|---|---|---|---|
| `src/weapons/W*.js` (e.g. `W01_PulseCannon.js`, `W28_NovaBomb.js`) | **PRIMARY — gameplay source of truth** | Class instance fields `this._damages = [...]`, `this._counts = [...]`, `this._intervals = [...]` (ms), plus any `this._pierce`, `this._radius`, `this._speed` per level | Hardcoded per-level arrays the runtime actually uses to fire shots and deal damage. Index `n` = level `n+1`. Intervals are in **milliseconds**. This is what DPS, TTK, and all balance math MUST be computed from. |
| `src/config/weapons.js` | **SECONDARY — display only** | `WEAPON_CONFIGS`, `WEAPON_STATS`, `WEAPON_RATINGS` (`levels[i] = { dmg, interval, ... }`) | Player-facing numbers rendered by `StarterSelectScene` and `UpgradeCardUI`. Intervals typically in **seconds**. Use ONLY for the display-vs-gameplay divergence check — never as an input to DPS. |
| `src/config/waves.js` | Primary | `ENEMY_TYPES`, `WAVE_CONFIGS`, `WAVE_COUNT` (12), `BOSS_WAVES` ([4, 8, 12]) | Per-enemy `hp`, per-wave `hpMultiplier`, and `enemies: [{ type, count }]`. |
| `src/config/upgrades.js` | Primary | `UPGRADES`, `RARITY_WEIGHTS`, `RARITY_COLORS` | Upgrade cards with `id`, `name`, `rarity`, `category`, `type`, `maxLevel`, `levels[]`. Rarity weights drive pick probability. |
| `src/config/shipEvolution.js` | Primary | `SHIP_LEVELS`, `EVOLUTION_TRIGGERS`, `EVOLUTION_MESSAGES` | `SHIP_LEVELS[i] = { level, weaponSlots, weaponMaxLevel }` — gates how many weapons the player can combine at once. |
| `src/config/constants.js` | Primary | `GAME`, `WORLD`, `PLAYER`, `ENEMIES`, `BOSS_ENCOUNTER`, `BOSS_ARENA` | Player max HP, shield, speed, damage baseline, boss HP/arena sizes. |
| `src/config/synergies.js` | Primary | `SYNERGIES` | Weapon pair bonuses — matters for combined DPS. |

**Extraction tip for subsystem files:**

```bash
grep -nE "this\._(damages|counts|intervals|pierce|radius|speed)\s*=" src/weapons/W*.js
```

Parse the arrays out by index — `_damages[0]` / `_counts[0]` / `_intervals[0]` = level 1 stats, `[1]` = level 2, etc. If a subsystem uses a scalar (e.g. `this._damage = 15`) instead of an array, that weapon does not scale per level and every level uses the same value.

### Boss data (not registry-driven — live in entity files)

Boss HP, phase thresholds, and timings are hardcoded in entity classes, not config. Extract them with `Grep` when needed:

| Boss | Entity file | Phase thresholds to grep for |
|---|---|---|
| FiGGY-KUN (boss_01) | `src/entities/FiggyKunBoss.js` | `1400`, `900`, `400` HP thresholds (3 phases) |
| AreaBoss (boss_02 / boss_03) | `src/entities/Boss.js` | `this.maxHp`, `this.hp` initial |
| AAXBoss (final) | `src/entities/AAXBoss.js` (+ `AAXBossAttacks.js`, `AAXBossHornMode.js`) | `this.hp`, horn-mode threshold |
| VoidWalker | `src/entities/VoidWalkerBoss.js` | `this.hp`, phase flips |

Use `grep -n "this\.hp\s*=" src/entities/*Boss*.js` to get initial values fast.

### Existing balance artifacts (reference, do not duplicate)

| File | Purpose |
|---|---|
| `calculate_dps.mjs` | Per-weapon DPS at each level — **but reads `WEAPON_STATS` (display data), so its output is wrong**. Treat its output as a "display DPS" baseline for divergence checks only. Recompute real DPS from subsystem arrays. |
| `calculate_combined_dps.mjs` | Sum DPS across all `SHIP_LEVELS[i].weaponSlots`-sized combos, at `weaponMaxLevel`. Emits `avgDps / minDps / maxDps`. |
| `calculate_ehp.mjs` | Wave total EHP = `sum(enemy.hp * enemy.count * waveConfig.hpMultiplier)`. |
| `generate_balance_table.mjs` | Merges DPS + EHP into `balance_table.md` (Wave x Weapon x Level → TTC). |
| `balance_table.md` | Canonical TTK table per wave per weapon level. Regenerate after tuning changes. |
| `combined_balance_table.md`, `combined_dps.json`, `game-metrics.json` | Prior run outputs — compare against after tuning. |

## 3. Audit Procedure

Run the steps in order. Each step emits an artifact used by later steps.

### Step 1 — Extract raw tables

```bash
node calculate_dps.mjs          > weapon_dps.json
node calculate_ehp.mjs          > wave_ehp.json
node calculate_combined_dps.mjs > combined_dps.json
node generate_balance_table.mjs > balance_table.md
```

Run from the repo root. These scripts are pure Node ESM — no Phaser runtime needed. If a script errors, check that `WEAPON_STATS`, `WAVE_CONFIGS`, or `SHIP_LEVELS` are still exported with the expected shape.

### Step 2 — Compute per-weapon DPS matrix (from subsystem arrays)

**Do NOT compute DPS from `WEAPON_STATS`.** It is a display-only registry and will give wrong answers. Extract the hardcoded arrays from each `src/weapons/W*.js` subsystem and compute DPS from them.

For each weapon subsystem, for each level index `n` (0-indexed, so level 1 = `n=0`):

```
DPS(weapon, n) = (_damages[n] * _counts[n]) / (_intervals[n] / 1000)
```

`_intervals` is in milliseconds — divide by 1000 to get seconds before dividing damage-per-volley by cadence. `_counts[n]` is projectiles per volley; if a subsystem has no `_counts` array, assume `count = 1`.

**Worked example — W01 PulseCannon** (`src/weapons/W01_PulseCannon.js`):

```js
// _intervals = [1500, 1300, 800, 600]  (ms)
// _counts    = [4, 5, 8, 12]
// _damages   = [15, 15, 32, 45]
// DPS L1 = 15 * 4 / (1500/1000) = 60 / 1.5 = 40.0
// DPS L2 = 15 * 5 / (1300/1000) = 75 / 1.3 = 57.7
// DPS L3 = 32 * 8 / (800/1000)  = 256 / 0.8 = 320.0
// DPS L4 = 45 * 12 / (600/1000) = 540 / 0.6 = 900.0
```

Record median DPS at each level across all weapons. A weapon is an outlier if its DPS is `< 0.5 * median` (underpowered) or `> 2.0 * median` (overpowered) at that level. The existing `balance_table.md` (if regenerated from display data) encodes W28 (NovaBomb) as underpowered — re-verify against the subsystem before trusting.

### Step 2b — Display-vs-Gameplay Divergence Check

For each weapon id and each level, compare the display numbers in `WEAPON_STATS` against the subsystem arrays. This is the ONLY reason to read `WEAPON_STATS` at all.

1. Load `WEAPON_STATS[id].levels[n] = { dmg, interval }` (interval in seconds).
2. Load the subsystem arrays for the same weapon: `_damages[n]`, `_intervals[n]` (ms), `_counts[n]`.
3. Convert display interval to ms: `display_interval_ms = WEAPON_STATS.levels[n].interval * 1000`.
4. Compute divergence for each field:

```
dmg_div      = abs(WEAPON_STATS.levels[n].dmg - _damages[n]) / _damages[n]
interval_div = abs(display_interval_ms - _intervals[n]) / _intervals[n]
```

**Flag any field where divergence > 0.20 (20%).** Emit a table:

| Weapon | Level | Field | Display | Gameplay | Divergence | Severity |
|---|---|---|---|---|---|---|
| W01 | 3 | dmg | 20 | 32 | 60% | HIGH |
| W01 | 3 | interval (ms) | 1000 | 800 | 25% | HIGH |

For every flagged row, decide the intended value (usually gameplay is authoritative because that is what the player experiences) and propose a diff to `src/config/weapons.js` to realign the display. If the user asks to tune a weapon, update BOTH the subsystem arrays AND `WEAPON_STATS` so the display keeps matching.

Weapons with no `WEAPON_STATS` entry or no `W*.js` subsystem are also divergences — log them as "missing display" or "missing subsystem" respectively.

### Step 3 — Compute effective DPS (with modifiers)

Base DPS ignores pierce, crit, AoE, and tracking. Extend per-weapon:

- **Pierce / chain:** multiply DPS by expected enemies hit per shot. Read pierce count from the subsystem (`this._pierce` array or scalar). For Tracker / Seeker, assume 1 target (no multiplier).
- **AoE radius:** for `W28_NovaBomb`, `W14_PlasmaWhip`, `W32_FrostCross`, `W10_Railgun`, estimate targets-per-pulse from enemy density. Density = `WAVE_CONFIGS[wave].enemies.reduce(...count) / WORLD.area`. Cap at 6 enemies/pulse (beyond that is late-game only).
- **Crit:** upgrades add crit chance/multiplier. Effective DPS = `DPS * (1 + critChance * (critMult - 1))`.
- **Uptime:** for channeled / orbital weapons (`W23_OrbitalDrones`, `W20_ArcDischarge`), DPS is continuous — no adjustment. For burst weapons with cooldown gaps, uptime = `active_ms / (active_ms + cooldown_ms)`.

### Step 4 — Compute wave EHP and TTK

Wave EHP is already computed by `calculate_ehp.mjs`. TTK at (wave, weapon, level):

```
TTK = wave_ehp / effective_DPS
```

Record as `TTK[wave][weapon][level]`. Flag:

- **Stuck waves:** any wave where no weapon at `SHIP_LEVELS[i].weaponMaxLevel` can clear in < 60s using `weaponSlots` combined DPS. Cross-reference `BOSS_WAVES` (4, 8, 12) — boss waves are expected to take longer.
- **Trivial waves:** any wave where any single weapon at level 1 clears in < 5s.

### Step 5 — Compute upgrade value ratio (dead upgrade detection)

For every upgrade in `UPGRADES`:

1. Compute the per-level delta effect (e.g. `+10% damage` at level 2).
2. Convert to equivalent DPS gain for an average build: `delta_DPS = current_build_DPS * multiplier`.
3. Divide by rarity weight from `RARITY_WEIGHTS`: higher-rarity upgrades should provide more gain.
4. Compute `value_ratio = delta_DPS / rarity_weight`.

**Dead upgrade flag:** any upgrade whose `value_ratio` is `< 0.3 * median` for its category (weapon / kill / control / assist / passive). These get picked less often and likely dominated.

**Dominated upgrade flag:** if upgrade A and B are the same category and A provides `>= 1.2x` the gain of B at equal or lower rarity, B is dominated.

### Step 6 — Compute economy curve

Credits-earned-per-wave versus credits-spent-per-wave (merchant / scrapyard):

1. Grep `WAVE_CONFIGS` for `creditReward` (or equivalent field — verify name).
2. Cumulative earned by wave N = sum of rewards through wave N.
3. Scrapyard / merchant pricing — grep `src/ui/ScrapyardPanel.js` and `src/entities/MerchantShip.js` for price tables.
4. Flag: earned/spent ratio `< 0.8` (player cannot afford expected purchases) or `> 3.0` (inflation — rewards outpace sinks).

### Step 7 — Compute power-spike map

Combined DPS at each `SHIP_LEVELS[i]` (from `combined_dps.json`) divided by wave EHP of the wave the player typically reaches at that ship level. Plot slope of `combined_avg_DPS / wave_EHP` across waves. A slope discontinuity `> 2x` between adjacent waves indicates a power spike (player becomes trivially strong) or cliff (player suddenly can't cope).

### Step 8 — Boss TTK sanity check

For each boss, compute TTK using combined DPS at the ship level reached by that boss wave:

```
boss_TTK = boss_initial_HP / combined_avg_DPS_at_ship_level
```

Target ranges:

- FiGGY-KUN (boss_01, wave 4): 30–60s total across 3 phases.
- AreaBoss (boss_02 wave 8): 45–90s.
- AAXBoss (final, wave 12): 90–180s.
- VoidWalker (rift encounter, variable): 20–45s.

Flag bosses outside their target band by more than 30%.

## 4. Metrics to Compute

| Metric | Formula | Source files |
|---|---|---|
| DPS | `(_damages[n] * _counts[n]) / (_intervals[n] / 1000)` | `src/weapons/W*.js` subsystem arrays |
| Display/gameplay divergence | `abs(display - gameplay) / gameplay` per field | `WEAPON_STATS` vs subsystem arrays |
| Effective DPS | `DPS * pierce_mult * crit_mult * uptime` | subsystem arrays + upgrade effects |
| Combined DPS | Sum across `weaponSlots` weapons at `weaponMaxLevel` | `SHIP_LEVELS` + subsystem arrays |
| Enemy EHP | `hp` (per enemy type) | `ENEMY_TYPES` (`waves.js`) |
| Wave EHP | `sum(enemy.hp * count * hpMultiplier)` | `WAVE_CONFIGS` |
| TTK | `wave_EHP / effective_DPS` | derived |
| Boss TTK | `boss_HP / combined_avg_DPS` | boss entity files + `combined_dps.json` |
| Upgrade gain | per-level delta effect | `UPGRADES[].levels[]` |
| Upgrade value ratio | `delta_DPS / rarity_weight` | `UPGRADES` + `RARITY_WEIGHTS` |
| Economy ratio | `cumulative_credits_earned / expected_spend` | `WAVE_CONFIGS` + shop prices |
| Power-spike slope | `d(combined_DPS / wave_EHP) / d(wave)` | derived |

## 5. Output Format

Emit a single markdown report at `balance_audit_<YYYY-MM-DD>.md` in the repo root. Structure:

```markdown
# Balance Audit — <date>

## Summary
- Weapons flagged: N underpowered, M overpowered
- Waves flagged: N stuck, M trivial
- Upgrades flagged: N dead, M dominated
- Boss TTK outliers: list

## Weapon DPS Table (base)
| Weapon | L1 | L2 | L3 | L4 | Median% |
...

## Effective DPS (with pierce / crit / AoE)
Same shape as above, noting modifiers applied.

## Wave TTK Matrix
Reference `balance_table.md` — highlight rows where TTK > 60s at max level or < 5s at level 1.

## Upgrade Value Ratios
Sorted by value_ratio ascending. Bottom decile = dead candidates.

## Economy Curve
| Wave | Earned (cumulative) | Spend target | Ratio |
...

## Power-Spike Chart
Textual summary of slope changes between waves.

## Boss TTK
| Boss | Wave | Expected range | Computed | Delta |
...

## Outliers
- `W28_NovaBomb`: base DPS at L1 is 1.33 — 6x below median. Specific cause: dmg=40, interval=30s. Suggested: halve interval to 15s (2x DPS) or double dmg to 80.
- ... (concrete deltas only — no hand-waving)

## Suggested Tuning Deltas
Minimal-diff edits to `src/config/weapons.js`, `src/config/waves.js`, or `src/config/upgrades.js`. Format as a diff hunk when possible.
```

Every outlier MUST include the file, the exact field being changed, the current value, and the proposed value. No vague recommendations.

## 6. Reference Scripts

The four existing scripts are the foundation — extend them rather than rewriting:

| Script | Current behavior | How to extend |
|---|---|---|
| `calculate_dps.mjs` | Currently reads `WEAPON_STATS` (display data) — **its output is the DISPLAY DPS, not real gameplay DPS.** | Rewrite (or fork into `calculate_dps_gameplay.mjs`) to parse `src/weapons/W*.js` subsystem arrays and compute `DPS = _damages[n] * _counts[n] / (_intervals[n] / 1000)`. Keep the old behavior available as `calculate_dps_display.mjs` for the divergence check. Then add modifier application (pierce, AoE, crit) as a second pass to `weapon_dps_effective.json`. |
| `calculate_combined_dps.mjs` | Iterates `SHIP_LEVELS`, builds `C(weapons, weaponSlots)` combinations at `weaponMaxLevel`, reports `avg/min/max`. | For large weapon counts the combination set explodes — add a `--sample N` flag to randomly sample combinations. Also emit the specific combos that produced `minDps` and `maxDps` so we can see who the losers are. |
| `calculate_ehp.mjs` | Sums `enemy.hp * count * hpMultiplier` per wave. | Add per-enemy-type breakdown so we know which enemy dominates each wave's EHP. Output `{ wave: { total, byType: { type: ehp } } }`. |
| `generate_balance_table.mjs` | Joins DPS + EHP into `balance_table.md`. | Emit a second table `balance_table_effective.md` using modified DPS. Add a column `MedianRatio` per (wave, weapon) so outliers pop visually. |

When extending, keep the scripts runnable standalone with `node <script>.mjs`. Do not add Phaser or bundler deps — the config files are plain ES modules and work under Node directly.

## 7. Execution & Verification

After proposing tuning deltas:

1. Apply the diff to `src/config/*.js`.
2. Re-run all four scripts — the outputs must regenerate without errors.
3. Rebuild `balance_table.md` and diff against the previous version to confirm the flagged cells moved into the target range.
4. For any change to `WEAPON_STATS`, `ENEMY_TYPES`, or boss HP, run the live game (`npm run dev`) and play the affected wave / boss to verify the TTK prediction matches actual playtime. Screenshot timer + HUD as evidence.

Never claim a balance change is correct based on the tables alone — always verify in-game per the CLAUDE.md "prove your code" rule.
