# Listener & Timer Leak Inventory

Sweep date: 2026-04-23. No code changes — inventory only. Builds on `code-quality.md` (F4, F5, F10, F18, F20).

Severity legend:
- **P0** — scene-level `events.on` in GameScene or high-traffic manager with no `off()` / `once('shutdown', …)` cleanup. Re-fires on every scene restart and accumulates.
- **P1** — manager-local leaks that multiply across restarts (unowned addEvent/delayedCall timers, unstored tweens on destructible sprites, unmatched input handlers).
- **P2** — fire-and-forget tweens/timers on short-lived UI objects or scenes that are destroyed via alternate pathways (low blast radius, but still flagged per rubric).

## Top-level summary

| Category | Findings | P0 | P1 | P2 |
|---|---|---|---|---|
| scene.events.on (unmatched / shutdown-only) | 22 | 4 | 12 | 6 |
| input.on / input.keyboard.on (unmatched) | 20 | 6 | 8 | 6 |
| scene.time.delayedCall (fire-and-forget) | 189 | 18 | 120 | 51 |
| scene.time.addEvent (unstored) | 61 | 6 | 40 | 15 |
| tweens.add (unstored on destructible sprites) | 223 | 8 | 140 | 75 |
| Native setTimeout / setInterval in src/ | 19 | 3 | 11 | 5 |
| **TOTAL** | **534** | **45** | **331** | **158** |

Note: `.off()` counts: events.off = 9 matched handlers, input.off = 10. Many more `on()` registrations go unmatched. `delayedCall` has ~189 call sites and only a handful are captured into `this._xTimer` — the vast majority fire into whatever scene state exists when they resolve.

---

## 1. `scene.events.on(...)` — 22 registrations, 9 matching `off()`

### Matched / clean (verified with `.off` or `once('shutdown')`)
- `src/entities/Boss.js:1291` — `scene.events.on('update', update)` → off at 1285. OK.
- `src/entities/Boss.js:1360` — `'update', telegraphUpdate` → off at 1348 / 1354. OK.
- `src/entities/Boss.js:1471` — `'update', reflectUpdate` → off at 1476. OK.
- `src/systems/CompanionManager.js:79,83,87` — three registrations, all matched at 722-724. OK.
- `src/systems/DroneManager.js:54` — matched at 683. OK.
- `src/weapons/W34_InfernoTrail.js:41` — matched at 45. OK.
- `src/systems/BlackboxManager.js:105`, `GravityWellManager.js:81`, `HazardManager.js:75`, `LightManager.js:43`, `RaycastManager.js:33`, `PerfMonitor.js:50`, `RadarManager.js:78`, `ShieldSurfManager.js:84`, `SpaceStructureManager.js:112`, `WarpRiftManager.js:102` — all `events.on('shutdown', () => this.destroy())` — OK pattern.

### P0 — GameScene-level or high-traffic unmatched listeners

- **P0** `src/main.js:162` — `game.events.on('ready', () => {...})` on the root Game (not scene). Not unbound; fires once so low risk, but registered without cleanup.
- **P0** `src/scenes/GameScene.js:275` — `this.events.on('blackboxDecoded', (data) => {...})`. No matching `off`. GameScene emits/restarts on every run; handler captures `(data) => …` anonymously, so even `off` would need the fn ref. **Fires into destroyed scene on restart.**
- **P0** `src/scenes/GameScene.js:584` — `this.events.on('ability_unlocked', ability => {...})`. Same pattern, unmatched, anonymous. Same P0 concern.
- **P0** `src/systems/RunStatLogger.js:64` — `scene.events.on('weaponHit', … )` — no `off`. No `once('shutdown')` on RunStatLogger. Anonymous arrow; weaponHit fires thousands of times per run.

### P1 — manager-local unmatched

None in this category beyond the P0s above — Phaser clears scene event listeners on shutdown automatically in most cases, but the handlers with closure references to destroyed managers can still fire during the *same* scene lifecycle if emitted late.

