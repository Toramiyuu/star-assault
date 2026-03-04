---
phase: 10-full-combat-rebalance
plan: "00"
status: complete
commit: ab9c5f8
---

# Plan 10-00 Summary — Test Scaffold

## What was done

Created two smoke test files to gate Phase 10 implementation:

### New: `tests/smoke/boss-phases.test.js`
- Check 1: AAXBoss wave 12 `bossHP` field (WARN until 10-01)
- Check 2: `Boss_01._getConfig()` returns `phase2HP: 400`, `hpFloor: 200`, `maxHP: 800`, `hpFloorOverflowNeeded: 1200`
- Check 3: `Boss_02._getConfig()` returns `phase3HP: 500`, `hpFloor: 300`, `maxHP: 1500`
- Uses `proto._getConfig.call({ type: 'boss_01' })` — no Phaser scene needed
- WARN-not-FAIL scaffold pattern: exits 0 pre-implementation

### Extended: `tests/smoke/wave-config.test.js`
- P10-A: Wave 12 `bossHP: 3000` field (WARN until 10-01)
- P10-B: Wave 11 grunt effective HP >= 60 via `hpMultiplier` (WARN until 10-02)
- P10-C: Wave 9 `hpMultiplier >= 3.0` (WARN until 10-02)
- P10-D: UPGRADES contains at least one `DEMO-*` card (WARN until 10-03)

## Verification results

```
boss-phases.test.js:   11 total — 8 passed, 3 warned, 0 failed  → exit 0
wave-config.test.js:   43 total — 39 passed, 4 warned, 0 failed → exit 0
```

All WARNs are expected (pre-implementation scaffolds). No FAILs.
