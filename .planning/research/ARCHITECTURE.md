# Architecture Research

**Domain:** Phaser 3 open world game — center-lock camera migration
**Researched:** 2026-03-28
**Confidence:** HIGH (derived from direct codebase audit + Phaser 3 API knowledge)

---

## Research Question

How do the new open world systems (center-lock camera, world-space spawning, parallax
background, totems, minimap, diagnostic logging) integrate with the existing GameScene
hub architecture?

---

## Standard Architecture

### System Overview

```
┌──────────────────────────────────────────────────────────────────────────┐
│                    UI LAYER (setScrollFactor(0) — fixed to screen)        │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐   │
│  │   HUD    │  │ Minimap  │  │PauseMenu │  │UpgradeUI │  │ DebugHUD │   │
│  │(DOM+Gfx) │  │(NEW Gfx) │  │(existing)│  │(existing)│  │(NEW)     │   │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘  └──────────┘   │
├──────────────────────────────────────────────────────────────────────────┤
│                      GAME SCENE HUB (GameScene.js)                        │
│  ┌───────────────────────────────────────────────────────────────────┐   │
│  │  Owns all manager refs: bg, hud, waveManager, boss, weaponManager │   │
│  │  xpManager, upgradeManager, groundDrops, audio, floatingText      │   │
│  │  playerStats, scoreManager, statLogger                            │   │
│  │  NEW: totemManager, minimap, debugLogger                          │   │
│  └───────────────────────────────────────────────────────────────────┘   │
├──────────────────────────────────────────────────────────────────────────┤
│                   WORLD SPACE LAYER (scrollFactor: 1 — default)           │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐   │
│  │  Player  │  │ Enemies  │  │  Totems  │  │ XP Orbs  │  │  Drops   │   │
│  │(world xy)│  │(world xy)│  │(world xy)│  │(world xy)│  │(world xy)│   │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘  └──────────┘   │
├──────────────────────────────────────────────────────────────────────────┤
│              PARALLAX BACKGROUND (3 TileSprite layers — NEW)              │
│  ┌────────────────┐  ┌────────────────┐  ┌────────────────────────────┐  │
│  │ Far stars      │  │ Mid stars      │  │ Near stars + nebula        │  │
│  │ scrollFactor   │  │ scrollFactor   │  │ scrollFactor 0.5           │  │
│  │ 0.05  depth -4 │  │ 0.2  depth -3  │  │ depth -2                   │  │
│  └────────────────┘  └────────────────┘  └────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component | Responsibility | Migration Status |
|-----------|----------------|-----------------|
| `GameScene` | Hub: instantiates all managers, owns `this.player`, `this.enemies`, camera config | MODIFIED — add camera/bounds setup, new managers |
| `ScrollingBackground` | Background rendering | REPLACED by `ParallaxBackground` (TileSprites) |
| `WaveManager` | Enemy spawning orchestration | MODIFIED — `getEdgeSpawnPosition()` switches to camera worldView |
| `BossManager` | Boss lifecycle | MODIFIED — world-space spawn offset, camera zoom calls |
| `HUD` | Player status display | MODIFIED — landscape layout, `setScrollFactor(0)` on canvas graphics |
| `FloatingTextManager` | Pooled damage numbers at entity positions | UNCHANGED — already uses world coords |
| `XPManager` | Orb lifecycle and collection | UNCHANGED — collection distance uses `player.x/y` and `orb.x/y`, both world |
| `CombatUtils` | `killEnemy()` kill side-effects | UNCHANGED — all positions taken from `enemy.x/y` (world) |
| `AudioManager` | Procedural SFX/music | UNCHANGED — no coordinate dependency |
| `UpgradeManager` | Card selection and stat application | MINIMAL — verify card UI has `setScrollFactor(0)` |
| `PlayerStats` | Pure stat data | UNCHANGED |
| `GroundDropManager` | Drop spawning and collection | UNCHANGED — pickup range uses world player/drop coords |
| `WeaponManager` | Weapon registry and update loop | UNCHANGED — weapons fire from `scene.player.x/y` (world) |
| `WeaponSubsystem` subclasses | Individual weapon logic | UNCHANGED — already target world-space enemies |
| `TotemManager` | NEW — place totems, proximity detection, reward dispatch, difficulty boost | NEW |
| `Totem` | NEW — individual totem state machine, glow, progress bar | NEW |
| `Minimap` | NEW — screen-fixed overlay showing world positions scaled to map rect | NEW |
| `DebugLogger` | NEW — singleton diagnostic service, localStorage flush, metrics JSON | NEW |

---

## Recommended Project Structure

```
src/
├── config/
│   └── constants.js           # GAME.WIDTH/HEIGHT → 1280/720; add WORLD object
├── scenes/
│   ├── GameScene.js           # Camera setup, new manager instantiations, updated update()
│   ├── GameScenePlayer.js     # createPlayer() spawn at world center (6400, 3600)
│   ├── GameSceneCollisions.js # No change — physics overlaps work in world space
│   └── GameSceneDevTools.js   # Minor: sandbox spawn uses camera-relative positions
├── systems/
│   ├── ParallaxBackground.js  # NEW — replaces ScrollingBackground.js
│   ├── WaveManager.js         # MODIFY — getEdgeSpawnPosition() uses camera.worldView
│   ├── BossManager.js         # MODIFY — world-space spawn, camera zoom
│   ├── HUD.js                 # MODIFY — landscape layout, scrollFactor(0) on graphics
│   ├── TotemManager.js        # NEW — totem lifecycle manager
│   └── DebugLogger.js         # NEW — singleton logger service
├── ui/
│   ├── FloatingTextManager.js # No change
│   ├── Minimap.js             # NEW — Graphics overlay, scrollFactor(0)
│   ├── PauseMenu.js           # VERIFY — scrollFactor(0) on all elements
│   ├── UpgradeCardUI.js       # VERIFY — scrollFactor(0) on all elements
│   ├── DialogueOverlay.js     # VERIFY — scrollFactor(0) on all elements
│   └── ScrapyardPanel.js      # VERIFY — scrollFactor(0) on all elements
└── entities/
    └── Totem.js               # NEW — Phaser.GameObjects.Sprite subclass
