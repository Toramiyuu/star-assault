# Roadmap: Star Assault — UX Overhaul

## Overview

This milestone transforms Star Assault's implemented mechanics into polished, readable gameplay that matches Survivor.io-quality UX. Four phases build on each other: HUD and orb foundations first (the highest-impact active failures), then ground drop icon system, then weapon visual feedback (the densest work), then floating text and card animation polish last. Each phase delivers a verifiable capability improvement and unblocks the next.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: HUD Foundations + XP Orb Clarity** - Orange XP orbs replace invisible green ones; stat bar removed from live HUD; HUD fill bars animate via proxy objects (gap-01 closed) (completed 2026-02-26)
- [ ] **Phase 2: Ground Drop Icon System** - Six drop types get distinct visual icons via generateTexture(); text labels eliminated
- [ ] **Phase 3: Weapon Visual Feedback** - Hit flash, health bar drain tug, death particle bursts, sustained laser glow, AoE kill logic consolidated
- [x] **Phase 4: Floating Text + Combat Polish** - FloatingTextManager pool, level-up card slide-in animation, damage numbers on kill/crit events (completed 2026-02-28)
- [x] **Phase 5: Sound Overhaul** - Weapon-specific SFX, contextual pickup/event sounds, ElevenLabs voice lines (boss taunts, level-up callouts), music variation with crossfade (completed 2026-02-28)
- [ ] **Phase 6: Mobile Controls** - Survivor.io-style visible virtual joystick (touch anywhere, ring appears at origin), auto-detect desktop vs mobile
- [x] **Phase 8: Balance Audit** - Systematic audit of all stacking exploits, drop rates, enemy HP curves, and boss one-shot conditions; produces a design spec that drives Phases 9–12 (completed 2026-03-02)
- [ ] **Phase 9: Area Defense Mechanics** - Force field ring, repelling shield, slow-on-contact zone; new upgrade cards for expanding/upgrading defensive aura abilities; designed for 30-enemy density
- [x] **Phase 10: Full Combat Rebalance** - Upgrade stacking caps, enemy HP curves tuned for high density, drop rate table redesign (bombs especially), boss damage resistance to prevent one-shots (completed 2026-03-02)
- [x] **Phase 11: Weapon Redesign** - All base weapons reworked for 30-enemy rushes; 40 upgrade cards audited and rebalanced against new combat math and area defense synergies (completed 2026-03-03)
- [ ] **Phase 12: Boss Battle Redesign** - Choreographed attack patterns for waves 4, 8, and 12 bosses; orbital minion shield phases that must be cleared before the boss can be damaged

## Phase Details

### Phase 1: HUD Foundations + XP Orb Clarity
**Goal**: Players can instantly read XP orb collection and game state at a glance — no invisible orbs, no cluttered stat strip blocking the play field
**Depends on**: Nothing (first phase)
**Requirements**: VISC-01, VISC-03
**Plans**: 2 plans
**Success Criteria** (what must be TRUE):
  1. XP orbs are visible against all six background zone colors including the nebula zones where green orbs previously vanished
  2. The bottom stat bar (DMG/RATE/SPD/SH/HP/CRIT/PIER/STK) is gone from the live gameplay HUD — it does not appear anywhere on screen during a wave
  3. HUD shield and health bars animate smoothly when their value changes (no jump-cut redraws)
  4. The magnet trail color and HUD accent colors are consistent with the new orange orb color — no visual mismatch between systems

Plans:
- [x] 01-01-PLAN.md — Switch XP orb colors to orange/gold (orb glow layers, magnet trail, XP bar, upgrade card accents)
- [x] 01-02-PLAN.md — Remove stat bar, migrate streak counter to HUD, add dirty-flag tween proxy to shield and HP bars
- [x] 01-03-PLAN.md — Gap closure: fix Phaser underscore-property tween bug; proxy objects (_shieldProxy, _healthProxy) make bar animations fire at runtime

