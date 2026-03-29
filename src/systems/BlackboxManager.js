/**
 * BlackboxManager.js -- Blackbox Bounty System lifecycle manager.
 *
 * Implements System 9 (phase-c-prompt.md) Plan 01:
 *   1. Blackbox spawning: 100% from boss kills, 10% from elite kills
 *   2. Pickup: fly within 60px to collect, max 3 carried
 *   3. Carrying penalties: doubled aggro, +50% spawn/box, -10% speed/box
 *   4. Scan stations: 4 fixed positions (one per map quadrant)
 *   5. Decode: 3s timer at scan station, emits 'blackboxDecoded' event
 *   6. Death drop: carried boxes drop at death position, 30s recollect timer
 *   7. HUD: glowing cube icons showing carried count
 *
 * Phase 38 Plan 01 -- foundation for Plan 02's reward selection UI.
 */

import { BLACKBOX, WORLD, GAME } from '../config/constants.js';
import { DebugLogger } from './DebugLogger.js';

// ── Scan station quadrant positions ────────────────────────────────────────
// Distribute 4 stations evenly across map quadrants (25%/75% of WORLD dims).
// Avoids world center and edges for natural placement.
const STATION_POSITIONS = [
  { x: WORLD.WIDTH * 0.25, y: WORLD.HEIGHT * 0.25 },   // top-left quadrant
  { x: WORLD.WIDTH * 0.75, y: WORLD.HEIGHT * 0.25 },   // top-right quadrant
  { x: WORLD.WIDTH * 0.25, y: WORLD.HEIGHT * 0.75 },   // bottom-left quadrant
  { x: WORLD.WIDTH * 0.75, y: WORLD.HEIGHT * 0.75 },   // bottom-right quadrant
];

export class BlackboxManager {
  /**
   * @param {Phaser.Scene} scene -- the GameScene instance
   */
  constructor(scene) {
    this.scene = scene;

    /** @type {Array<Object>} Blackboxes sitting in the world (from boss/elite drops) */
    this._worldBlackboxes = [];

    /** @type {Array<Object>} Death-dropped blackboxes with recollect timers */
    this._deathDrops = [];

    /** @type {Array<Object>} Fixed scan station positions + graphics */
    this._scanStations = [];

    // Player carry state — stored on scene for cross-system access
    scene.blackboxesCarried = 0;
    scene.blackboxSpawnBonus = 0;
    scene.blackboxSpeedPenalty = 0;
    scene.blackboxAggroMult = 1.0;

    /** @type {number} Decode timer accumulator (ms) */
    this._decodeTimer = 0;

    /** @type {number|null} Index of station being decoded at */
    this._decodingStationIdx = null;

    /** @type {Phaser.GameObjects.Graphics|null} Decode progress bar graphics */
    this._decodeGfx = null;

    /** @type {Phaser.GameObjects.Graphics|null} HUD carried indicator graphics */
    this._hudGfx = scene.add.graphics()
      .setScrollFactor(0)
      .setDepth(BLACKBOX.UI_DEPTH);

    // Place scan stations at fixed quadrant positions
    this._createScanStations();

    // Cleanup on scene shutdown
    scene.events.on('shutdown', () => this.destroy());

    DebugLogger.instance?.log('BBOX', '[Blackbox] Manager initialized — 4 scan stations placed');
  }

  // ── Scan station creation ─────────────────────────────────────────────────

  /**
   * Place 4 scan stations at fixed map quadrant positions with procedural
   * satellite-dish visuals via Graphics API.
   */
  _createScanStations() {
    for (let i = 0; i < STATION_POSITIONS.length; i++) {
      const pos = STATION_POSITIONS[i];
      const gfx = this.scene.add.graphics();
      gfx.setDepth(BLACKBOX.STATION_DEPTH);

      // Draw satellite dish shape: base circle + antenna line + dish arc
      this._drawStationGraphic(gfx, pos.x, pos.y);

      this._scanStations.push({
        x: pos.x,
        y: pos.y,
        gfx,
        _pulsePhase: i * 1.5, // offset pulse phase per station for visual variety
      });
    }
  }

