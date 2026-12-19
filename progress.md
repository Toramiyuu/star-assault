Original prompt: $develop-web-game using this skill - can you do a deep dive review of the code and see what best pracictes we shoudl do to improve QOL bug fixes etc

## 2026-04-15 Deep Dive Review

- Started review with the develop-web-game workflow.
- Initial scan: Phaser/Vite project, local Playwright dependency present.
- Noted likely workflow gap: no `window.render_game_to_text` or `window.advanceTime` found in `src`, `index.html`, `tests`, or `scripts`.
- Production build passes, but Vite warns that the main bundle is 2.07 MB minified / 568 kB gzip.
- Ran develop-web-game client against `http://127.0.0.1:5173/?dev=1`; no console error files were produced, but the client's canvas-only screenshots are black under headless WebGL. Full-page Playwright screenshots confirm the game is rendering.
- Observed HUD DOM overlay visible on starter selection; pause/timer/level bar appear before gameplay.
- Existing smoke tests on `localhost:5181`: `game-loads`, `orientation-lock`, and `debug-logger` pass. `hud-no-drift` fails because depth >= 99 display objects with scrollFactor 1 are present at world corners.
- Important review findings to prioritize: add `render_game_to_text` / deterministic `advanceTime`; fix starter weapon determinism (`StarterSelectScene` uses `Math.random()` for dailySeed); hide or scene-gate DOM HUD outside gameplay; reduce/code-split preload and main bundle; resolve HUD-depth/world-object layering contract; gate noisy diagnostics behind dev mode.

## 2026-04-15 Fix Pass

- Added global `window.render_game_to_text` and `window.advanceTime(ms)` hooks in `src/main.js`.
- Added `window.__SA_ACTIVE_GAME_SCENE` registration in `GameScene` so text state includes gameplay details when active.
- Hid `#hud-top` by default and added `window.__setGameHudVisible`; GameScene now shows it on create and hides it on shutdown.
- Made StarterSelectScene card RNG deterministic from the run seed via `hashString`.
- Updated `hud-no-drift` smoke test so HUD overlays are depth >= 500; world-space objects at depths 100-200 are no longer misclassified as HUD.
- Verification:
  - `npm run build` passes; Vite large chunk warning remains.
  - `node tests/smoke/game-loads.test.js` passes.
  - `node tests/smoke/orientation-lock.test.js` passes.
  - `node tests/smoke/debug-logger.test.js` passes.
  - `node tests/smoke/hud-no-drift.test.js` passes.
  - develop-web-game client now writes `state-0.json` with menu state.
  - Browser check confirms HUD display is `none` on Menu and `flex` in GameScene.
  - Starter card determinism check with seed `determinism-check` returned `W06,W32,W01` across two browser launches.

## TODO / Suggestions For Next Agent

- Expand `render_game_to_text` over time for boss-specific state, nearby landmarks, and upgrade-card state.
- Consider making the `advanceTime(ms)` hook pause the normal Phaser RAF loop during automated tests if strict determinism is required.
- Add npm scripts for smoke tests (`test:smoke`, focused variants) so CI/local verification is one command.
- Reduce/code-split the 2.07 MB minified main bundle and keep heavy late-game assets deferred.

## 2026-07-11 Eight-Stage Remediation — Stage 0/1 Progress

- Confirmed `C:\Users\user\Documents\Development\star-assault` is the canonical 16:9 Phaser project; the F-drive Godot folders are older portrait builds.
- Stage 0 local safety gate passed: working-tree credentials use environment placeholders, destructive audio-filter testing is isolated to a temporary directory, five test-mutated baseline MP3s were restored exactly, and current Git evidence records 39 already-modified tracked voice files whose pre-test bytes cannot be reconstructed.
- Stage 1 implementation now has idempotent Game/Sandbox lifecycle ownership, same-instance replay cleanup, Wave 12 AAX finale, unified AAX projectile collisions, single-fire victory, Void Walker retained as a reachable rift encounter, owned/cancelled AAX/Void timers, and retreat-portal tween disposal.
- Focused lifecycle/finale regression, targeted syntax, diff hygiene, anti-pattern review, code-quality review, and production build pass.
- Live browser acceptance is the remaining Stage 1 gate. Full-frame headless stepping is too slow in this asset-heavy build, so the next check should use the installed develop-web-game client or a surgical Playwright run: queue the real BossManager AAX deadline, shorten only its remaining delay, execute a real `BossManager.update` tick, and observe the actual narrative/victory/Epilogue transition without calling those callbacks directly.

## Current TODO

- Continue Stage 2 weapon/progression catalogue work from the active nine-stage execution plan.

## 2026-07-11 Live Stage 1 Acceptance Findings

- The optimized live browser path now proves the repaired core chain: base and modular projectiles damage AAX, the finisher queues the natural 3500ms BossManager deadline, one real BossManager update finalizes AAX, boss defeat and WaveManager victory each dispatch exactly once, and Wave 12 enters VICTORY.
- A stale AudioManager fade callback initially blocked Phaser updates after victory; explicit music tween/track generation ownership fixed that crash and its safe mock regression passes.
- The next captured live failure is an AAX phase-announcement tween completing after public AAX destruction and dereferencing `boss.scene.time`; that tween/follow-up callback is being brought under AAX teardown ownership.
- Audio validity also needs to distinguish a valid stopped/locked WebAudioSound (`source === null`, manager still owned) from a destroyed sound (manager/ownership invalid), so cleanup does not leak valid source-null tracks.
- The official develop-web-game client was run against port 5198. Its canvas capture is black under headless WebGL and its first state sample arrived before an active scene; a full-page custom Playwright capture successfully showed the live composite failure state at `C:\Users\user\Documents\Development\star-assault\output\web-game\stage1-live-acceptance.png`.