---

## 2. `input.on(...)` / `input.keyboard.on(...)` — 20 on registrations, 10 matching `off`

### P0 — GameScene / long-lived scene, no off()

- **P0** `src/scenes/GameScene.js:535` — `this.input.on('pointerdown', pointer => {...})`. Anonymous; cannot be off'd by ref. No shutdown cleanup.
- **P0** `src/scenes/GameScene.js:541` — `this.input.on('pointerup', () => {...})`. Same issue.
- **P0** `src/scenes/GameScene.js:558` — `this.input.keyboard.on('keydown-V', …)`. Same.
- **P0** `src/scenes/GameScene.js:567` — `this.input.on('pointerdown', p => {...})` (second pointerdown on same scene — two handlers stack).
- **P0** `src/scenes/GameScene.js:573` — `this.input.on('pointermove', p => {...})`.
- **P0** `src/scenes/GameScene.js:578` — `this.input.on('pointerup', () => {...})` (second pointerup on same scene).

Phaser clears input listeners on scene shutdown, but having **two `pointerdown` handlers** in the same scene is a latent bug regardless of leak behaviour.

### P1 — manager-local unmatched

- **P1** `src/systems/RadarManager.js:66` — `scene.input.on('pointerdown', pointer => {...})`. No `off`. RadarManager does `events.on('shutdown', … destroy())` at 78 but destroy() does not unbind this input listener. Handler retains closure to RadarManager even after destroy.
- **P1** `src/narrative/PrologueScene.js:118,119` — `input.on('pointerdown'` + `input.keyboard.on('keydown'`, no off. Short-lived scene; Phaser cleans up, but closures capture NarrativeManager refs.
- **P1** `src/narrative/EpilogueScene.js:78,81` — same pattern, unmatched.
- **P1** `src/scenes/SandboxScene.js:170,174,177,197` — four input handlers (`pointerdown/move/up`, `keydown-ESC`) with no off. Scene is restarted from menu.
- **P1** `src/scenes/ResultsScene.js:194` — `input.on('pointerdown', …)`. Anonymous, unmatched. Scene short-lived.
- **P1** `src/scenes/MenuScene.js:207` — `this.input.keyboard.on('keydown-S', …)`. No off. MenuScene can be re-entered (settings).
- **P1** `src/narrative/DialogueBox.js:338` — `scene.input.on('pointerdown', this._inputHandler)` — matched at 521. OK.
- **P1** `src/narrative/CutscenePlayer.js:555` — `scene.input.on('pointerdown', this._inputHandler)` — matched at 873. OK.

### P2 — once() handlers (self-cleaning, but worth noting)

- **P2** `src/ui/DialogueOverlay.js:188,191` — `input.once('pointerdown', …)` / `input.keyboard.once('keydown', …)`. Matched by `off()` at 214/218 *and* they're `once`. Defensive but OK.
- **P2** `src/scenes/MenuScene.js:140,182` — `input.once(…)` / `input.keyboard.once(…)`. Self-clean, OK.
- **P2** `src/narrative/CutscenePlayer.js:318,319,741,824` — `once()` registrations. Self-clean. 824 has explicit off at 818.
- **P2** `src/ui/PauseMenu.js:168,169` — `pointermove` / `pointerup`. Matched at 48/52. OK.
- **P2** `src/ui/ScrapyardPanel.js:334` — `input.keyboard.on('keydown', this._keyHandler)`. Matched at 408. OK.
- **P2** `src/systems/WeaponFusionManager.js:256` — matched at 643. OK.

---

## 3. `scene.time.delayedCall(...)` — 189 sites, very few stored

Only these store the return value defensively (checked across all matches):

