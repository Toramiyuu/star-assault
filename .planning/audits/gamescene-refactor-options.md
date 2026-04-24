# GameScene.create() Refactor Options

**Date:** 2026-04-23
**Scope:** Research-only. No code changes proposed for immediate execution.
**File under review:** `src/scenes/GameScene.js` (~2017 lines, `create()` spans L84-L378)
**Related:** `docs/plans/2026-04-17-startup-lag-v2-and-frost.md` (prior profiling, 281ms total)

---

## Executive Summary

`GameScene.create()` is 294 lines of linear manager construction (~25+ managers). It has been profiled — the bottleneck is **not a single hot block** but a long tail of ~5-20ms manager constructors, dominated by:

| Block | Time | Notes |
|-------|------|-------|
| Pre-HUD core (L84-L196) | 126ms | `ScoreManager`, `PlayerStats`, `XPManager`, `UpgradeManager`, `WeaponManager`, `ShipEvolution`, `AudioManager.init`, `ParallaxBackground`, `Explosions`, `createPlayer`, `createBulletGroups`, `weaponManager.init` |
| HUD/totem/shrine/gravity (L197-L224) | 66ms | `HUD`, `ComboCounter`, `CameraFXManager`, `ParticleManager`, `DialogueOverlay`, `NarrativeManager`, `BossManager`, `BossArenaManager`, `HazardManager`, `TotemManager.init`, `ShrineManager.init`, `GravityWellManager.init` |
| Optional managers (L237-L272) | 15ms | `DebrisManager`, `DroneManager`, `ShieldSurfManager`, `DistressManager`, `CompanionManager`, `BeaconManager`, `WarpRiftManager`, `BlackboxManager`, `WeaponFusionManager`, `TimeDilationManager` |
| `setupCollisions(this)` (L312) | 38ms | ~14 overlap/collider registrations |
| Shader compile (already deferred to +150ms) | 31ms | `createGravityLensShader`, `createShieldBubble` — moved to `_queueNonCriticalStartupWork` |

**Critical prior finding (`startup-lag-v2`):** deferring the 15ms optional-manager block via `time.delayedCall` made perceived startup **worse** — it turned one 15ms spike into multiple 50-120ms spikes spread mid-countdown. Reason: `delayedCall` fires on the main update loop while countdown tweens + particle emitters are already active, so the GC and texture-upload cost now competes with live rendering. **This invalidates naive "just defer it all" strategies.**

**Honest baseline:** FPS during countdown/wave 1 is currently fine (60fps). The 281ms is a *load-time stall* before the first drawn frame, not a sustained perf issue. "FPS improvement" from this refactor is near zero — what it buys is **maintainability**, **easier future deferral**, and **testability of init phases**.

---

## Patterns Already In Use

The codebase already uses a clean partial-module pattern for `create()`:

```js
// In GameScene.js:
import { createPlayer, updateExhaust, ... } from "./GameScenePlayer.js";
import { setupCollisions } from "./GameSceneCollisions.js";
import { handleDevKey } from "./GameSceneDevTools.js";
```

Each partial exports **pure functions that take `scene` as first arg** and mutate `scene.*` directly. No subclassing, no wrapper objects — minimal cognitive cost, survives hot-reload well. This is the precedent any refactor should extend rather than replace.

A second existing pattern: `_queueNonCriticalStartupWork()` (L447-485) uses `time.delayedCall` with explicit delay ladders (150ms, 500ms, 6000ms, 12000ms). This works well for *truly decorative* work (station field, asset warming) but failed for manager constructors that touch physics groups.

A third pattern: `_deferredTextureInits` array + RAF chaining (L229-297) — one texture generator per animation frame during countdown. Works because textures don't block first-frame rendering.

---

## Option A — Minimum-Risk: Extract `GameSceneManagers.js` Partial

**Concept:** Move construction of non-essential managers out of `create()` into a single `constructManagers(scene)` partial, same synchronous pattern as `GameSceneCollisions.js`. No behavior change, no phase change — purely reorganization.

### What moves

Lines 237-272 (~35 lines, 10 managers) + lines 166-181 (~15 lines, HUD-cluster managers: `ComboCounter`, `CameraFXManager`, `ParticleManager`, `DialogueOverlay`, `NarrativeManager`, `BossManager`, `BossArenaManager`, `HazardManager`).

Total: **~50-60 lines moved** into a new `src/scenes/GameSceneManagers.js`.

Resulting `create()` shrinks from 294 → ~240 lines.

### Estimated impact

| Metric | Estimate |
|--------|----------|
| Lines moved | ~55 |
| Startup ms saved | **0ms** (synchronous, same order) |
| FPS improvement | 0 |
| Implementation time | **2-4 hours** |
| Risk | **Very low** — mechanical extraction, existing pattern |
| Test burden | Run game, verify countdown → wave 1 → first boss, no regressions |

### Pros