## 2026-07-11 Stage 1 Accepted

- Stage 1 passed independent implementation, functional verification, lifecycle/anti-pattern review, code-quality review, focused regression, production build, and optimized live browser acceptance.
- Final live evidence: base and modular bullets damaged AAX, the finisher completed through the real BossManager deadline exactly once, Wave 12 entered VICTORY, Game shut down, Epilogue became active, and `render_game_to_text` reported `[Menu, Epilogue]` with no product page/console errors.
- The accepted screenshot is `C:\Users\user\Documents\Development\star-assault\output\web-game\stage1-live-acceptance.png`.
- Final lifecycle work includes Game/Sandbox re-entry cleanup, manager/timer/tween ownership, AAX/DialogueOverlay token-scoped teardown, Void/rift cleanup, and AudioManager music/loop sound ownership.
- The root-owned Vite server on port 5198 was terminated with its exact process tree; no server remains from this acceptance run.

## 2026-07-11 Eight-Stage Remediation — Stage 2 Progress

- Added `src/config/weaponCatalogue.js` as the single source for the ten W-series runtime mechanics and UI/progression metadata. After independent review found the first pass still duplicated class-local arrays, all ten real W factories were migrated to consume its exact four-level mechanics.
- Restored the intended tenth card, W34 Inferno Trail. Its runtime class, spritesheet, icon, starter animation, ratings and sandbox hook already existed; only exported catalogue/upgrade/stat configuration was missing.
- Replaced the nine stale duplicated weapon literals in `upgrades.js` and the hand-maintained maps in `weapons.js`, StarterSelectScene and UpgradeCardUI with catalogue-derived compatibility adapters.
- Replaced SandboxPanel's impossible W01–W40 / L1–L5 browser with the ten registered weapons and valid L1–L4 range.
- Rebased all eight retired-ID synergy recipes onto obtainable W-series ingredients while preserving their old Gn/B/P/R aliases. Transcendence now uses obtainable epic + rare wildcards instead of absent RED + GOLD weapon rarities.
- Evolution now unlocks at each weapon's catalogue max (L4), not the impossible hardcoded L5, and uses existing STAT cards as obtainable prerequisites.
- Upgrade cards now carry and render concise prospective synergy/evolution progress. Capped builds filter dead cards and retain three useful meta choices.
- Independent review remediation added real idempotent mechanical evolutions for all ten factories, pair-bound runtime effects for all eight synergies, exact legacy factory precedence, atomic Sandbox ownership, canonical meta routing and active/multiple synergy progress handling.
- Focused regression `tests/smoke/weapon-catalogue.test.js` now instantiates all ten real classes across all four levels and passes real evolution, synergy, legacy B01, Sandbox atomicity, capped fallback, meta routing and progress-data assertions.

## Stage 2 Verification History And Remaining Gate

- Bounded live acceptance found and fixed a Sandbox input crash: the shared player-input handler requires SHIFT/SPACE keys, but SandboxScene had never registered them.
- Official develop-web-game client ran successfully; its known headless WebGL canvas capture remained black, so a bounded full-page Playwright check was used for visual acceptance.
- Live acceptance now passes Menu → Sandbox with 10 valid weapon buttons, L1–L4 only, W34 selected with the correct icon/description, `render_game_to_text` reporting Sandbox, and zero console/page errors. Screenshot: `C:\Users\user\Documents\Development\star-assault\output\web-game\stage2-sandbox-w34.png`.
- The first-pass lifecycle/finale and monkey-patch smoke checks, production build and diff hygiene passed, but that build predates the independent-review runtime-mechanics remediation and is historical evidence only.
- Remediated Stage 2 verification passes: all touched syntax, real-instance catalogue test, lifecycle/finale, monkey-patch regression, diff hygiene, exact-current production build, official client, and focused browser acceptance.
- Final browser acceptance proves W34 canonical/clamped Sandbox state, W34 evolution improvement, Heat Death runtime effects, W10 evolution-ready selection, multiple-synergy progress, three distinct capped meta choices, canonical meta application and zero errors. Upgrade-card screenshot: `C:\Users\user\Documents\Development\star-assault\output\web-game\stage2-remediation-evolution-ready.png`.
- Hand the remediated Stage 2 back to independent functional, anti-pattern and code-quality verification.

## 2026-07-11 Stage 2 Second Review Remediation