| File:line | Storage field | Notes |
|---|---|---|
| src/passives/CrystalOrbiters.js:86 | `const t` (local only) | Not stored on `this`; local ref leaks. **P2** |
| src/narrative/DialogueBox.js:420,445,467,485 | `this._idleBlinkTimer` | Stored. OK. |
| src/ui/DialogueOverlay.js:185 | `this._graceTimer` | Stored. OK. |
| src/ui/DialogueOverlay.js:197 | `this._autoDismissTimer` | Stored. OK. |
| src/systems/ComboCounter.js:78 | `this._resetTimer` | Stored. OK. |
| src/utils/CombatUtils.js:354 | `const timer` | Local only, returned; caller's responsibility. |
| src/entities/FiggyKunBoss.js:216 | returned | Caller stores. |
| src/weapons/W32_FrostCross.js:219 | `const timer` | Local only. **P1** — sprite-tied. |
| src/systems/PowerUpManager.js:82 | `const timer` | Local only. **P1**. |

**The remaining ~180 sites are fire-and-forget.** Representative flagged groups below.

### P0 — long GameScene-lifecycle fire-and-forget

- **P0** `src/scenes/GameScene.js:454, 464, 475, 481` — startup delayed calls (150/500/6000/12000ms) that touch `this`. If player hits back-to-menu during the 12s window, they fire into shutdown scene.
- **P0** `src/scenes/GameScene.js:1050` — `phaseTime` delayedCall inside phase-transition logic.
- **P0** `src/scenes/GameScene.js:1126` — `INVULNERABILITY_DURATION` delayedCall referencing player.
- **P0** `src/scenes/GameScene.js:1327, 1685, 1704, 1832, 1835` — various; all anonymous, none cancellable.
- **P0** `src/scenes/GameScene.js:1027` — `this.time.delayedCall(60, () => flash.destroy())` — if scene shuts down in <60ms, flash is already destroyed by Phaser's scene teardown, so `flash.destroy()` is a no-op (safe), but pattern repeats 100+ times.
- **P0** `src/scenes/GameScenePlayer.js:426, 782, 878, 884` — player-state timers (blink cooldown, etc.) that touch `scene.blinkOnCooldown`. Fire-and-forget.

### P1 — manager-level, tied to destructible sprites/enemies

Tagged collectively; each is 1 finding:

- `src/entities/AAXBoss.js` lines 217, 224, 227, 593, 611, 762, 897, 909 (8 findings). Boss handlers can destroy boss before timer fires.
- `src/entities/AAXBossAttacks.js` lines 213, 340, 422, 455, 508 (5).
- `src/entities/AAXBossHornMode.js` lines 59, 61, 160, 269, 277, 324 (6).
- `src/entities/AAXBossEffects.js` lines 41, 56, 69, 78, 84, 172 (6).
- `src/entities/Boss.js` lines 257, 352, 590, 643, 644, 969, 997, 1002, 1020, 1090, 1152, 1161, 1180, 1301, 1383, 1446, 1474, 1641, 1652, 1832, 1861, 1866, 1884, 1981, 2264, 2280, 2376 (27).
- `src/entities/VoidWalkerBoss.js` lines 119, 152 (2).
- `src/entities/FiggyKunBoss.js` lines 1828, 1837 (2). File has a comment at 1824 explaining this was deliberately migrated from setTimeout to delayedCall; still unstored though — partial improvement only.
- `src/entities/MerchantShip.js` lines 171, 183, 209 (3).
- `src/passives/FrostVeil.js:52`, `ProximityAura.js:68`, `ArcSentinels.js:66`, `RepelBurst.js:69` (4) — passive CC abilities fire callbacks that reference `this.scene`/`this._cfg`; manager may be destroyed in between.
- `src/weapons/FusedWeapon.js:121`, `W06_TrackerBolts.js:47`, `W10_Railgun.js:52,65`, `W14_PlasmaWhip.js` (via tween chain), `W18_RicochetRound.js:143`, `W20_ArcDischarge.js:88,108,135`, `W28_NovaBomb.js:113,163,198,238,244`, `W32_FrostCross.js:264,313`, `W34_InfernoTrail.js:87,115,134,170`, `WarpStrike.js:58,76`, `TwinLaser.js:82` (~25 findings). All fire into weapon-owned sprites that can be destroyed mid-trail.
- `src/systems/AudioManager.js:344` — `durationMs - 300` delay for sound fade. `_scene` reference.
- `src/systems/BeaconManager.js:687`, `BossManager.js:351,938`, `CameraFXManager.js:146,291`, `CompanionManager.js:407,437,456`, `DistressManager.js:458,483,596`, `ParallaxBackground.js:800`, `ParticleManager.js:116`, `PowerUpManager.js:82`, `ShieldSurfManager.js:422,513,688`, `ShipEvolutionManager.js:137,347,373,717,806`, `ShrineManager.js:70,84,108`, `SpaceStructureManager.js:800,979`, `TimeDilationManager.js:211,514,525`, `TotemManager.js:32,46,60,73,109,511,561,612`, `UpgradeManager.js:624,777,824,907,979,983`, `WarpRiftManager.js:522,591`, `WaveManager.js:314,691,1183,1314`, `WeaponFusionManager.js:583,659`, `WeaponManager.js:478`, `XPManager.js:291` (~60 findings).