- Pattern already proven in the codebase (3 partials exist)
- Zero runtime change — refactor is purely textual
- Sets up Option B/C cleanly (grouped managers are easier to phase later)
- Reduces merge conflict surface area in `GameScene.js`
- Makes it obvious which managers are "optional" vs "core"

### Cons

- Doesn't actually solve the 281ms stall
- `GameScene.js` still 1960+ lines after extraction
- Requires naming discipline so the partial doesn't become another 900-line god-file like `GameScenePlayer.js`

### Recommendation if chosen

Split the new partial into **two** files from day one, not one:
- `GameSceneHudStack.js` — HUD, ComboCounter, CameraFX, ParticleManager, DialogueOverlay, NarrativeManager (UI + cosmetic)
- `GameSceneSystems.js` — BossManager, BossArena, Hazard, Totem/Shrine/Gravity init calls, all Phase 33-40 optional managers (gameplay systems)

---

## Option B — Moderate-Risk: Event-Driven Lazy Init

**Concept:** Convert optional managers (the Phase 33-40 block, L237-272) into lazy-constructed singletons that instantiate on **first use** via a proxy pattern or explicit `scene.getXxx()` accessor. Essential managers stay synchronous. Setup runs on Phaser events (`wave-started`, `first-boss-spawned`, `enemy-elite-killed`) rather than on a timer.

### What moves

Managers never touched before wave 3 get lazy-constructed:
- `DistressManager` (escort missions unlock later)
- `CompanionManager` (depends on distress rewards)
- `BeaconManager` (level-gated placement)
- `BlackboxManager` (boss/elite drops — no elites on wave 1)
- `WeaponFusionManager` (needs two max-level weapons — minutes into run)
- `TimeDilationManager` (totem subtype, triggered by totem use)
- `WarpRiftManager` (random encounter, unlikely in first 60s)
- `ShieldSurfManager` (requires shield upgrade)

That's **~8 managers × ~1-2ms each = ~10-15ms saved** from create(), but only if we also avoid the `delayedCall` anti-pattern.

### Implementation approach

```js
// Lazy accessor pattern — constructor only fires on first property access
Object.defineProperty(scene, 'blackboxManager', {
  configurable: true,
  get() {
    const mgr = new BlackboxManager(scene);
    Object.defineProperty(scene, 'blackboxManager', { value: mgr, writable: true });
    return mgr;
  }
});
```

Or explicit: `scene.getBlackboxManager()` returning cached instance.

### Estimated impact

| Metric | Estimate |
|--------|----------|
| Lines moved/modified | ~120 (accessor scaffolding + call-site audits) |
| Startup ms saved | **10-15ms realistic** (not 50ms — construction costs reappear on first use) |
| FPS improvement | 0 at steady-state; possible **1-frame stutter** on first lazy init during gameplay |
| Implementation time | **1-2 days** |
| Risk | **Moderate** — every `scene.xxxManager` access across codebase must be audited. `BossManager` emit/listen chains risk initialization order bugs. |
| Test burden | Full playtest through waves 1-5, first boss, weapon fusion trigger, blackbox drop, all totem subtypes |

### Pros

- Genuinely reduces first-frame stall
- Aligns init cost with feature use (pay-for-what-you-play)
- Composable with Option A (Option A first, then lazy-convert the `GameSceneSystems.js` partial)

### Cons

- **Risk of mid-gameplay stutter** — constructing a manager with texture generation *during* wave 3 creates a spike exactly when the player is under pressure. This is the same anti-pattern that killed the `delayedCall` approach.
- Debugging init-order bugs is painful (undefined `this.xxxManager` in event handlers)
- `update()` loops and event subscribers assume managers exist — every `this.xxxManager?.method()` call must be verified safe
- Requires instrumentation to measure the lazy-init spikes and confirm they land outside combat pressure

### Critical mitigation

Any lazy manager that generates textures or registers physics groups **must** pre-warm during the idle countdown window using the existing `_deferredTextureInits` RAF chain, not on first use. The constructor itself stays lazy, but texture generation is hoisted.

---

## Option C — Full-Refactor: Explicit Phase Lifecycle

**Concept:** Split `GameScene` into three coordinating classes with an explicit init-phase state machine:

```
GameSceneCore        — Phaser.Scene subclass; input, physics world, player, bullets, camera
  └─ initPhase('core')     // 80ms, blocks first frame
GameSceneSystems     — gameplay systems container (waves, XP, upgrades, totems, bosses)
  └─ initPhase('systems')  // 80ms, blocks first frame
  └─ initPhase('optional') // 30ms, async during countdown
GameSceneCosmetics   — HUD, FX, particles, shaders, decorative space structures
  └─ initPhase('cosmetic') // 30ms, async during countdown
  └─ initPhase('decorative') // 50ms, async post-countdown
```

Each phase exposes a `ready: Promise` that later phases can await. Managers register themselves with a phase tag at module load. `GameScene.create()` becomes a 30-line orchestrator.