- The prior Stage 2 acceptance is superseded by a second independent review; its build/browser evidence is historical until the current tree is rebuilt and rechecked.
- W28 Nova Bomb now captures one immutable effective-mechanics snapshot at fire time and carries it through throw, landing, zone duration/ticks and damage. Its delayed callbacks no longer read mutable live weapon state.
- W28 and W34 now own and cancel their persistent timers, tweens and display objects on destruction; their tick/landing callbacks are destruction-guarded and regression-tested against post-destroy damage.
- W06's evolution now performs a real, range-bounded, single-hop ricochet from the collision path to one distinct living enemy, with normal damage attribution and a loop guard. Lethal L4 split-on-kill now excludes the hp-depleted victim, chooses distinct living survivors when available, preserves W06 damage/crit attribution without recursive split/ricochet tags, and retargets or terminates its homing timer/projectile cleanly.
- W-series acquisition is transactional: runtime creation/leveling succeeds before UpgradeManager ownership/log/event mutation, and existing runtime levels roll back if `setLevel` throws. Failure, wrong-level return, missing manager and slot-cap rejection are covered.
- Synergy state can now be reconciled from surviving runtime weapons: stale modifiers and activation flags reset, then currently valid recipes reapply silently. Sandbox removal/re-equip and fusion parent removal invoke reconciliation.
- W14 consumes its catalogue tip, shield and kill-splash mechanics. W32 cancels its old animation timer before rebuilding. W23 does have persistent orphanable orb-animation loops plus transient trail timers; their ownership/teardown remains explicitly deferred to the Stage 4 lifecycle sweep.
- `tests/smoke/weapon-runtime-behavior.test.js` passes actual W28 callback/snapshot/cleanup behavior, W34 cleanup, W06 nonlethal ricochet plus lethal victim/two-survivor split targeting and homing cleanup, non-evolved exclusions, acquisition rollback/rejection, Heat Death removal/re-equip/fusion-style reconciliation, and W32 timer replacement.
- Current focused gate passes: weapon catalogue, weapon runtime behavior, lifecycle/finale and monkey-patch regression. Audio smoke also passes 32/32.
- The broad legacy smoke sweep has unrelated baseline/infrastructure failures: browser-oriented Puppeteer tests cannot find their pinned Chrome 145 binary; boss/score/wave tests assert stale balance/config values. These do not touch the Stage 2 weapon diff and are recorded rather than silently treated as current regressions.
- Remaining current-tree gates: diff hygiene, one production build, then bounded browser acceptance that actually fires W28 and inspects current upgrade UI with zero page/console errors.
- Second-review remediation gates are now complete: targeted `git diff --check`, all touched syntax, catalogue/runtime/lifecycle/monkey focused tests and the one exact-current production build pass. The existing Vite 2.10 MB chunk warning remains.
- Official develop-web-game client completed on port 5205. Focused Playwright acceptance then equipped/fired W28 at L1, changed it to L4/evolved while its projectile was in flight, observed actual landing plus a real zone tick, and confirmed the landed zone retained the L1 `10 dmg / 90 radius / 2500ms / 350ms tick / 600ms throw` snapshot with zero console/page errors.
- The same live pass rendered the current upgrade UI with W10 L3→L4, `2 SYNERGIES READY`, and `EVOLUTION READY: +Damage`, plus two distinct meta fallbacks. Visual evidence: `C:\Users\user\Documents\Development\star-assault\output\web-game\stage2-second-review-w28-upgrade-ui.png`; machine result: `C:\Users\user\Documents\Development\star-assault\output\web-game\stage2-second-review-browser-result.json`.
- Final Stage 2 collision blocker is resolved: the lethal evolved W06 regression deliberately reuses the deactivated source projectile as a pooled ricochet, then proves original damage/crit preservation, one ricochet, two distinct non-victim split darts, nonzero velocity, non-recursive tags, single kill attribution, survivor retargeting and clean timer/projectile termination. Focused regressions, targeted diff check and the exact-current production build pass after this correction; browser was not rerun because the accepted UI/W28 path is unchanged.
- Final pooled-projectile safety pass adds one authoritative checkout scrub used by WeaponManager and W32's direct main-pool checkout. It removes owned W01/W06/W10/W18/W32 projectile timers and stale trails, resets body/visual state, and clears generic, splash, split, ricochet, lock, slow/freeze, frost, fused/legacy and time-dilation tags before the next shot is configured.
- Real WeaponManager reuse regression passes stale split child → evolved W06 primary → immediate same-object ricochet → generic cross-weapon checkout. It proves stale timer removal, fresh primary flags and one-hop eligibility, removal of competing primary steering/animation, nonzero ricochet heading, and no W01 splash/W10 lock/element/weapon-ID contamination. The prior lethal two-survivor split lifecycle regression remains green.
- Repo-wide `playerBullets` checkout audit now covers all four shared-pool paths: WeaponManager's routed checkout, W32's direct group checkout, and GameScenePlayer's ordinary fan-shot and missile checkouts. Each invokes the same reset exactly once immediately after a successful get and before current-shot configuration.
- Actual GameScenePlayer regressions seed a projectile through W32's real frost-bolt path, then reuse it through exported `firePlayerBullet`. Ordinary main shots now restore the default texture/neutral tint and explicitly set damage, crit, pierce, `mainGun` attribution, generic element and boss-hit state. Missile shots preserve current non-crit player damage, use zero pierce/no splash, and carry the documented `POWERUP_MISSILE` attribution for Stage 3 statistics. In both cases the removed W32 lifetime callback is generation-inert and cannot deactivate the reused shot.

## 2026-07-11 Eight-Stage Remediation — Stage 3 Implementation