### Phase 01.1: HUD Layout Rethink (INSERTED)

**Goal:** Players can read all HUD elements at a glance during combat — bars, icons, and counters are sized and positioned for Survivor.io-quality clarity at actual mobile resolution (1080x1920)
**Depends on:** Phase 1
**Requirements:** VISC-03
**Plans:** 2/2 plans complete
**Success Criteria** (what must be TRUE):
  1. Shield and HP bars are large enough to read at a glance during wave combat — no squinting required at 375px CSS width (typical mobile viewport)
  2. All HUD elements are positioned to avoid obscuring the active play area — no critical game objects hidden behind UI during peak combat moments
  3. The XP bar, kill streak counter, and wave indicator are legible without pausing — size and contrast meet Survivor.io-equivalent readability
  4. HUD layout matches Survivor.io-style conventions: large bars anchored to safe screen edges, minimal clutter in the center play field

Plans:
- [x] 01.1-01-PLAN.md — Extract all layout constants, resize bars to 560x30px, reposition shield/HP to Y=160/200, move XP bar to bottom (Y=1760, 920px wide), replace emoji icons with text labels, add dirty-flag fill guards
- [x] 01.1-02-PLAN.md — Human visual verification at 375px DevTools viewport (checkpoint) — issues found and fixed: bars reduced to 320x18, XP_BAR_Y=1872, backgrounds thinned

### Phase 2: Ground Drop Icon System
**Goal**: Players identify ground drop type at a glance from the icon silhouette alone — no reading required, no ambiguity between types
**Depends on**: Phase 1
**Requirements**: VISC-02
**Plans**: 2 plans
**Success Criteria** (what must be TRUE):
  1. All six drop types (Heart, Shield, Bomb, Magnet, Boost, EliteShard) display a distinct visual icon — no text label appears on any drop
  2. Each icon category is color-coded by function: red for HP (Heart), blue for Shield, orange/yellow for utility (Bomb, Magnet, Boost), purple/gold for EliteShard
  3. Drop icons remain legible at actual mobile resolution — icon silhouettes are distinguishable without zooming
  4. Picking up a drop produces a collect flash that confirms the pick-up happened

Plans:
- [ ] 02-01-PLAN.md — Generate all 6 drop icon textures in PreloadScene.create() via generateTexture() (heart, shield, bomb, magnet, boost, elite_shard)
- [ ] 02-02-PLAN.md — Rewrite GroundDropManager: sprite-based drops, sinusoidal bob, urgency flicker, collect burst, EliteShard sparkles, MAG crash fix, remove floating text on collect

### Phase 3: Weapon Visual Feedback
**Goal**: Every weapon hit, laser contact, and enemy death is visually confirmed — players never doubt whether their weapons are working
**Depends on**: Phase 2
**Requirements**: CMBT-01, CMBT-02, CMBT-03, CMBT-04, POL-03
**Success Criteria** (what must be TRUE):
  1. A white flash appears on an enemy within 100ms of a bullet landing — hit confirmation is visible during normal gameplay at wave 5+
  2. An enemy's health bar visibly drains in real-time while the twin laser beam is in contact — the player can see damage accumulating frame by frame
  3. The twin laser shows a sustained glow highlight on the enemy currently targeted by the beam
  4. Enemies killed by any weapon (including TwinLaser and bombs) produce a particle burst of 5-8 colored particles — no enemy silently disappears
  5. TwinLaser kills and bomb kills correctly increment kill streak, trigger ground drop spawns, and award XP orbs — AoE weapons behave the same as direct-fire weapons
**Plans**: 3 plans

Plans:
- [ ] 03-01-PLAN.md — Extract killEnemy() to CombatUtils.js; wire TwinLaser, bomb AoE, and PhotonDevastator kill paths through it (CMBT-04)
- [ ] 03-02-PLAN.md — Load craftpix explosion/fragment assets; implement flashEnemy() hit flash (white/red/cyan/crit variants); craftpix death explosion + 4 fragment scatter (CMBT-01, CMBT-03)
- [ ] 03-03-PLAN.md — TwinLaser cyan glow ring + 100ms kill linger; drawEnemyHealthBars dirty-flag guard; real-time HP drain during beam contact (CMBT-02, POL-03)