### What moves

Virtually everything. `GameScene.js` becomes a thin coordinator (~300 lines). Managers gain a static `PHASE = 'optional'` tag. A new `SceneInitManager` orchestrates phase ordering and timing.

### Estimated impact

| Metric | Estimate |
|--------|----------|
| Lines moved | ~1500 across ~12 new/changed files |
| Startup ms saved | **30-50ms realistic** (true parallelization of cosmetic + optional during countdown) |
| FPS improvement | 0 at steady-state |
| Implementation time | **2-3 days focused, likely 1 week calendar with testing** |
| Risk | **High** — touches every cross-manager event wiring, every update-loop assumption, BossManager's deep integration with HUD/NarrativeManager/DialogueOverlay is especially fragile |
| Test burden | Full regression — every wave, every boss, every upgrade, dev-mode sandbox, mobile/touch, save-resume |

### Pros

- Right long-term architecture — supports future scenes (Sandbox, future DLC scenes) reusing phase infra
- Makes startup perf measurable per phase
- Forces explicit dependency declarations (which managers need HUD, which need NarrativeManager, etc.) — currently implicit
- Enables headless testability (init `core` only, skip `cosmetic`, run unit tests against systems)

### Cons

- **The 281ms isn't painful enough to justify 1 week of risk.** Current UX is: black screen → "3, 2, 1, GO!" countdown → wave 1. Players don't perceive the pre-countdown stall — they're clicking "Start".
- Big refactor during active feature development (Phase 40+ in flight) = merge hell
- High chance of subtle regressions in manager event wiring (the BossManager ↔ NarrativeManager ↔ DialogueOverlay triangle is particularly hairy)
- Requires new tests (phase lifecycle tests) before it can be verified safe

---

## Comparison Table

| | Option A | Option B | Option C |
|-|----------|----------|----------|
| Lines moved | ~55 | ~120 | ~1500 |
| Startup ms saved | 0 | 10-15 | 30-50 |
| Steady-state FPS | 0 | 0 (risk: mid-game stutter) | 0 |
| Implementation | 2-4 hrs | 1-2 days | 2-3 days focused |
| Risk | Very low | Moderate | High |
| Maintainability win | Medium | Medium | High (long-term) |
| Enables further work | Yes (sets up B/C) | Yes (enables C) | Terminal state |

---

## Recommendation

**Do Option A now. Defer B and C indefinitely.**

**Rationale:**

1. **The profiled 281ms is a pre-countdown stall, not a runtime perf problem.** The countdown tweens mask it perfectly — players see "3, 2, 1, GO!" and feel responsive startup. There is no user-facing complaint tied to this measurement.
2. **Prior profiling already proved naive deferral backfires** (`startup-lag-v2-and-frost.md`). Option B carries real risk of turning a quiet load stall into noisy mid-gameplay spikes.
3. **Option A is the cheapest possible win** that reduces `GameScene.js` below the 2000-line threshold flagged in `.planning/codebase/CONCERNS.md` and makes the remaining file navigable. It costs half a day and has essentially zero risk.
4. **Option C's architectural benefits are real but premature.** The game is mid-development (Phase 40+). A large scene refactor during active feature addition will cause merge thrash and subtle regressions. Revisit after the feature surface stabilizes.

**Concrete next step (if approved):**

Create **two** new partials, not one:
- `src/scenes/GameSceneHudStack.js` — exports `initHudStack(scene)` — moves L166-181 + narrative/boss/arena/hazard cluster
- `src/scenes/GameSceneSystems.js` — exports `initOptionalSystems(scene)` — moves L237-272 (Phase 33-40 block)

Both take `scene` as first arg, mutate `scene.*` directly, follow the existing `setupCollisions(scene)` precedent. `create()` becomes a readable sequence of extraction-point calls:

```js
createPlayer(this);
this.createBulletGroups();
this.weaponManager.init();
initHudStack(this);
initOptionalSystems(this);
setupCollisions(this);
```

Target: `create()` under 180 lines, `GameScene.js` under 1900.

**Do NOT** bundle Option B work into this — it changes semantics and needs its own profiling + playtest pass.

---

## Appendix: What Was Considered And Rejected

- **Web worker manager construction** — Phaser managers hold direct references to scene graph objects. Not serializable. Rejected.
- **`requestIdleCallback` during countdown** — Chrome-only, and the countdown frames already have active tweens + particles competing. Same failure mode as `delayedCall`. Rejected.
- **Splitting into multiple Phaser Scenes running in parallel** (e.g., `GameSceneHud` launched via `scene.launch`) — would double input/event routing complexity for minimal gain. Rejected unless Option C is adopted.
- **Pre-warming managers in `PreloadScene`** — managers need the live `GameScene` reference. Can't construct early. Only textures can be pre-warmed, and `PreloadScene` already does that (1603 lines — its own problem).
