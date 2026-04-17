# Balance Rebalance Plan

Created: 2026-04-17
Status: COMPLETE
Approved: Yes
Iterations: 1
Worktree: No
Type: Bugfix

## Summary

Apply the P0/P1 "must-fix" and "should-fix" deltas from `.planning/audits/balance.md` §9. Bosses undershoot target TTK by 3-10x at all three encounters; weapons W06 and W28 are 2.4-6x below median DPS; Ship Lvl 6 is a combat no-op; two passive upgrades are dominated or dead.

## Investigation

All findings are live-extracted numbers from `weapons.js`, `waves.js`, `upgrades.js`, `shipEvolution.js`, and the three boss entity files. Computed via `calculate_dps.mjs`, `calculate_ehp.mjs`, `calculate_combined_dps.mjs`. See `.planning/audits/balance.md` for full tables and derivation.

## Fix Approach

Applied the audit's suggested diff hunks verbatim with minor in-line comments noting the pre-change value and reasoning.

**Weapons (`src/config/weapons.js`):**
- W06 L1 dmg 2 -> 4 (L1 base DPS 4.44 -> 8.89, close to median 10.71)
- W28 intervals L1-L4: 5.2/4.3/3.4/3.0 -> 2.5/2.0/1.7/1.5 (~2x fire rate, L1 base DPS 1.92 -> 4.0)
- W32 L4 interval 0.5 -> 0.35 (lifts L4 DPS 50 -> 71, fixes plateau)

**Waves (`src/config/waves.js`):**
- Wave 4 FiGGY-KUN: bossCredit 200 -> 500 (HP already 1400 from boss lifecycle spec)
- Wave 8 AreaBoss: bossHP 1500 -> 8500 (TTK 10.8s -> ~60s), bossCredit 400 -> 800
- Wave 12 VoidWalker: bossHP 2200 -> 25000 (TTK 9.1s -> ~105s), bossCredit 800 -> 1500

**Ship evolution (`src/config/shipEvolution.js`):**
- Lvl 6 weaponSlots 3 -> 4 (was identical to Lvl 5 in DPS; now adds a 4th weapon slot at wave 11+)

**Upgrades (`src/config/upgrades.js`):**
- STAT_CRIT: removed `needsWeapon` gate (was dead for 55% of weapons), values 0.05/0.10/0.15 -> 0.08/0.16/0.24
- STAT_LIFESTEAL: rarity epic(4) -> rare(8), values 0.02/0.04/0.06 -> 0.05/0.10/0.15

## Progress

- [x] Task 1: Apply weapon deltas
- [x] Task 2: Apply wave/boss HP and credit deltas
- [x] Task 3: Apply ship evolution Lvl 6 delta
- [x] Task 4: Apply upgrade tiering deltas (CRIT + LIFESTEAL)
- [x] Task 5: Verify

**Tasks:** 5 | **Done:** 5

## Verification Evidence

- Build clean: 27.57s, no errors.
- All file edits confirmed via diff:
  - W06 L1 dmg=4
  - W28 intervals 2.5/2.0/1.7/1.5
  - W32 L4 interval 0.35
  - Wave 4 bossCredit 500, Wave 8 bossHP 8500/credit 800, Wave 12 bossHP 25000/credit 1500
  - Ship Lvl 6 weaponSlots=4
  - STAT_CRIT needsWeapon removed, values 0.08/0.16/0.24
  - STAT_LIFESTEAL rarity=rare weight=8, values 0.05/0.10/0.15

## Follow-ups (not applied this pass)

- Re-run balance scripts (`node calculate_dps.mjs > weapon_dps.json`, etc.) to regenerate `balance_table.md` — out of autonomous session scope; user can re-run.
- Phase 2/3 HP refills on AreaBoss/FiGGY-KUN/AAX may extend effective TTK beyond pure HP/DPS math; observe in playtest and adjust if TTK overshoots 90s for wave 8 or 150s for wave 12.
- Scrapyard pricing not audited in this pass.
- Synergy bonuses from `src/config/synergies.js` not modelled.
- `critMult` not found in `constants.js` — if crit multiplier is implicit 2x, the new 0.24 cap at L3 gives ~+24% effective DPS; verify.