  /**
   * Draw a procedural satellite dish at a world position using Graphics API.
   * Pattern: outer glow ring + filled base + antenna + dish arc.
   *
   * @param {Phaser.GameObjects.Graphics} gfx
   * @param {number} x -- world x
   * @param {number} y -- world y
   */
  _drawStationGraphic(gfx, x, y) {
    const s = BLACKBOX.STATION_SIZE;
    const half = s / 2;

    // Outer glow ring
    gfx.lineStyle(2, BLACKBOX.STATION_COLOR, 0.4);
    gfx.strokeCircle(x, y, half + 6);

    // Base platform circle
    gfx.fillStyle(0x223344, 0.8);
    gfx.fillCircle(x, y, half);

    // Inner tech ring
    gfx.lineStyle(1.5, BLACKBOX.STATION_COLOR, 0.7);
    gfx.strokeCircle(x, y, half - 4);

    // Antenna line (vertical from center)
    gfx.lineStyle(2, 0xcccccc, 0.8);
    gfx.beginPath();
    gfx.moveTo(x, y - 2);
    gfx.lineTo(x, y - half - 4);
    gfx.strokePath();

    // Dish arc at antenna top
    gfx.lineStyle(2, BLACKBOX.STATION_COLOR, 0.9);
    gfx.beginPath();
    gfx.arc(x, y - half - 4, 6, -Math.PI * 0.8, -Math.PI * 0.2);
    gfx.strokePath();

    // Center beacon dot
    gfx.fillStyle(BLACKBOX.STATION_COLOR, 1.0);
    gfx.fillCircle(x, y, 3);
  }

  // ── Blackbox spawning ─────────────────────────────────────────────────────

  /**
   * Spawn a blackbox at a world position (guaranteed drop from boss kills).
   * Creates a procedural glowing cube graphic.
   *
   * @param {number} x -- world x position
   * @param {number} y -- world y position
   */
  spawnBlackbox(x, y) {
    const gfx = this.scene.add.graphics();
    gfx.setDepth(BLACKBOX.DEPTH);
    this._drawBlackboxGraphic(gfx, x, y);

    const bb = {
      x, y, gfx,
      _pulsePhase: Math.random() * Math.PI * 2,
      _rotAngle: 0,
    };

    this._worldBlackboxes.push(bb);

    DebugLogger.instance?.log('BBOX',
      `[Blackbox] Spawned at (${Math.round(x)}, ${Math.round(y)}) | world total: ${this._worldBlackboxes.length}`);
  }

  /**
   * Attempt to drop a blackbox from an elite kill (10% chance).
   * Called from killEnemy() in CombatUtils for elite enemies.
   *
   * @param {number} x -- enemy death x
   * @param {number} y -- enemy death y
   * @param {boolean} _isElite -- always true when called from killEnemy
   */
  tryDropBlackbox(x, y, _isElite) {
    if (Math.random() < BLACKBOX.DROP_CHANCE_ELITE) {
      this.spawnBlackbox(x, y);
      DebugLogger.instance?.log('BBOX',
        `[Blackbox] Elite drop triggered (10% chance) at (${Math.round(x)}, ${Math.round(y)})`);
    }
  }

  // ── Blackbox procedural graphic ───────────────────────────────────────────

  /**
   * Draw a procedural glowing data cube at a position.
   * Rotating square with additive glow, pulsing alpha — same Graphics API
   * pattern used by DistressManager and WarpRiftManager.
   *
   * @param {Phaser.GameObjects.Graphics} gfx
   * @param {number} x
   * @param {number} y
   */
  _drawBlackboxGraphic(gfx, x, y) {
    const half = BLACKBOX.SPRITE_SIZE / 2;

    gfx.clear();

    // Outer glow
    gfx.fillStyle(BLACKBOX.GLOW_COLOR, 0.15);
    gfx.fillCircle(x, y, half + 8);

    // Cube face (diamond orientation for "rotating" look)
    gfx.fillStyle(BLACKBOX.GLOW_COLOR, 0.6);
    gfx.fillRect(x - half, y - half, BLACKBOX.SPRITE_SIZE, BLACKBOX.SPRITE_SIZE);

    // Inner detail lines
    gfx.lineStyle(1, 0xffffff, 0.5);
    gfx.strokeRect(x - half + 3, y - half + 3, BLACKBOX.SPRITE_SIZE - 6, BLACKBOX.SPRITE_SIZE - 6);

    // Bright center dot
    gfx.fillStyle(0xffffff, 0.8);
    gfx.fillCircle(x, y, 3);
  }