### Phase 03.1: Visual Asset Utilization (INSERTED)

**Goal:** Every on-screen entity is visually unambiguous — player ship is the distinct silver hero, enemies display faction-specific craftpix sprites with matching death FX, all projectiles rotate to face their travel direction, and all ships have living engine exhaust effects
**Depends on:** Phase 3
**Requirements:** CONTEXT-player-ship, CONTEXT-enemy-faction, CONTEXT-weapon-directionality, CONTEXT-engine-exhaust
**Plans:** 4/4 plans complete

Plans:
- [ ] 03.1-01-PLAN.md — Load all craftpix faction assets into PreloadScene; remove old generic enemy keys
- [ ] 03.1-02-PLAN.md — Wire craftpix enemy sprites, per-faction exhaust, damaged swap, and faction-routed death explosions
- [ ] 03.1-03-PLAN.md — Player ship: silver tint, tilt/bank, craftpix exhaust keys, low-HP smoke particles
- [ ] 03.1-04-PLAN.md — Weapon directionality: bullet rotation on all projectiles; muzzle flash at gun barrel

### Phase 4: Floating Text + Combat Polish
**Goal**: Kill events, critical hits, and level-ups are punctuated with satisfying text and animation feedback — the game communicates its rewards clearly
**Depends on**: Phase 3
**Requirements**: POL-01, POL-02
**Success Criteria** (what must be TRUE):
  1. Floating damage numbers appear when an enemy dies or a critical hit lands — no floating numbers appear on routine laser ticks or non-critical hits
  2. Level-up upgrade cards animate in from the bottom of the screen with a bounce easing — cards do not appear instantly/statically
  3. No more than 8 floating text objects are visible simultaneously — excess events are queued or discarded, never creating unreadable stacks
**Plans**: 3 plans

Plans:
- [ ] 04-00-PLAN.md — Wave 0: scaffold Puppeteer smoke test (game loads, canvas renders, no JS errors) for Nyquist compliance
- [ ] 04-01-PLAN.md — Build FloatingTextManager (8-slot pooled add.text); wire kill/crit damage numbers in GameSceneCollisions; remove unbounded inline add.text block (POL-02)
- [ ] 04-02-PLAN.md — Card slide-in from bottom with Back.easeOut stagger + exit slide-down (POL-01); fix muzzle flash position + animated Shot sprite sequence

### Phase 5: Sound Overhaul
**Goal**: Every weapon, pickup, and key moment has a distinct, satisfying sound — the game communicates through audio as clearly as it does visually
**Depends on**: Phase 4
**Requirements**: SND-01, SND-02, SND-03, SND-04
**Success Criteria** (what must be TRUE):
  1. Main gun, twin laser, orbital cannon, rear guard, and homing missiles each play a distinct fire sound
  2. Magnet pickup plays a suction-pull sound; heart/shield/bomb/boost pickups each have a distinct sound cue
  3. At least one ElevenLabs voice line fires on boss entry; level-up card display announces upgrade type
  4. At least 2 distinct in-game music tracks exist with smooth crossfade between waves/zones; boss battle plays a dedicated track
**Plans**: 5 plans

Plans:
- [ ] 05-00-PLAN.md — Wave 0: Puppeteer audio smoke test scaffold (audio-sfx.test.js)
- [ ] 05-01-PLAN.md — Asset generation scripts: ElevenLabs SFX+TTS pipeline + ffmpeg radio filter
- [ ] 05-02-PLAN.md — AudioManager rewrite: Phaser music player + polyphony SFX + wire all weapon/pickup/death/zone call sites
- [ ] 05-03-PLAN.md — VoiceManager: two-layer voice system + wire all chatter triggers (parallel with 05-02)
- [ ] 05-04-PLAN.md — PauseMenu overlay: 3 volume sliders + localStorage persistence + human audio QA checkpoint