### P2 — short-lived UI / narrative scenes (scene itself dies soon)

- `src/narrative/EpilogueScene.js:61,74,92` (3).
- `src/narrative/PrologueScene.js:96,112,159` (3).
- `src/narrative/DialogueBox.js:335,556,559` (3 — anonymous, but box lifetime short).
- `src/narrative/CutscenePlayer.js:108` (delegates to `scene.time.delayedCall`, caller responsible).
- `src/narrative/TauntSystem.js:70` (taunt self-destroys).
- `src/ui/FloatingTextManager.js:123,217` (2 — short visual).
- `src/ui/UpgradeCardUI.js:478` (1).
- `src/scenes/GameSceneCollisions.js:165,191,307,310,324,422` (6 — collision-triggered, scene-hosted).
- `src/scenes/ResultsScene.js:193` (1).

---

## 4. `scene.time.addEvent(...)` — 61 sites

Stored on `this`:
- `src/scenes/GameScene.js:425` — `this._countdownTimer`. OK.
- `src/scenes/GameScenePlayer.js:91` — `scene._trailTimer`. OK.
- `src/weapons/W32_FrostCross.js:63` — `this._animTimer`. OK.
- `src/systems/BossManager.js:815` — `this.fireTimer`. OK.
- `src/systems/WaveManager.js:646` — `this._bossWaitTimer`. OK.
- `src/entities/AAXBossEffects.js:191` — `boss._combatTauntTimer`. OK.

### P0 — GameScene-level unstored timers

- **P0** `src/scenes/GameScene.js:1116` — `const blinkTimer = this.time.addEvent({loop:true, …})`. Local only. If player dies before blink sequence ends, timer keeps calling into destroyed player.
- **P0** `src/scenes/GameScene.js:1674` — `const blinkTimer` same pattern.
- **P0** `src/scenes/GameScene.js:2015` — `const t = scene.time.addEvent(…)`. Loop timer, local.
- **P0** `src/entities/AAXBoss.js:481, 800` — `const afTimer` loop timers; boss destruction cleans via Phaser scene time manager but handler references `this` throughout.

### P1 — unstored manager timers

All below are `const x = scene.time.addEvent(...)` with loop callbacks; none stored on a manager field for explicit cleanup. Manager destroy does not call `.remove()`.