  // ── Update loop ───────────────────────────────────────────────────────────

  /**
   * Main update — pickup checks, penalty application, decode timer, death drops.
   *
   * @param {number} time -- Phaser scene time (ms)
   * @param {number} delta -- ms since last frame
   */
  update(time, delta) {
    const player = this.scene.player;
    if (!player?.active) return;

    const px = player.x;
    const py = player.y;

    // a. Check pickup of world blackboxes
    this._checkPickup(px, py);

    // b. Apply carrying penalties to scene-level properties
    this._applyPenalties();

    // c. Check decode at scan stations
    this._checkDecode(px, py, delta);

    // d. Update death drops (recollect timers, blink effect, pickup)
    this._updateDeathDrops(px, py, time, delta);

    // e. Animate scan station pulse
    this._animateStations(time);

    // f. Update HUD carried indicator
    this._drawCarriedIndicator();
  }

  // ── Pickup check ──────────────────────────────────────────────────────────

  /**
   * Check if player is within pickup radius of any world blackbox.
   * On pickup: remove from world, increment carry count, update HUD, log.
   *
   * @param {number} px -- player x
   * @param {number} py -- player y
   */
  _checkPickup(px, py) {
    const r2 = BLACKBOX.PICKUP_RADIUS * BLACKBOX.PICKUP_RADIUS;
    const carried = this.scene.blackboxesCarried;

    for (let i = this._worldBlackboxes.length - 1; i >= 0; i--) {
      if (carried + (this.scene.blackboxesCarried - carried) >= BLACKBOX.MAX_CARRIED) break;
      if (this.scene.blackboxesCarried >= BLACKBOX.MAX_CARRIED) break;

      const bb = this._worldBlackboxes[i];
      const dx = px - bb.x;
      const dy = py - bb.y;

      if (dx * dx + dy * dy < r2) {
        // Pick up this blackbox
        bb.gfx?.destroy();
        this._worldBlackboxes.splice(i, 1);
        this.scene.blackboxesCarried++;

        DebugLogger.instance?.log('BBOX',
          `[Blackbox] Picked up at (${Math.round(bb.x)}, ${Math.round(bb.y)}) | carrying: ${this.scene.blackboxesCarried}`);

        // Floating text feedback
        this.scene.showFloatingText?.(px, py - 60,
          `BLACKBOX x${this.scene.blackboxesCarried}`, '#44ccff');
      }
    }
  }

  // ── Carrying penalties ────────────────────────────────────────────────────

  /**
   * Set scene-level penalty properties based on how many blackboxes are carried.
   * Read by WaveManager (spawn rate), player movement (speed), and enemy AI (aggro).
   */
  _applyPenalties() {
    const carried = this.scene.blackboxesCarried;
    this.scene.blackboxSpawnBonus = carried * BLACKBOX.SPAWN_RATE_BONUS;
    this.scene.blackboxSpeedPenalty = carried * BLACKBOX.SPEED_PENALTY;
    this.scene.blackboxAggroMult = carried > 0 ? BLACKBOX.AGGRO_MULTIPLIER : 1.0;
  }

  // ── Decode at scan station ────────────────────────────────────────────────