### Phase 6: Mobile Controls
**Goal**: Players on mobile can control the ship with their thumb from any position on screen — the control scheme matches Survivor.io's virtual joystick UX
**Depends on**: Phase 4
**Requirements**: MOB-01, MOB-02
**Success Criteria** (what must be TRUE):
  1. Touching anywhere on the mobile screen (not just the ship) creates a visible joystick ring at that touch point
  2. Moving the finger within the joystick range moves the ship proportionally — full deflection = max speed
  3. On desktop, the existing mouse-follow control is unchanged
  4. Control scheme auto-detects — no manual toggle in settings required
**Plans**: TBD (requires /gsd:plan-phase 06)

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 1.1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. HUD Foundations + XP Orb Clarity | 4/4 | Complete    | 2026-02-26 |
| 1.1. HUD Layout Rethink | 2/2 | Complete    | 2026-02-27 |
| 2. Ground Drop Icon System | 0/2 | Not started | - |
| 3. Weapon Visual Feedback | 0/3 | Not started | - |
| 4. Floating Text + Combat Polish | 3/3 | Complete    | 2026-02-28 |
| 5. Sound Overhaul | 5/5 | Complete   | 2026-02-28 |
| 6. Mobile Controls | 0/TBD | Not started | - |
| 7. Wave Pacing & Scoring Rebalance | 8/8 | Not started | - |
| 8. Balance Audit | 1/1 | Complete   | 2026-03-02 |
| 9. Area Defense Mechanics | 0/5 | Not started | - |
| 10. Full Combat Rebalance | 0/9 | Complete    | 2026-03-02 |
| 11. Weapon Redesign | 8/10 | Complete    | 2026-03-04 |
| 12. Boss Battle Redesign | 3/6 | In Progress|  |
| 13. Survivor.io Weapon Overhaul | 9/9 | Complete    | 2026-03-04 |

### Phase 8: Balance Audit

**Goal:** Produce a definitive diagnosis of everything broken in the current combat loop — stacking exploits, drop rate tuning, boss one-shot conditions, and damage math — so Phases 9–12 can fix root causes rather than symptoms
**Depends on:** Phase 7
**Requirements:** DIFF-01, DIFF-02
**Success Criteria** (what must be TRUE):
  1. Every upgrade that can compound into a one-shot scenario is identified and documented with the specific combination and the damage output achieved
  2. Boss HP floors for waves 4, 8, and 12 are documented with the minimum number of shots currently needed to kill each, plus target values
  3. Drop rate table is documented with current vs. target frequencies for all 6 drop types (bombs in particular)
  4. A written design spec exists at `.planning/phases/08-balance-audit/BALANCE-SPEC.md` that Phases 10 and 11 can execute against directly
**Plans:** 1/1 plans complete

Plans:
- [ ] 08-01-PLAN.md — Read all balance-relevant source files and produce BALANCE-SPEC.md (DIFF-01, DIFF-02)

### Phase 9: Area Defense Mechanics

**Goal:** Players have a new category of defensive upgrade — aura abilities that deal with 30-enemy rushes by damaging, repelling, or slowing enemies in a radius around the ship, with upgrade cards that expand and enhance these abilities
**Depends on:** Phase 8
**Requirements:** UPGR-01
**Success Criteria** (what must be TRUE):
  1. A force field ability deals contact damage to any enemy entering a configurable radius around the player ship
  2. A repelling shield pushes nearby enemies outward when triggered — enemies cannot simply walk through it
  3. A slow-zone ability reduces movement speed of enemies within the aura radius by a configurable percentage
  4. At least 3 upgrade cards exist that expand these abilities (e.g., increase force field radius, increase repel force, increase slow percentage)
  5. All three abilities are functional during wave 7+ density (30 simultaneous enemies) without performance degradation