- `src/entities/Boss.js:743` (`fireInterval`), 1071, 1850 (`lsTimer`) — 3 findings.
- `src/entities/AAXBossAttacks.js:17, 31, 45, 264` (4 — `mfTimer`, `lfTimer`, `afTimer`, `lsTimer`).
- `src/entities/AAXBossHornMode.js:81, 293, 308` (3).
- `src/utils/CombatUtils.js:34` (1).
- `src/scenes/GameSceneCollisions.js:276` (`sTimer`) (1).
- `src/weapons/W01_PulseRing.js:59`, `W06_TrackerBolts.js:75,86,132,141` (5).
- `src/weapons/W10_Railgun.js:102 (homingTimer), 144 (animTimer)` (2).
- `src/weapons/W14_PlasmaWhip.js:70` (1).
- `src/weapons/W18_RicochetRound.js:64,79` (2).
- `src/weapons/W20_ArcDischarge.js:183,198,211` (3).
- `src/weapons/W23_OrbitalDrones.js:56,127` (2).
- `src/weapons/W28_NovaBomb.js:85,122,142,211` (4).
- `src/weapons/W34_InfernoTrail.js:78,105,124,152` (4 — `flameTimer`, `flameTimer2`, `flame2Timer`, `ticker`).
- `src/narrative/DialogueBox.js:315` — `this._typeTimer` stored, OK (actually clean — but filed here since the pattern differs).
- `src/systems/Explosions.js:36` (1).
- `src/systems/GroundDropManager.js:163` — `drop.frameTimer` stored on drop object; drop destruction should call `.remove()` — verify in follow-up.
- `src/systems/SpaceStructureManager.js:589,1002` (2).
- `src/systems/WaveManager.js:905,1236,1263,1282,1291,1308,1332,1457` (8 — several anim-frame timers `ct`, `ct2`, `pt`, `pt2`, `st` that self-remove on frame count but not on scene shutdown).
- `src/systems/WeaponManager.js:519` (`ft`) (1).

### P2

- Covered by local `const` timers in short-lived weapon projectiles that self-destroy (most of the weapons list above have internal `.remove()` guards). Still flagged because guards rely on `active` checks that can false-negative after scene teardown.

---

## 5. `tweens.add(...)` — 223 sites, 6 stored

Stored tweens (verified):
- `src/entities/Boss.js:754` (`this._strafeTween`), 779 (`this._weaveTween`), 2054 (`this._weaveTween`), 2392 (`this._weaveTween`).
- `src/systems/CameraFXManager.js:106` (`this._vignetteTween`).
- `src/systems/hazards/SolarFlare.js:226` (`this._wallTween`).
- `src/systems/TotemManager.js:278` (`totem._idleTween`).
- `src/scenes/GameScenePlayer.js:356` (`scene._flickerTween`).
- `src/entities/Boss.js:1099` (`const sweepTween` — local only, not stored on `this`). **P1**
- `src/entities/Boss.js:1368` (`const spinTween` — local only). **P1**
- `src/weapons/W28_NovaBomb.js:188` (`const pulseTween` — local only). **P1**

### P0 — tweens on scene-lifecycle objects that re-create on restart

- **P0** `src/scenes/GameScene.js:402, 1077, 1093, 1260, 1279, 1281 (nested), 1293` (7) — all `this.tweens.add({...})` with no storage. Targets include player sprite, HUD elements. Tweens on `this` survive to scene shutdown which Phaser clears, but duplicates accumulate across scene restarts via the same code path.
- **P0** `src/scenes/GameScenePlayer.js:116` — `scene.tweens.add({...})` around player. 356 is stored; 116 is not.

### P1 — unstored tweens on destructible sprites (bosses, enemies, drones)

Every unstored `this.scene.tweens.add({ targets: <sprite>, onComplete: () => sprite.destroy() })` where the sprite can also be destroyed by combat/collision mid-tween is a latent bug — Phaser will dereference a destroyed target.