  /**
   * Check if player is within decode radius of any scan station while carrying
   * blackboxes. Accumulate decode timer; when full, emit 'blackboxDecoded' event.
   *
   * @param {number} px -- player x
   * @param {number} py -- player y
   * @param {number} delta -- ms since last frame
   */
  _checkDecode(px, py, delta) {
    if (this.scene.blackboxesCarried <= 0) {
      this._resetDecode();
      return;
    }

    const r2 = BLACKBOX.DECODE_RADIUS * BLACKBOX.DECODE_RADIUS;
    let nearStation = -1;

    for (let i = 0; i < this._scanStations.length; i++) {
      const st = this._scanStations[i];
      const dx = px - st.x;
      const dy = py - st.y;
      if (dx * dx + dy * dy < r2) {
        nearStation = i;
        break;
      }
    }

    if (nearStation < 0) {
      // Player left decode range — reset timer
      this._resetDecode();
      return;
    }

    // Accumulate decode timer
    if (this._decodingStationIdx !== nearStation) {
      // Switched to a different station — reset timer
      this._decodeTimer = 0;
      this._decodingStationIdx = nearStation;
    }

    this._decodeTimer += delta;

    // Draw decode progress bar above station
    const st = this._scanStations[nearStation];
    this._drawDecodeProgress(st, this._decodeTimer / BLACKBOX.DECODE_TIME);

    // Decode complete
    if (this._decodeTimer >= BLACKBOX.DECODE_TIME) {
      const count = this.scene.blackboxesCarried;
      const stationIdx = nearStation;

      DebugLogger.instance?.log('BBOX',
        `[Blackbox] Decoded ${count} blackbox(es) at station ${stationIdx} | pos: (${Math.round(st.x)}, ${Math.round(st.y)})`);

      // Emit event for Plan 02 reward UI
      this.scene.events.emit('blackboxDecoded', { count, stationIndex: stationIdx });

      // Floating text feedback
      this.scene.showFloatingText?.(st.x, st.y - 40,
        `DECODED x${count}!`, '#44ccff');

      // Reset carrying state and penalties
      this.scene.blackboxesCarried = 0;
      this._applyPenalties();
      this._resetDecode();
    }
  }

  /**
   * Reset decode timer state and cleanup progress bar.
   */
  _resetDecode() {
    if (this._decodeTimer > 0 || this._decodingStationIdx !== null) {
      this._decodeTimer = 0;
      this._decodingStationIdx = null;
      if (this._decodeGfx) {
        this._decodeGfx.destroy();
        this._decodeGfx = null;
      }
    }
  }

  /**
   * Draw a progress bar above the scan station during active decode.
   * Same visual pattern as totem progress bar (Graphics API, world-space).
   *
   * @param {Object} station -- scan station { x, y }
   * @param {number} progress -- 0.0 to 1.0 decode completion
   */
  _drawDecodeProgress(station, progress) {
    if (!this._decodeGfx) {
      this._decodeGfx = this.scene.add.graphics().setDepth(BLACKBOX.DEPTH + 5);
    }
    this._decodeGfx.clear();

    const barW = 50;
    const barH = 6;
    const bx = station.x - barW / 2;
    const by = station.y - BLACKBOX.STATION_SIZE - 12;

    // Background
    this._decodeGfx.fillStyle(0x000000, 0.6);
    this._decodeGfx.fillRect(bx, by, barW, barH);

    // Fill — cyan gradient based on progress
    const fillW = Math.min(1, progress) * barW;
    this._decodeGfx.fillStyle(BLACKBOX.GLOW_COLOR, 0.9);
    this._decodeGfx.fillRect(bx, by, fillW, barH);

    // Border
    this._decodeGfx.lineStyle(1, 0xffffff, 0.5);
    this._decodeGfx.strokeRect(bx, by, barW, barH);
  }

  // ── Death drops ───────────────────────────────────────────────────────────

  /**
   * Called when the player dies. Drops all carried blackboxes at the death
   * position with 30s recollect timers.
   *
   * @param {number} px -- player death x
   * @param {number} py -- player death y
   */
  dropOnDeath(px, py) {
    const count = this.scene.blackboxesCarried;
    if (count <= 0) return;

    // Spawn each carried blackbox as a death drop at the player position
    // Offset slightly so they don't overlap perfectly
    for (let i = 0; i < count; i++) {
      const offsetX = (i - (count - 1) / 2) * 25;
      const x = px + offsetX;
      const y = py;

      const gfx = this.scene.add.graphics();
      gfx.setDepth(BLACKBOX.DEPTH);
      this._drawBlackboxGraphic(gfx, x, y);

      this._deathDrops.push({
        x, y, gfx,
        timer: BLACKBOX.DEATH_DROP_RECOLLECT,
        _pulsePhase: Math.random() * Math.PI * 2,
      });
    }

    // Reset carried state
    this.scene.blackboxesCarried = 0;
    this._applyPenalties();

    DebugLogger.instance?.log('BBOX',
      `[Blackbox] Death drop: ${count} blackbox(es) at (${Math.round(px)}, ${Math.round(py)}) | 30s recollect`);
  }