```

### Structure Rationale

- **`ParallaxBackground` replaces `ScrollingBackground`:** The old system uses two stacked
  images scrolling vertically — portrait-only. The new system is TileSprites with
  `setScrollFactor()`. Architecturally incompatible — a clean new class is simpler than
  retrofitting the old one.
- **`TotemManager` in `systems/`:** Follows existing manager pattern (BossManager,
  WaveManager, GroundDropManager are all there). Manages multiple Totem entity instances.
- **`Minimap` in `ui/`:** Pure UI overlay with `scrollFactor(0)`. Reads world positions
  from game state, renders in screen space. Does not own any game logic.
- **`DebugLogger` in `systems/`:** Not UI, not an entity. Singleton service that other
  managers reference.

---

## Architectural Patterns

### Pattern 1: Center-Lock Camera Initialization

**What:** Camera follows player with lerp. All game objects live at world coordinates.
UI objects explicitly opt out with `setScrollFactor(0)`.

**When to use:** During `GameScene.create()` after player is placed at world center.

```javascript
// In GameScene.create(), right after createPlayer():
const WORLD_W = 12800, WORLD_H = 7200;
this.physics.world.setBounds(0, 0, WORLD_W, WORLD_H);
this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);
this.cameras.main.startFollow(this.player, true, 0.08, 0.08);
this.cameras.main.setFollowOffset(0, 0);

// In createPlayer() — spawn at world center instead of screen coords:
scene.player = scene.physics.add.image(6400, 3600, playerTexture);
scene.player.setCollideWorldBounds(true);
```

---

### Pattern 2: UI Objects Opt Out of Camera with setScrollFactor(0)

**What:** Every object created for HUD/overlay purposes must call `.setScrollFactor(0)`.
World-space objects (enemies, bullets, totems, XP orbs) must NOT call it.

**Critical rule:** Announce text in WaveManager uses `GAME.WIDTH/2, 200` — these
coordinates become world coordinates after migration. Without `setScrollFactor(0)`,
the text will exist at world position (640, 200) and immediately scroll out of view
as the camera follows the player at world center (6400, 3600).

```javascript
// WaveManager._showAnnounceText — must add setScrollFactor(0):
const txt = this.scene.add.text(GAME.WIDTH / 2, 100, message, style)
  .setOrigin(0.5)
  .setDepth(200)
  .setScrollFactor(0);  // critical addition

// HUD canvas graphics also need it:
this.bossBarBg = this.scene.add.graphics()
  .setDepth(100)
  .setScrollFactor(0);
