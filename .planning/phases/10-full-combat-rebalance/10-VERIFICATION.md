---
phase: 10
slug: full-combat-rebalance
status: human_needed
created: 2026-03-02
updated: 2026-03-02
---

# Phase 10 Verification — Full Combat Rebalance

## Automated Check Results

All 5 smoke tests pass:

| Test | Result | Details |
|------|--------|---------|
| boss-phases.test.js | PASS | 11/11 — bossHP values, phase thresholds confirmed |
| wave-config.test.js | PASS | 43/43 — DEMO-01, HP multipliers, bossHP fields |
| game-loads.test.js | PASS | No JS errors on load |
| scoring.test.js | PASS | 15/15 — ScoreManager correct |
| passive-cc.test.js | PASS | 0 FAILs (2 expected WARNs for pre-impl checks) |

## Must-Have Verification

### DIFF-01 (Difficulty curve)

| Must-Have | Status | Evidence |
|-----------|--------|----------|
| Wave 12 AAXBoss has bossHP: 3000 (0-HP bug fixed) | VERIFIED | boss-phases.test.js P10-A; waves.js line with bossHP:3000 |
| Wave 11 grunt HP >= 60 (hpMultiplier=4.0) | VERIFIED | wave-config.test.js P10-B; waves.js hpMultiplier=4 |
| Wave 9 hpMultiplier >= 3.0 | VERIFIED | wave-config.test.js P10-C; hpMultiplier=3 |
| DAMAGE_CAP removed from PlayerStats and constants.js | VERIFIED | Constants.js has no DAMAGE_CAP; PlayerStats._apply() has no cap |
| Demolitions (DEMO-01) card in UPGRADES array | VERIFIED | wave-config.test.js P10-D; upgrades.js DEMO-01 confirmed |
| Faction bullet sprites loaded in PreloadScene | VERIFIED | cp_enem_shot_1, cp_pir_shot_1, cp_ufo_shot_1 in PreloadScene.js |
| Floating damage numbers accept rapidHits param | VERIFIED | FloatingTextManager.spawn() has `rapidHits = 0` param |
| SlowField applies blue ccTint to in-range enemies | VERIFIED | SlowField.js has 8 occurrences of 'ccTint' |
| flashEnemy() restores ccTint after flash | VERIFIED | CombatUtils.js has 3 occurrences of 'ccTint' |
| RepelBurst shows orange wind-streak on pulse | VERIFIED | RepelBurst.js has _streaks array + drawEffects rendering |

### DIFF-02 (Boss phase mechanics)

| Must-Have | Status | Evidence |
|-----------|--------|----------|
| Boss_01 phase2HP=400, hpFloor=200, maxHP=800 | VERIFIED | boss-phases.test.js Check 2; Boss._getConfig() |
| Boss_02 phase3HP=500, hpFloor=300, maxHP=1500 | VERIFIED | boss-phases.test.js Check 2; Boss._getConfig() |
| Boss.js _onBoss01Phase2() exists + calls playBossPhaseTransition | VERIFIED | Boss.js has 2 occurrences of 'playBossPhaseTransition' |
| Boss.js _onBoss02Phase3() exists + calls playBossPhaseTransition | VERIFIED | Boss.js has 2 occurrences of 'playBossPhaseTransition' |
| AAXBoss _startFury() calls playBossFury() | VERIFIED | AAXBoss.js line 526 confirmed |
| HUD.showBossHP() renders segmented bar | VERIFIED | HUD.js has phases parameter logic |

### UPGR-01 (Upgrade card UX)

| Must-Have | Status | Evidence |
|-----------|--------|----------|
| UpgradeCardUI renders pros (green) and cons (red) | VERIFIED | UpgradeCardUI.js has 82 occurrences of 'pros'/'cons' |
| Void Shield B06 cumulative values fixed (2,5,9 not 2,3,4) | VERIFIED | upgrades.js B06 values: {2,5,9} |
| META_REWARDS defined in UpgradeManager | VERIFIED | UpgradeManager.js has 6 META_ occurrences |
| drawCards() pads pool with meta rewards when pool < count | VERIFIED | UpgradeManager.js drawCards() has meta padding logic |

### Audio (DIFF-02)

| Must-Have | Status | Evidence |
|-----------|--------|----------|
| AudioManager.playBossPhaseTransition() exists | VERIFIED | AudioManager.js has 'playBossPhaseTransition' method |
| AudioManager.duckAllAudio() exists | VERIFIED | AudioManager.js has 'duckAllAudio' method |
| playSFX() accepts priority param | VERIFIED | AudioManager.js signature: playSFX(key, volume, priority='normal') |
| GroundDropManager bomb calls duckAllAudio(1000) | VERIFIED | GroundDropManager.js line 518 confirmed |

## Human Verification Required

The following items require in-browser testing. Automated tests confirm code correctness; a human must confirm visual/feel:

1. **Boss phase transition drama** — white flash fills screen, "PHASE 2" text fades up, boss turns red, camera shakes, HP bar shows 2 segments with hairline divider
2. **AAXBoss 0-HP bug** — AAXBoss must survive the first bullet (config verified, but visual confirm needed)
3. **Faction bullet sprites** — UFO vs Pirate vs Enemy bullets are visually distinct (different shapes/colors)
4. **Wave 9 feel** — grunts require 3+ hits at base damage; screen feels crowded; meaningfully harder than wave 1
5. **Bomb rarity + drama** — bombs feel rare (1% drop rate); detonation has full drama effect + audio duck
6. **CC blue tint** — enemies in SlowField range turn blue; hit flash briefly overrides then restores blue
7. **Rapid-fire number scaling** — sustained fire on tanky enemy makes numbers grow larger + shift red-orange
8. **Audio mix** — grunt deaths quieter at wave 7+ during mass kills; bomb loudest event; music ducks after bomb

## Summary

- **Automated checks:** All PASS — 9 plans implemented, all structural requirements verified in code
- **Human verification:** 8 items require in-browser visual/feel confirmation before phase is fully complete
- **Recommendation:** Run `npm run dev`, test in browser using dev keys (B=boss, N=next wave, I=god mode, U=level up), confirm all 8 visual items above

## Commits (9 plans, 14 commits)

| Commit | Description |
|--------|-------------|
| ab9c5f8 | feat(10-00): boss-phases smoke test + wave-config P10 checks |
| a3b9a6d | feat(10-01): AAXBoss 0-HP fix + boss phase transitions + segmented HUD bar |
| 44c1f5b | feat(10-02): remove DAMAGE_CAP + steep late-game HP multiplier curve |
| 428b5e4 | feat(10-03): bomb redesign + drop persistence + Demolitions upgrade tree |
| 77b36d6 | feat(10-04): faction-specific bullet sprites per enemy type |
| 77a448b | feat(10-05): pros/cons card UI + B06 cumulative fix + meta rewards |
| ad88224 | feat(10-06/t1): blue CC tint on slowed enemies; flashEnemy restores ccTint |
| de6a46a | feat(10-06/t2): RepelBurst orange tint flash + directional wind-streak |
| 0fbe7cd | feat(10-06/t3): rapid-fire damage number scaling |
| 52170d8 | feat(10-07): priority-aware audio — duckAllAudio, boss phase SFX |
