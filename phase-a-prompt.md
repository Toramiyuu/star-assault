# STAR ASSAULT: Phase A - Migration, Architecture & Foundation

## Context
Star Assault is a Vampire Survivors-style space shooter with auto-firing weapons. It's currently built in Phaser 4 (beta) in portrait mode. We are doing a major architectural overhaul. The game has 9 auto-fire weapons in a pool (VS-style), partial boss encounters, and tap/drag-to-move with auto-aim input. Read the full codebase first before making any changes. Understand what exists, what works, and what needs adapting.

---

## STEP 1: Migrate from Phaser 4 to Phaser 3

Downgrade from Phaser 4 (beta/RC) to the latest stable Phaser 3 release (3.86+). We need Phaser 3 because:
- The v4 Filter system is immature and breaks compatibility with all third-party plugins
- The entire rexrainbow plugin ecosystem (which we need) only works with Phaser 3
- The built-in FX system (preFX/postFX with addGlow, addBloom, addBlur, etc.) is stable and well-documented in v3.60+
- Claude has vastly more training data for Phaser 3 APIs

Steps:
1. Update package.json: `npm install phaser@3.86.0` (or latest 3.x stable), remove any Phaser 4/beta dependency
2. Install rexrainbow plugins: `npm install phaser3-rex-plugins`
3. Audit every source file for Phaser 4-specific API calls. The main breaking changes going backwards:
   - Phaser 4's `RenderFilters` / `FilterList` system does not exist in Phaser 3. Replace with Phaser 3's `preFX` / `postFX` system
   - Phaser 4's `Stamp` rendering does not exist in Phaser 3
   - If any `Phaser.Filters` references exist, replace with `Phaser.FX` equivalents
   - Most game logic (scenes, physics, sprites, groups, input, particles, tweens) should be API-compatible or very close
4. Fix all import paths and ensure the game compiles and runs
5. Verify: the game loads, player moves, enemies spawn, weapons fire, basic gameplay loop works. It does not need to look good yet, it just needs to function.

Do NOT proceed to Step 2 until the game runs on Phaser 3 without errors.

---

## STEP 2: Switch to 16:9 Landscape

The game is currently portrait. Convert everything to 16:9 landscape (1280x720 base resolution).

1. Update game config:
```js
const config = {
  type: Phaser.AUTO,
  width: 1280,
  height: 720,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    orientation: {
      forceOrientation: true,
      orientation: 'landscape'
    }
  },
  // ... rest of config
};
```

2. Add orientation lock for mobile. If the device is in portrait, show a "rotate your device" message overlay. Use the Scale Manager's `orientationchange` event.

3. Redesign all UI elements for landscape layout:
   - Health bar: top-left corner, horizontal
   - XP bar: bottom of screen, full width, thin
   - Weapon icons: left side, vertical stack
   - Score/kill counter: top-right corner
   - Wave/timer: top-center
   - Mini-map (if exists): bottom-right corner
   - All UI should use percentage-based positioning relative to camera viewport, not absolute pixel values, so it scales correctly

4. Re-evaluate all spawn logic. Anything that spawns at fixed portrait-mode coordinates needs updating. Enemies should spawn outside the 16:9 viewport bounds in world space (more on this in Step 3).

5. Touch input zones for mobile: the left third of the screen is the movement area (tap/drag to set movement direction), the right side is just display. Auto-aim handles targeting. Consider adding a virtual joystick on the left side using rexrainbow's VirtualJoystick plugin for smoother mobile feel.

Test: game runs in landscape, all UI is positioned correctly, enemies spawn and gameplay works in the wider viewport.

---

## STEP 3: Open World Map & Center-Lock Camera

This is the biggest architectural change. The game currently has a fixed screen where the player moves within screen bounds. We're converting to an open world where the player is always at the center and the world scrolls around them.

### 3a. World Bounds
- Set world bounds to be large: at minimum 12800x7200 (10x the screen in each direction). This can be expanded later.
- `this.physics.world.setBounds(0, 0, 12800, 7200)`
- Player starts at center of world: position (6400, 3600)

