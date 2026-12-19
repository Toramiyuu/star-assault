# Stage 4 — deterministic runs, pause authority, and resource ownership

## Run RNG contract

`RunRngService` is created once by `GameScene.create()` and `SandboxScene.create()` from the run seed, then disposed on shutdown. A named stream is callable like the old random function and also exposes `int`, `float`, `chance`, `pick`, `shuffle`, `fork`, and `snapshot`.

Outcome-bearing streams are independent:

- `waves` — spawn pool, positions, elite rolls, enemy timing and rift spawn outcomes
- `upgrades` — card rarity and selection
- `drops/*` — power-ups, ground drops, debris, blackboxes, XP and boss gems
- `boss/*` — attack choice, safe lanes, aim spread and boss projectiles
- `weapons/<id>` — spread, fallback targets and weapon-specific decisions
- `companions/*`, `events/*`, and `world/*` — autonomous fire and encounter placement

Adding a draw to a cosmetic stream cannot change any of those outcomes. Re-entering or restarting a scene constructs a new service, so identical seed plus identical input produces identical samples; another seed diverges. `StarterSelectScene` was not changed and its saved/legacy seed behavior remains intact.

## Randomness classification

The final Stage 4 scan reduced direct gameplay/global random calls from 230 to 166 call occurrences across 165 source lines. The remaining calls are intentional non-outcome categories:

- procedural starfield/background and menu/selection-screen generation (`ParallaxBackground`, `TwinklingStars`)
- particles, sparks, screen-space fragments, HUD bursts, decorative dialogue selection and texture warmup
- audio-only oscillator/noise/voice variation
- developer-only force-spawn and force-equip helpers

Active gameplay constructors no longer silently fall back to global randomness. They resolve a deterministic named run stream, including a scene-local deterministic fallback service for isolated legacy tests and non-run fixtures.

Files that make representative wave, drop, reward, weapon-spread, or boss decisions have a static no-`Math.random` gate in `tests/smoke/lifecycle-rng-stage4.test.js`. Cosmetic randomness is not replay state and is deliberately excluded from determinism assertions.

## Resource ownership contract

Every Game/Sandbox run owns one `SceneResourceRegistry`. It supports:

- Phaser `delayedCall` and `addEvent`
- Phaser tweens
- pause-aware native timeout/interval scheduling
- requestAnimationFrame
- generic handles and cleanup functions

Completed one-shot timers and tweens remove themselves. Explicit cancellation removes the entry, including from inside its own interval callback. `dispose()` is idempotent and makes forced late callbacks inert. Gameplay RAF callbacks are cancelled while paused, resume exactly once, and reject stale generations. Gameplay scope pauses/resumes with `PauseManager`; UI scope remains interactive. Managers still destroy their own display objects, while `GameSceneLifecycle` is the final run-level safety net.

The permanent W23 per-orb loops and trail loops are now owned and removed on rebuild/teardown. W28/W34 timer/tween/object Sets shrink on natural completion via `WeaponSubsystem` tracking instead of retaining every completed effect. Void Walker and FiGGY-KUN native attack sequencing is pause-aware and shutdown-owned. Cutscene typing/RAF, ship-evolution DOM timers, Sandbox polling and HUD flash timers are registry-owned.

Intentional native exceptions:

- `DebugLogger` performance sampling is application-owned rather than run-owned and is stopped by the existing lifecycle cleanup.
- `DebugLogger`'s 100 ms download cleanup is a self-contained browser download task.
- `ProceduralMusic` is a retired/unreferenced legacy module; active audio is owned by `AudioManager`.
- `SceneResourceRegistry` itself necessarily uses native timeout primitives internally.

## Pause contract

`PauseManager` is the sole run authority. It uses nested tokens with explicit reasons: user, upgrade, modal, narrative, game-over, victory, scene-hidden, and sandbox-freeze.

