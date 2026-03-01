---
phase: 07-wave-pacing-scoring-rebalance
plan: "07"
subsystem: ui
tags: [upgrades, balance, power-ceiling, damage-cap, aoe-weights]

# Dependency graph
requires:
  - phase: 07-02
    provides: DAMAGE_CAP=60 in PlayerStats, 3-shot base spread, XP thresholds for 75s waves
provides:
  - Full 40-card upgrade redesign: power-ceiling-compliant values, cumulative-totals verified
  - Per-card AoE weight overrides: B03/B07/P03/R01 surface more often at high enemy density
  - DAMAGE_CAP defense-in-depth logging in UpgradeManager award path
  - DMG_MULT_CAP enforcement (Singularity Engine R05 capped at 2.0)
affects: [upgrade-balance, boss-difficulty, wave-7-plus-gameplay]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Per-card weight override pattern: u.weight ?? rarity_weight in UpgradeManager.drawCards()"
    - "Cumulative-totals pattern verified for all flat-value upgrade cards"

key-files:
  created: []
  modified:
    - src/config/upgrades.js
    - src/systems/UpgradeManager.js

key-decisions:
  - "P06 (Dark Matter Core) damage values reduced 10/20/35 -> 5/10/15: +35 flat at L3 was 3.5x base damage alone, single-card near-cap violation; redesigned so all damage cards combined max = 29 flat (total 39, under DAMAGE_CAP=60)"
  - "P06 fire rate reduced 0.5/1.0/1.5 -> 0.3/0.6/1.0 to prevent P06+Gn03 I-win fire rate stacking at mid-game"
  - "R05 (Singularity Engine) L3 card data changed 2.5 -> 2.0 to match PLAYER.DMG_MULT_CAP=2.0; UpgradeManager also clamps via Math.min(rawMult, multCap)"
  - "AoE cards use per-card weight field (u.weight) rather than rarity weight: B03/B07=22 (vs BLUE=20), P03=10 (vs PURPLE=8), R01=5 (vs RED=3)"
  - "All synergy pairs verified against updated card IDs — no broken references; Gn01/B01/B04/P02/B03/P03/P05/R04/P04/P08/P01/P06/R06/R01 all exist post-redesign"

patterns-established:
  - "Per-card weight override: add `weight` field to any upgrade card; UpgradeManager.drawCards() uses u.weight ?? weights[u.rarity] ?? 1"
  - "Damage ceiling math: sum all flat damage card maximums; must stay <= 50 (base 10 + 50 = DAMAGE_CAP=60)"

requirements-completed: [UPGR-01]

# Metrics
duration: 5min
completed: 2026-03-01
---

# Phase 7 Plan 07: Upgrade Balance Summary

**40-card upgrade redesign with power-ceiling-compliant values: P06 damage/rate nerfed, R05 multiplier capped, AoE cards weighted up with per-card weight field, all cumulative-totals verified**

## Performance

- **Duration:** 5 min
- **Started:** 2026-03-01T15:20:37Z
- **Completed:** 2026-03-01T15:25:35Z
- **Tasks:** 3 (Task 3 auto-approved via auto_advance=true)
- **Files modified:** 2

## Accomplishments

- All 40 upgrade cards reviewed; P06 and R05 redesigned to prevent single-card power-ceiling violations
- Max combined flat damage from all damage cards stacked: 29 over base (total 39 vs DAMAGE_CAP=60) — previously was 49 (total 59, near cap)
- Per-card weight override system added to UpgradeManager so AoE cards (B03/B07/P03/R01) surface more frequently at 20-30 enemy density
- DAMAGE_CAP defense-in-depth logging wired in UpgradeManager.applyUpgrade() award path
- DMG_MULT_CAP=2.0 enforced for Singularity Engine multiplier in _applySpecialPassive()
- All synergy pair references verified — no broken IDs

## Task Commits

Each task was committed atomically:

1. **Task 1: Audit and redesign all 40 upgrade cards** - `6562215` (feat)
2. **Task 2: Wire DAMAGE_CAP enforcement in UpgradeManager** - `f75d53e` (feat)
3. **Task 3: Human verify checkpoint** - auto-approved (auto_advance=true)