```

---

### Pattern 3: World-Space Spawn Ring (Camera-Relative)

**What:** Enemies spawn just outside the camera's current visible rectangle using
`camera.worldView`. Replaces the current screen-edge fixed positions in
`WaveManager.getEdgeSpawnPosition()`.

**Current code uses `GAME.WIDTH` / `GAME.HEIGHT` (1280/720) as spawn edges. After
migration these will be tiny fractions of the 12800x7200 world — enemies will cluster
near the world origin.**

```javascript
// WaveManager.getEdgeSpawnPosition() — new implementation:
getEdgeSpawnPosition() {
  const cam = this.scene.cameras.main;
  const view = cam.worldView;  // {x, y, width, height} in world coords
  const margin = 120;

  const roll = this.random();
  let x, y;
  if (roll < 0.25) {
    x = view.x + this.random() * view.width;
    y = view.y - margin;  // above viewport
  } else if (roll < 0.50) {
    x = view.x + this.random() * view.width;
    y = view.y + view.height + margin;  // below viewport
  } else if (roll < 0.75) {
    x = view.x - margin;
    y = view.y + this.random() * view.height;  // left of viewport
  } else {
    x = view.x + view.width + margin;
    y = view.y + this.random() * view.height;  // right of viewport
  }

  // Clamp to world bounds
  x = Phaser.Math.Clamp(x, 100, 12700);
  y = Phaser.Math.Clamp(y, 100, 7100);
  return { x, y };
}
```

---

### Pattern 4: Parallax TileSprite Background

**What:** Three TileSprites with different `setScrollFactor()` values. Phaser's camera
system automatically offsets each TileSprite proportionally — no manual `tilePosition`
update needed when using `setScrollFactor()`.

**When to use:** Replaces `ScrollingBackground.js` entirely. Must be created FIRST in
`GameScene.create()` to render behind all game objects.

```javascript
// ParallaxBackground constructor:
_generateStarTexture(scene, key, count, colors, minSize, maxSize) {
  const tex = scene.textures.createCanvas(key, 512, 512);
  const ctx = tex.getContext();
  ctx.fillStyle = '#000011';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < count; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = minSize + Math.random() * (maxSize - minSize);
    const color = colors[Math.floor(Math.random() * colors.length)];
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  tex.refresh();
}

// Layers — must be created before all other scene objects:
this._far = scene.add.tileSprite(0, 0, WORLD_W, WORLD_H, 'stars_far')
  .setOrigin(0).setScrollFactor(0.05).setDepth(-4);
this._mid = scene.add.tileSprite(0, 0, WORLD_W, WORLD_H, 'stars_mid')
  .setOrigin(0).setScrollFactor(0.2).setDepth(-3);
this._near = scene.add.tileSprite(0, 0, WORLD_W, WORLD_H, 'stars_near')
  .setOrigin(0).setScrollFactor(0.5).setDepth(-2);
```

**Known risk (MEDIUM confidence):** TileSprites sized at 12800x7200 may exhibit
rendering artifacts on some mobile WebGL implementations due to texture repeat limits.
If artifacts appear, size TileSprites at 1280x720 and update `tilePosition` manually
each frame based on camera position delta instead.

---

### Pattern 5: TotemManager as Proximity State Machine

**What:** TotemManager creates Totem entities at fixed world positions during scene
creation. Each Totem independently tracks its activation state. TotemManager polls
distance in its `update()` — no physics overlap overlap needed (proximity is
distance-based, not collision-based).

**TotemManager also owns `activeDifficultyBoost`** — a scalar read by WaveManager to
scale spawn rate while a totem is being activated. This avoids a circular import between
TotemManager and WaveManager (GameScene is the shared namespace).

```javascript
// TotemManager.update(delta):
update(delta) {
  const player = this.scene.player;
  if (!player?.active) return;
  let boostActive = false;
  for (const totem of this.totems) {
    const dist = Phaser.Math.Distance.Between(
      player.x, player.y, totem.sprite.x, totem.sprite.y
    );
    totem.update(dist, delta);
    if (totem.isActivating) boostActive = true;
  }
  this.activeDifficultyBoost = boostActive ? 2.0 : 1.0;
}

