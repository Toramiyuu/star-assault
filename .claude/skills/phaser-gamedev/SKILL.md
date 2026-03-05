---
name: phaser-gamedev
description: >
  Build 2D games with Phaser 3 framework. Covers scene lifecycle, sprites, physics (Arcade),
  animations, input handling, object pooling, and game architecture patterns for top-down shooters.
  Trigger: "phaser scene", "phaser sprite", "phaser physics", "add weapon", "game object", "object pool".
---

# Phaser Game Development — Star Assault

Top-down mobile portrait shooter (1080x1920). Phaser 3, ES modules, Vite.

---

## STOP: Before Loading Any Spritesheet

**Measure the asset before writing loader code — never guess frame dimensions.**

1. Check actual pixel dimensions of the image file
2. Character sprites often use SQUARE frames — if frameWidth=56, try height=56
3. Different animations have different frame sizes — measure EACH independently
4. Check for spacing between frames: `spacing: N` in loader config
5. Verify: `imageWidth = (frameWidth × cols) + (spacing × (cols - 1))`

---

## STOP: Before Checking Your Work

**Use claude-in-chrome to visually verify every feature you build.**

1. Take a screenshot of the game/sandbox after implementing
2. Confirm the visual result matches intent before moving on
3. Check for obvious visual bugs: wrong colors, missing sprites, z-order issues
4. Don't just read code — look at the actual running game

---

## Scene Structure

```
PreloadScene → MenuScene → GameScene → ResultsScene
                    ↓
               SandboxScene  (dev, press S on menu)
```

- `SandboxScene` — test weapons in isolation. Press S from menu.
- Parallel UI via DOM overlay (`#hud-top`, `#hud-bottom` in index.html)
- Canvas size: 1080×1920 (scaled to fit viewport)

---

## Dev Mode Keys (GameScene)

| Key | Action |
|-----|--------|
| I | God mode (invincible) |
| B | Spawn boss |
| N | Next wave |
| K | Kill all enemies |
| U | Force level-up |
| X | +50 XP |
| S | Open sandbox (from menu) |

---

## Weapon System (Phase 13)

```
WeaponManager
├── weaponSlots: Map<id, level>    — active weapons (max 5)
├── passiveSlots: Map<id, level>   — passive upgrades
└── weaponBullets: Group           — shared physics bullet pool (80 cap)

WeaponSubsystem (base class)
├── fire()                         — called on interval
├── getBaseInterval()              — ms between fires
├── getEnemiesInRadius(x, y, r)    — helper
└── onDestroy()                    — cleanup
```

All 40 weapons are W01–W40 in `src/weapons/`. Add new weapons by:
1. Creating `src/weapons/WXX_Name.js` extending `WeaponSubsystem`
2. Registering in `src/systems/WeaponManager.js` registry

---

## Object Pooling Pattern

```js
// Get from pool
const bullet = this.playerBullets.get(x, y, 'bulletKey');
if (!bullet) return;
bullet.setActive(true).setVisible(true);
bullet.setData('damage', dmg);

// Return to pool (on hit or out-of-bounds)
bullet.setActive(false).setVisible(false);
```

Pools: `playerBullets=100`, `enemyBullets=80`, `weaponBullets=80`

---

## Core Patterns

### Frame-Rate Independent Movement

```js
// CORRECT
this.player.x += speed * (delta / 1000);

// WRONG — varies with framerate
this.player.x += speed;
```

### Seeded RNG (arena determinism)

```js
this.random = mulberry32(seed);
const val = this.random(); // 0–1
```

### Tween cleanup

```js
this.tweens.add({
  targets: obj,
  alpha: 0,
  duration: 200,
  onComplete: () => { if (obj?.scene) obj.destroy(); }
});
```

### Timer cleanup

```js
const timer = this.time.addEvent({ ... });
// Later:
timer.remove();
```

---

## Anti-Patterns

| Anti-Pattern | Problem | Solution |
|--------------|---------|----------|
| Global state on `window` | Scene breaks | Use scene data |
| Loading in `create()` | Assets not ready | Load in `preload()` |
| Frame counting | Speed varies | Use `delta / 1000` |
| No object pooling | GC stutters | Groups with `setActive(false)` |
| Magic numbers | Hard to balance | Config constants |
| Skipping visual verification | Silent bugs shipped | Use claude-in-chrome |

---

## Assets

- Weapon sprites: `assets/weapons/WXX_Name.png` (128×128, transparent bg)
- CraftPix sprites: `assets/craftpix-*/`
- Audio: `assets/audio/`
- Preloaded in `src/scenes/PreloadScene.js`