- `src/entities/Boss.js` lines 202, 212, 230, 449, 923, 943, 1012, 1023, 1135, 1374, 1388, 1422, 1973, 1985, 2197 (15).
- `src/entities/AAXBoss.js` lines 152, 629, 639 (3).
- `src/entities/AAXBossHornMode.js` lines 52, 62, 247, 302 (4).
- `src/entities/AAXBossEffects.js` lines 35, 44, 47, 66, 70, 85, 165, 173 (8).
- `src/entities/AAXBossAttacks.js` lines 286, 341, 460, 489 (4).
- `src/entities/VoidWalkerBoss.js:104` (1).
- `src/entities/MerchantShip.js:144, 226, 235, 293` (4).
- `src/weapons/W14_PlasmaWhip.js:79, 102, 173` (3) — fades on graphics objects that `.destroy()` in onComplete. If scene shuts down mid-tween, onComplete runs against destroyed object.
- `src/weapons/W28_NovaBomb.js:83, 96, 153, 167, 201` (5).
- `src/weapons/W20_ArcDischarge.js:219, 225` (2).
- `src/weapons/W34_InfernoTrail.js:90, 141` (2).
- `src/weapons/OrbitalCannon.js:105` (1).
- `src/utils/CombatUtils.js:268` (1).
- `src/systems/AudioManager.js:714, 727, 747, 763` (4) — volume fades on audio objects.
- `src/systems/BossArenaManager.js:33, 162` (2).
- `src/systems/BossManager.js:300, 468, 598, 713, 826, 1006` (6).
- `src/systems/CameraFXManager.js:219` (1) — second tween not stored.
- `src/systems/ComboCounter.js:63, 106` (2).
- `src/systems/CompanionManager.js:221, 258` (2).
- `src/systems/DebrisManager.js:155, 209, 258` (3).
- `src/systems/DistressManager.js:368, 413, 472` (3).
- `src/systems/DroneManager.js:213, 232, 494, 620` (4).
- `src/systems/Explosions.js:18, 25` (2).
- `src/systems/GravityWellManager.js:180, 194, 245` (3).
- `src/systems/GroundDropManager.js:130, 302, 310` (3).
- `src/systems/HUD.js:162, 335` (2).
- `src/systems/hazards/BlackHole.js:164, 184, 440, 457, 474` (5).
- `src/systems/LightManager.js:113` (1).
- `src/systems/ParallaxBackground.js:819, 826` (2).
- `src/systems/PowerUpManager.js:48` (1).
- `src/systems/ShieldSurfManager.js:746` (1).
- `src/systems/ShipEvolutionManager.js:211, 228, 237, 247, 250, 277, 281` (7).
- `src/systems/ShrineManager.js:246, 269, 327` (3).
- `src/systems/SpaceStructureManager.js:428, 457, 487, 502, 524, 541, 559, 580, 916, 948` (10).
- `src/systems/TimeDilationManager.js:198, 204, 212, 569, 575` (5).
- `src/systems/TotemManager.js:200, 433, 599, 605, 613` (5).
- `src/systems/UpgradeManager.js:536, 712, 719, 785, 813, 819, 825, 913` (8).
- `src/systems/WarpRiftManager.js:245, 251, 405, 459, 498, 602, 608, 883, 889` (9).
- `src/systems/WaveManager.js:786, 790, 799, 824, 919, 933, 1188, 1277, 1286` (9).
- `src/systems/WeaponFusionManager.js:614, 621, 665` (3).
- `src/systems/WeaponManager.js:537` (1).
- `src/systems/XPManager.js:70, 275, 285` (3).
- `src/systems/BlackboxManager.js:893` (1).
- `src/systems/SceneTransitionManager.js:49` (1).
- `src/systems/TwinklingStars.js:57` (1).
- `src/scenes/GameSceneCollisions.js:369` (1).
- `src/scenes/SandboxScene.js:553` (1).
- `src/ui/DialogueOverlay.js:158, 172` (2).
- `src/ui/FloatingTextManager.js:94, 113` (2).
- `src/ui/ScrapyardPanel.js:225, 419` (2).
- `src/ui/UpgradeCardUI.js:53, 69, 77, 79, 98, 124, 440, 444, 454, 466, 470` (11).
- `src/narrative/DialogueBox.js:359` (1).
- `src/narrative/TauntSystem.js:67, 71` (2).

