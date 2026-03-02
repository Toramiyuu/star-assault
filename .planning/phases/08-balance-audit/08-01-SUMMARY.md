---
phase: 08-balance-audit
plan: 01
subsystem: game-balance
tags: [balance, damage-cap, boss-hp, drop-rates, upgrade-stacking, one-shot-scenarios]

# Dependency graph
requires:
  - phase: 07-wave-pacing-scoring-rebalance
    provides: "Wave structure, enemy HP values, DAMAGE_CAP enforcement, upgrade values (P06, R05 fixes)"
provides:
  - "BALANCE-SPEC.md: complete written design spec with 7 sections for Phase 10 and Phase 11 executors"
  - "6 DAMAGE_CAP bypass paths documented with file+line references and max output values"
  - "Boss HP table for all 3 bosses with kill sequence arithmetic and AAXBoss 0-HP bug diagnosis"
  - "Drop rate table with effective sequential probabilities and bomb rate reconciliation"
  - "B06 Void Shield cumulative-values bug documented with proposed fix values {2, 5, 9}"
  - "One-shot scenario catalogue with CRITICAL BUG / NEEDS CAP / ACCEPTABLE / BY DESIGN classifications"
affects: [10-full-combat-rebalance, 11-weapon-redesign]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Documentation-only phase: all output is BALANCE-SPEC.md markdown, no code modified"
    - "Sequential effective probability calculation: P(bomb) = P(heart fails) * P(shield fails) * P(bomb passes)"

key-files:
  created:
    - ".planning/phases/08-balance-audit/BALANCE-SPEC.md"
  modified: []

key-decisions:
  - "AAXBoss 0-HP bug: waves.js wave 12 missing bossHP field; config.bossHP || 0 passes hp=0 to spawn(); proposed fix bossHP:3000 awaiting developer confirmation"
  - "B06 Void Shield confirmed cumulative-values bug: values {2,3,4} produce net +1/+1 instead of +2/+3/+4; proposed fix {2,5,9}"
  - "Death Nova confirmed enemy-only: checkDeathNova() iterates scene.enemies.getChildren() — does NOT hit bosses"
  - "WarpStrike L3 hits AAXBoss: damageEnemiesInRadius() checks aaxBoss.sprite; 200 flat damage bypasses DAMAGE_CAP"
  - "Pulsar Shield burst hits AAXBoss via same damageEnemiesInRadius() path; 80 flat damage"
  - "Bomb drop rate: current 2.33% effective (~2.3/wave) is NOT too high per math; developer complaint likely from boss guaranteed drops"
  - "TwinLaser hits AAXBoss only (not AreaBoss); PhotonDevastator hits AAXBoss only (not AreaBoss)"

patterns-established:
  - "DAMAGE_CAP enforcement gap: cap only applies to playerDamage in PlayerStats._apply(); multipliers, flat specials, and weapons bypass it"
  - "damageEnemiesInRadius() always checks aaxBoss.sprite as special case — all AoE weapons route through this hit boss"

requirements-completed: [DIFF-01, DIFF-02]

# Metrics
duration: 20min
completed: 2026-03-02
---

# Phase 8 Plan 01: Balance Audit Summary

**Complete BALANCE-SPEC.md documenting 6 DAMAGE_CAP bypass paths, AAXBoss 0-HP bug, B06 Void Shield bug, drop rate reconciliation, and one-shot scenario catalogue — ready for Phase 10 and Phase 11 consumption**

## Performance

- **Duration:** ~20 min
- **Started:** 2026-03-02T03:00:00Z
- **Completed:** 2026-03-02T03:15:22Z
- **Tasks:** 2 (spec creation + regression smoke tests)
- **Files modified:** 1 (BALANCE-SPEC.md created)

## Accomplishments

- Read 14 source files to extract authoritative balance values before writing the spec
- BALANCE-SPEC.md created at `.planning/phases/08-balance-audit/BALANCE-SPEC.md` with 386 lines, all 7 required sections
- Confirmed and documented all 6 DAMAGE_CAP bypass paths with exact file+line references and computed max output at DAMAGE_CAP=60 base
- Diagnosed AAXBoss 0-HP bug end-to-end: `waves.js` wave 12 → `WaveManager._enterBossEntry()` → `AAXBoss.spawn(0)` → first bullet defeats boss
- Confirmed B06 Void Shield cumulative-values bug; proposed fix `{2, 5, 9}`
- Found Death Nova does NOT hit bosses (enemies.getChildren() only) — important negative finding for boss balance
- Found WarpStrike and Pulsar Shield DO hit AAXBoss via `damageEnemiesInRadius()` — important positive finding
- Smoke tests (wave-config.test.js, scoring.test.js) pass with 0 failures — no regressions