### 3b. Center-Lock Camera
- `this.cameras.main.startFollow(this.player, true, 0.08, 0.08)` with slight lerp for smooth following
- `this.cameras.main.setFollowOffset(0, 0)` to keep player dead center
- Camera bounds should match world bounds: `this.cameras.main.setBounds(0, 0, 12800, 7200)`
- The player is ALWAYS at the exact center of the screen. The world moves, not the player's screen position.

### 3c. Enemy Spawning (Critical Change)
Enemies must now spawn in WORLD SPACE, outside the camera viewport:
- Calculate the camera's current visible rectangle
- Spawn enemies in a ring just outside this rectangle (e.g., 100-200px beyond each edge)
- Use the player's world position as the center reference, not screen coordinates
- Enemies should approach from all directions: use `Phaser.Math.RND.between(0, 360)` for spawn angle, then calculate world position at that angle just outside camera view
- Increase spawn density and variety as the player survives longer (wave system)

### 3d. Parallax Star Background
Create a multi-layer scrolling starfield that gives depth to the space environment:
- Layer 1 (far): TileSprite with tiny dim stars, `setScrollFactor(0.05)`. Generate the texture programmatically using a canvas with random small white dots at low alpha.
- Layer 2 (mid): TileSprite with medium stars, `setScrollFactor(0.2)`. Slightly brighter dots, some with a slight colour tint (pale blue, pale yellow).
- Layer 3 (near): TileSprite with occasional bright stars and faint nebula-like colour patches, `setScrollFactor(0.5)`.
- All layers should tile seamlessly. Generate textures with `this.textures.createCanvas()` and draw random dots.
- Layers must be added BEFORE game objects in the display list so they render behind everything.

### 3e. Points of Interest (Megabonk-style Totems)
Scatter interactive objects across the world map. These are the risk/reward power-up system inspired by Megabonk's cursed totems:
- Create a `Totem` or `SpaceStation` class that extends Phaser.GameObjects.Sprite
- Place them at fixed or semi-random positions across the world (e.g., 8-12 per map)
- When the player gets within activation range (e.g., 200px), start a progress bar/timer
- While within range, enemy spawn rate and difficulty increases dramatically (the risk)
- If the player stays within range for the full duration (e.g., 8-10 seconds), the totem activates and grants a random powerful upgrade (the reward)
- Totem types: weapon upgrade, temporary shield, XP multiplier, speed boost, screen-clear bomb, new weapon unlock
- Totems should pulse/glow to be visible from a distance. Add a subtle particle effect around them.
- Show totem locations on the minimap (if implemented) or as distant glow spots the player can fly toward
- Once activated, a totem goes dormant (greyed out, no glow) and respawns after a cooldown or not at all

### 3f. Minimap
Add a small minimap in the bottom-right corner showing:
- Player position (always centered on minimap)
- Nearby totem/station locations as coloured dots
- Boss location when a boss is active
- Edge-of-map boundary indicators
- Keep it simple: a small rectangle with dots, semi-transparent background

Test thoroughly: fly in all directions, make sure enemies spawn correctly from all sides, camera follows smoothly, parallax background scrolls at different rates, world bounds work, totems are interactable.

---

## STEP 4: Diagnostic Logging System

Create a comprehensive logging system that writes to a `debug.log` file and a `game-metrics.json` file. The purpose is NOT for the player. It's for Claude Code to read back after a session to diagnose problems, performance issues, and gameplay bugs.