- Added `src/systems/CombatResolver.js` as the authoritative player-caused damage contract. It accepts stable weapon/source/attack/hit attribution, finalized or crit-eligible damage, element/status/owner data and returns actual damage, target state, crit, kill and lifesteal results.
- Main-gun/missile and all WeaponManager projectiles now receive unique shot IDs at checkout. W01/W06/W10/W18 inherit the projectile contract; W14/W20/W23/W28/W32/W34 direct, chain, contact, aura, shatter, persistent-zone and radius paths now converge on the same resolver.
- Projectile crit is finalized once at spawn. Direct/AOE crit is cached once per cast and target. Actual damage, normalized combat events, RunStatLogger damage, lifesteal and floating numbers now agree; overkill and invulnerable/zero-damage hits do not heal.
- `killEnemy` now has explicit combat/kill guards and accepts canonical attribution. Simultaneous lethal hits, persistent ticks and radius damage cannot double-dispatch removal/drop/score. Modern bosses route through `takeDamage` while their own lifecycle retains sprite/death ownership.
- Fixed temporary score multiplier loss: basic/elite and boss awards now apply base × permanent × temporary × streak exactly once inside ScoreManager. Multiplied kills show one concise score callout and emit one normalized score event.
- ScoreManager now records unique attempts and unique successful attack IDs separately from raw hit events, including per-weapon attempts/hits. Multi-target, pierce, chain and tick attacks no longer inflate accuracy, and zero-attempt accuracy is finite.
- Unified cadence: `playerCooldown` is the canonical benefit ratio, while `playerFireRate` is a derived compatibility alias. Both modern cooldown rewards and legacy fire-rate rewards now reduce observed intervals in the intended direction with an 85% reduction cap.
- Deterministic regression `tests/smoke/combat-resolution.test.js` passes central regular/boss damage, projectile/direct crit, actual lifesteal, overkill, exact-once kill, score multiplication, radius/AOE attribution, accuracy dedup and fire-rate behavior. Weapon catalogue/runtime, lifecycle/finale and monkey-patch focused regressions also pass.
- Current production build passes: 189 modules; JS 2,107.04 kB minified / 578.67 kB gzip. The known eager-asset copy took 3m36s and the existing >500 kB chunk warning remains for Stage 6.
- Official develop-web-game client completed with no error artifact, but its known headless WebGL capture was black and the full game remained in the heavy preload window. A bounded Chromium Vite-module acceptance therefore exercised current combat modules without the 1.68 GB preload: mainGun, W06, W20, W23, W28 and W34 produced 6 attempts / 6 unique hits / 7 raw hit events / 100% accuracy / score 300 / one canonical kill, with zero page or console errors. Evidence: `C:\Users\user\Documents\Development\star-assault\output\web-game\stage3-combat-acceptance.png` and `.json`.
- Exact Vite server tree for port 5213 was stopped and verified absent.

## Stage 4 Carry-Forward

- Seed remaining gameplay randomness (weapon targeting/crit fallbacks, enemy behavior and upgrade/card draws) behind the run RNG while leaving cosmetic-only randomness explicitly documented.
- Finish lifecycle ownership for W23 orb animation loops and any remaining delayed calls/tweens discovered by the timer sweep; make pause/shutdown/re-entry tests assert zero surviving owners.
- Replace per-target resolver caches only if a long-run memory profile shows retained destroyed sprites; current WeakMap ownership permits garbage collection.
- The complete-game Chromium preload timeout and oversized asset/build path are recorded, not hidden; Stage 6 owns lazy delivery and build-size reduction.

## 2026-07-12 Stage 3 Independent-Review Remediation

- The first Stage 3 acceptance was rejected because it covered the W-series but not the complete active player/allied damage graph. This section supersedes that acceptance.
- Completed the active graph documented in `docs/implementation/STAGE3_COMBAT_CONTRACT.md`: registered legacy weapons, compatibility passives, allied Beacon/Companion/Drone systems, Shield Surf, boost/contact, Blackbox, Death Nova, Pulsar Shield and rift mini-boss damage all route through CombatResolver.
- MAIN and B01 no longer increment raw shot counters after WeaponManager already registered their projectiles. MAIN now uses a fixed 1000ms base interval and the canonical cooldown multiplier exactly once.
- FiGGY's manual proximity bullet scan is disabled. BossManager's guarded resolver collider is the sole player-projectile owner, including legacy bosses.
- Stable WeakMap target identity replaced position/name hit IDs. Radius calls require an explicit source and W01 splash reuses its parent attack ID.
- Shield contacts are normalized for W14/W23/W32; shield damage cannot lifesteal, W14 retains its intended shield-break health spill, and accuracy records one attributed contact.
- AAX, FiGGY, AreaBoss, Void Walker and legacy bosses now use one guarded boss award. Wave 12 with permanent 1.5, temporary 2 and streak 1.5 awards exactly 15,300 once and emits one score event.
- Recent ScoreManager and RunStatLogger IDs are bounded at 4096 while exact totals remain independent. Per-target hit/crit caches are weak and bounded at 256/64.
- Expanded deterministic tests now include actual legacy, passive and allied factories, player contact, W14/W23/W32 shields, moving-target dedup, FiGGY collider order, W01 parent splash kill attribution, dead-player lifesteal guards, boss score parity and cache overflow.
- The visual browser evidence remains a Vite module-contract harness, not a complete-game playthrough. Full Phaser preload remained blocked for 90 seconds by eager asset loading and belongs to Stage 6; do not describe the module harness as full gameplay acceptance.
- Final direct scan caught one additional live bypass before build: AAX retained a raw manual projectile hit while BossManager also attempted a physics collider against its non-physics sprite. AAX now keeps the rectangular scan as its sole owner and routes the real projectile through CombatResolver; the actual-path regression proves a repeated callback produces 10 damage, one attempt and one hit.
- Final current-tree gates pass: 44 touched-file syntax checks, six focused suites (combat resolution, active combat paths, weapon catalogue, weapon runtime, lifecycle/finale and monkey-patch), `git diff --check`, canonical boss-award/kill/telemetry scans, and the exact-current production build after the final AAX duplicate-tail cleanup (190 modules, 72.4s). The known 2.11 MB main chunk advisory remains for Stage 6.
- The official develop-web-game client completed without an error artifact; its headless WebGL canvas capture remains black and is not visual acceptance. The bounded full-page Chromium module harness passed with zero page/console errors: 6 attempts, 6 unique hits, 7 raw target events, 100% accuracy, one kill/dispatch/score event and all six expected weapon IDs. Evidence: `C:\Users\user\Documents\Development\star-assault\output\web-game\stage3-combat-acceptance.png` and `C:\Users\user\Documents\Development\star-assault\output\web-game\stage3-combat-acceptance.json`.