// WaveManager reads the flag — no import of TotemManager:
// In WaveManager._updateSpawning():
const boost = this.scene.totemManager?.activeDifficultyBoost ?? 1.0;
const effectiveMinAlive = Math.round(currentMinAlive * boost);
```

---

### Pattern 6: DebugLogger as Window-Attached Singleton

**What:** DebugLogger intercepts `console.error` / `console.warn`. Stores structured
entries in memory. Flushes to localStorage on `window.beforeunload` or keyboard trigger.
Exposes `window.debugLog` for manual inspection from browser devtools.

**Instantiate FIRST** in `GameScene.create()` before all other managers — so it
captures errors during initialization of the other systems.

```javascript
// DebugLogger constructor:
constructor(scene) {
  this.scene = scene;
  this._entries = [];
  this._sessionStart = Date.now();
  this._fpsHistory = [];

  const _orig = { error: console.error, warn: console.warn };
  console.error = (...args) => { this._capture('ERROR', args.join(' ')); _orig.error(...args); };
  console.warn = (...args) => { this._capture('WARN', args.join(' ')); _orig.warn(...args); };

  window.addEventListener('error', (e) => {
    this._capture('ERROR', `Uncaught: ${e.message}`, { stack: e.error?.stack, gameState: this._snapshot() });
  });
  window.addEventListener('beforeunload', () => this.flush());
  window.debugLog = this;
}

log(category, message, data = {}) {
  const elapsed = ((Date.now() - this._sessionStart) / 1000).toFixed(3);
  this._entries.push(`[${elapsed}] [${category}] ${message} | ${JSON.stringify(data)}`);
}
```

---

## Data Flow

### Enemy Kill Chain (world-space — no changes needed)

```
Player bullet hits enemy (physics overlap — world coords)
    ↓
GameSceneCollisions.handleBulletHitEnemy(bullet, enemy)
    ↓
CombatUtils.killEnemy(scene, enemy)
    ├── scene.explosions.play(enemy.x, enemy.y, ...)       ← world coords — correct
    ├── scene.xpManager.spawnOrb(enemy.x, enemy.y, xp)    ← world coords — correct
    ├── scene.groundDrops.trySpawn(enemy.x, enemy.y)       ← world coords — correct
    ├── scene.floatingText.spawnKill(enemy.x, enemy.y, dmg) ← world coords — correct
    ├── scene.audio.playExplosion()                        ← no coords
    └── scene.scoreManager.add(...)                        ← no coords

VERDICT: Kill chain requires no changes. All positions are entity world coords.
```

---

### Enemy Bullet Out-of-Bounds Check (MUST CHANGE)

```
CURRENT — in GameScene.fireEnemyBullet():
  if (this.y > GAME.HEIGHT + 50 ...) → kill bullet

PROBLEM: GAME.HEIGHT = 720. In world space, bullets at y=770 are valid
world positions near the world origin. Bullets will be immediately culled.

NEW — check against camera worldView:
  const cam = this.scene.cameras.main;
  const v = cam.worldView;
  if (b.x < v.x - 200 || b.x > v.x + v.width + 200 ||
      b.y < v.y - 200 || b.y > v.y + v.height + 200) {
    b.setActive(false).setVisible(false);
    b.body.enable = false;
  }
```

---

### Camera Zoom Flow (Boss spawn/death — new additions)

```
BossManager.spawnBoss(bossType):
    ├── Calculate world spawn position (right of current camera viewport):
    │     const cam = scene.cameras.main;
    │     spawnX = cam.scrollX + cam.width + 400;
    │     spawnY = cam.scrollY + cam.height / 2;
    ├── scene.cameras.main.zoomTo(0.85, 1000)   ← new
    └── show screen-edge warning arrow toward boss world position

BossManager.onBossDefeated():
    └── scene.cameras.main.zoomTo(1.0, 500)     ← new
```

---

### Totem Activation Flow

```
TotemManager.update(delta):
    for each Totem:
        dist = Phaser.Math.Distance.Between(player, totem.sprite)
        if dist < 200:
            totem.startActivating()
              → show progress bar (scrollFactor 0 UI, screen-space)
              → this.activeDifficultyBoost = 2.0 (WaveManager reads this)
              → scene.debugLogger.log('GAME', 'Totem activating', {...})
            if totem.activationTimer >= ACTIVATION_DURATION (8000ms):
              totem.activate()
                → scene.upgradeManager.grantTotemReward(totemType)
                → totem goes dormant (grey, no respawn)
                → scene.debugLogger.log('GAME', 'Totem activated', {...})
        else if was activating:
          totem.cancelActivation()
            → hide progress bar
            → this.activeDifficultyBoost = 1.0
