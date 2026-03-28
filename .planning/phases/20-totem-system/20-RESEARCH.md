# Phase 20: Totem System - Research

**Researched:** 2026-03-28
**Domain:** Phaser 3.90 game mechanic — world-space interactive objects with proximity activation, timed challenges, and reward distribution
**Confidence:** HIGH

## Summary

The Totem System introduces 8-12 world-space interactive objects (totems) scattered across the 19200x10800 open world. Each totem has three lifecycle states: **ready** (glowing, activatable), **activating** (player within 200px, progress timer counting, enemy spawn surge), and **dormant** (greyed out, used). The system creates a risk/reward mechanic — players must survive increased enemy pressure for 8-10 seconds to earn one of six powerful upgrade types.

The implementation leverages existing codebase patterns: procedural Graphics API for totem visuals (matching ParallaxBackground's approach of no external assets), the WaveManager's spawn infrastructure for the enemy surge, PlayerStats' flat/percent modifier system for temporary buffs, and the UpgradeManager/WeaponManager for permanent weapon rewards. The DebugLogger (Phase 19) should capture all totem events for diagnostics.

The core architectural decision is creating a `TotemManager` system class (matching the project's Manager pattern — WaveManager, PowerUpManager, GroundDropManager) that owns all totem instances, runs proximity checks each frame, manages activation timers, coordinates with WaveManager for spawn surges, and distributes rewards. Totems should be procedurally generated using Phaser's Graphics API — no external art assets are required since VFX polish is deferred to v2.1.

**Primary recommendation:** Create a `TotemManager` class in `src/systems/` following the established Manager pattern, with procedural Graphics-based totem visuals, SeededRandom placement, and direct integration with WaveManager for spawn pressure and PlayerStats/WeaponManager for rewards.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| TOTEM-01 | 8-12 totems/stations scattered across world map | SeededRandom placement algorithm distributes totems across WORLD bounds (19200x10800) with minimum spacing to avoid clustering; totem count configurable via constant |
| TOTEM-02 | Proximity activation (200px range starts progress timer) | Per-frame distance check (Math.hypot) between player and each ready totem; progress timer uses delta accumulation matching WaveManager's pattern |
| TOTEM-03 | Enemy spawn rate increases dramatically during activation (risk) | WaveManager receives a spawn rate multiplier during totem activation; spawns use existing spawnEnemy() and getEdgeSpawnPosition() infrastructure |
| TOTEM-04 | Full activation after 8-10 seconds grants random powerful upgrade (reward) | Timer threshold configurable (8000-10000ms); reward selection uses SeededRandom from 6 reward types |
| TOTEM-05 | 6 reward types: weapon upgrade, temp shield, XP multiplier, speed boost, screen-clear bomb, new weapon unlock | Each reward type maps to existing systems: PlayerStats.addFlat() for temp buffs, WeaponManager.addWeapon() for weapon unlock, UpgradeManager for weapon upgrade, damageEnemiesInRadius() for bomb |
| TOTEM-06 | Visual pulse/glow effect visible from distance | Procedural Graphics API renders glowing concentric circles with alpha oscillation via sine wave; visible at camera zoom distances |
| TOTEM-07 | Dormant state after activation (greyed out, no glow) | State machine transitions ready->activating->dormant; dormant state renders grey graphics with no pulse animation |
</phase_requirements>

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Phaser | 3.90.0 | Game framework — Graphics API, tweens, time events, physics | Pinned project dependency; all game systems built on it |
| phaser3-rex-plugins | 1.80.19 | VirtualJoystick (already in use) | Already integrated; no new plugins needed for totems |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| SeededRandom | (internal) | Deterministic totem placement | All randomization uses the scene's `this.random` seeded function for reproducible runs |
| DebugLogger | (internal) | Diagnostic capture of totem events | Log totem activations, rewards granted, spawn surges for post-session analysis |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Procedural Graphics | Sprite-based totems from asset pack | No totem assets exist; procedural matches ParallaxBackground pattern; VFX polish deferred to v2.1 |
| Manager class | Entity-per-totem with individual update() | Manager pattern is consistent with every other system (WaveManager, GroundDropManager, etc.) |
| Physics overlap for proximity | Manual distance checks | Physics overlap adds physics bodies to static objects; manual distance is simpler and matches GroundDropManager pattern |

**Installation:**
No new dependencies needed. All functionality uses existing Phaser 3.90.0 APIs and project systems.

## Architecture Patterns

### Recommended Project Structure
```
src/
├── systems/
│   └── TotemManager.js      # New — manages all totems, proximity, activation, rewards
├── config/
│   └── constants.js         # Add TOTEM config constants
└── scenes/
    └── GameScene.js          # Wire TotemManager into create() and update()
```

### Pattern 1: Manager Pattern (Established Project Convention)
**What:** A singleton manager class owns all instances of a game entity type, runs updates, and coordinates with other managers.
**When to use:** Any new game system with multiple world-space instances.
**Example:**
```javascript
// Source: Established pattern from GroundDropManager, WaveManager, PowerUpManager
export class TotemManager {
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;
    this.totems = [];           // Array of totem objects
    this.activeTotemIndex = -1; // Index of totem currently being activated (-1 = none)
    this.activationTimer = 0;   // ms accumulated while in proximity
    this.spawnSurgeActive = false;
  }

  init() {
    this._placeTotems();
    this._createVisuals();
  }

  update(time, delta) {
    this._checkProximity(delta);
    this._updateVisuals(time);
    this._updateSpawnSurge(time, delta);
  }
}
```

### Pattern 2: State Machine per Totem
**What:** Each totem has a state enum: READY, ACTIVATING, GRANTING, DORMANT.
**When to use:** Managing lifecycle of interactive world objects.
**Example:**
```javascript
const TotemState = {
  READY: 'READY',
  ACTIVATING: 'ACTIVATING',
  GRANTING: 'GRANTING',   // brief reward animation state
  DORMANT: 'DORMANT',
};

// Each totem object:
const totem = {
  x, y,                      // world-space position
  state: TotemState.READY,
  activationProgress: 0,     // 0 to ACTIVATION_TIME_MS
  rewardType: null,          // set on activation complete
  graphics: null,            // Phaser Graphics object for procedural rendering
  progressBar: null,         // Graphics for activation progress indicator
  pulsePhase: random() * Math.PI * 2, // stagger pulse animations
};
```

### Pattern 3: Spawn Surge Coordination
**What:** TotemManager temporarily modifies WaveManager's spawn behavior during activation.
**When to use:** Any mechanic that needs to increase/decrease enemy spawn pressure.
**Example:**
```javascript
// TotemManager sets a multiplier on WaveManager
startSpawnSurge() {
  this.scene.waveManager._totemSpawnMultiplier = 3.0; // 3x spawn rate
  this.spawnSurgeActive = true;
}

stopSpawnSurge() {
  this.scene.waveManager._totemSpawnMultiplier = 1.0;
  this.spawnSurgeActive = false;
}

// WaveManager reads it in _updateSpawning():
// const totemMult = this._totemSpawnMultiplier || 1.0;
// Effective interval = currentInterval / totemMult;
```

### Pattern 4: Procedural Totem Visuals (Graphics API)
**What:** Draw totems using Phaser's Graphics API — no external art assets needed.
**When to use:** When no sprites exist and VFX polish is deferred (v2.1).
**Example:**
```javascript
_drawTotem(gfx, totem, time) {
  const { x, y, state, pulsePhase } = totem;

  if (state === TotemState.DORMANT) {
    // Grey, no animation
    gfx.fillStyle(0x444444, 0.4);
    gfx.fillCircle(x, y, 20);
    gfx.fillStyle(0x666666, 0.3);
    gfx.fillCircle(x, y, 12);
    return;
  }

  // Pulsing glow for READY/ACTIVATING
  const pulse = 0.5 + 0.5 * Math.sin(time * 0.003 + pulsePhase);
  const color = state === TotemState.ACTIVATING ? 0xffaa00 : 0x00ffcc;

  // Outer glow ring (visible from distance)
  gfx.fillStyle(color, 0.08 * pulse);
  gfx.fillCircle(x, y, 60);
  // Mid glow
  gfx.fillStyle(color, 0.15 * pulse);
  gfx.fillCircle(x, y, 35);
  // Core
  gfx.fillStyle(color, 0.6 + 0.3 * pulse);
  gfx.fillCircle(x, y, 16);
  // Center bright dot
  gfx.fillStyle(0xffffff, 0.7);
  gfx.fillCircle(x, y, 6);
}
```

### Pattern 5: Reward Distribution
**What:** Map 6 reward types to existing game systems.
**When to use:** When granting totem completion rewards.
**Example:**
```javascript
const TOTEM_REWARDS = [
  {
    type: 'weapon_upgrade',
    label: 'WEAPON UPGRADE',
    color: '#ff8800',
    apply: (scene) => {
      // Trigger a weapon card selection (reuses UpgradeManager infrastructure)
      scene.upgradeManager.triggerWeaponOnlySelection();
    },
  },
  {
    type: 'temp_shield',
    label: 'SHIELD BARRIER',
    color: '#44ffff',
    apply: (scene) => {
      // Grant temporary shield (full refill + bonus)
      scene.playerShieldCurrent = scene.playerShield + 100;
      scene.time.delayedCall(15000, () => {
        // Shield bonus expires
        scene.playerShieldCurrent = Math.min(scene.playerShieldCurrent, scene.playerShield);
      });
    },
  },
  {
    type: 'xp_multiplier',
    label: 'XP SURGE',
    color: '#66ff88',
    apply: (scene) => {
      // 2x XP for 30 seconds
      scene._totemXPMultiplier = 2.0;
      scene.time.delayedCall(30000, () => { scene._totemXPMultiplier = 1.0; });
    },
  },
  {
    type: 'speed_boost',
    label: 'HYPERDRIVE',
    color: '#ffff00',
    apply: (scene) => {
      // +50% speed for 20 seconds
      const boost = scene.playerSpeed * 0.5;
      scene.playerStats.addFlat('playerSpeed', boost);
      scene.time.delayedCall(20000, () => scene.playerStats.removeFlat('playerSpeed', boost));
    },
  },
  {
    type: 'screen_clear',
    label: 'SUPERNOVA BOMB',
    color: '#ff4444',
    apply: (scene) => {
      // Kill all on-screen enemies
      scene.enemies.getChildren().forEach(e => {
        if (!e.active) return;
        const exh = e.getData('exhaustSprite');
        if (exh) exh.destroy();
        scene.explosions.play(e.x, e.y, 'cp_ufo_expl', 8, 0.12);
        e.destroy();
        scene.totalKills++;
      });
      scene.cameras.main.flash(300, 255, 255, 255);
      scene.cameras.main.shake(500, 0.015);
    },
  },
  {
    type: 'new_weapon',
    label: 'NEW WEAPON',
    color: '#cc66ff',
    apply: (scene) => {
      // Grant a new weapon the player doesn't own yet
      scene.upgradeManager.triggerWeaponOnlySelection();
    },
  },
];
```

### Anti-Patterns to Avoid
- **Physics bodies on totems:** Totems are static, non-collidable decorations with proximity checks. Adding physics bodies wastes physics budget and creates unnecessary collision pairs.
- **Totem visuals as individual GameObjects:** Don't create separate Phaser Image/Sprite objects per totem. Use a single Graphics object to batch-draw all totems (matches XPManager's orb rendering pattern).
- **Hardcoded totem positions:** Use SeededRandom placement with minimum spacing enforcement, not hardcoded coordinates. This ensures variety across runs.
- **Modifying WaveManager's core spawn logic directly:** Use a multiplier flag that WaveManager reads, not direct code injection into its spawn loop.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Totem placement distribution | Custom spatial hashing | Seeded random with rejection sampling (min distance 1500px) | Simple, deterministic, sufficient for 8-12 points in a 19200x10800 space |
| Temporary stat buffs | Custom timer tracking | `PlayerStats.addFlat()` + `scene.time.delayedCall()` for cleanup | PlayerStats already handles stat composition with flat/percent modifiers and caps |
| Spawn rate surge | Custom enemy spawner | `WaveManager._totemSpawnMultiplier` read in `_updateSpawning()` | WaveManager already has all spawn infrastructure; a multiplier is a 3-line change |
| Progress bar UI | Custom canvas rendering | Phaser `Graphics.fillRoundedRect()` with progress ratio | Already used for enemy HP bars in GameScene.drawEnemyHealthBars() |
| Screen-clear bomb | Custom explosion loop | Iterate `scene.enemies.getChildren()`, destroy all active | Pattern already exists in ground drop bomb logic in GroundDropManager |
| Reward floating text | Custom text animation | `scene.showFloatingText(x, y, text, color)` | Already a utility method on GameScene |

**Key insight:** Every totem reward type maps directly to an existing game system API. The totem system is a coordinator/orchestrator, not a new subsystem — it glues together existing capabilities (spawning, stats, weapons, explosions) behind a proximity-activated timer.

## Common Pitfalls

### Pitfall 1: Totems Invisible Due to Missing setScrollFactor
**What goes wrong:** Totem graphics objects use default scrollFactor(1) which is correct for world-space objects, but UI elements like progress bars must use setScrollFactor(0) or they drift off-screen.
**Why it happens:** The codebase has extensive setScrollFactor(0) requirements documented in STATE.md decisions.
**How to avoid:** Totem body graphics: scrollFactor(1) (world-space). Activation progress bar overlay: either render in world-space near the totem (simpler, follows camera naturally) OR use setScrollFactor(0) for HUD-pinned progress bar.
**Warning signs:** Progress bar not visible, or totem glow not moving with camera pan.

### Pitfall 2: Totem Placement Outside Playable Area
**What goes wrong:** Totems placed too close to world boundary (0-100px) are unreachable because player has collision bounds at world edges.
**Why it happens:** Random placement without boundary margin.
**How to avoid:** Clamp totem positions to [500, WORLD.WIDTH-500] in X and [500, WORLD.HEIGHT-500] in Y, providing comfortable margin from world edges.
**Warning signs:** Players can see totem glow at world edge but cannot reach activation range.

### Pitfall 3: Spawn Surge During Boss or Wave Clear
**What goes wrong:** Totem spawn surge fires during boss entry, wave clear, or IDLE state, creating enemies that conflict with wave state machine.
**Why it happens:** TotemManager doesn't check WaveManager.state before surging.
**How to avoid:** Only allow totem activation when `waveManager.state === WaveState.ACTIVE || waveManager.state === WaveState.ESCALATE`. Disable activation during BOSS_ENTRY, BOSS_ACTIVE, CLEAR, IDLE states.
**Warning signs:** Enemies spawning during boss fight intro or wave clear pause.

### Pitfall 4: Multiple Simultaneous Totem Activations
**What goes wrong:** Player stands between two close totems and activates both, creating double spawn surge.
**Why it happens:** No exclusivity check on activation.
**How to avoid:** Only one totem can be ACTIVATING at a time. If player enters range of a second totem while one is activating, ignore the second.
**Warning signs:** Spawn rate doubles unexpectedly; two progress bars visible.

### Pitfall 5: Spawn Surge Stacks With Crescendo/Swarm
**What goes wrong:** If player activates a totem during wave crescendo (50s+) or swarm burst (30s), the combined spawn rate overwhelms performance.
**Why it happens:** Totem multiplier compounds with crescendo's halved interval.
**How to avoid:** Cap combined effective spawn interval at a minimum (e.g., 200ms). OR cap total alive enemies during surge (existing MAX_ENEMIES_ALIVE = 250 already helps).
**Warning signs:** FPS drops during totem activation in late-wave scenarios.

### Pitfall 6: Totem Reward Applied During Upgrade Pause
**What goes wrong:** If totem completion triggers a weapon card selection while another card selection is already showing, the UI breaks.
**Why it happens:** UpgradeManager.triggerCardSelection() doesn't guard against double invocation.
**How to avoid:** Check `scene.upgradePaused` before granting weapon-type rewards. If paused, queue the reward.
**Warning signs:** Overlapping upgrade card UI panels.

### Pitfall 7: Camera Cleanup Destroys Totem Graphics
**What goes wrong:** Totem graphics positioned far from camera are cleaned up by out-of-bounds cleanup logic.
**Why it happens:** Some systems clean up objects far from camera.worldView.
**How to avoid:** Totems are permanent world objects — they should not be subject to cleanup. Use a dedicated Graphics object managed by TotemManager, not individual sprites in a physics group.
**Warning signs:** Totems disappear when player moves away and don't reappear on return.

## Code Examples

Verified patterns from the existing codebase:

### Seeded Random Totem Placement
```javascript
// Source: Pattern from WaveManager.getEdgeSpawnPosition() + GroundDropManager
_placeTotems() {
  const count = 8 + Math.floor(this.random() * 5); // 8-12 totems
  const MIN_SPACING = 1500; // minimum distance between totems
  const MARGIN = 500;       // distance from world edges

  for (let i = 0; i < count; i++) {
    let attempts = 0;
    let x, y;
    do {
      x = MARGIN + this.random() * (WORLD.WIDTH - 2 * MARGIN);
      y = MARGIN + this.random() * (WORLD.HEIGHT - 2 * MARGIN);
      attempts++;
    } while (attempts < 50 && this._tooCloseToExisting(x, y, MIN_SPACING));

    this.totems.push({
      x, y,
      state: TotemState.READY,
      activationProgress: 0,
      pulsePhase: this.random() * Math.PI * 2,
    });
  }
}

_tooCloseToExisting(x, y, minDist) {
  return this.totems.some(t => Math.hypot(t.x - x, t.y - y) < minDist);
}
```

### Proximity Check Per Frame
```javascript
// Source: Pattern from GroundDropManager.update() distance checking
_checkProximity(delta) {
  const player = this.scene.player;
  if (!player?.active || this.scene.isGameOver) return;

  // Only allow activation during active wave states
  const ws = this.scene.waveManager?.state;
  if (ws !== WaveState.ACTIVE && ws !== WaveState.ESCALATE) {
    // Cancel any in-progress activation
    if (this.activeTotemIndex >= 0) this._cancelActivation();
    return;
  }

  for (let i = 0; i < this.totems.length; i++) {
    const totem = this.totems[i];
    if (totem.state !== TotemState.READY && totem.state !== TotemState.ACTIVATING) continue;

    const dist = Math.hypot(player.x - totem.x, player.y - totem.y);

    if (dist <= ACTIVATION_RANGE) {
      if (totem.state === TotemState.READY && this.activeTotemIndex < 0) {
        // Start activation
        totem.state = TotemState.ACTIVATING;
        this.activeTotemIndex = i;
        this._startSpawnSurge();
      }
      if (totem.state === TotemState.ACTIVATING && this.activeTotemIndex === i) {
        // Continue activation
        totem.activationProgress += delta;
        if (totem.activationProgress >= ACTIVATION_TIME_MS) {
          this._completeActivation(i);
        }
      }
    } else if (totem.state === TotemState.ACTIVATING && this.activeTotemIndex === i) {
      // Player left range — cancel
      this._cancelActivation();
    }
  }
}
```

### WaveManager Integration (Spawn Multiplier)
```javascript
// Source: WaveManager._updateSpawning() — add 3 lines for totem spawn surge
_updateSpawning(time) {
  if (this._clearingScreen) return;
  this.spawnElapsed += this._lastDelta;

  const config = WAVE_CONFIGS[this.currentWave - 1];
  if (!config) return;

  const aliveCount = this.getAliveCount();
  const MAX_ENEMIES_ALIVE = 250;
  if (aliveCount >= MAX_ENEMIES_ALIVE) return;

  // Totem spawn surge multiplier (1.0 normally, 3.0 during activation)
  const totemMult = this._totemSpawnMultiplier || 1.0;

  // ... existing ramp logic ...

  // Apply totem multiplier to effective interval
  const effectiveInterval = currentInterval / totemMult;

  if (this.spawnElapsed >= effectiveInterval) {
    this.spawnElapsed = 0;
    this.spawnEnemy(config, time);
  }
}
```

### GameScene Wiring
```javascript
// Source: Pattern from how all managers are wired in GameScene.create() and update()

// In create():
import { TotemManager } from '../systems/TotemManager.js';
// ... after waveManager creation:
this.totemManager = new TotemManager(this, this.random);
this.totemManager.init();

// In update():
this.totemManager.update(time, delta);
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Sprite-based world objects | Procedural Graphics API | Phase 17 (ParallaxBackground) | No external assets needed; GPU-efficient batch drawing |
| Fixed screen-space entities | World-space with camera.worldView awareness | Phase 18 | All entities use world coordinates, camera adapts |
| Manual timer management | scene.time.delayedCall() + delta accumulation | Phase 14 (Phaser 3 migration) | Proper scene lifecycle integration |

**Deprecated/outdated:**
- Phaser 4 setTimeout workarounds: Reverted in Phase 14. Use `scene.time.delayedCall()` exclusively.
- Fixed GAME-relative positions: All world-space objects use WORLD constants (19200x10800), not GAME (1920x1080).

## Open Questions

1. **Totem reward balance: weapon_upgrade vs new_weapon distinction**
   - What we know: Requirements list both "weapon upgrade" and "new weapon unlock" as separate reward types. UpgradeManager has `triggerWeaponOnlySelection()` for weapon card draw.
   - What's unclear: Whether "weapon upgrade" means level-up an existing weapon vs "new weapon unlock" means add an unowned weapon. Both could use `triggerWeaponOnlySelection()` but the distinction matters for card pool filtering.
   - Recommendation: "weapon upgrade" = level up one of the player's existing weapons (filter pool to owned weapons only). "new weapon unlock" = draw from weapons the player does NOT own yet. If all weapons owned, fall back to weapon upgrade.

2. **XP multiplier implementation path**
   - What we know: XPManager.spawnOrb() creates orbs with fixed XP values. No existing multiplier mechanism in XPManager.
   - What's unclear: Should the multiplier apply at orb spawn (double XP value per orb) or at collection (multiply XP gained)?
   - Recommendation: Apply at collection — add a `_totemXPMultiplier` field on the scene that XPManager reads when adding XP. Simpler, no orb data modification needed.

3. **Spawn surge intensity tuning**
   - What we know: Normal spawn interval ranges 400-4000ms depending on wave. 3x multiplier would push minimum to ~133ms.
   - What's unclear: Exact multiplier for "dramatically increases" — 2x? 3x? 5x?
   - Recommendation: Start with 3x multiplier. This creates noticeable pressure without overwhelming the 250-enemy cap. Can be tuned via a constant.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Puppeteer 24.37.5 (browser automation) + Playwright 1.58.2 (devDependency) |
| Config file | none — no test runner configured; previous phase used ad-hoc Puppeteer scripts |
| Quick run command | `node tests/totem-smoke.mjs` (to be created) |
| Full suite command | `node tests/totem-smoke.mjs` |
| Estimated runtime | ~15 seconds (game launch + wait for totem interaction) |

### Phase Requirements Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| TOTEM-01 | 8-12 totems visible at world positions | smoke/e2e | Puppeteer: launch game, eval `scene.totemManager.totems.length` and verify 8-12 | No — Wave 0 gap |
| TOTEM-02 | Proximity activation starts timer | smoke/e2e | Puppeteer: teleport player near totem, verify totem state changes to ACTIVATING | No — Wave 0 gap |
| TOTEM-03 | Enemy spawn rate increases during activation | smoke/e2e | Puppeteer: compare enemy count growth rate during vs outside activation | No — Wave 0 gap |
| TOTEM-04 | Full activation grants upgrade after 8-10s | smoke/e2e | Puppeteer: hold player at totem for activation duration, verify reward granted | No — Wave 0 gap |
| TOTEM-05 | 6 reward types available | unit-like | Puppeteer: eval `TotemManager.REWARDS.length === 6` | No — Wave 0 gap |
| TOTEM-06 | Visual pulse/glow effect | manual-only | Requires visual verification — screenshot comparison | N/A |
| TOTEM-07 | Dormant state after activation | smoke/e2e | Puppeteer: after activation, verify totem.state === 'DORMANT' and no re-activation | No — Wave 0 gap |

### Nyquist Sampling Rate
- **Minimum sample interval:** After every committed task, run: `node tests/totem-smoke.mjs`
- **Full suite trigger:** Before merging final task of any plan wave
- **Phase-complete gate:** Full suite green before `/gsd:verify-work` runs
- **Estimated feedback latency per task:** ~15 seconds

### Wave 0 Gaps (must be created before implementation)
- [ ] `tests/totem-smoke.mjs` — Puppeteer smoke test covering TOTEM-01 through TOTEM-05, TOTEM-07
- [ ] TOTEM-06 visual verification requires manual screenshot review (not automatable without pixel comparison)

## Sources

### Primary (HIGH confidence)
- Phaser 3.90.0 installed locally — Graphics API, tweens, time.delayedCall() verified via codebase usage
- Existing codebase patterns — WaveManager, GroundDropManager, PlayerStats, UpgradeManager directly inspected

### Secondary (MEDIUM confidence)
- Project STATE.md decisions — totem system described as "Megabonk-style totems: risk/reward power-up system scattered across world map"
- REQUIREMENTS.md TOTEM-01 through TOTEM-07 — exact specifications verified

### Tertiary (LOW confidence)
- None — all findings based on direct codebase analysis

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - using only existing Phaser 3.90.0 APIs and project systems, no new dependencies
- Architecture: HIGH - following established Manager pattern used by every other game system in the codebase
- Pitfalls: HIGH - derived from direct analysis of codebase patterns (scrollFactor, world-space, camera cleanup)

**Research date:** 2026-03-28
**Valid until:** 2026-04-28 (stable — no external dependency changes expected)