## 2026-07-12 Stage 3 Final Narrow Corrections

- GameSceneCollisions now derives actual projectile hit IDs from stable WeakMap target identity. A repeated W10 overlap after the same enemy moves deals damage once, records one raw target event, does not consume another pierce, and still hits a distinct target.
- Slingshot diagnostics now accumulate resolver-applied damage rather than requested damage; the real callback regression records 3 damage for a 50-damage overkill against 3 HP.
- CombatResolver rejects null, undefined, inactive and dead targets before attack registration, ID creation or cache access. Missing-target regressions return `invalid` without shots, hits, events or exceptions.
- PowerUpManager collection now awards through ScoreManager, synchronizes `scene.score`, retains `powerupsCollected`, and emits one normalized event. The actual manager regression proves a 2x permanent multiplier applies once and pickup points persist through the next kill and results breakdown.
- BoundedIdSet now uses insertion-ordered Map eviction rather than `Array.shift`; cap, oldest eviction, recent duplicate suppression, clear behavior and exact ScoreManager counters are covered.
- Final gate passes: seven touched-file syntax checks, combat resolution/active paths plus four prior focused suites, direct scans, `git diff --check`, and exact-current production build (190 modules, 74.2s). Browser was not rerun because this final review explicitly did not require it.
## Stage 4 — lifecycle, deterministic RNG, pause, replay safety

- Added per-run named/forked RNG streams and migrated outcome-bearing waves, upgrades, drops, weapons, autonomous companions and boss decisions.
- Added a scene resource registry with natural completion removal, pause-aware native scheduling and idempotent teardown; fixed W23/W28/W34, Void Walker, FiGGY-KUN, cutscene, evolution, HUD and Sandbox ownership gaps.
- Added nested reason/token pause authority and migrated user pause, upgrades, evolution, fusion, scrapyard, narrative and finale state. Automation text now exposes seed, pause reason and resource counts.
- Added `tests/smoke/lifecycle-rng-stage4.test.js`, including a 5,000-handle fake-clock burst and replay isolation checks.
- Focused Stage 1–4 suites, 150-file source syntax, diff hygiene and the single production build pass. The build remains 2,125.11 kB / 584.38 kB gzip with the known Stage 6 chunk warning.
- Official develop-web-game probe still reaches the known headless-black/preload-blocked state (`activeScenes: []`). The bounded real-browser/Vite Stage 4 harness passes deterministic/divergent seeds, nested pause release order and 1,000-handle teardown with zero new console errors; its inspected screenshot is `C:\Users\user\Documents\Development\star-assault\output\web-game\stage4-live\stage4-lifecycle-live.png`.

### Stage 4 handoff notes

- Intentional direct-random exceptions and native-timer fallbacks are catalogued in `docs/implementation/STAGE4_LIFECYCLE_RNG.md`.
- Full Phaser visual acceptance remains deferred to Stage 6 asset delivery; do not mistake the official client's headless-black capture for a Stage 4 module failure.

## 2026-07-12 Stage 4 Independent-Review Remediation

- This entry supersedes the first Stage 4 handoff. Active gameplay constructors now resolve deterministic named streams rather than silent global-random fallbacks. Crits use `combat/crit`; upgrade offers, Scrapyard rewards, waves, drops, weapons, world events and boss gameplay each retain independent outcome streams, with separate cosmetic streams for mixed systems.
- The exact direct-global scan is now 166 call occurrences across 165 source lines, down from the 230 baseline. Every remaining call is classified as background/menu generation, particles or HUD decoration, audio/dialogue variation, runtime texture warmup, or developer-only tooling; active outcome paths are statically gated in the Stage 4 smoke test.
- Pause authority now owns Arcade physics, Phaser scene time, gameplay resources/tweens and the scene sounds it paused. Nested reasons cannot resume behind one another; narrative/modals freeze gameplay while UI-scoped native callbacks remain interactive; victory/game-over keep their presentation clock live. Visibility, scene sleep/wake and Sandbox freeze use reason tokens.
- `SceneResourceRegistry` now handles additions made while already paused, callback exceptions, self-cancelling intervals, pause/resume RAF generations and forced late tween/timer callbacks without leaks or stale mutation. AAX pooled bullets keep one generation-owned animation timer across 1,000 checkouts.
- Game/Sandbox named event, input and keyboard handlers are unbound by lifecycle reset and cleanup. The same-instance real Phaser restart verifies all three listener categories at 0 before registration and 1 afterward, while a disposed prior-run callback is inert and the same seed reproduces the first RNG draw.
- Seven focused regression suites pass: lifecycle/RNG, lifecycle/finale, weapon catalogue, weapon runtime, combat resolution, active combat paths and monkey-patch removal. The strengthened Stage 4 smoke additionally covers 10,000 noise draws, 5,000 crit rolls, deterministic Scrapyard offers, self-cancelling intervals, stale RAF rejection, nested freeze ownership and the AAX pool stress test.
- Real Phaser CANVAS acceptance passes with zero page/console errors. It exercises actual Arcade movement, Phaser time/tweens, W23/W28/W34 loops, UI pointer input, nested pause, Sandbox freeze and same-scene restart. Evidence: `C:\Users\user\Documents\Development\star-assault\output\web-game\stage4-phaser\stage4-phaser-live.png` and `C:\Users\user\Documents\Development\star-assault\output\web-game\stage4-phaser\stage4-phaser-result.json`.
- Exact-current production build passes with Vite 7.3.1: 193 modules, main JS 2,132.37 kB minified / 586.27 kB gzip. The existing >500 kB chunk advisory remains assigned to Stage 6.

