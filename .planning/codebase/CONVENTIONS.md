# Coding Conventions

**Analysis Date:** 2026-04-17

## Language & Module System

**JavaScript (ES Modules)** — `"type": "module"` in `package.json`. No TypeScript, no build-time type checking. The codebase relies on JSDoc comments and runtime defensive checks for type safety.

**Module syntax:**
- `export class Foo {}` — named exports for classes (default pattern)
- `export const FOO = {...}` — named exports for config maps/constants
- `import { Foo } from './Foo.js'` — relative imports always include `.js` extension
- Default exports are rare (only found in narrative/Phaser-entry paths)

## Naming Patterns

**Files:**
- Classes/managers: `PascalCase.js` — `WeaponManager.js`, `BulletPool.js`, `AAXBoss.js`
- Scenes: `PascalCase` ending in `Scene` — `GameScene.js`, `MenuScene.js`, `StarterSelectScene.js`
- Weapons: `W<id>_<Name>.js` — `W01_PulseRing.js`, `W10_Railgun.js`, `W34_InfernoTrail.js`
- Config files: `camelCase.js` — `passiveCCAbilities.js`, `shipEvolution.js`
- Base `constants.js` file is lowercase (sole exception in `src/config/`)
- Scripts directory: `kebab-case.mjs` / `kebab-case.cjs` — `combat-test.mjs`, `balance-check.cjs`, `playthrough-audit.mjs`
- Test files: `kebab-case.test.js` — `game-loads.test.js`, `scoring.test.js`

**Classes:** PascalCase, exported named — e.g., `export class WeaponManager {}`

**Functions & methods:** `camelCase` — `addWeapon`, `getBaseInterval`, `spawnBullet`, `onLevelChanged`

**Lifecycle hooks:** `onX` prefix — `onLevelChanged`, `onDestroy`

**Private/internal:** Underscore-prefixed — `this._entries`, `this._game`, `_activeAreaBoss`, `_isDead`. Static privates: `DebugLogger._instance`.

**Constants:** `UPPER_SNAKE_CASE` grouped in object maps:
```js
export const GAME = { WIDTH: 1920, HEIGHT: 1080, BACKGROUND_SCROLL_SPEED: 1 };
export const WORLD = { WIDTH: 19200, HEIGHT: 10800, CENTER_X: 9600, CENTER_Y: 5400 };
```

**Weapon IDs:** Three-letter prefixes carry meaning:
- `W01`–`W34` — primary weapon registry (10 active slots, numbering preserved from design)
- `MAIN` — default main gun
- `B0x` / `P0x` / `R0x` — legacy weapon classes (Basic/Power/Rare tier, kept for backward compat)

**Global window hooks:** `__DOUBLE_UNDERSCORE__` convention for test/debug globals:
- `window.__GAME__` — root Phaser.Game instance
- `window.__SA_ACTIVE_GAME_SCENE` — currently active GameScene reference
- `window.__PRELOAD_COMPLETE__` — preload synchronization flag
- `window.__SA_VIRTUAL_TIME` — controlled time advancement for deterministic tests
- `window.render_game_to_text()` — JSON state dump for text-based verification
- `window.advanceTime(ms)` — deterministic frame-stepping for tests

## Code Style

**Formatting:**
- No automated formatter configured (no `.prettierrc`, no `eslint.config`, no `biome.json`)
- Indentation is inconsistent across files: most use 2 spaces; `main.js`, `constants.js`, and older scenes use 4 spaces
- Trailing commas: used inconsistently; encouraged in multi-line object/array literals
- Strings: single quotes `'...'` preferred; backticks for interpolation

**Linting:**
- No ESLint or Biome config — style is enforced by convention and code review
- Rely on `DebugLogger` runtime checks to catch regressions

## Import Organization

Imports follow a loose three-group pattern with blank lines optional:

