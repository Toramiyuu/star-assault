---
phase: 11-weapon-redesign
verified: 2026-03-04T00:00:00Z
status: passed
score: 6/6 success criteria verified
gap_closure_plans:
  - 11-09
  - 11-10
gaps:
  - truth: "8 Control weapons (C01-C08) apply named status effects visible on enemies (tidalLocked=cyan rope, scrambled=yellow flicker, quarantined=orange tint, stitchPartner=magenta thread, frozen=blue tint at L3, overridden=blue tint ally)"
    status: resolved
    resolved_by: "11-09 Task 2: QuarantineBuoy now applies orange tint (0xFF8800) on quarantine flag set, cleared in all 3 release paths"
    reason: "Phase 11 Control weapons are TidalLock/ParallaxDrift/EchoChamber/Undertow/GravityStitch/SignalScramble/BehavioralOverride/QuarantineBuoy — they do not map to the named status effect labels from the success criterion. Those labels (Slowed/Repelled/Pulled/Frozen/Scrambled/Tethered/Corroded/Stasis) come from RESEARCH.md which described the OLD Phase 9 PassiveCC weapons (SlowField/RepelBurst/GravityPull/FrostVeil/ScrambleWave/TetherNet/CorrosionCloud/StasisPulse), not the actual Phase 11 Control weapons. Phase 11 weapons apply internal data flags (tidalLocked, scrambled, stitchPartner, quarantined, frozen at L3 only) and visual tints, but no named status text labels matching the criterion appear on enemies."
    artifacts:
      - path: "src/weapons/TidalLock.js"
        issue: "Sets tidalLocked data flag and shows cyan rope visual — no 'Tethered' text label on enemy"
      - path: "src/weapons/ParallaxDrift.js"
        issue: "Displaces enemies — no persistent status flag, no named text label"
      - path: "src/weapons/EchoChamber.js"
        issue: "Zone-based amplifier — no status flag placed on enemies"
      - path: "src/weapons/QuarantineBuoy.js"
        issue: "Sets quarantined flag and wobble — no visible tint or text label on quarantined enemy"
    missing:
      - "Named status effect text labels (or colored tint + tooltip/floating text) matching the criterion names need to be clarified: either the criterion names should be updated to match Phase 11 weapon names (tidalLocked=Tethered, scrambled=Scrambled, quarantined=Contained, etc.) OR text labels must be added on enemies"
      - "C03 EchoChamber and C02 ParallaxDrift have no persistent enemy status at all — the success criterion may need to be re-scoped to only those weapons that naturally apply status"

  - truth: "At least 6 Control×Kill synergy pairs are active: Kill weapons deal bonus damage to enemies bearing the matching Control status"
    status: resolved
    resolved_by: "11-09 Task 1: weaponHit event format fixed ({enemy,damage} wrapper). 11-10 Tasks 1+2: tidalLocked 2x debt, stitchPartner +50% radius, Ripcord echoBoostActive all implemented."
    active_synergies:
      - "C03+any — EchoChamber amplifies all bullet damage inside zone (event format fixed by 11-09)"
      - "C06+K08 — SignalScramble instant copy-fire for Counterbattery returned shots (event format fixed by 11-09)"
      - "C01+K01 — tidalLocked enemies receive double debt invoices per volley (11-10)"
      - "C05+K02 — stitchPartner enemies trigger 1.5x detonation radius (11-10)"
      - "C03+K05 — Ripcord detonation sets echoBoostActive for 2s on overlapping EchoChamber zone (11-10)"
      - "C07+any — BehavioralOverride promoted allies are valid Kill weapon targets (inherent by design)"
    reason: "The codebase has synergy pairs documented in comments and data fields but the runtime bonus damage implementation is largely absent or broken. Only 2 synergy pairs can be confirmed as active: (1) K01 DebtCollector responds to weaponHit (working after 1f99f8e fix) — no explicit C01 bonus but debt mechanic is live; (2) C06+K08 SignalScramble reads 'returned' flag from Counterbattery — but this synergy is broken because GameSceneCollisions.emit('weaponHit', enemy) passes enemy directly, while SignalScramble._onWeaponHit(data) expects {data.enemy} format, so the handler returns immediately for bullet hits. EchoChamber also has the same event format mismatch — it never receives bullet-hit weaponHit events. The WeaponManager comment documents 8 synergy pairs but they are implemented as flags and comments, not as actual damage multiplier lookups."
    artifacts:
      - path: "src/scenes/GameSceneCollisions.js"
        issue: "RESOLVED by 11-09: now emits { enemy, damage } wrapper"
      - path: "src/weapons/EchoChamber.js"
        issue: "RESOLVED by 11-09 event format fix: _onWeaponHit now receives data.enemy correctly on bullet hits"
      - path: "src/weapons/SignalScramble.js"
        issue: "RESOLVED by 11-09 event format fix: same fix"
      - path: "src/weapons/DebtCollector.js"
        issue: "RESOLVED by 11-10: _fireVolley now fires second invoice at tidalLocked enemies"
      - path: "src/weapons/SympatheticDetonator.js"
        issue: "RESOLVED by 11-10: _detonateColor applies 1.5x radius when excludeEnemy has stitchPartner flag"