## 2026-07-12 Stage 4 Second Independent-Review Remediation

- This entry supersedes the preceding Stage 4 acceptance. Fatal frozen-clock dependencies were removed from real paused UI paths: DialogueBox typewriter/input/blinks and DialogueOverlay grace/auto-dismiss use UI-native registry resources; DialogueOverlay uses no Phaser UI tweens; ShipEvolution reveal, weapon continuation and paused cleanup delays use named UI delay contracts and its paused player presentation snaps to the final state.
- Production modal regressions instantiate DialogueBox, DialogueOverlay and ShipEvolution under a frozen Phaser Clock, drive pointer/keyboard-style continuations, prove token release/resume, assert registry size returns to zero, and cover destroy-before-grace/reveal races.
- PauseManager is the only executable scene-time/physics/tween pause authority. Hit-stop is a nested token that cannot resume behind game-over. Tween ownership preserves individually pre-paused tweens; paused scene sounds are stopped during shutdown.
- Sandbox disposes PauseManager before token-owning children and Game cleanup destroys/nulls UpgradeManager. Active-upgrade shutdown proves zero physics resumes. A scene marker survives production cleanup nulling the old manager and lets the next same-instance run normalize the intentionally frozen Clock/physics state.
- Death Nova consumes `combat/procs`, isolated from `upgrades`; 5,000 real checks leave upgrade draws unchanged. AAX pooled bullets cancel through their owning registry, remain bounded to one entry across 1,000 checkouts and return to zero.
- `SceneResourceRegistry.addEvent(..., 'ui')` is native-clock based, exception-safe, supports finite repeats and normalizes `repeat: -1` as infinite. Native timeout/interval handles expose compatible remove/destroy cancellation.
- Seven focused suites pass. Sixteen touched JS files pass syntax checking; `git diff --check` passes with only existing line-ending notices; the sole-authority scan finds no external direct physics/tween pause calls.
- The bounded real Phaser CANVAS harness passes with zero page/console errors. Playwright supplies a real canvas pointer to DialogueOverlay, a real Enter key to DialogueBox and DOM clicks to ShipEvolution. It proves actual W23 frame freeze/resume, AAX registry bounds, paused teardown, deterministic replay, listener counts 0-to-1 and—after production-style manager nulling—run 2 Clock/physics recovery with Phaser timer and W28/W34 owner probes advancing. This is not a full asset-heavy GameScene playthrough; that delivery path remains Stage 6 scope.
- Inspected evidence: `C:\Users\user\Documents\Development\star-assault\output\web-game\stage4-phaser\stage4-phaser-live.png` and `C:\Users\user\Documents\Development\star-assault\output\web-game\stage4-phaser\stage4-phaser-result.json`.
- Exact-current production build passes with Vite 7.3.1: 193 modules, `dist/_js/index-DPNZC2of.js`, main JS 2,135.76 kB minified / 587.19 kB gzip, built in 1m10s. The existing >500 kB chunk advisory remains assigned to Stage 6.
- Final narrow anti-pattern remediation gives ShipEvolution and DialogueBox lifecycle-generation/owned-handle invalidation across every UI-native continuation. Forced-late tests cover missing-transition completion, 450ms post-completion handoff, 400ms fade, 500ms weapon-card handoff and queued dialogue upgrades. PauseManager no longer writes domain-owned `controlsLocked`; countdown, in-pause domain changes and boss/narrative decisions are preserved. Stage 4 smoke and touched syntax pass after this correction.

## Stage 5 — authoritative feature gates and deferred startup