**Plans:** 5 plans

Plans:
- [ ] 09-01-PLAN.md — Wave 0: Puppeteer smoke test scaffold for passive CC system (passive-cc.test.js)
- [ ] 09-02-PLAN.md — PassiveCCBase, PassiveCCManager, 9 ability configs, ProximityAura starter (PA01), GameScene wiring
- [ ] 09-03-PLAN.md — CrystalOrbiters (PA02), SlowField (PA03), RepelBurst (PA04), ShockRing (PA05) + WaveManager slowFactor hook
- [ ] 09-04-PLAN.md — GravityWell (PA06), FrostVeil (PA07), ArcSentinels (PA08), VoidShroud (PA09) + GameScene damagePlayer retribution hook
- [ ] 09-05-PLAN.md — UpgradeManager cap filter + applyUpgrade passiveCC handler + UpgradeCardUI teal A badge + UPGRADES pool merge

### Phase 10: Full Combat Rebalance

**Goal:** The combat loop is fair and satisfying — no upgrade combination can one-shot a boss, bombs drop at dramatic but not overwhelming rates, and enemies scale in a way that makes every wave feel harder without feeling impossible
**Depends on:** Phase 9
**Requirements:** DIFF-01, DIFF-02, UPGR-01
**Success Criteria** (what must be TRUE):
  1. No single upgrade combination can kill any boss in fewer than 10 seconds — the balance spec from Phase 8 is fully addressed
  2. Bomb drops occur at most once every 12 seconds on average during waves 5+ — no more bomb saturation
  3. Enemy HP values produce a difficulty curve where wave 12 enemies require at least 4 hits to kill at base damage (no upgrades)
  4. Upgrade stack caps are enforced — any upgrade that previously compounded past DAMAGE_CAP=60 now hard-caps at that value
**Plans**: 9 plans (waves 1-4)

Plans:
- [ ] 10-00-PLAN.md — Wave 1: Create boss-phases.test.js smoke test + extend wave-config.test.js for Phase 10 assertions (DIFF-01, DIFF-02)
- [ ] 10-01-PLAN.md — Wave 1: Fix AAXBoss 0-HP bug (bossHP:3000 in waves.js); boss_01 phase2 dramatic transition (flash+text+tint+shake); boss_02 phase3 transition; segmented HUD boss HP bar; AAXBoss FURY mode (DIFF-02)
- [ ] 10-02-PLAN.md — Wave 1: Remove DAMAGE_CAP and DMG_MULT_CAP from constants/PlayerStats/UpgradeManager; recalibrate enemy hpMultiplier curve (wave 9=3.0, 10=3.5, 11=4.0); increase wave 11 minAlive to 50 (DIFF-01, DIFF-02, UPGR-01)
- [ ] 10-03-PLAN.md — Wave 1: Ground drop persistence until wave-end (remove 10s timer); reduce bomb chance 2.5%→1.0%; remove bomb from boss drops; Demolitions upgrade tree DEMO-01/02/03 in upgrades.js; getDemoLevel() in UpgradeManager (DIFF-01, UPGR-01)
- [ ] 10-04-PLAN.md — Wave 2 (depends 02): Load faction bullet sprites (cp_ufo_shot_1, cp_pir_shot_1, cp_enem_shot_1) in PreloadScene; apply faction-appropriate bullet texture in fireEnemyBullet/fireDiveSpread/fireAimedBullet with fallback (DIFF-01)
- [ ] 10-05-PLAN.md — Wave 2 (depends 03): Upgrade card pros/cons rendering (green/red lines); Void Shield cumulative values fix; post-max meta reward cards (META-SCORE, META-SHIELD, META-HP) injected in drawCards() (UPGR-01)
- [ ] 10-06-PLAN.md — Wave 3: CC visual feedback — blue tint on slowed enemies (SlowField + ccTint data key); orange wind-streak on RepelBurst hits; rapid-fire damage number scaling (bigger + redder with hit count) (DIFF-01)
- [ ] 10-07-PLAN.md — Wave 3: Audio priority mixing (grunt deaths = low priority; bomb = high); duckAllAudio() for bomb detonation; playBossPhaseTransition() and playBossFury() stubs; wire to Boss.js transitions and GroundDropManager bomb drama (DIFF-02)
- [ ] 10-08-PLAN.md — Wave 4: Human visual QA checkpoint — verify all Phase 10 changes in-browser; full smoke test suite gate