- Releasing one owner never resumes while another reason remains.
- Escape/P only toggles a user token and cannot dismiss upgrade, modal, narrative, game-over, or victory state.
- Physics, Phaser scene time, gameplay updates, gameplay-scoped owned timers, owned tweens and currently playing scene audio stop while a freeze-clock reason is active.
- UI-scoped callbacks remain live so cards, dialogue, and pause controls are interactive.
- Pause UI displays the current reason and only exposes its Resume action for the user-owned pause it created.
- `render_game_to_text` reports the run seed, pause reasons/text/token count and resource counts.

User, upgrade, modal, narrative, scene-hidden, and sandbox-freeze tokens freeze the Phaser clock. Victory and game-over tokens deliberately leave the clock live for their end-state UI while still stopping gameplay ownership. Narrative and modal UI use UI-scoped native resources, so their interaction and typewriter work continues even with Phaser time frozen.

## Replay and verification gates

The Stage 4 focused suite covers same/different seeds across representative subsystems, 10,000 cosmetic/legacy/combat noise draws, 5,000 crit rolls, deterministic Scrapyard offers, pause nesting/release order, prior-state and audio ownership, long-burst cleanup, self-cancelling intervals, pause-aware RAF generations, forced late callbacks, W23 rebuild/teardown, W28/W34 ownership, 1,000 AAX pooled-bullet checkouts, and two-run RNG reset.

The real Phaser browser acceptance runs Arcade physics, Phaser timers/tweens, W23/W28/W34 owned loops, UI input, nested pause reasons, sandbox freeze, and same-instance scene restart. It asserts immediate freeze, continued UI input, clean resume, deterministic first draw, inert stale callbacks, and `0 -> 1` event/input/keyboard listener counts after `resetGameSceneRunState`, with no page or console errors. Lifecycle cleanup clears per-run RNG, pause tokens, resources, weapon/projectile owners and globals while preserving registry settings and meta progression.

## Second-review corrections

This section supersedes the earlier UI-clock and browser-coverage wording.

- `combat/crit` and `combat/procs` isolate critical-hit and Death Nova entropy from `upgrades`; 5,000 real Death Nova checks leave upgrade draws unchanged.
- UI-scoped `delayedCall` and `addEvent` use registry-owned native scheduling, including finite repeats and Phaser's `repeat: -1` infinite convention. They remain live while the Phaser Clock is frozen and clean ownership even when callbacks throw.
- Phaser UI tweens are not pause-independent. DialogueBox, DialogueOverlay and the paused part of ShipEvolution therefore use static/final-state presentation, DOM/RAF animation and UI-native continuations. Their production classes are regression-tested for completion, token release, registry return-to-zero and early-destroy races.
- Pause reasons also include `hit-stop`. PauseManager resumes only tweens it paused, preserves individually pre-paused tweens, and stops manager-paused sounds during shutdown. Shutdown never resumes; a scene marker survives the old manager reference being nulled and lets a same-instance next run normalize the intentionally frozen Clock and physics.
- AAX animation handles remember their owning registry and cancel through it. One thousand pooled checkouts remain bounded to one entry and return to zero.
- The browser acceptance is a bounded real Phaser CANVAS scene, not the asset-heavy production `GameScene` playthrough deferred to Stage 6. It uses Playwright pointer/keyboard/DOM input with production DialogueOverlay, DialogueBox and ShipEvolution, actual W23 orb timers, W28/W34 owner-handle probes, AAX registry stress, paused teardown and a production-like restart with the old manager reference nulled. Run 2 must have Clock/physics unpaused and Phaser timer plus W28/W34 probes advancing.
- PauseManager does not own the domain-level `controlsLocked` flag. Countdown, boss gate, transport and narrative systems retain their current decision across pause acquisition/release.
- ShipEvolution and DialogueBox guard UI continuations with manager lifecycle generations and owned-handle Sets. Destruction cancels every pending continuation and forced late callbacks cannot mutate ships/HP, override or open upgrade cards, attach input, or complete narrative work.
- ShipEvolution's overlay-entrance RAF is separately owned, generation-guarded and canceled on destruction. DialogueBox routes normal typewriter completion, skip, blink stop and cleanup through its Set-aware cancellation path, so ownership shrinks during normal operation rather than waiting for whole-box destruction.
