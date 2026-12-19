# Stage 5 — Feature gates and deferred startup

## Contract

`src/config/featureCatalogue.js` is the single source of truth for run features. Stable IDs, core/optional classification, defaults, dependencies, and profiles live there. `FeatureGateService` resolves that declaration once per scene run and exposes immutable diagnostics.

- `full` is the default Game profile and enables every feature, preserving the production scope.
- `focused` and `test` start from the non-disableable core and accept explicit boolean overrides.
- `sandbox` keeps world orchestration out of the weapon sandbox while retaining its existing UI/runtime texture warmup.
- `core.combat`, `core.waves`, `core.bosses`, and `core.score` cannot be disabled by a profile or override.
- Unknown profiles/IDs, non-boolean overrides, catalogue dependency cycles, and attempts to disable core fail before optional construction with an actionable error.
- A requested child whose dependency is disabled is itself disabled and reports `dependency-disabled:<feature-id>`.

The ambient-audio gate controls only engine/space loops. `AudioManager`, SFX, player/HUD/input, combat, waves, bosses, score, and `DialogueOverlay` remain synchronous. Disabling `story.narrative` removes NarrativeManager/taunts without removing the boss-safe dialogue overlay.

## Startup ownership

`DeferredStartupOrchestrator` is per-run and owns all optional startup scheduling through `SceneResourceRegistry`. Jobs have a stable ID, tier, priority, optional feature ID, dependency list, incremental delay, exact-once attempts, and serialized status/error.

- `interactive` jobs run one per animation frame during the 3.2-second countdown. Essential player/HUD/input/core combat are ready before this queue starts.
- `background` is released after GO (or immediately on the legacy rift-return path).
- Background delays are serial and incremental in priority order: gravity lens at about +150ms, shield bubble immediately after, structures about +350ms later (~+500ms total), the first runtime-warmup batch +5.5s later (~+6s), and late assets +6s after all warmup batches (~+12s plus a few frames).
- `manual` mode plus `flush()` gives tests deterministic execution; scheduled mode rejects `flush()` so it cannot race its owned callback. Tier inputs are validated before startup state changes, allowing a corrected request to retry safely.
- Optional failures are contained. Manager construction/init is transactional: a failed manager is destroyed and never published to the scene, cleanup failure cannot mask the original init error, the job reports `failed`, and unrelated jobs/core continue.
- `dispose()` cancels the owned handle, changes the lifecycle generation, marks pending/running work cancelled, and makes even a forcibly delivered stale callback inert.

`ready` means every job completed or was intentionally disabled. `settled` also accepts contained failure/cancellation. Per-job states are `registered`, `pending`, `running`, `completed`, `disabled`, `failed`, or `cancelled`.

## Game jobs

Interactive jobs cover narrative; totems; shrines; gravity wells; hazards; debris; drones; shield surf; distress; companions; beacons; warp rifts; blackboxes plus its decode listener; weapon fusion; time dilation; and three portrait warmups. Hard job order mirrors feature dependencies (`totems → shrines/gravity/time`, `debris → drones`, `distress → companions`).

Background jobs cover the two shaders, space structures, ten dependency-chained runtime-warmup batches, and late assets. The warmup utility is scheduler-free: it exports discrete particle, six icon, ambient, totem, and animation batches, each owned/cancellable/reported by the orchestrator. `SpaceStructureManager.createTextures()` now completes in the same transactional job before construction/init, eliminating the former missing-texture/dimension race.

Disabled jobs never construct managers, attach manager listeners, receive update calls, or bind their feature input. The V beacon shortcut is not registered when beacons are disabled. Dev shortcuts use feature/job readiness and show a disabled/pending/failed status instead of touching a missing manager.

Optional combinations also avoid dead rewards: disabled time dilation cannot designate its totem subtype; blackboxes omit drone cards when the drone provider is disabled or unavailable; and a successful distress rescue converts to a companion only when that manager is ready. A distress-only run instead cleans up the rescued NPC and grants a 250 XP / 25-credit fallback payout.

## Lifecycle and diagnostics

Game persists the validated profile and overrides in Phaser's registry for same-scene/rift re-entry. The normal StarterSelect new-run transition explicitly supplies `full` plus empty overrides, so a prior focused/test run cannot contaminate a later fresh run. Cleanup disposes the orchestrator before managers and resources, then disposes the gate service. The former GameScene raw deferred-texture RAF chain, portrait RAF chain, and ad hoc post-GO delayed startup calls are removed.

`render_game_to_text()` includes:

- `game.features`: profile, enabled IDs, disabled IDs/reasons, and complete decisions.
- `game.deferredStartup`: tiers, aggregate counts/readiness/settlement, and every job's status, attempts, dependencies, delay, and error.

## Verification

`tests/smoke/feature-startup-stage5.test.js` covers catalogue/profile validation, dependency cycles and resolution, full/fresh-run default parity, exact production wiring, disabled zero-side-effect and reward behavior, exact-once/order/delay behavior, pre-mutation tier rejection/retry, transactional failure containment including cleanup failure, shutdown and mid-warmup cancellation with forced stale callbacks, restart profile parity, and report serialization.

The bounded real Phaser harness proves scheduled order, disabled no-construction, contained errors, one listener after same-scene restart, explicit cancelled status, and zero stale executions after waiting beyond the old run's deadline. Evidence is in `output/web-game/stage5-startup/`; it is a minimal scheduling/lifecycle harness, not a full GameScene playthrough.

The Stage 1–4 focused suites remain part of the Stage 5 delivery gate. Full GameScene headless visual acceptance remains blocked by the known eager preload footprint and is a Stage 6 asset-delivery concern; module/smoke evidence must not be represented as a full GameScene playthrough.