### Phase 11: Weapon Redesign

**Goal:** 3-category weapon architecture (Kill/Control/Assist) with 24 distinct weapon types, behavior-evolving levels, pre-run Kill starter selection, and Control→Kill synergy — replacing the old uncapped stack-everything model
**Depends on:** Phase 10
**Requirements:** WEAPON-01, UPGR-01
**Success Criteria** (what must be TRUE):
  1. StarterSelectScene shows 3 RNG Kill weapon cards before every run; player picks 1 to start with
  2. 8 Kill weapons (K01-K08) each have 3 behavior-evolving levels — each level adds new mechanic, not just stat inflation
  3. 8 Control weapons (C01-C08) apply status effects visible on enemies (tidalLocked=cyan rope, scrambled=yellow flicker, quarantined=orange tint, stitchPartner=magenta thread, frozen=blue tint at L3, overridden=blue tint ally)
  4. At least 6 Control×Kill synergy pairs are active: Kill weapons deal bonus damage to enemies bearing the matching Control status
  5. Slot cap is enforced: player cannot hold more than 3 unique types per category (Kill/Control/Assist) — card draws filter accordingly
  6. Pause screen shows current loadout (3 Kill/3 Control/3 Assist slots with names and level pips); Results screen shows final build
**Plans**: 10 plans

Plans:
- [x] 11-01-PLAN.md — upgrades.js rewrite (K01-K08 + C01-C08 cards, category/assistGroup fields on Assist cards); UpgradeManager slot tracking (killSlots/controlSlots/assistGroups Maps, drawCards filter, applyUpgrade routing, getLoadout())
- [x] 11-02-PLAN.md — Kill weapons K01-K04: ChainShot + ScatterBurst (Task 1), PulseRing + SeekerSwarm + WeaponManager K01-K04 registry (Task 2)
- [x] 11-03-PLAN.md — Kill weapons K05-K08: VoidLance + SweepBeam (Task 1), OrbitalStriker + NovaBomb + WeaponManager K05-K08 registry (Task 2)
- [x] 11-04-PLAN.md — ControlWeaponBase + ControlManager (Task 1); C01 SlowField + C02 RepelBurst + C03 GravityPull + C04 FrostVeil (Task 2)
- [x] 11-05-PLAN.md — C05 ScrambleWave + C06 TetherNet (Task 1); C07 CorrosionCloud + C08 StasisPulse + ControlManager C05-C08 registry (Task 2)
- [x] 11-06-PLAN.md — StarterSelectScene + MenuScene routing + main.js registration (Task 1); GameScene: ControlManager init, starterKill wiring, PassiveCCManager retirement (Task 2)
- [x] 11-07-PLAN.md — UpgradeCardUI category badges [K]/[C]/[A] (Task 1); PauseMenu loadout panel + ResultsScene build summary (Task 2)
- [x] 11-08-PLAN.md — Human visual QA checkpoint: StarterSelectScene, Kill weapons, slot caps, Control auras, badges, loadout panel, build summary, no JS errors
- [ ] 11-09-PLAN.md — Gap closure: fix weaponHit event format mismatch (GameSceneCollisions emits bare enemy; EchoChamber/SignalScramble expect {enemy,damage} wrapper); add QuarantineBuoy stuck-enemy orange tint
- [ ] 11-10-PLAN.md — Gap closure: implement 3 runtime synergy bonuses (C01+K01 tidalLocked 2x debt rate; C05+K02 stitchPartner +50% detonation radius; C03+K05 Ripcord sets echoBoostActive on EchoChamber zone)

