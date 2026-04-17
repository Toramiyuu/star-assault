---
name: phaser-balance-audit
description: Audit combat and progression balance for Star Assault (Phaser 3 top-down space shooter). Computes DPS per weapon-level, enemy EHP per wave, TTK matrices, upgrade value ratios, and economy curves from the data-driven registries in src/config/. Flags dominated weapons, power spikes, dead upgrades, and tuning outliers. Trigger on any request involving balance, DPS, TTK, time-to-kill, weapon balance, weapon tuning, enemy HP, enemy scaling, boss difficulty, boss HP, upgrade economy, upgrade value, progression curve, XP curve, credit economy, wave pacing, damage scaling, meta weapons, dead upgrades, or requests like "is W28 underpowered?" / "retune weapon X" / "compare weapons at level 3".
---

# Phaser Balance Audit (Star Assault)

Numeric balance audit for the Star Assault codebase. This skill operates on the concrete data registries in `src/config/` and extends the existing `calculate_*.mjs` scripts at the repo root. It is not a generic balance guide — every path, symbol, and file below is specific to this project.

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

| File | Exports | What it holds |
|---|---|---|
| `src/config/weapons.js` | `WEAPON_CONFIGS`, `WEAPON_STATS`, `WEAPON_RATINGS` | Per-weapon level tables: `levels[i] = { dmg, interval, ... }`. `WEAPON_STATS` is what `calculate_dps.mjs` consumes. |
| `src/config/waves.js` | `ENEMY_TYPES`, `WAVE_CONFIGS`, `WAVE_COUNT` (12), `BOSS_WAVES` ([4, 8, 12]) | Per-enemy `hp`, per-wave `hpMultiplier`, and `enemies: [{ type, count }]`. |
| `src/config/upgrades.js` | `UPGRADES`, `RARITY_WEIGHTS`, `RARITY_COLORS` | Upgrade cards with `id`, `name`, `rarity`, `category`, `type`, `maxLevel`, `levels[]`. Rarity weights drive pick probability. |
| `src/config/shipEvolution.js` | `SHIP_LEVELS`, `EVOLUTION_TRIGGERS`, `EVOLUTION_MESSAGES` | `SHIP_LEVELS[i] = { level, weaponSlots, weaponMaxLevel }` — gates how many weapons the player can combine at once. |
| `src/config/constants.js` | `GAME`, `WORLD`, `PLAYER`, `ENEMIES`, `BOSS_ENCOUNTER`, `BOSS_ARENA` | Player max HP, shield, speed, damage baseline, boss HP/arena sizes. |
| `src/config/synergies.js` | `SYNERGIES` | Weapon pair bonuses — matters for combined DPS. |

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
| `calculate_dps.mjs` | Per-weapon DPS at each level. `dmg / interval` from `WEAPON_STATS`. |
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

### Step 2 — Compute per-weapon DPS matrix

For each weapon id in `WEAPON_STATS`, for each level `1..levels.length`:

```
DPS(weapon, level) = levels[level-1].dmg / levels[level-1].interval
```

Record median DPS at each level across all weapons. A weapon is an outlier if its DPS is `< 0.5 * median` (underpowered) or `> 2.0 * median` (overpowered) at that level. The existing `balance_table.md` already encodes W28 (NovaBomb) at ~6x lower DPS than peers — flag that explicitly rather than re-discovering it.

### Step 3 — Compute effective DPS (with modifiers)

Base DPS ignores pierce, crit, AoE, and tracking. Extend per-weapon:

- **Pierce / chain:** multiply DPS by expected enemies hit per shot. Read pierce count from `WEAPON_STATS[id].levels[i]`. For Tracker / Seeker, assume 1 target (no multiplier).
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
| DPS | `dmg / interval` | `WEAPON_STATS` (`weapons.js`) |
| Effective DPS | `DPS * pierce_mult * crit_mult * uptime` | `WEAPON_STATS` + upgrade effects |
| Combined DPS | Sum across `weaponSlots` weapons at `weaponMaxLevel` | `SHIP_LEVELS` + `WEAPON_STATS` |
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
| `calculate_dps.mjs` | Reads `WEAPON_STATS`, emits `{ weaponId: { level: dps } }`. | Add modifier application (pierce, AoE, crit) as optional second pass. Output to `weapon_dps_effective.json`. |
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