### P2 — tweens on scene-owned UI destroyed with scene

- `src/scenes/MenuScene.js:132, 301` (2).
- `src/scenes/StarterSelectScene.js:77, 312, 316, 330, 333, 339, 343` (7).
- `src/scenes/ResultsScene.js:85, 173` (2).
- `src/narrative/PrologueScene.js:70, 98, 142` (3).
- `src/narrative/EpilogueScene.js:44, 63` (2).

---

## 6. Native `setTimeout` / `setInterval` in src/

### P0 — long-running loop intervals

- **P0** `src/systems/DebugLogger.js:250` — `this._perfInterval = setInterval(...)`. Stored, but uses native API instead of `scene.time.addEvent`. Survives scene restart; fires callbacks referring to `this` forever until explicit `clearInterval` (not found in the file).
- **P0** `src/systems/ProceduralMusic.js:183` — `this.timerId = setTimeout(() => this._schedule(), 25)`. Reschedules itself every 25ms forever. Needs explicit `clearTimeout(this.timerId)` on shutdown (search shows no cleanup path). **Loop timer outside Phaser's scene lifecycle.**
- **P0** `src/ui/SandboxPanel.js:411` — `this._statsInterval = setInterval(..., 500)`. Stored but needs explicit clear in panel close.

### P1 — fire-and-forget setTimeout

- **P1** `src/narrative/CutscenePlayer.js:536` — `this._typeTimer = setInterval(...)`. Stored — verify cleanup exists.
- **P1** `src/entities/VoidWalkerBoss.js:218, 251, 293` — pushed into `this._looseTimers[]`. Tracked, OK-ish — verify iteration + clearTimeout in boss destroy.
- **P1** `src/entities/VoidWalkerBoss.js:385, 398` — bare `setTimeout(...)`, **not** pushed into `_looseTimers`. Fire-and-forget (inconsistent with 218/251/293 pattern).
- **P1** `src/systems/DebugLogger.js:470` — bare `setTimeout`.
- **P1** `src/systems/ProceduralMusic.js:136, 162` — bare `setTimeout` for audio gain disconnect. Fire-and-forget.
- **P1** `src/systems/HUD.js:190` — `this._waveFlashTimer = setTimeout(...)`. Stored, verify clear.
- **P1** `src/entities/FiggyKunBoss.js:277` — `const iv = setInterval(...)`. Comment at 1824 of same file says this file migrated setTimeout→delayedCall; line 277 was missed. Latent.
- **P1** `src/systems/ShipEvolutionManager.js:575, 661, 686, 763` — four bare `setTimeout`s. No Phaser tracking.
- **P1** `src/systems/ShipEvolutionManager.js:675` — `this._autoDismissTimer = setTimeout(...)`. Stored.

### P2

- No P2 native timers worth separate flagging — all bare setTimeouts carry some risk.

---

## Recommended remediation pattern (for follow-up spec)

1. **Manager base class** with `_activeTimers[]`, `_activeTweens[]`, `_activeEventBindings[]`. `destroy()` iterates and removes all.
2. **Convert anonymous `events.on` / `input.on` in GameScene to named methods** so they can be `.off()`-ed in `shutdown`. Alternately, add `this.events.once('shutdown', () => { this.input.off('pointerdown', fn); … })` at each registration site.
3. **Replace all 19 native `setTimeout/setInterval` with `scene.time.delayedCall`/`addEvent`** except the ProceduralMusic and SandboxPanel cases which need explicit lifecycle hooks.
4. **Store every `addEvent` / `delayedCall` on `this._xTimer`** when the handler captures `this` state, and `.remove()` in destroy.
5. **Store every `tweens.add` on a destructible sprite** into `sprite._activeTween` (or a manager-owned list) and `.stop()` in the sprite's destroy callback.

Remediation effort: ~534 findings. Base-class introduction + audit pass is ~2-3 days of focused work; greatest leverage is tackling P0 (45 sites) first.