### 4a. Runtime Logger (debug.log)
Create a `DebugLogger` class (singleton) that:
- Writes timestamped entries to a log array in memory
- Categories: ERROR, WARN, PERF, GAME, SPAWN, PHYSICS, FX
- Captures: all console.error and console.warn output automatically
- Captures: unhandled exceptions with full stack traces
- Captures: game state snapshot at time of any error (player position, enemy count, active effects, current wave, FPS)
- Flushes to localStorage or downloadable file on game end, crash, or manual trigger
- Format each entry as: `[TIMESTAMP] [CATEGORY] message | {contextData}`
- Example: `[00:42.331] [SPAWN] Enemy wave 12 spawned | {"count": 45, "types": ["drone": 30, "heavy": 10, "bomber": 5], "playerPos": {"x": 5200, "y": 3100}}`
- Example: `[01:15.002] [PERF] FPS drop detected | {"fps": 28, "entityCount": 312, "particleCount": 1847, "activeEffects": ["bloom", "shockwave"]}`
- Example: `[01:15.050] [ERROR] Uncaught TypeError: Cannot read property 'x' of undefined | {"stack": "...", "scene": "GameScene", "gameState": {...}}`

### 4b. Game Metrics (game-metrics.json)
At the end of each game session (death, quit, or crash), write a structured JSON summary:
```json
{
  "sessionId": "uuid",
  "timestamp": "ISO date",
  "duration": "seconds",
  "outcome": "death|quit|crash",
  "performance": {
    "avgFps": 58.2,
    "minFps": 24,
    "fpsDropCount": 3,
    "peakEntityCount": 287,
    "peakParticleCount": 2100
  },
  "gameplay": {
    "killCount": 847,
    "damageDealt": 125000,
    "damageTaken": 340,
    "weaponsUsed": ["laser", "spread", "missile"],
    "weaponLevels": {"laser": 5, "spread": 3, "missile": 2},
    "totemsActivated": 2,
    "totemsAttempted": 4,
    "wavesReached": 15,
    "bossesDefeated": 1
  },
  "errors": [
    {"time": "01:15.002", "message": "...", "count": 1}
  ]
}
```

### 4c. Performance Monitor
Run a background check every 2 seconds that logs:
- Current FPS (flag if below 30)
- Total active game objects count
- Total active particle count
- Active shader effects count
- Memory usage estimate (count of textures, sprites, particles)

When FPS drops below 30, automatically log a PERF warning with full context so Claude Code can identify what caused the spike.

### 4d. Access Methods
- `window.debugLog` should be accessible from browser console for manual inspection
- Add a keyboard shortcut (F9 or backtick) to dump the current log to console
- On crash/error, auto-save the log to localStorage with key `star-assault-debug-{timestamp}`
- Add a method to export as downloadable .log and .json files

The critical thing: when I tell Claude Code "the particles are lagging" or "enemies aren't spawning on the right side", Claude Code should be able to read debug.log and game-metrics.json to find the exact problem without me having to describe it in detail. Structure the logs so they're machine-readable.

---

## STEP 5: Boss System Cleanup

The boss system partially exists. Make sure it works with the new architecture:
- Bosses spawn in world space, entering from a specific direction toward the player
- When a boss spawns: camera zoom out slightly `this.cameras.main.zoomTo(0.85, 1000)` to give the player more visibility
- When boss dies: camera zoom back `this.cameras.main.zoomTo(1, 500)`
- Boss health bar: large, prominent bar at the top of the screen (UI layer, not world space)
- Boss should have a warning indicator before spawning (screen edge arrow, warning text, audio cue)
- Log boss encounters in the debug system: spawn time, health, damage dealt/taken, time to kill, outcome

---

## STEP 6: Verify Everything

Before finishing Phase A, run through this checklist:
1. Game runs on Phaser 3 without errors
2. 16:9 landscape mode with orientation lock
3. Player is center-locked, world scrolls around them
4. Enemies spawn correctly from all directions in world space
5. All 9 weapons fire and work correctly in the new layout
6. Parallax starfield scrolls at 3 different depths
7. At least 2-3 totems/stations are placed and interactive
8. Boss encounters work with camera zoom
9. Debug logging is active and writing entries
10. Game metrics JSON generates on session end
11. UI is repositioned for landscape
12. Mobile tap/drag input works in landscape

Only after ALL of these pass should Phase A be considered complete. Log any issues found during verification to debug.log.