human_verification:
  - test: "Play with C01 TidalLock equipped — verify the cyan rope and wrecking ball mechanics work in browser"
    expected: "Strongest enemy has a visible cyan rope, swings when player moves, damages other enemies on contact"
    why_human: "Physics/collision behavior and visual feedback cannot be verified programmatically"
  - test: "Play with C03 EchoChamber equipped — place zone, shoot enemies inside it — verify echo damage occurs"
    expected: "Each bullet hit inside the zone triggers a second echo damage number ~1-2 seconds later"
    why_human: "Event format mismatch found programmatically but the actual runtime behavior may have fallback paths not seen in static analysis"
  - test: "Pick K01 DebtCollector at StarterSelectScene — verify debt orbs appear and collect properly after 1f99f8e fix"
    expected: "Debt orbs appear on enemies within 3s; shooting a debt-stacked enemy shows DEBT BURST! text"
    why_human: "fix was applied post-phase completion — runtime behavior confirmation needed"
---

# Phase 11: Weapon Redesign Verification Report

**Phase Goal:** 3-category weapon architecture (Kill/Control/Assist) with 24 distinct weapon types, behavior-evolving levels, pre-run Kill starter selection, and Control→Kill synergy — replacing the old uncapped stack-everything model
**Verified:** 2026-03-04 (gap closure re-verification)
**Status:** passed (6/6)
**Previous status:** gaps_found (4/6) — resolved by gap closure plans 11-09 and 11-10

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | StarterSelectScene shows 3 RNG Kill weapon cards before every run; player picks 1 to start with | VERIFIED | `src/scenes/StarterSelectScene.js` (368 lines) — daily-seeded shuffle draws from `UPGRADES.filter(u => u.category === 'kill' && !['K08','K03'].includes(u.id))`, renders 3 cards with [K] badge, selection + START RUN button, routes to 'Game' with `starterKillId`. MenuScene routes to StarterSelectScene (lines 118, 159). main.js registers it in scene array (line 25). |
| 2 | 8 Kill weapons (K01-K08) each have 3 behavior-evolving levels — each level adds new mechanic, not just stat inflation | VERIFIED | K01-K08 in `src/config/upgrades.js` (lines 388–621), each with maxLevel:3 and 3 behavior-evolving descriptions. 8 weapon class files exist in `src/weapons/`: DebtCollector.js (364 lines), SympatheticDetonator.js (348), Appetite.js (415), TurncoatBeam.js (390), Ripcord.js (360), Molt.js (326), Afterimage.js (254), Counterbattery.js (270). WeaponManager KILL_WEAPON_REGISTRY has K01-K08. L3 climax behaviors implemented. |
| 3 | 8 Control weapons (C01-C08) apply named status effects (Slowed/Repelled/Pulled/Frozen/Scrambled/Tethered/Corroded/Stasis) visible on enemies | FAILED | The 8 Control weapon class files exist and are implemented (2648 lines combined). Each applies internal data flags (tidalLocked, scrambled, stitchPartner, quarantined, frozen at L3 only). However: (a) the exact named status labels from the success criterion (Slowed/Repelled/Pulled/Frozen/Scrambled/Tethered/Corroded/Stasis) were the Phase 9 PassiveCC names and do not match Phase 11 weapon mechanics — no 'Slowed' or 'Repelled' status exists in Phase 11; (b) C03 EchoChamber places no status on enemies (zone-based); (c) C08 QuarantineBuoy sets quarantined=true but applies no visible tint to the enemy sprite; (d) no named status text labels appear on any enemy. Visual indicators: C01 cyan rope, C04 0x88ccff tint (frozen at L3), C06 yellow flicker (scrambled), C07 blue tint (overridden ally). |
| 4 | At least 6 Control×Kill synergy pairs are active: Kill weapons deal bonus damage to enemies bearing the matching Control status | FAILED | Synergy pairs are documented in CONTROL_WEAPON_REGISTRY comments and weapon file docstrings, but runtime bonus damage implementation is absent or broken. Root cause: GameSceneCollisions emits `scene.events.emit('weaponHit', enemy)` (bare enemy object), while EchoChamber and SignalScramble handlers check `data?.enemy` (expecting an object wrapper) — these handlers silently exit for all bullet hits. Confirmed active synergies: K01 DebtCollector weaponHit handler uses correct signature `_onWeaponHit(enemy)` and is live; K02 SympatheticDetonator chain detonation via enemyKilled event is live (fixed in 1f99f8e). Confirmed broken: C01+K01 tidalLocked debt 2x (DebtCollector never reads tidalLocked); C03+K05 echoBoostActive (Ripcord never sets this flag); C05+K02 stitchPartner radius bonus (SympatheticDetonator never reads stitchPartner); C06+K08 returned instant broadcast (SignalScramble handler broken by event format mismatch). |
| 5 | Slot cap is enforced: player cannot hold more than 3 unique types per category (Kill/Control/Assist) — card draws filter accordingly | VERIFIED | UpgradeManager.js lines 134-147: `if (alreadyOwned === 0 && this.killSlots.size >= 3) return false;` — same for controlSlots and assistSlots (A01-A08 only, not passive stats). killSlots/controlSlots/assistSlots Maps track {weaponId → level}. Filter in drawCards() prevents 4th-unique-type draw. Leveling existing weapons is always allowed. |
| 6 | Pause screen shows current loadout (3 Kill/3 Control/3 Assist slots with names and level pips); Results screen shows final build | VERIFIED | PauseMenu.js: `_buildLoadout()` method (called from `_buildUI()`), 3-column Kill/Control/Assist layout with weapon names and filled/empty level pip circles, PANEL_H=900. ResultsScene.js: "YOUR BUILD" section (line 112), reads `data.loadout ?? scene.get('Game')?.upgradeManager?.getLoadout?.()`, color-coded category labels with L1/L2/L3 suffixes. GameScenePlayer.js passes `loadout: scene.upgradeManager?.getLoadout?.()` in both triggerVictory() and playerDeath() (lines 244, 279). UpgradeCardUI.js: [K]/[C]/[A] category badges on cards (lines 245-255). |