## Task Commits

Each task was committed atomically:

1. **Task 1: Read all source files and produce BALANCE-SPEC.md** - `0f276dd` (feat)
2. **Task 2: Run regression smoke tests** - (no commit needed — documentation-only phase, no files changed)

**Plan metadata:** (committed with docs commit below)

## Files Created/Modified

- `.planning/phases/08-balance-audit/BALANCE-SPEC.md` — 386-line balance design spec for Phase 10 and Phase 11 executors

## Decisions Made

**AAXBoss 0-HP Bug — Confirmed Critical:**
- Root cause: `waves.js` wave 12 config has no `bossHP` field
- `WaveManager._enterBossEntry()` (line 262): `config.bossHP || 0` → passes `0`
- `AAXBoss.spawn(hp=0)` sets `this.hp = 0, this.maxHP = 0`
- First bullet hit: `this.hp -= damage` → negative → `defeat()` called
- Proposed fix: add `bossHP: 3000` to wave 12 config, awaiting developer confirmation

**B06 Void Shield Bug — Confirmed:**
- Values `{2, 3, 4}` in `upgrades.js` are simple increments, not cumulative totals
- L1→L2 removes 2, adds 3 = net +1 (label says +3 Shield)
- L2→L3 removes 3, adds 4 = net +1 (label says +4 Shield)
- Proposed fix: `{2, 5, 9}` for net deltas +2/+3/+4 matching labels

**Bomb Drop Rate Reconciliation:**
- Per-kill bomb chance: P(bomb) = 0.97 * 0.96 * 0.025 = 2.33% effective
- At ~100 kills/wave: ~2.3 bombs from enemy kills, not excessive
- Phase 10 requirement "at most once every 12s" (=6/wave) contradicts developer "too frequent" complaint
- Conclusion: developer complaint is likely about boss guaranteed drops (1 bomb per boss at waves 4/8/12)

**Damage Sources that DO vs DO NOT hit bosses:**
- PhotonDevastator R02: ONLY hits `boss.aaxBoss.hp` — does NOT damage AreaBoss (boss_01/boss_02)
- TwinLaser P01: ONLY hits `boss.aaxBoss.hp` — does NOT damage AreaBoss
- WarpStrike P08: hits AAXBoss via `damageEnemiesInRadius()` (WeaponManager.js line 188)
- Pulsar Shield burst: hits AAXBoss via same `damageEnemiesInRadius()` path
- Death Nova R06: does NOT hit any boss — iterates `scene.enemies.getChildren()` only
- Bomb Drama: does NOT hit any boss — iterates `scene.enemies.getChildren()` only

## Deviations from Plan

None — plan executed exactly as written. Phase 8 is documentation-only; all source files were read and BALANCE-SPEC.md was written from them. No code was modified.

One additional bypass path discovered during source file reading (TwinLaser) and documented in Section 1 beyond the 6 paths specified in the plan. This is additive, not a deviation.

## Issues Encountered

None. Smoke tests passed on first run (39/39 and 15/15 checks). BALANCE-SPEC.md created with all 7 required sections on first write.

## User Setup Required

None — no external service configuration required.

## Next Phase Readiness

BALANCE-SPEC.md is ready for immediate consumption by Phase 10 (Full Combat Rebalance) and Phase 11 (Weapon Redesign) executors.

**Before Phase 10 begins, developer should confirm:**
1. AAXBoss target HP (proposed 3000+3000) — see Section 2 and Section 7 of BALANCE-SPEC.md
2. Bomb drop rate fix approach (per-kill reduction vs. remove boss guaranteed bomb) — see Section 3 and Section 7

**No blockers** — all Phase 8 findings are actionable and ready for Phase 10 implementation.

---
*Phase: 08-balance-audit*
*Completed: 2026-03-02*