### Phase 12: Boss Battle Redesign

**Goal:** Each of the three area bosses has a distinct, choreographed fight with orbital minion phases — bosses feel like skill challenges rather than damage races, and the orbital shield mechanic makes area defense upgrades directly relevant to winning
**Depends on:** Phase 11
**Requirements:** BOSS-01, BOSS-02, BOSS-03
**Success Criteria** (what must be TRUE):
  1. Wave 4 boss has at least 2 distinct attack phases and an orbital minion phase — defeating the orbitals is required before the boss takes full damage
  2. Wave 8 boss has at least 3 distinct attack phases with escalating patterns; a skilled player can survive without taking damage if they read the tells
  3. Wave 12 (Alex Final Boss) has a transformation sequence at 25% HP, a second form with new attack patterns, and orbital minions in both forms
  4. A first-time player seeing each boss cannot skip the fight by stacking a single upgrade — the choreography requires active dodging regardless of loadout
**Plans**: 6 plans

Plans:
- [x] 12-00-PLAN.md — Wave 0: extend boss-phases.test.js with Phase 12 warn-not-fail checks (DialogueOverlay import, orbital group isolation, boss phase config structures) (completed 2026-03-04)
- [x] 12-01-PLAN.md — DialogueOverlay system: portrait + name + dialogue box + tap-to-dismiss; wire instance onto GameScene (completed 2026-03-04)
- [x] 12-02-PLAN.md — Boss 1 Interceptor: 6s rhythm cycle, 800ms strafe telegraph, 4 orbital drones gate at HP 600, phase transition cutscenes (completed 2026-03-04)
- [x] 12-03-PLAN.md — Boss 2 Gunship: 9s rhythm cycle, 1200ms charge beam telegraph, 4 satellite turrets (fixed positions), phase transition cutscenes (PRE-EMPTED — Boss 2 done in 12-02) (completed 2026-03-04)
- [x] 12-04-PLAN.md — Alex Dreadnought: Phase 1 orbital drones at cycle 2 (HP floor 2250), Horn Mode Dual Laser Cross + 6s cycle, corrupted orbitals at 50% Horn Mode HP (completed 2026-03-04)
- [ ] 12-05-PLAN.md — Human visual QA checkpoint: all three boss fights verified end-to-end

### Phase 7: Wave Pacing & Scoring Rebalance — revisit wave durations, enemy spawn rates, difficulty curve, and scoring system to make progression feel satisfying and appropriately challenging

**Goal:** Complete game redesign — 12-wave arc with 3 area bosses, Survivor.io enemy density, 3-shot default weapon, craftpix parallax backgrounds, choreographed boss attack patterns, and a FiGGYZ World daily-play results screen with letter grades and "See you tomorrow!" messaging
**Requirements**: WAVE-STRUCT-01, WAVE-STRUCT-02, WAVE-STRUCT-03, DIFF-01, DIFF-02, WEAPON-01, UPGR-01, BG-01, BG-02, BG-03, BOSS-01, BOSS-02, BOSS-03, SCORE-01, SCORE-02, SCORE-03
**Depends on:** Phase 6
**Plans:** 3/6 plans executed