1. **External packages** — `phaser`, `phaser3-rex-plugins/*`
2. **Config & constants** — `../config/constants.js`, `../config/weapons.js`
3. **Systems, entities, scenes, ui, utils** — `../systems/*`, `../entities/*`, `../ui/*`, `./GameScenePlayer.js`

Example (from `src/scenes/GameScene.js`):
```js
import { Scene } from "phaser";
import { GAME, WORLD, PLAYER, ENEMIES } from "../config/constants.js";
import { ParallaxBackground } from "../systems/ParallaxBackground.js";
import { WeaponManager } from "../systems/WeaponManager.js";
import { UPGRADES } from "../config/upgrades.js";
```

Legacy weapon imports are grouped together in `WeaponManager.js` under a `// Legacy weapon classes` banner — preserve this pattern when touching the weapon registry.

**Path aliases:** None — all imports are relative with explicit `.js` extensions.

## Comments & Documentation

**File-level JSDoc banner** on every non-trivial system/entity:
```js
/**
 * WeaponManager — 10-weapon Survivor.io-style auto-fire system.
 *
 * Architecture:
 *   - WEAPON_REGISTRY: Map of W01/W06/... -> WeaponSubsystem subclass
 *   - this.weapons: Map of active weapon id -> WeaponSubsystem instance
 */
```

**Section banners** with Unicode box-drawing (prevalent throughout):
```js
// ── Constants ─────────────────────────────────────────────────────────────────
// ─── 10-weapon registry ───────────────────────────────────────────────────────
```
Either `// ── ... ──` (two em-dash style) or `// ─── ... ───` (three). Both are in use; either is acceptable.

**Phase annotations** — inline comments reference the plan/phase that introduced or modified code. This is load-bearing documentation:
```js
// Phase 24: rexrainbow shader pipeline plugins — registered globally for Plans 02 & 03
// Phase 18-02: camera.worldView replaces GAME import for bullet cleanup
// Phase 15 WORLD-01: open world dimensions — 10x viewport per axis
// DIAG-02: DebugLogger initialized BEFORE Phaser to capture startup errors
```
**Preserve these when refactoring** — they explain *why* code exists and connect it to the roadmap.

**Per-method JSDoc:** Used selectively for public/lifecycle methods; short descriptions only (no formal `@param`/`@returns` blocks in most files).

## Phaser Idioms Used

**Scene architecture:**
- Each scene extends `Phaser.Scene` and is registered in `src/main.js` `config.scene` array (order matters — Boot → Preload → Menu → StarterSelect → Sandbox → Prologue → Game → Epilogue → Results)
- Large scenes split across multiple files via composition, not inheritance — `GameScene.js` delegates to `GameScenePlayer.js`, `GameSceneCollisions.js`, `GameSceneDevTools.js` (imported functions, not subclasses)

**Manager pattern (dominant architectural idiom):**
- Every subsystem is a `XxxManager` class instantiated by `GameScene` with a `scene` reference as the first constructor arg
- Lifecycle: `constructor(scene)` → `init()` → `update(time, delta)` → `destroy()` / `shutdown()`
- 40+ managers in `src/systems/` — see `ARCHITECTURE.md` for the full list

**Physics groups (object pools):**
```js
this.weaponBullets = this.scene.physics.add.group({
  defaultKey: 'player_bullet_1',
  maxSize: 80,
  runChildUpdate: true,
});
```
All bullets, enemies, XP orbs, and particles use `physics.add.group({ maxSize, runChildUpdate })` — never ad-hoc `add.sprite()` in hot paths.

**Sprite metadata via `getData`/`setData`:**
```js
enemy.getData('hp')
enemy.getData('type')
bullet.setData('weaponId', id)
```
Used instead of subclassing sprites. Keep this pattern — `GameScene`'s `render_game_to_text` relies on it.

**Auto-fire weapon pattern** — every weapon subclasses `WeaponSubsystem` (`src/weapons/WeaponSubsystem.js`) and overrides:
- `getBaseInterval()` — cooldown in ms
- `onLevelChanged(level)` — update stats when leveled
- `fire(time)` — spawn bullets / apply effects
- `drawEffects(graphics, time)` — continuous rendering (lasers, vortexes)