```

---

### Minimap Render Flow

```
Minimap.update() — called from GameScene.update():
    gfx.clear()
    draw semi-transparent background rect at bottom-right corner
    (all coordinates are screen-space, scrollFactor 0)

    // Player dot — always at minimap center
    draw white 3px circle at (minimapCenterX, minimapCenterY)

    // Totem dots
    for each totem in scene.totemManager.totems:
        mx = minimapLeft + (totem.sprite.x / WORLD_W) * minimapW
        my = minimapTop + (totem.sprite.y / WORLD_H) * minimapH
        color = totem.isDormant ? grey : totem.isActivating ? yellow : green
        draw 4px circle at (mx, my)

    // Boss dot (when active)
    if scene.boss.active && scene.boss.sprite?.active:
        mx = minimapLeft + (scene.boss.sprite.x / WORLD_W) * minimapW
        my = minimapTop + (scene.boss.sprite.y / WORLD_H) * minimapH
        draw pulsing red 5px circle at (mx, my)
```

---

## Screen-Coord to World-Coord Migration Map

This is the complete list of code locations that must change. Everything using
`GAME.WIDTH` / `GAME.HEIGHT` for POSITION (not for sizing or UI layout) requires
the world-space equivalent.

| File | Location | Current | Change Required |
|------|----------|---------|-----------------|
| `config/constants.js` | `GAME.WIDTH/HEIGHT` | 1080/1920 | → 1280/720; add `WORLD = {WIDTH: 12800, HEIGHT: 7200}` |
| `GameScenePlayer.js` | `createPlayer()` spawn | `GAME.WIDTH/2, GAME.HEIGHT+100` | → `6400, 3600` (world center) |
| `GameScenePlayer.js` | Countdown text | `GAME.WIDTH/2, GAME.HEIGHT/2` | Keep coords, add `.setScrollFactor(0)` |
| `GameScene.js` | `showCountdown()` text | `GAME.WIDTH/2, GAME.HEIGHT/2` | Add `.setScrollFactor(0)` to text |
| `GameScene.js` | Dev overlay text | `8, 8` absolute pos | Add `.setScrollFactor(0)` |
| `GameScene.js` | `fireEnemyBullet()` bounds check | `GAME.WIDTH+50`, `GAME.HEIGHT+50` | Replace with `camera.worldView` bounds |
| `GameScene.js` | `damagePlayer()` vignette | `0, 0, GAME.WIDTH, GAME.HEIGHT` | Verify `setScrollFactor(0)` is set |
| `WaveManager.js` | `getEdgeSpawnPosition()` | `GAME.WIDTH`, `GAME.HEIGHT` offsets | Replace entire method with worldView ring |
| `WaveManager.js` | `_showAnnounceText()` | `GAME.WIDTH/2, 200` | Keep coords, add `.setScrollFactor(0)` |
| `WaveManager.js` | `_showClearText()` | `GAME.WIDTH/2, GAME.HEIGHT/2` | Keep coords, add `.setScrollFactor(0)` |
| `WaveManager.js` | `_triggerSwarm()` text | `GAME.WIDTH/2, GAME.HEIGHT/2-100` | Keep coords, add `.setScrollFactor(0)` |
| `HUD.js` | Boss bar position | `BOSS_BAR_Y = 130` | Re-layout for 1280x720; add `.setScrollFactor(0)` on all graphics |
| `ScrollingBackground.js` | Entire class | Portrait double-image scroll | REPLACED by `ParallaxBackground` |
| `GameSceneDevTools.js` | `spawnEnemy()` positions | `100 + random * (GAME.WIDTH-200)` | Replace with camera-relative world positions |

**Objects already correct (world coords — no change needed):**
- Enemy `create(x, y)` positions — will be correct after `getEdgeSpawnPosition()` is fixed
- XP orb sprites — `scene.add.sprite(x, y)` defaults to scrollFactor 1 (world space)
- Ground drops — spawn at enemy death world positions
- Explosion sprites in `CombatUtils` — spawn at entity world positions
- Floating text damage numbers — spawn at entity world positions (`FloatingTextManager`)
- `enemyHPBars` graphics — must track enemies in world space (already correct)
- All weapon bullets — fire from `scene.player.x/y` (world) toward enemies (world)
- `EnemyBehaviors.js` — movement physics uses world coords

**Objects that need `.setScrollFactor(0)` verification (UI elements):**
- `PauseMenu.js` — all containers, graphics, text objects
- `UpgradeCardUI.js` — all card containers
- `DialogueOverlay.js` — portrait + text container
- `ScrapyardPanel.js` — panel container
- `AAXBossHUD.js` — boss health bar graphics

---

## New vs Modified vs Unchanged

### New Files (create from scratch)
| File | Purpose | Notes |
|------|---------|-------|
| `src/systems/ParallaxBackground.js` | 3-layer TileSprite parallax | Replaces ScrollingBackground |
| `src/systems/TotemManager.js` | Totem lifecycle, proximity detection | Wire in GameScene |
| `src/entities/Totem.js` | Individual totem state + visuals | Sprite subclass |
| `src/ui/Minimap.js` | Screen-fixed world overview | Graphics with scrollFactor(0) |
| `src/systems/DebugLogger.js` | Singleton diagnostic service | Instantiate first in GameScene |

### Modified Files (non-trivial changes)
| File | Change |
|------|--------|
| `src/config/constants.js` | New dimensions + `WORLD` object |
| `src/scenes/GameScene.js` | Camera setup, new manager instantiations, update() wiring |
| `src/scenes/GameScenePlayer.js` | Player spawn at world center |
| `src/systems/WaveManager.js` | `getEdgeSpawnPosition()` + scrollFactor on all text |
| `src/systems/BossManager.js` | World-space spawn calculation + camera zoom |
| `src/systems/HUD.js` | Landscape layout + scrollFactor on all graphics |

### Files Needing scrollFactor Audit Only (low risk, mechanical)
| File | Change |
|------|--------|
| `src/ui/PauseMenu.js` | Verify/add `.setScrollFactor(0)` |
| `src/ui/UpgradeCardUI.js` | Verify/add `.setScrollFactor(0)` |
| `src/ui/DialogueOverlay.js` | Verify/add `.setScrollFactor(0)` |
| `src/ui/ScrapyardPanel.js` | Verify/add `.setScrollFactor(0)` |
| `src/entities/AAXBossHUD.js` | Verify/add `.setScrollFactor(0)` |

### Unchanged Files (no coordinate dependency)
| File | Reason |
|------|--------|
| `src/utils/CombatUtils.js` | All positions from entity world coords |
| `src/ui/FloatingTextManager.js` | Positioned at entity world coords; pool objects default scrollFactor |
| `src/systems/AudioManager.js` | No coordinate dependency |
| `src/systems/PlayerStats.js` | Pure data |
| `src/systems/XPManager.js` | Collection uses `player.x/y` and `orb.x/y` (both world) |
| `src/systems/GroundDropManager.js` | Pickup range uses player world coords |
| `src/weapons/[all files]` | Fire from `scene.player.x/y`; aim at `enemy.x/y` — both world |
| `src/entities/EnemyBehaviors.js` | Movement physics uses world coords |
| `src/scenes/GameSceneCollisions.js` | Physics overlaps work in world space |

---

## Suggested Build Order

Steps are sequentially dependent. Each step produces a verifiable game state.

### Step 1: Constants + Camera Foundation
**Files:** `constants.js`, `GameScenePlayer.js`, `GameScene.js`
**Deliverable:** Game loads, player spawns at world center, camera follows player.
- Update `GAME.WIDTH/HEIGHT` to 1280/720
- Add `WORLD = {WIDTH: 12800, HEIGHT: 7200}` to constants
- Set physics world bounds and camera in `GameScene.create()`
- Player spawns at `(6400, 3600)` — world center
- Verify: game loads without crash, player is visible in center of screen

### Step 2: Parallax Background
**Files:** `ParallaxBackground.js` (new), `GameScene.js` (swap bg)
**Dependencies:** Step 1 (camera must exist)
**Deliverable:** Stars visible with parallax depth effect as player moves.
- Generate procedural star textures via `textures.createCanvas()`
- Three TileSprites with `scrollFactor` 0.05 / 0.2 / 0.5 at depths -4/-3/-2
- Remove `ScrollingBackground` import, add `ParallaxBackground`
- Stub `setTheme()/setArea()` on new class (WaveManager calls these)

### Step 3: World-Space Enemy Spawning
**Files:** `WaveManager.js`
**Dependencies:** Step 1 (camera.worldView needs running camera)
**Deliverable:** Enemies spawn from all four sides relative to player position.
- Replace `getEdgeSpawnPosition()` with camera worldView ring implementation
- Add world bounds clamping
- Fix enemy bullet bounds check in `GameScene.fireEnemyBullet()`
- Verify: enemies spawn from all directions as player moves around world

### Step 4: UI scrollFactor Audit
**Files:** `HUD.js`, `WaveManager.js`, `GameScene.js`, all `ui/` files, `AAXBossHUD.js`
**Dependencies:** Steps 1-3 (need running game to verify visually)
**Deliverable:** All HUD elements stay fixed on screen as player moves.
- Add `.setScrollFactor(0)` to every announce text, vignette, dev overlay, boss bar
- Redesign HUD layout for 1280x720 landscape
- Verify: no HUD element drifts as camera scrolls
- Verify: damage numbers (FloatingTextManager) appear correctly in world space

### Step 5: DebugLogger
**Files:** `DebugLogger.js` (new), `GameScene.js`
**Dependencies:** None (independent, but place first in create() to capture Step 1-4 errors)
**Deliverable:** `window.debugLog` accessible in browser console; errors logged.
- Singleton with `window.debugLog` attachment
- `console.error/warn` interception
- `window.error` handler with game state snapshot
- Performance monitor (2s interval)
- localStorage flush on `beforeunload`
- Game metrics JSON written on player death / scene shutdown

### Step 6: TotemManager + Totem Entity
**Files:** `TotemManager.js` (new), `Totem.js` (new), `GameScene.js`, `WaveManager.js`
**Dependencies:** Step 1 (world bounds), Step 5 (DebugLogger for totem events)
**Deliverable:** 8-12 totems on map, interactive, granting rewards, difficulty boost active.
- `Totem.js` — sprite at world position, pulse tween, activation progress bar (scrollFactor 0)
- `TotemManager.js` — scatter placement, proximity detection, `activeDifficultyBoost` flag
- Wire `activeDifficultyBoost` into `WaveManager._updateSpawning()`
- Wire reward dispatch into `upgradeManager`
- Wire in `GameScene.create()` and `GameScene.update()`

### Step 7: Minimap
**Files:** `Minimap.js` (new), `GameScene.js`
**Dependencies:** Step 6 (needs `totemManager.totems`)
**Deliverable:** Minimap visible at bottom-right showing player, totems, boss.
- `Graphics` object with `setScrollFactor(0)` at bottom-right
- Player dot (world center normalized to map rect)
- Totem dots (color-coded by state)
- Boss dot when active
- World boundary rectangle

### Step 8: Boss System Cleanup
**Files:** `BossManager.js`, boss entity files
**Dependencies:** Steps 1, 3, 4 (world-space + camera)
**Deliverable:** Boss spawns in world space, camera zooms, warning indicator shows.
- World-space spawn calculation (offset from camera worldView)
- Camera `zoomTo(0.85, 1000)` on spawn, `zoomTo(1, 500)` on defeat
- Screen-edge warning arrow pointing toward boss world position
- All boss HUD graphics verified `setScrollFactor(0)`
- Log boss events to `DebugLogger`

---

## Component Boundaries (What Talks to What)

| Component | Reads From | Writes To |
|-----------|-----------|-----------|
| `WaveManager` | `scene.cameras.main.worldView` (new), `scene.player.active`, `scene.totemManager.activeDifficultyBoost` (new) | `scene.enemies` (creates), `scene.hud`, `scene.bg`, `scene.audio` |
| `TotemManager` | `scene.player.x/y`, `scene.upgradeManager` | `this.activeDifficultyBoost` (read by WaveManager), `scene.debugLogger` |
| `Minimap` | `scene.totemManager.totems`, `scene.boss.sprite.x/y`, `scene.player.x/y` | Own graphics object only |
| `DebugLogger` | `scene.game.loop.actualFps`, `scene.enemies.getLength()`, `scene.player.x/y` | `window.localStorage`, `window.debugLog` |
| `BossManager` | `scene.cameras.main` (zoom calls), `scene.player.x/y` (spawn offset from camera) | `scene.cameras.main.zoomTo()` (new), `scene.debugLogger` (new) |
| `ParallaxBackground` | None after construction — Phaser camera handles scroll automatically | Own TileSprites only |
| `HUD` | DOM elements (existing pattern), `scene.add.graphics()` | DOM text content, canvas graphics (scrollFactor 0) |

---

## Anti-Patterns to Avoid

### Anti-Pattern 1: Creating UI Text Without setScrollFactor(0)

**What people do:** Call `this.scene.add.text(x, y, ...)` for announce text without
`setScrollFactor(0)`, assuming screen-space coordinates still work.

**Why it's wrong:** In open world mode, all objects default to scrollFactor 1 (world
space). A text created at `(640, 200)` world coords is at the top of the world. The
camera is following the player at world center `(6400, 3600)`. The text will never
be in the visible viewport.

**Do this instead:** Every `add.text()` / `add.graphics()` / `add.image()` intended
for fixed-screen display calls `.setScrollFactor(0)` immediately. Post-migration
verification: move player far from world origin and confirm all HUD elements remain
visible.

---

### Anti-Pattern 2: Using GAME.WIDTH/HEIGHT as Spawn Coordinates

**What people do:** Continue using `x = random() * GAME.WIDTH` for enemy spawn positions.

**Why it's wrong:** `GAME.WIDTH = 1280`. All enemies spawn in the first 1280px of the
12800px wide world. Players moving away from the world origin will see no enemies.

**Do this instead:** Always derive spawn positions from `camera.worldView.x + offset`
patterns. Clamp to world bounds afterward.

---

### Anti-Pattern 3: Pairing Camera Zoom Without Restore on Death

**What people do:** Zoom out on boss spawn but forget to zoom back in when the player
dies during the boss fight, or when the boss fight is skipped via dev tools.

**Why it's wrong:** Camera zoom state persists. If the scene restarts while zoomed
to 0.85, the next run starts zoomed out with no way to recover without a scene reload.

**Do this instead:** Add a `shutdown()` hook in `BossManager` that resets camera zoom
to 1.0. Call `cameras.main.setZoom(1)` (immediate, not animated) in `GameScene.shutdown()`.

---

### Anti-Pattern 4: Enemy Bullet Lifetime Check Using Screen Coords

**What people do:** Keep the existing check `if (this.y > GAME.HEIGHT + 50) kill bullet`
in `GameScene.fireEnemyBullet()`.

**Why it's wrong:** `GAME.HEIGHT = 720`. Bullets at world y=770 are valid positions
near the world origin. Any bullet fired near the world top will be immediately culled.

**Do this instead:** Check against `camera.worldView` bounds with a margin (200px).
Bullets outside the visible viewport plus margin are safe to cull.

---

### Anti-Pattern 5: TileSprite Sized to World Dimensions on Low-End Mobile

**What people do:** Create TileSprites at 12800x7200 as the spec suggests.

**Why it might be wrong:** WebGL implementations have texture size limits and some
mobile GPUs cap TileSprite rendering at ~4096px in a dimension. A 12800px TileSprite
may not render at all on older devices.

**Mitigation:** On first test run, check if TileSprites render. If not, reduce size to
1280x720 and update `tilePosition` manually:
```javascript
// In update():
this._far.tilePositionX = scene.cameras.main.scrollX * 0.05;
this._far.tilePositionY = scene.cameras.main.scrollY * 0.05;
```
This achieves the same parallax effect without the large TileSprite.

---

## Integration Points

### Camera API (Phaser 3 — HIGH confidence)

| Need | API | Notes |
|------|-----|-------|
| Follow player | `camera.startFollow(player, true, 0.08, 0.08)` | Args: target, roundPixels, lerpX, lerpY |
| Set world bounds | `camera.setBounds(0, 0, W, H)` | Must match `physics.world.setBounds()` |
| Get visible world rect | `camera.worldView` | `{x, y, width, height}` in world coords |
| Camera zoom | `camera.zoomTo(zoom, duration)` | Duration in ms |
| Immediate zoom | `camera.setZoom(1)` | No animation |
| Current scroll offset | `camera.scrollX`, `camera.scrollY` | Top-left of viewport in world coords |

### TileSprite Parallax (Phaser 3 — HIGH confidence)

| Property | Effect |
|----------|--------|
| `.setScrollFactor(0.05)` | Camera scrolls TileSprite at 5% of camera speed |
| `.setOrigin(0)` | Position from top-left — required for world-spanning tiles |
| `.tilePositionX/Y` | Manual tile offset (use when scrollFactor approach has issues) |

### TotemManager ↔ WaveManager Integration

No direct import needed. GameScene is the shared namespace:

```javascript
// WaveManager reads a property set by TotemManager on the shared scene:
// scene.totemManager.activeDifficultyBoost (number, default 1.0)
// WaveManager does NOT import TotemManager — avoids circular dependency.
```

---

## Sources

- Direct codebase audit (`src/` — all files listed above) — HIGH confidence
- Phase A spec (`phase-a-prompt.md`) — HIGH confidence (authoritative requirements)
- Phaser 3 camera API: `camera.worldView`, `startFollow()`, `zoomTo()` — HIGH confidence
  (stable since Phaser 3.16, verified in Phaser 3.86 changelog)
- Phaser 3 TileSprite: `setScrollFactor()` parallax behavior — HIGH confidence
  (official Phaser example: phaser.io/examples/v3/view/game-objects/tilesprite)
- TileSprite large-world rendering on mobile — MEDIUM confidence
  (community reports, not documented in official Phaser docs)

---

*Architecture research for: Star Assault v2.0 — Phaser 3 open world migration*
*Researched: 2026-03-28*