- Added a single declarative feature catalogue plus per-run `FeatureGateService`. The default `full` profile enables every current production feature; `focused` and `test` are core-only opt-in baselines, while `sandbox` also preserves its UI/runtime texture warmup. Core combat/waves/boss/score cannot be disabled, unknown inputs fail actionably, and dependency-disabled children report the exact cause.
- Added one `DeferredStartupOrchestrator` per Game/Sandbox run. It owns named interactive/background jobs through `SceneResourceRegistry`, guarantees exact-once priority/dependency order, contains optional errors, supports deterministic manual flush, and cancels forced stale callbacks after shutdown.
- Kept player/HUD/input/core combat synchronous. Optional managers and texture work now spread one-per-frame through the countdown; shaders, structures, warmup and late assets retain approximately +150ms/+500ms/+6s/+12s post-GO pacing using documented incremental delays.
- Optional manager install is transactional: init completes before the scene ref is published; failures destroy the partial manager and leave the core run intact. Space-structure textures now complete before manager init, closing the previous texture/dimension race.
- Disabled systems never construct/listen/update. Blackbox decode and fusion/companion/drone listeners only exist after enabled jobs complete; disabled beacon runs do not bind V. Optional dev keys report disabled/not-ready state rather than crashing.
- Lifecycle cleanup disposes startup before managers/resources. Removed GameScene's raw deferred-texture RAF, portrait RAF and ad hoc non-critical delayed calls. Runtime warmup is now ten discrete dependency-chained orchestrator jobs rather than its own recursive RAF, so mid-batch shutdown is cancellable and reported. Same-run profile/overrides persist across restart/rift return.
- `render_game_to_text` now reports the feature profile/decisions/reasons plus pending/running/completed/failed/cancelled deferred jobs and aggregate readiness/settlement.
- Stage 5 smoke passes catalogue/profile/dependency/default parity, no-construction, exact-once/order, optional failure containment, forced stale cancellation, restart parity, and serialization. Stage 1–4 focused suites remain green with Stage 5.
- A real minimal Phaser restart harness passes with exact interactive/background order, zero disabled construction, one feature listener on both runs, a contained optional failure, explicit cancellation of run 1's pending job, and zero stale executions after waiting beyond its former deadline. This is scheduling/lifecycle evidence, not a full asset-heavy GameScene playthrough.
- Final ownership closeout adds the ShipEvolution overlay-entrance RAF to generation/cancellation ownership and proves its forced callback cannot mutate DOM after destruction. DialogueBox normal completion, skip, blink stop and cleanup now immediately shrink both its owned Set and registry entries; direct owned-handle `.remove()` bypasses are zero. Stage 4 smoke and touched syntax pass.
- Final Stage 5 review closed feature-combination dead ends: time-dilation totems fall back to normal rewards when their provider is unavailable, blackboxes omit unavailable drone rewards, and distress-only rescues clean up their NPC and grant 250 XP plus 25 credits instead of producing an orphan/no-reward event.
- Fresh StarterSelect runs explicitly restore the `full` profile and empty overrides, while same-run registry carry remains available for restart paths. Invalid startup tiers are rejected before any mutation and retry cleanly; deferred-manager cleanup failures no longer mask the original init error.
- Three independent Stage 5 reviews converged after remediation. Exact-current focused tests, the corrected minimal Phaser restart harness, and the production build pass; the remaining large-chunk and late-asset delivery-state work is assigned to Stage 6.

## Stage 6 — runtime asset delivery and production packaging

- Replaced the 1.64 GiB whole-tree production copy with a generated, exact runtime allow-list. The current package contains 1,032 runtime files / 236,640,685 runtime bytes and is about 238.8 MB total; forbidden art-source, archive, and intermediate formats are rejected.
- Added generated grid-safe WebP runtime derivatives for 48 upgrade icons, 10 weapon icons, and 33 large sheets. Transfer, decoded RGBA memory, maximum texture dimension, initial static JS, and total package budgets are executable gates.
- Split delivery into truthful initial, run, and late state machines. Initial failure blocks Preload, required run failure blocks the visible RunLoad gate, and late loading remains a running Stage 5 Promise job until loader and texture post-processing both settle. Failure and shutdown paths remove named listeners and report failed/cancelled rather than false completion.
- Ordinary entry now contains only Boot/Preload/Menu. Gameplay and Sandbox are Promise-cached route imports, the Game chunk is not requested before Play, and Phaser/rex libraries are stable vendor chunks.
- Normal AUTO production WebGL and automatic Canvas degradation are both verified. Exact-current WebGL acceptance proves a live/non-lost context, GPU-uploaded player/background textures, a non-black gameplay frame, Menu → Prologue → starter → RunLoad → Game, initial 21/21, run 865/865, late 143/143, completed late startup, and zero errors or missing-asset warnings. Canvas AUTO fallback reaches a rendered Menu without a query when WebGL is unavailable.
- Dedicated initial/run failure captures and the complete production evidence live at `C:\Users\user\Documents\Development\star-assault\output\web-game\stage6-delivery`. The implementation contract is `C:\Users\user\Documents\Development\star-assault\docs\implementation\STAGE6_RUNTIME_DELIVERY.md`.

## Stage 7 — game flow, accessibility, and reward integrity

- Daily ranked play now uses a shared UTC date seed and consumes the single daily attempt at successful run start, not Results. A reload cannot retry a started run; Results finalizes that reservation exactly once and returns ranked players to Menu.
- Menu, starter, RunLoad failure, upgrade cards, Scrapyard, Results and pause have explicit keyboard routes. Mobile has joystick movement plus 64px-minimum Boost, Drift, Blink and Beacon controls, and the HUD/XP strip stays inside the canvas.
- Reduced motion is persisted and removes rapid/infinite motion across scenes, dialogue, portraits, cards, camera effects and particles. Dialogue shows full text immediately and uses a pre-Phaser capture route plus semantic Continue region so narrative pause cannot swallow touch or keyboard progression.
- Small landscape screens receive a 14px physical-pixel focused-choice detail panel. Mobile pause widens its panel/typography, represents four L4 weapons, fits the complete worst-case layout, and hides gameplay controls while open.
- Scrapyard M1–M5 are reachable in twelve waves. Ammo Dump, regeneration, maximum HP and all four timed amplifiers now apply through authoritative runtime systems with advertised values, correct expiry and no permanent leaks.
- Exact-current Stage 7 smoke and real 844×390 touch acceptance pass. Evidence: `C:\Users\user\Documents\Development\star-assault\output\web-game\stage7-flow`; contract: `C:\Users\user\Documents\Development\star-assault\docs\implementation\STAGE7_GAME_FLOW_ACCESSIBILITY.md`.