  /**
   * Update death-dropped blackboxes: decrement timers, blink effect,
   * allow recollection, remove expired drops.
   *
   * @param {number} px -- player x
   * @param {number} py -- player y
   * @param {number} time -- Phaser scene time
   * @param {number} delta -- ms since last frame
   */
  _updateDeathDrops(px, py, time, delta) {
    const r2 = BLACKBOX.PICKUP_RADIUS * BLACKBOX.PICKUP_RADIUS;

    for (let i = this._deathDrops.length - 1; i >= 0; i--) {
      const dd = this._deathDrops[i];
      dd.timer -= delta;

      // Expired — remove
      if (dd.timer <= 0) {
        dd.gfx?.destroy();
        this._deathDrops.splice(i, 1);
        DebugLogger.instance?.log('BBOX',
          `[Blackbox] Death drop expired at (${Math.round(dd.x)}, ${Math.round(dd.y)}) — lost`);
        continue;
      }

      // Blink effect when < 10s remaining
      if (dd.timer < BLACKBOX.DEATH_DROP_BLINK_START && dd.gfx) {
        const blink = Math.sin(time * 0.012) > 0;
        dd.gfx.setAlpha(blink ? 1.0 : 0.3);
      }

      // Recollect check — same as normal pickup
      if (this.scene.blackboxesCarried < BLACKBOX.MAX_CARRIED) {
        const dx = px - dd.x;
        const dy = py - dd.y;
        if (dx * dx + dy * dy < r2) {
          dd.gfx?.destroy();
          this._deathDrops.splice(i, 1);
          this.scene.blackboxesCarried++;

          DebugLogger.instance?.log('BBOX',
            `[Blackbox] Recollected death drop at (${Math.round(dd.x)}, ${Math.round(dd.y)}) | carrying: ${this.scene.blackboxesCarried}`);

          this.scene.showFloatingText?.(px, py - 60,
            `RECOVERED x${this.scene.blackboxesCarried}`, '#44ccff');
        }
      }
    }
  }

  // ── Station animation ─────────────────────────────────────────────────────

  /**
   * Animate scan station pulsing glow — redraw the glow ring with pulsing alpha.
   *
   * @param {number} time -- Phaser scene time
   */
  _animateStations(time) {
    for (let i = 0; i < this._scanStations.length; i++) {
      const st = this._scanStations[i];
      const pulse = 0.3 + 0.2 * Math.sin(time * 0.003 + st._pulsePhase);

      // Redraw outer glow ring with pulsing alpha (minimal redraw — only the ring)
      // We avoid full redraw by setting alpha on the entire Graphics object
      // (all station elements pulse together — lightweight)
      if (st.gfx) {
        st.gfx.setAlpha(0.7 + pulse);
      }
    }
  }

  // ── HUD: carried indicator ────────────────────────────────────────────────