Plans:
- [ ] 07-00-PLAN.md — Wave 0: scaffold wave-config.test.js and scoring.test.js (Nyquist test scaffolds)
- [ ] 07-01-PLAN.md — WaveManager state machine rewrite (IDLE/ANNOUNCE/ACTIVE/ESCALATE/CLEAR/BOSS_ENTRY/BOSS_ACTIVE/VICTORY) + 12-wave waves.js config + HUD wave timer bar
- [ ] 07-02-PLAN.md — 3-shot default main gun (always-on fan spread from wave 1) + XP threshold rebalance (120/180/250+) + DAMAGE_CAP=60
- [ ] 07-03-PLAN.md — Replace ScrollingBackground with 3-layer craftpix parallax system; area-based backgrounds with 1s crossfade; enemy bullets changed to orange-yellow
- [ ] 07-04-PLAN.md — Area Boss 1 (wave 4, craftpix Boss_01, 3 attack phases) + Area Boss 2 (wave 8, craftpix Boss_02, 3 attack phases)
- [ ] 07-05-PLAN.md — Alex Final Boss Phase 2 redesign: choreographed 8s attack rhythm in Phase 1; Dark Souls-esque HP-refill transformation at 25%; enhanced Phase 2 attack set
- [ ] 07-06-PLAN.md — ScoreManager: streak multiplier + letter grade + wave-clear bonus; HUD live score counter; ResultsScene craftpix You_Win panel + letter grade + "See you tomorrow!"
- [ ] 07-07-PLAN.md — Full 40-card upgrade redesign: power-ceiling compliance (DAMAGE_CAP=60), AoE weight increases, cumulative-values audit, synergy reference consistency

### Phase 13: Survivor.io Weapon Overhaul — replace K/C/A 24-weapon system with auto-fire 40-weapon pool, 5 slots, 5 levels, evolution mechanic, facing-direction weapons, all-4-edge enemy spawning

**Goal:** Players experience a true Survivor.io-style weapon system — all 40 weapons auto-fire on independent timers, directional weapons respond to movement, 360-degree enemy pressure from all 4 screen edges, and a 5-slot weapon cap with evolution at level 5
**Requirements**: WEAPON-OVERHAUL-01, WEAPON-OVERHAUL-02, WEAPON-OVERHAUL-03, WEAPON-OVERHAUL-04, WEAPON-OVERHAUL-05, WEAPON-OVERHAUL-06, WEAPON-OVERHAUL-07
**Depends on:** Phase 12
**Plans:** 9/9 plans complete

Plans:
- [ ] 13-01-PLAN.md — Infrastructure: delete K/C/A weapon files, create src/config/weapons.js (40-weapon registry), rewrite WeaponManager with WEAPON_REGISTRY + stub entries
- [ ] 13-02-PLAN.md — Config: rewrite upgrades.js (40 weapons at 5 levels + 6 support passives PS01-PS06), rewrite UpgradeManager (weaponSlots/passiveSlots, 5/6-slot caps, evolution hook)
- [ ] 13-03-PLAN.md — Wiring: remove ACT button + F key from GameScene, add facingAngle init + tracking in GameScenePlayer, update StarterSelectScene to draw from full 40-weapon pool
- [ ] 13-04-PLAN.md — Weapons W01-W10: omnidirectional (W01-W05) + auto-targeting (W06-W09) + first directional weapon W10 Railgun; register in WeaponManager
- [ ] 13-05-PLAN.md — Weapons W11-W20: facing-direction (W11-W15) + bounce/physics (W16-W19) + chain lightning W20; register in WeaponManager
- [ ] 13-06-PLAN.md — Weapons W21-W30: chain (W21-W22) + orbital/summon (W23-W27) + zone-denial start (W28-W30); register in WeaponManager
- [ ] 13-07-PLAN.md — Weapons W31-W40: zone-denial rest (W31-W33) + status/DoT (W34-W37) + movement-interactive (W38-W40); complete WEAPON_REGISTRY; add freeze support + enemyKilled event
- [ ] 13-08-PLAN.md — Spawning + feedback: 4-edge getEdgeSpawnPosition() with 25/25/25/25 split + 250-enemy density cap; FloatingTextManager pool 8->16 + every-hit spawnHit()
- [ ] 13-09-PLAN.md — Human visual QA checkpoint: pre-verification smoke test + all 7 gameplay checks (starter pick, auto-fire, directional, 4-edge spawning, slot cap, damage numbers, zero JS errors)