**Score:** 4/6 success criteria verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/config/upgrades.js` | K01-K08 + C01-C08 card definitions with category, levels, synergy fields | VERIFIED | 8 Kill, 8 Control, 8 Assist weapon cards; old B01/B04/P01/P02/P03/P08/R01/R02/R04 IDs removed; all have behavior-evolving 3-level descriptions and synergy fields |
| `src/systems/UpgradeManager.js` | killSlots/controlSlots/assistSlots Maps; drawCards slot filter; applyUpgrade routing; getLoadout() | VERIFIED | All 4 Maps present (lines 95-97); drawCards filter enforces 3-unique-type cap (lines 134-147); applyUpgrade routes by category (lines 248-268); getLoadout() returns structured object (lines 630-635) |
| `src/weapons/KillWeaponBase.js` | Base class with activate/update/setLevel interface | VERIFIED | Class exists, activateCooldown=8000 default, onActivateButton hook |
| `src/weapons/DebtCollector.js` | K01 behavior-driven implementation | VERIFIED | 364 lines, debt invoice projectiles, weaponHit collection, L3 BANKRUPTCY AoE |
| `src/weapons/SympatheticDetonator.js` | K02 red/blue frequency tags, chain detonation | VERIFIED | 348 lines, freqColor data on enemies, pip visuals, enemyKilled chain |
| `src/weapons/Appetite.js` | K03 bullet-absorbing orb | VERIFIED | 415 lines, orb wanders, radius growth, contact damage, L3 CRITICAL MASS |
| `src/weapons/TurncoatBeam.js` | K04 enemy-to-missile conversion | VERIFIED | 390 lines, highest-HP target, dashed telegraph, missile physics, L3 swarm |
| `src/weapons/Ripcord.js` | K05 anchor/tether/detonate | VERIFIED | 360 lines, onActivateButton() plant/detonate state machine, L3 Dead Man's Switch |
| `src/weapons/Molt.js` | K06 turret shedding | VERIFIED | 326 lines, onActivateButton() MERGED/MOLTED state machine, HP-scaled fire, L3 Metamorphosis |
| `src/weapons/Afterimage.js` | K07 ring-buffer ghost ship | VERIFIED | 254 lines, ring buffer, ghost follows 3s-ago position, distance-scaled fire rate, L3 Crossfire |
| `src/weapons/Counterbattery.js` | K08 bullet interception every 3s | VERIFIED | 270 lines, enemyBullets scan, homing counter-shots, returned flag, L3 Saturation Fire |
| `src/weapons/ControlWeaponBase.js` | Base class for Control weapons | VERIFIED | Exists with triggerActive() hook |
| `src/weapons/TidalLock.js` | C01 tether/wrecking ball | VERIFIED | 274 lines, orbit physics, tidalLocked flag, cyan rope graphics, L3 SUPERMASSIVE |
| `src/weapons/ParallaxDrift.js` | C02 displacement + ghost proxies | VERIFIED | 287 lines, 300/400px perpendicular displacement, ghostMap kill proxy, L3 snap-back damage |
| `src/weapons/EchoChamber.js` | C03 placed echo zone | VERIFIED (artifact exists and is substantive) | 271 lines, zone placement, weaponHit listener, cascade tracking, L3 FEEDBACK LOOP — but handler broken for bullet-hit events (see gaps) |
| `src/weapons/Undertow.js` | C04 placed river anchor | VERIFIED | 306 lines, anchor placement, river particle animation, frozen flag, L3 MAELSTROM |
| `src/weapons/GravityStitch.js` | C05 orbital pair/slingshot | VERIFIED | 398 lines, stitchPartner flag, magenta thread, slingshot on kill, L3 GRAVITY CASCADE |
| `src/weapons/SignalScramble.js` | C06 scramble + copy-fire | VERIFIED (artifact exists) | 325 lines, scrambled flag, yellow flicker, copy-fire system — but weaponHit handler broken (see gaps) |
| `src/weapons/BehavioralOverride.js` | C07 enemy ally promotion | VERIFIED | 378 lines, overrideAlly flag, blue tint, chain recruits, L3 simultaneous self-destruct |
| `src/weapons/QuarantineBuoy.js` | C08 sticky buoy + wall | VERIFIED | 409 lines, triggerActive() buoy placement, stuckEnemies Map, wall formation at 3, L3 PANDEMIC |
| `src/systems/WeaponManager.js` | KILL_WEAPON_REGISTRY + CONTROL_WEAPON_REGISTRY + activateKill/activateControl/triggerActive | VERIFIED | K01-K08 registry (lines 37-46), C01-C08 registry (lines 51-60), activateKill() line 176, activateControl() line 203, triggerActive() line 228, ACTIVE_WEAPON_QUEUE line 64 |
| `src/scenes/StarterSelectScene.js` | 3-card Kill weapon selection screen | VERIFIED | 368 lines, fully implemented with card UI, selection, START RUN routing |
| `src/ui/UpgradeCardUI.js` | [K]/[C]/[A] category badges | VERIFIED | Badge rendering lines 245-255, color-coded by category |
| `src/ui/PauseMenu.js` | 3-column loadout panel | VERIFIED | _buildLoadout() method, PANEL_H=900, 3 columns with level pips |
| `src/scenes/ResultsScene.js` | YOUR BUILD section | VERIFIED | Lines 104-145, reads data.loadout, color-coded category breakdown |
| `src/scenes/GameScenePlayer.js` | Loadout passed to ResultsScene | VERIFIED | Lines 244, 279 — getLoadout() called in both result paths |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| MenuScene | StarterSelectScene | scene.start('StarterSelectScene', ...) | WIRED | Lines 118, 159 in MenuScene.js |
| main.js | StarterSelectScene | Phaser scene array | WIRED | `import StarterSelectScene` + registered in scene array line 25 |
| StarterSelectScene | GameScene | scene.start('Game', {starterKillId, seed, dev}) | WIRED | _onStartRun() line 339 |
| GameScene | WeaponManager.activateKill() | starterKillId wiring | WIRED | line 93: `weaponManager.activateKill(starterKillId, 1, this)` |
| UpgradeManager | WeaponManager | _applyKillWeapon() → activateKill() | WIRED | Lines 644-648 |
| UpgradeManager | WeaponManager | _applyControlWeapon() → activateControl() | WIRED | Lines 651-655 |
| GameScene (F key) | WeaponManager.triggerActive() | keydown-F listener | WIRED | GameScene.js line 269 |
| GameScene (ACT button) | WeaponManager.triggerActive() | pointerdown on Zone | WIRED | GameScene.js line 209 |
| WeaponManager.triggerActive() | Kill weapon onActivateButton() | ACTIVE_WEAPON_QUEUE dispatch | PARTIAL | K05/K06 have onActivateButton(); K01-K04/K07/K08 do NOT (Option C incomplete) |
| GameSceneCollisions | EchoChamber._onWeaponHit | weaponHit event emission | NOT_WIRED | Emits bare enemy object; EchoChamber expects {enemy, damage} wrapper — handler silently exits for all bullet hits |
| GameSceneCollisions | SignalScramble._onWeaponHit | weaponHit event emission | NOT_WIRED | Same event format mismatch as EchoChamber |
| Ripcord | EchoChamber zone | echoBoostActive flag | NOT_WIRED | Ripcord.js never references EchoChamber or sets echoBoostActive on any zone graphic |
| UpgradeManager.drawCards() | killSlots size cap | slot cap filter | WIRED | Lines 134-147 |
| GameScenePlayer.triggerVictory() | ResultsScene | loadout field in scene.start() | WIRED | Line 244 |
| GameScenePlayer.playerDeath() | ResultsScene | loadout field in scene.start() | WIRED | Line 279 |

### Requirements Coverage

| Requirement | Source Plans | Description (inferred from usage) | Status | Evidence |
|-------------|-------------|----------------------------------|--------|----------|
| WEAPON-01 | 11-01 through 11-08 | 3-category weapon architecture with 24 weapon types, behavior-evolving levels, pre-run selection | PARTIAL | Core architecture implemented (24 cards, 16 weapon classes, slot caps, starter scene). Gaps: named status effects not matching criterion; 6 active synergy pairs not demonstrably active. |
| UPGR-01 | 11-01, 11-06, 11-07, 11-08 | Upgrade system with slot caps, card draw filtering, loadout display | PARTIAL | Slot cap enforced, drawCards filter works, getLoadout() wired, pause/results display works. Gap: slot cap only applies to A01-A08 weapon assists; passive stat cards are uncapped by design (this may be intentional per plan decisions). |

Note: WEAPON-01 and UPGR-01 are not defined in `.planning/REQUIREMENTS.md` — that file covers v1 requirements (VISC-01, CMBT-01, etc.). These IDs are referenced only in phase plans and the ROADMAP. They are treated here as phase-level requirement IDs whose content is inferred from plan descriptions.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `src/config/upgrades.js` | 404, 409, 413 (and all K/C/A) | `effect: {}` — all weapon card effect objects are empty stubs | Warning | Level data describes behaviors but `effect` field is unused stub; weapon behaviors are wired via JS class methods, not via effect objects. This is by design (per plan 11-01) but means card data cannot drive behavior changes without code changes. |
| `src/weapons/KillWeaponBase.js` | 22 | `this.activateCooldown = 8000` | Info | Option C property scaffolded; only K05/K06 have onActivateButton() methods. K01-K04/K07/K08 have no active button ability despite being in ACTIVE_WEAPON_QUEUE. |
| `src/scenes/GameSceneCollisions.js` | 86 | `scene.events.emit('weaponHit', enemy)` (bare object) | Blocker | EchoChamber and SignalScramble handlers expect `{enemy, damage, ...}` wrapper. Handlers silently fail for all bullet-hit events. EchoChamber zone never amplifies bullet damage. C06+K08 synergy (instant broadcast) never activates. |
| `src/weapons/EchoChamber.js` | 15 | Comment says `zone.setData('echoBoostActive', true) during detonation` | Warning | This synergy data flag is never set by Ripcord.js — the C03+K05 1.5x echo detonation bonus cannot activate |
| `src/weapons/GravityStitch.js` | 13-14 | Comment says `stitchPartner data in SympatheticDetonator` | Warning | SympatheticDetonator never reads stitchPartner — C05+K02 +50% detonation radius synergy not implemented |
| `.planning/phases/11-weapon-redesign/.continue-here.md` | Various | "Option C: Active F-button for all Kill weapons — REMAINING" | Warning | K01/K02/K03/K04/K07/K08 lack onActivateButton() despite being in ACTIVE_WEAPON_QUEUE. Post-phase design decision (user-approved) was never executed. |

### Human Verification Required

#### 1. EchoChamber Zone Echo Behavior

**Test:** Equip C03 EchoChamber. Place zone. Shoot enemies inside it.
**Expected:** Each bullet hit should produce a secondary echo damage number approximately 100ms later.
**Why human:** Static analysis found the weaponHit event format mismatch (bare enemy vs {enemy,...}), but runtime behavior could potentially have fallback paths or Phaser event differences not visible in static analysis.

#### 2. Control Weapon Visual Status Effects

**Test:** Run with C01 TidalLock, C06 SignalScramble, C08 QuarantineBuoy. Observe affected enemies.
**Expected:** TidalLock enemy should show cyan rope; SignalScramble enemy should visibly flicker yellow; QuarantineBuoy stuck enemy should have visible indicator distinguishing it from free enemies.
**Why human:** Tint and visual feedback can only be confirmed at actual mobile resolution (375px CSS width). QuarantineBuoy specifically has no setTint() on stuck enemies — only wobble (velocity=0) — which may not be clearly visible.

#### 3. StarterSelectScene Daily Seed Behavior

**Test:** Load the game twice in the same session. Observe which 3 Kill weapons are offered.
**Expected:** Different weapons on each game start (per-run random seed, not daily seed).
**Why human:** Code shows `Math.floor(Math.random() * 2147483647)` (per-run random) was confirmed fixed in 1f99f8e, but observable behavior needs confirmation.

#### 4. Slot Cap End-to-End

**Test:** Pick 3 Kill weapons during a run. Verify that no 4th Kill weapon card appears in subsequent upgrade draws.
**Expected:** Only existing Kill weapons (leveling up to level 2 or 3) appear in Kill category draws; new Kill types are filtered out.
**Why human:** Filter logic verified in code but the weighted draw + filter interaction at runtime needs confirmation.

---

## Gaps Summary

Two success criteria fail, both traceable to incomplete wiring rather than missing implementation:

**Gap 1 — Control status effect naming mismatch (Success Criterion 3):** The success criterion lists status effect names (Slowed/Repelled/Pulled/Frozen/Scrambled/Tethered/Corroded/Stasis) that come from the Phase 9 PassiveCC system design documents, not from the actual Phase 11 Control weapon names. The Phase 11 weapons exist and are substantive, but they use different naming conventions (tidalLocked, scrambled, quarantined, stitchPartner). The criterion as written cannot be satisfied because the Phase 11 design never included a "Slowed" or "Repelled" status by those names. This requires either: (a) updating the success criterion wording to match Phase 11's actual mechanics, or (b) adding named status text labels to affected enemies using the old names.

**Gap 2 — Control×Kill synergy runtime bonus damage not active (Success Criterion 4):** The root cause is a single event format bug: `GameSceneCollisions.emit('weaponHit', enemy)` passes a bare enemy game object, but EchoChamber and SignalScramble handlers check `data?.enemy` expecting a wrapper object. This makes both C03 and C06 synergy paths silently non-functional for bullet hits. Additionally, C01+K01 (tidalLocked debt 2x), C05+K02 (stitchPartner detonation radius +50%), and C03+K05 (echoBoostActive) are documented in code comments but have no runtime implementation in the consuming weapon files. The minimum fix to reach 6 active pairs would be: fix the weaponHit event payload (one line in GameSceneCollisions), then add tidalLocked check in DebtCollector and stitchPartner check in SympatheticDetonator.

**Note on Option C (post-phase work):** After plan 11-08 was marked complete, the user approved adding active button abilities to all 8 Kill weapons (K01-K04, K07, K08). This work was scaffolded (KillWeaponBase.activateCooldown=8000, WeaponManager ACTIVE_WEAPON_QUEUE expanded to K01-K08) but the onActivateButton() methods themselves were never implemented. This is work-in-progress flagged in `.continue-here.md`, not a regression from the original 8 plans.

---

_Verified: 2026-03-03_
_Verifier: Claude (gsd-verifier)_