  /**
   * Draw glowing cube icons in top-right HUD area showing how many blackboxes
   * are currently carried (1-3 small cubes). Uses setScrollFactor(0) for HUD pinning.
   */
  _drawCarriedIndicator() {
    if (!this._hudGfx) return;
    this._hudGfx.clear();

    const carried = this.scene.blackboxesCarried;
    if (carried <= 0) return;

    // Position: top-right of screen, below other HUD elements
    const startX = GAME.WIDTH - 80;
    const startY = 100;
    const spacing = 22;
    const cubeSize = 14;
    const half = cubeSize / 2;

    for (let i = 0; i < carried; i++) {
      const cx = startX + i * spacing;
      const cy = startY;

      // Glow
      this._hudGfx.fillStyle(BLACKBOX.GLOW_COLOR, 0.3);
      this._hudGfx.fillCircle(cx, cy, half + 4);

      // Cube face
      this._hudGfx.fillStyle(BLACKBOX.GLOW_COLOR, 0.8);
      this._hudGfx.fillRect(cx - half, cy - half, cubeSize, cubeSize);

      // Inner detail
      this._hudGfx.lineStyle(1, 0xffffff, 0.4);
      this._hudGfx.strokeRect(cx - half + 2, cy - half + 2, cubeSize - 4, cubeSize - 4);
    }

    // Label
    // (Text is expensive to create every frame — only draw when count changes)
    if (this._lastHudCount !== carried) {
      this._lastHudCount = carried;
      if (this._hudText) this._hudText.destroy();
      this._hudText = this.scene.add.text(startX - 10, startY + half + 4, `x${carried}`, {
        fontSize: '12px',
        fontFamily: 'monospace',
        color: '#44ccff',
      })
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(BLACKBOX.UI_DEPTH);
    }
  }

  // ── Public API ────────────────────────────────────────────────────────────

  /**
   * Return scan station positions for minimap rendering.
   * Stations are always visible (no fog of war — player needs to know from the start).
   *
   * @returns {Array<{x: number, y: number}>}
   */
  getScanStations() {
    return this._scanStations.map(s => ({ x: s.x, y: s.y }));
  }

  /**
   * Return all world blackboxes + death drops for minimap rendering.
   *
   * @returns {Array<{x: number, y: number}>}
   */
  getWorldBlackboxes() {
    const result = [];
    for (let i = 0; i < this._worldBlackboxes.length; i++) {
      result.push({ x: this._worldBlackboxes[i].x, y: this._worldBlackboxes[i].y });
    }
    for (let i = 0; i < this._deathDrops.length; i++) {
      result.push({ x: this._deathDrops[i].x, y: this._deathDrops[i].y });
    }
    return result;
  }

  // ── Dev tools ─────────────────────────────────────────────────────────────

  /**
   * Get current blackbox system status for debug display.
   *
   * @returns {Object} status summary
   */
  getStatus() {
    return {
      carried: this.scene.blackboxesCarried,
      worldCount: this._worldBlackboxes.length,
      deathDropCount: this._deathDrops.length,
      deathDropTimers: this._deathDrops.map(d => Math.round(d.timer / 1000)),
      decoding: this._decodingStationIdx !== null,
      decodeProgress: this._decodeTimer > 0
        ? `${Math.round(this._decodeTimer / BLACKBOX.DECODE_TIME * 100)}%`
        : 'none',
      penalties: {
        spawnBonus: `+${(this.scene.blackboxSpawnBonus * 100).toFixed(0)}%`,
        speedPenalty: `-${(this.scene.blackboxSpeedPenalty * 100).toFixed(0)}%`,
        aggroMult: `${this.scene.blackboxAggroMult}x`,
      },
      stations: this._scanStations.map(s =>
        `(${Math.round(s.x)}, ${Math.round(s.y)})`),
    };
  }

  // ── Cleanup ───────────────────────────────────────────────────────────────

  /**
   * Destroy all Graphics objects, text, and reset state.
   */
  destroy() {
    // World blackboxes
    for (let i = 0; i < this._worldBlackboxes.length; i++) {
      this._worldBlackboxes[i].gfx?.destroy();
    }
    this._worldBlackboxes = [];

    // Death drops
    for (let i = 0; i < this._deathDrops.length; i++) {
      this._deathDrops[i].gfx?.destroy();
    }
    this._deathDrops = [];

    // Scan stations
    for (let i = 0; i < this._scanStations.length; i++) {
      this._scanStations[i].gfx?.destroy();
    }
    this._scanStations = [];

    // Decode progress bar
    if (this._decodeGfx) {
      this._decodeGfx.destroy();
      this._decodeGfx = null;
    }

    // HUD
    if (this._hudGfx) {
      this._hudGfx.destroy();
      this._hudGfx = null;
    }
    if (this._hudText) {
      this._hudText.destroy();
      this._hudText = null;
    }
  }
}