## 2026-07-13 Stage 7 exact-current closeout

- Removed a non-representative FPS assertion from the development-mode, headless Canvas flow. Production delivery/startup budgets and lifecycle stress remain the enforceable performance gates; software-rendered dev FPS is not presented as reference-hardware evidence.
- Corrected `tests/browser/stage7-gameflow-live.mjs` so an explicitly supplied command-line URL is honored. The prior failing rerun had silently exercised a stale server on port 5226; the exact-current canonical server on port 5227 passes.
- The full 844x390 touch flow passes Menu -> Prologue -> starter -> RunLoad -> Game -> semantic pause -> death/results -> Menu with zero page, console, request, texture, or audio errors. Menu setting targets are all 44px; starter Start and Results Return are 48px; ability controls are 64px; the pause/focus trap and daily-attempt reservation/finalization contracts pass.
- Visually inspected all five current screenshots in `C:\Users\user\Documents\Development\star-assault\output\web-game\stage7-flow`; Menu, starter detail, gameplay controls/HUD, maximum-content pause, and Results are visible, legible, and unclipped.

## 2026-07-13 Stage 8 — reproducible verification

- Added `npm run verify` as the fail-closed release gate and `npm run verify:quick` for the ten authoritative deterministic smoke suites.
- The release gate checks 226 JavaScript modules, all ten smoke suites, manifest freshness/budgets, a fresh production build, exact package contents, and seven Playwright runtime scenarios.
- Hardened browser orchestration preflights ports 5230/5231, requires readiness from the spawned Vite process, rejects occupied ports, captures diagnostics, handles signals, stops exact process trees, waits for exit, verifies port release, and fails on cleanup errors.
- Aligned the late-loader wait with the unchanged 600-second end-to-end production budget. The exact-current WebGL run passed in 401,775ms with 21/21 initial, 865/865 run and 143/143 late assets, healthy GPU textures, a non-black frame and zero errors.
- Exact-current `npm run verify` passes 15/15 checks and 7/7 browser gates. Reports: `C:\Users\user\Documents\Development\star-assault\output\verification\verification-result.json` and `C:\Users\user\Documents\Development\star-assault\output\verification\playwright-result.json`.
- Added the Windows CI workflow with Node 22, Chromium, the full verifier and always-uploaded JSON/browser evidence. No commit or push was performed because the working tree and source-control handoff remain user-owned.
- Final contracts: `C:\Users\user\Documents\Development\star-assault\docs\implementation\STAGE8_REPRODUCIBLE_VERIFICATION.md` and `C:\Users\user\Documents\Development\star-assault\docs\implementation\FINAL_EIGHT_STAGE_ACCEPTANCE.md`.

## 2026-07-13 Scrapyard modal collision repair

- Confirmed the reported 1430-credit purchase sequence did deduct correctly (550 + 480 = 1030, leaving 400); the gameplay HUD was stale because the authoritative update loop is paused while the Scrapyard is open.
- Scrapyard purchases now synchronize the HUD immediately, keep the stored card record as the pointer-handler identity, and auto-close 350ms after purchase 2 using a UI-scoped resource timer.
- Level-up and weapon-choice requests are queued while the Scrapyard/another modal or choice screen is active, then presented exactly one at a time. UpgradeCardUI refuses to overwrite an already-active screen.
- Focused Stage 7 regression now proves the exact 1430 -> 400 accounting, paused HUD synchronization, pause-safe auto-close, purchased-card bookkeeping, three queued choices opening sequentially, and the active-card guard. Syntax and the focused suite pass.
- Exact-current `npm run verify:quick` passes all 10 deterministic suites; the production build passes (191 modules, `dist/_js/GameScene-4K4hUTgE.js`). The official web-game client reached Menu without an error artifact; its known headless WebGL capture remained black.
- The real rendered 844x390 Canvas production playthrough passed Menu -> Game -> Pause -> Results -> Menu with zero page, console, request, missing-texture, or missing-audio errors. The gameplay screenshot was visually inspected at `C:\Users\user\Documents\Development\star-assault\output\web-game\stage7-flow\stage7-mobile-gameplay.png`.
- Fresh production preview is running at `http://127.0.0.1:5231/` from the rebuilt `dist` package.

## 2026-07-13 Unlimited daily replay

- Removed the one-ranked-run-per-day lockout at the user's request. The UTC daily seed and weekly best score remain, but completed or in-progress prior attempts no longer disable Play.
- Every same-day run now receives a unique attempt ID and is finalized by that exact ID, allowing independent score records without overwriting the first attempt.
- Menu and Results messaging now advertise unlimited ranked runs and immediate replay; Stage 7 smoke/browser expectations and acceptance documentation were updated accordingly.
- Exact-current `npm run verify:quick` passes 10/10, the production build passes, and the real 844x390 production playthrough passes with zero errors. It proves `menuCanPlay: true` during an in-progress same-day reload and `finalMenuState.canPlay: true` after the completed result.
- Visually inspected the refreshed Menu screenshot at `C:\Users\user\Documents\Development\star-assault\output\web-game\stage7-flow\stage7-mobile-menu.png`; it displays `UNLIMITED RANKED RUNS`, `Attempt #1`, and the active Play prompt without clipping.