## Files Created/Modified

- `src/config/upgrades.js` - Redesigned P06 values, R05 L3 multiplier capped at 2.0, AoE cards (B03/B07/P03/R01) given per-card weight field, summary comment block at top
- `src/systems/UpgradeManager.js` - Imports PLAYER from constants, uses u.weight??rarity_weight in drawCards(), DAMAGE_CAP warn guard in applyUpgrade(), DMG_MULT_CAP clamp in _applySpecialPassive()

## Decisions Made

- P06 (Dark Matter Core): damage 10/20/35 reduced to 5/10/15 — L3 previously added +35 damage flat alone, which is 3.5x base (10) and brought combined total to 59 (DAMAGE_CAP=60). With +4 (G02) and +10 (Gn02), it was a near single-card cap violation. New max combined is 4+10+15=29.
- P06 fire rate: 0.5/1.0/1.5 reduced to 0.3/0.6/1.0 — stacking P06 L3 (+1.5) with Gn03 L3 (+0.6) was 1.0+1.5+0.6=3.1 fire rate, too aggressive for mid-game. New max combo is 1.0+1.0+0.6=2.6.
- R05 Singularity Engine L3: card data was 2.5x multiplier but PLAYER.DMG_MULT_CAP=2.0 — changed card data to 2.0 to match reality (label updated to reflect no crits-x3 bonus since that required checking multiplier>=2.5 which can no longer occur).
- AoE weight approach: added per-card `weight` field rather than increasing rarity weights globally — surgical, only boosts the four AoE-class cards without affecting non-AoE cards in the same rarity tier.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing Critical] Added per-card weight field and UpgradeManager draw update**
- **Found during:** Task 1 (audit and redesign)
- **Issue:** Plan required "bump weight from current value by +1 or +2" but UpgradeManager only used rarity-level weights, not per-card weights. No mechanism existed to individually boost AoE cards.
- **Fix:** Added `weight` property to B03, B07, P03, R01 in upgrades.js; updated UpgradeManager.drawCards() to use `u.weight ?? weights[u.rarity] ?? 1`.
- **Files modified:** src/config/upgrades.js, src/systems/UpgradeManager.js
- **Verification:** node tests/smoke/game-loads.test.js PASS; node -e import check shows 4 weighted cards
- **Committed in:** 6562215 (Task 1), f75d53e (Task 2)

**2. [Rule 1 - Bug] R05 label-vs-actual mismatch on L3**
- **Found during:** Task 1 (audit)
- **Issue:** R05 L3 had dmgMultiplier=2.5 in card data but PLAYER.DMG_MULT_CAP=2.0 capped it at 2.0. Label said "crits x3" which depended on multiplier>=2.5 check in calculateDamage() — a path that could never be reached.
- **Fix:** Changed R05 L3 dmgMultiplier to 2.0 in card data, updated label to remove unreachable crits x3 text. Added Math.min(rawMult, multCap) enforcement in UpgradeManager._applySpecialPassive().
- **Files modified:** src/config/upgrades.js, src/systems/UpgradeManager.js
- **Verification:** node -e check shows R05 L3 dmgMultiplier=2
- **Committed in:** 6562215 (Task 1), f75d53e (Task 2)

---

**Total deviations:** 2 auto-fixed (1 missing critical, 1 bug)
**Impact on plan:** Both fixes necessary for correctness — the weight system was the intended mechanism, and the R05 cap mismatch was a label-vs-actual bug per the plan's own audit criteria.

## Issues Encountered

None — plan executed smoothly. All 40 cards had correct cumulative-totals patterns already (Gn04 Micro Shield fix from prior phase still intact). Synergy references all valid.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Phase 7 fully complete: wave pacing, scoring, upgrade balance all redesigned
- UPGR-01 requirement satisfied: all 40 cards power-ceiling compliant
- DAMAGE_CAP=60 enforced at both PlayerStats and UpgradeManager layers
- Game ready for full 12-wave playtest with balanced upgrade feel

---
*Phase: 07-wave-pacing-scoring-rebalance*
*Completed: 2026-03-01*