The base class handles timing via `update(time, delta)`; subclasses never implement their own update loop.

**Shared graphics object** for AoE/laser effects (created once, redrawn each frame):
```js
this.aoeGraphics = this.scene.add.graphics().setDepth(15);
```

**Depth layering** — explicit `setDepth(N)` on every visual element. No magic numbers in consts yet; depths are scattered inline.

**Global plugins** registered in `main.js`: `rexVirtualJoystick`, `rexShockwavePipeline`, `rexOutlinePipeline`, `rexDropShadowPipeline`, `rexDissolvePipeline`. Access via `scene.plugins.get('pluginKey')`.

**No formal event bus** — systems call each other directly via the `scene` reference (`scene.hud.showMessage(...)`, `scene.audioManager.play(...)`). Phaser's built-in `scene.events.emit/on` is used sparingly for cross-scene signaling.

## Error Handling

**Defensive null-checks everywhere** — the codebase treats every manager/entity reference as potentially missing:
```js
scene.waveManager?.currentWave ?? 0
scene.player?.body?.velocity?.x ?? 0
enemy.getData?.('hp') ?? 0
```
This is required because scenes boot in phases and not all managers exist at all times.

**Try/catch for plugin calls** — wrap Phaser features that may not be supported:
```js
try { game.scale.lockOrientation('landscape'); } catch (e) { /* not supported */ }
```

**DebugLogger for errors/warnings** — see `src/systems/DebugLogger.js`. Singleton captures errors, warnings, perf metrics, and game state. F9 dumps log. Auto-POSTs to `http://localhost:5181/api/log-dump` in dev. Categories: `ERROR`, `WARN`, `PERF`, `GAME`, `SPAWN`, `PHYSICS`, `FX`.

**No centralized error framework** — errors surface via `console.error`, `DebugLogger.instance?.log(...)`, or Phaser's `pageerror` event (caught in smoke tests).

## Function & Module Design

**Large scenes, focused systems** — `GameScene.js` is ~2000 lines (orchestrator); several managers exceed 1000 lines (`WaveManager` 1471, `BlackboxManager` 1287, `SpaceStructureManager` 1129, `BeaconManager` 1103, `UpgradeManager` 1073, `BossManager` 1054). Weapon subclasses typically under 200 lines. See `CONCERNS.md` for size-related debt.

**Prefer composition over inheritance** — `GameScene` splits into imported function modules (`GameScenePlayer.js` exports `createPlayer`, `updateExhaust`, `handleInput`, etc.) rather than using Scene inheritance.

**One class per file** (except tightly-coupled helpers like `GameSceneCollisions.js` which export multiple functions).

**Configs as frozen-style maps:**
```js
export const WEAPON_REGISTRY = new Map([['W01', W01_PulseRing], ...]);
export const LEGACY_WEAPON_CLASSES = { MAIN: MainGun, B01: SpreadCannon, ... };
```

**No barrel files** (`index.js` re-exports). Always import directly from the source file.

## Where to Apply These Conventions

When adding new code:
1. **New manager** → `src/systems/XxxManager.js`, PascalCase class, `constructor(scene)` + `init()` + `update(time, delta)`, add file-level JSDoc with Architecture block
2. **New weapon** → `src/weapons/W<id>_<Name>.js`, extend `WeaponSubsystem`, override `getBaseInterval` / `onLevelChanged` / `fire`, register in `WEAPON_REGISTRY` in `src/systems/WeaponManager.js`
3. **New scene** → `src/scenes/XxxScene.js`, register in `src/main.js` scene array in the correct order
4. **New constants** → add to appropriate group in `src/config/constants.js` with `UPPER_SNAKE_CASE` keys
5. **Phase annotation** → reference the active phase (e.g., `// Phase N: description`) on changes so the roadmap history is preserved

---

*Convention analysis: 2026-04-17*
