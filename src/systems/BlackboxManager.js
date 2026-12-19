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
import { registerPlayerAttack, resolvePlayerDamage } from './CombatResolver.js';
import { getRunStream } from './RunRngService.js';
import { PauseReason } from './PauseManager.js';
import { FEATURE_IDS } from '../config/featureCatalogue.js';

// ── Reward pool for blackbox decode ────────────────────────────────────────
// 12 rewards across 3 rarity tiers. Legendaries only available when decoding 3 stacked.
const REWARD_POOL = [
  // Weapon upgrades (common)
  { id: 'weapon_skip', type: 'weapon', rarity: 'common', name: 'Weapon Boost', desc: 'Skip 1 weapon level', color: 0x44ff44 },
  { id: 'weapon_skip_2', type: 'weapon', rarity: 'rare', name: 'Weapon Surge', desc: 'Skip 2 weapon levels', color: 0x88ff44 },
  // Stat boosts (common/rare)
  { id: 'damage_boost', type: 'stat', rarity: 'common', name: 'Damage +20%', desc: '+20% weapon damage', color: 0xff4444, stat: 'damage', value: 0.20 },
  { id: 'speed_boost', type: 'stat', rarity: 'common', name: 'Speed +15%', desc: '+15% movement speed', color: 0x44ccff, stat: 'speed', value: 0.15 },
  { id: 'health_boost', type: 'stat', rarity: 'common', name: 'Max HP +25%', desc: '+25% maximum health', color: 0x44ff88, stat: 'health', value: 0.25 },
  { id: 'fire_rate', type: 'stat', rarity: 'rare', name: 'Fire Rate +20%', desc: '+20% fire rate', color: 0xffaa44, stat: 'fireRate', value: 0.20 },
  // Abilities (rare)
  { id: 'magnet_range', type: 'ability', rarity: 'rare', name: 'Magnetic Pull', desc: 'Double XP magnet range', color: 0xff44ff },
  { id: 'area_nuke', type: 'ability', rarity: 'rare', name: 'Area Nuke', desc: 'Screen-clear bomb (one use)', color: 0xff8844 },
  // Drone (rare)
  { id: 'bonus_drone', type: 'drone', rarity: 'rare', name: 'Bonus Drone', desc: 'Spawn a combat drone', color: 0x44ffcc },
  // Legendary (only available at 3 stacked)
  { id: 'legendary_damage', type: 'stat', rarity: 'legendary', name: 'LEGENDARY: Overcharge', desc: '+50% damage permanently', color: 0xffdd00, stat: 'damage', value: 0.50 },
  { id: 'legendary_invuln', type: 'ability', rarity: 'legendary', name: 'LEGENDARY: Phase Shift', desc: '5s invulnerability on demand', color: 0xffdd00 },
  { id: 'legendary_triple_drone', type: 'drone', rarity: 'legendary', name: 'LEGENDARY: Drone Swarm', desc: 'Spawn 3 combat drones', color: 0xffdd00 },
];

// Reward card UI layout constants
const CARD_W = 160;
const CARD_H = 120;
const CARD_GAP = 12;
const UI_OVERLAY_DEPTH = 950;
const UI_CARD_DEPTH = 960;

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
    this.random = getRunStream(scene, 'drops/blackbox');
    this.cosmeticRandom = getRunStream(scene, 'drops/blackbox/cosmetic');
    this.randomPick = this.random.pick?.bind(this.random)
      || ((items) => items[Math.floor(this.random() * items.length)]);
    this.randomShuffle = this.random.shuffle?.bind(this.random) || ((items) => {
      const result = [...items];
      for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
      }
      return result;
    });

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

    /** @type {Phaser.GameObjects.Container|null} Active reward selection UI container */
    this._rewardUI = null;
    this._rewardPauseToken = null;

    /** @type {Function|null} Keyboard handler for reward selection (1-7 keys) */
    this._rewardKeyHandler = null;

    // Place scan stations at fixed quadrant positions
    this._createScanStations();

    DebugLogger.instance?.log('BBOX', '[Blackbox] Manager initialized — 4 scan stations placed');
  }

  // ── Scan station creation ─────────────────────────────────────────────────

  /**
   * Place 4 scan stations at fixed map quadrant positions with procedural
   * satellite-dish visuals via Graphics API.
   */
  _createScanStations() {
    const hasAnimStation = this.scene.textures.exists('ludo_scan_station_anim') &&
      this.scene.anims.exists('anim_scan_station');
    const hasLudoStation = this.scene.textures.exists('ludo_scan_station');

    for (let i = 0; i < STATION_POSITIONS.length; i++) {
      const pos = STATION_POSITIONS[i];
      let gfx = null;
      let sprite = null;

      if (hasAnimStation) {
        // Animated scan station — scanning beam sweep
        sprite = this.scene.add.sprite(pos.x, pos.y, 'ludo_scan_station_anim', 0)
          .setDepth(BLACKBOX.STATION_DEPTH)
          .setDisplaySize(BLACKBOX.STATION_SIZE, BLACKBOX.STATION_SIZE);
        sprite.play('anim_scan_station');
      } else if (hasLudoStation) {
        // Static Ludo scan station art
        sprite = this.scene.add.image(pos.x, pos.y, 'ludo_scan_station')
          .setDepth(BLACKBOX.STATION_DEPTH)
          .setDisplaySize(BLACKBOX.STATION_SIZE, BLACKBOX.STATION_SIZE);
      } else {
        // Procedural fallback: satellite dish via Graphics API
        gfx = this.scene.add.graphics();
        gfx.setDepth(BLACKBOX.STATION_DEPTH);
        this._drawStationGraphic(gfx, pos.x, pos.y);
      }

      this._scanStations.push({
        x: pos.x,
        y: pos.y,
        gfx,
        sprite,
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
    // Use animated blackbox > static Ludo > procedural Graphics
    const hasAnim = this.scene.textures.exists('ludo_blackbox_anim') &&
      this.scene.anims.exists('anim_blackbox');
    let gfx = null;
    let sprite = null;
    if (hasAnim) {
      sprite = this.scene.add.sprite(x, y, 'ludo_blackbox_anim', 0)
        .setDepth(BLACKBOX.DEPTH)
        .setDisplaySize(BLACKBOX.SPRITE_SIZE, BLACKBOX.SPRITE_SIZE);
      sprite.play('anim_blackbox');
    } else if (this.scene.textures.exists('ludo_blackbox')) {
      sprite = this.scene.add.image(x, y, 'ludo_blackbox')
        .setDepth(BLACKBOX.DEPTH)
        .setDisplaySize(BLACKBOX.SPRITE_SIZE, BLACKBOX.SPRITE_SIZE);
    } else {
      gfx = this.scene.add.graphics();
      gfx.setDepth(BLACKBOX.DEPTH);
      this._drawBlackboxGraphic(gfx, x, y);
    }

    const bb = {
      x, y, gfx, sprite,
      _pulsePhase: this.cosmeticRandom() * Math.PI * 2,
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
    if (this.random() < BLACKBOX.DROP_CHANCE_ELITE) {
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
        // SFX: blackbox pickup sound
        if (this.scene.sound?.get('blackbox_pickup')) {
          this.scene.sound.play('blackbox_pickup', { volume: 0.4 });
        }

        // Pick up this blackbox
        bb.gfx?.destroy();
        bb.sprite?.destroy();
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

      // SFX: blackbox decode complete sound
      if (this.scene.sound?.get('blackbox_decode')) {
        this.scene.sound.play('blackbox_decode', { volume: 0.5 });
      }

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

      let ddGfx = null;
      let ddSprite = null;
      const ddHasAnim = this.scene.textures.exists('ludo_blackbox_anim') &&
        this.scene.anims.exists('anim_blackbox');
      if (ddHasAnim) {
        ddSprite = this.scene.add.sprite(x, y, 'ludo_blackbox_anim', 0)
          .setDepth(BLACKBOX.DEPTH)
          .setDisplaySize(BLACKBOX.SPRITE_SIZE, BLACKBOX.SPRITE_SIZE);
        ddSprite.play('anim_blackbox');
      } else if (this.scene.textures.exists('ludo_blackbox')) {
        ddSprite = this.scene.add.image(x, y, 'ludo_blackbox')
          .setDepth(BLACKBOX.DEPTH)
          .setDisplaySize(BLACKBOX.SPRITE_SIZE, BLACKBOX.SPRITE_SIZE);
      } else {
        ddGfx = this.scene.add.graphics();
        ddGfx.setDepth(BLACKBOX.DEPTH);
        this._drawBlackboxGraphic(ddGfx, x, y);
      }

      this._deathDrops.push({
        x, y, gfx: ddGfx, sprite: ddSprite,
        timer: BLACKBOX.DEATH_DROP_RECOLLECT,
        _pulsePhase: this.cosmeticRandom() * Math.PI * 2,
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
        dd.sprite?.destroy();
        this._deathDrops.splice(i, 1);
        DebugLogger.instance?.log('BBOX',
          `[Blackbox] Death drop expired at (${Math.round(dd.x)}, ${Math.round(dd.y)}) — lost`);
        continue;
      }

      // Blink effect when < 10s remaining
      if (dd.timer < BLACKBOX.DEATH_DROP_BLINK_START) {
        const blink = Math.sin(time * 0.012) > 0;
        const blinkAlpha = blink ? 1.0 : 0.3;
        if (dd.gfx) dd.gfx.setAlpha(blinkAlpha);
        if (dd.sprite) dd.sprite.setAlpha(blinkAlpha);
      }

      // Recollect check — same as normal pickup
      if (this.scene.blackboxesCarried < BLACKBOX.MAX_CARRIED) {
        const dx = px - dd.x;
        const dy = py - dd.y;
        if (dx * dx + dy * dy < r2) {
          dd.gfx?.destroy();
          dd.sprite?.destroy();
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

      // Pulse alpha on whichever visual is active (Graphics or Ludo sprite)
      if (st.gfx) {
        st.gfx.setAlpha(0.7 + pulse);
      }
      if (st.sprite?.active) {
        st.sprite.setAlpha(0.7 + pulse);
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

  // ── Reward system ─────────────────────────────────────────────────────────

  /**
   * Generate an array of unique reward options based on stacked blackbox count.
   *   count=1 → 3 common/rare (no legendaries)
   *   count=2 → 5 common/rare (no legendaries)
   *   count=3 → 6 common/rare + 1 guaranteed legendary = 7 total
   *
   * @param {number} count -- number of blackboxes decoded (1-3)
   * @returns {Array<Object>} reward option objects from REWARD_POOL
   */
  _generateRewardOptions(count) {
    const numOptions = count === 1 ? 3 : count === 2 ? 5 : 7;

    // A feature profile or a contained DroneManager startup failure must not
    // leave the player choosing a reward that cannot be delivered. Legacy
    // scenes without FeatureGateService keep the original reward catalogue.
    const dronesAvailable = !this.scene.features || (
      this.scene.features.isEnabled(FEATURE_IDS.DRONES) && !!this.scene.droneManager
    );
    const availableRewards = dronesAvailable
      ? REWARD_POOL
      : REWARD_POOL.filter((reward) => reward.type !== 'drone');

    // Separate pool by rarity
    const nonLegendary = availableRewards.filter(r => r.rarity !== 'legendary');
    const legendaries = availableRewards.filter(r => r.rarity === 'legendary');

    const chosen = [];
    const usedIds = new Set();

    // For 3-stack: first pick 6 non-legendary, then 1 guaranteed legendary
    const normalCount = count === 3 ? 6 : numOptions;

    // Pick unique non-legendary rewards
    const shuffled = this.randomShuffle(nonLegendary);
    for (let i = 0; i < shuffled.length && chosen.length < normalCount; i++) {
      if (!usedIds.has(shuffled[i].id)) {
        chosen.push(shuffled[i]);
        usedIds.add(shuffled[i].id);
      }
    }

    // Add guaranteed legendary for 3-stack
    if (count === 3 && legendaries.length > 0) {
      const legendaryPick = this.randomPick(legendaries);
      chosen.push(legendaryPick);
    }

    return chosen;
  }

  /**
   * Display reward selection UI overlay with clickable/keyboard-selectable cards.
   * Pauses game physics and time while UI is open.
   *
   * @param {Array<Object>} options -- reward objects from _generateRewardOptions
   * @param {number} count -- number of blackboxes decoded (for logging)
   */
  _showRewardUI(options, count) {
    const scene = this.scene;
    if (!scene?.add) return;

    // Pause game while selecting reward
    this._rewardPauseToken = scene.pauseManager?.acquire(PauseReason.MODAL) ?? null;
    if (!this._rewardPauseToken) {
      DebugLogger.instance?.log('WARN', 'Blackbox reward UI requires PauseManager');
      return;
    }

    // Container for easy cleanup of all UI elements
    const container = scene.add.container(0, 0).setDepth(UI_CARD_DEPTH).setScrollFactor(0);

    // Semi-transparent overlay darkening the screen
    const overlay = scene.add.graphics().setScrollFactor(0).setDepth(UI_OVERLAY_DEPTH);
    overlay.fillStyle(0x000000, 0.7);
    overlay.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);

    // Title text: "BLACKBOX DECODED"
    const title = scene.add.text(GAME.WIDTH / 2, 60, 'BLACKBOX DECODED', {
      fontSize: '38px',
      fontFamily: 'monospace',
      color: '#FFD700',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(UI_CARD_DEPTH);

    // Subtitle: "Choose your reward"
    const subtitle = scene.add.text(GAME.WIDTH / 2, 105, 'Choose your reward', {
      fontSize: '20px',
      fontFamily: 'monospace',
      color: '#ffffff',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(UI_CARD_DEPTH);

    container.add([title, subtitle]);

    // Layout cards in rows: 3 => 1 row of 3, 5 => row of 3 + row of 2, 7 => row of 4 + row of 3
    const rows = this._layoutCardRows(options);
    const startY = 150;
    const rowHeight = CARD_H + CARD_GAP;

    let cardIndex = 0;
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      const totalWidth = row.length * CARD_W + (row.length - 1) * CARD_GAP;
      const startX = (GAME.WIDTH - totalWidth) / 2;

      for (let c = 0; c < row.length; c++) {
        const reward = row[c];
        const cx = startX + c * (CARD_W + CARD_GAP) + CARD_W / 2;
        const cy = startY + r * rowHeight + CARD_H / 2;
        const idx = cardIndex; // capture for closure

        this._createRewardCard(container, reward, cx, cy, idx, () => {
          this._selectReward(reward, count);
        });
        cardIndex++;
      }
    }

    // Store for cleanup
    this._rewardUI = container;
    this._rewardOverlay = overlay;

    // Keyboard shortcuts: 1-7 select corresponding option
    this._rewardKeyHandler = (event) => {
      const num = parseInt(event.key, 10);
      if (num >= 1 && num <= options.length) {
        this._selectReward(options[num - 1], count);
      }
    };
    scene.input.keyboard?.on('keydown', this._rewardKeyHandler);
  }

  /**
   * Distribute options into rows for card layout.
   * 3 options → [3], 5 → [3, 2], 7 → [4, 3]
   *
   * @param {Array<Object>} options
   * @returns {Array<Array<Object>>}
   */
  _layoutCardRows(options) {
    const n = options.length;
    if (n <= 3) return [options];
    if (n <= 5) return [options.slice(0, 3), options.slice(3)];
    return [options.slice(0, 4), options.slice(4)]; // 7 = 4+3
  }

  /**
   * Create a single reward card in the UI container.
   * Rounded rectangle with colored border, name, description, rarity label.
   * Legendary cards get a pulsing gold border.
   *
   * @param {Phaser.GameObjects.Container} container
   * @param {Object} reward -- reward pool entry
   * @param {number} cx -- center x (screen-space)
   * @param {number} cy -- center y (screen-space)
   * @param {number} index -- card number (0-based) for keyboard label
   * @param {Function} onSelect -- callback when card is chosen
   */
  _createRewardCard(container, reward, cx, cy, index, onSelect) {
    const scene = this.scene;
    const isLegendary = reward.rarity === 'legendary';
    const borderColor = isLegendary ? 0xffdd00 : reward.color;

    // Card background (rounded rect via graphics)
    const cardGfx = scene.add.graphics().setScrollFactor(0).setDepth(UI_CARD_DEPTH);
    const left = cx - CARD_W / 2;
    const top = cy - CARD_H / 2;

    // Dark background fill
    cardGfx.fillStyle(0x111122, 0.95);
    cardGfx.fillRoundedRect(left, top, CARD_W, CARD_H, 8);

    // Colored border (thicker for legendary)
    cardGfx.lineStyle(isLegendary ? 3 : 2, borderColor, 1);
    cardGfx.strokeRoundedRect(left, top, CARD_W, CARD_H, 8);

    container.add(cardGfx);

    // Rarity label (top of card)
    const rarityLabel = reward.rarity.toUpperCase();
    const rarityColor = isLegendary ? '#FFD700'
      : reward.rarity === 'rare' ? '#44aaff'
        : '#88ff88';
    const rarityText = scene.add.text(cx, top + 14, rarityLabel, {
      fontSize: '10px',
      fontFamily: 'monospace',
      color: rarityColor,
      fontStyle: 'bold',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(UI_CARD_DEPTH);
    container.add(rarityText);

    // Reward name (center, bold)
    const nameText = scene.add.text(cx, cy - 10, reward.name, {
      fontSize: '13px',
      fontFamily: 'monospace',
      color: '#ffffff',
      fontStyle: 'bold',
      wordWrap: { width: CARD_W - 16 },
      align: 'center',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(UI_CARD_DEPTH);
    container.add(nameText);

    // Description (below name, smaller)
    const descText = scene.add.text(cx, cy + 18, reward.desc, {
      fontSize: '10px',
      fontFamily: 'monospace',
      color: '#aaaaaa',
      wordWrap: { width: CARD_W - 16 },
      align: 'center',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(UI_CARD_DEPTH);
    container.add(descText);

    // Keyboard shortcut hint (bottom of card)
    const keyHint = scene.add.text(cx, top + CARD_H - 12, `[${index + 1}]`, {
      fontSize: '10px',
      fontFamily: 'monospace',
      color: '#666666',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(UI_CARD_DEPTH);
    container.add(keyHint);

    // Legendary pulsing glow effect
    if (isLegendary) {
      scene.tweens.add({
        targets: cardGfx,
        alpha: { from: 1, to: 0.6 },
        duration: 600,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // Invisible interactive hit area for click/tap selection
    const hitZone = scene.add.zone(cx, cy, CARD_W, CARD_H)
      .setScrollFactor(0)
      .setDepth(UI_CARD_DEPTH + 1)
      .setInteractive({ useHandCursor: true });

    hitZone.on('pointerdown', onSelect);

    // Hover effect: brighten border on hover
    hitZone.on('pointerover', () => {
      cardGfx.clear();
      cardGfx.fillStyle(0x222244, 0.95);
      cardGfx.fillRoundedRect(left, top, CARD_W, CARD_H, 8);
      cardGfx.lineStyle(isLegendary ? 4 : 3, borderColor, 1);
      cardGfx.strokeRoundedRect(left, top, CARD_W, CARD_H, 8);
    });
    hitZone.on('pointerout', () => {
      cardGfx.clear();
      cardGfx.fillStyle(0x111122, 0.95);
      cardGfx.fillRoundedRect(left, top, CARD_W, CARD_H, 8);
      cardGfx.lineStyle(isLegendary ? 3 : 2, borderColor, 1);
      cardGfx.strokeRoundedRect(left, top, CARD_W, CARD_H, 8);
    });

    container.add(hitZone);
  }

  /**
   * Handle reward selection: apply reward, close UI, resume game.
   *
   * @param {Object} reward -- chosen reward from REWARD_POOL
   * @param {number} count -- number of blackboxes decoded (for logging)
   */
  _selectReward(reward, count) {
    // Prevent double-selection
    if (!this._rewardUI) return;

    // Apply the reward effects
    this._applyReward(reward, count);

    // Close the UI and resume game
    this._closeRewardUI();
  }

  /**
   * Apply the chosen reward to the player/game state.
   * Routes by reward type: weapon, stat, ability, drone.
   *
   * @param {Object} reward -- chosen reward from REWARD_POOL
   * @param {number} count -- number of blackboxes decoded (for logging)
   */
  _applyReward(reward, count) {
    const scene = this.scene;

    switch (reward.type) {
      case 'weapon':
        this._applyWeaponReward(reward);
        break;

      case 'stat':
        this._applyStatReward(reward);
        break;

      case 'ability':
        this._applyAbilityReward(reward);
        break;

      case 'drone':
        this._applyDroneReward(reward);
        break;
    }

    // Visual feedback: camera flash (gold, 200ms)
    scene.cameraFX?.flash(200, 255, 215, 0);

    // Hitstop 60ms for satisfying selection feel
    scene.cameraFX?.hitStop(60);

    // Floating text near player
    const px = scene.player?.x ?? WORLD.CENTER_X;
    const py = scene.player?.y ?? WORLD.CENTER_Y;
    scene.showFloatingText?.(px, py - 60, `+${reward.name}!`, '#FFD700');

    // Log the selection
    DebugLogger.instance?.log('BBOX',
      `BBOX reward selected: ${reward.name} (rarity: ${reward.rarity}, count: ${count})`);
  }

  /**
   * Weapon skip reward — find lowest-level owned weapon and bump it by N levels.
   * Same pattern as _applyRiftWeaponUpgrade() in GameScene.js.
   * All max → grant 500 bonus XP per skip level.
   *
   * @param {Object} reward
   */
  _applyWeaponReward(reward) {
    const scene = this.scene;
    const um = scene.upgradeManager;
    if (!um) return;

    const skipLevels = reward.id === 'weapon_skip_2' ? 2 : 1;

    for (let s = 0; s < skipLevels; s++) {
      // Find the lowest-level owned weapon that can still be upgraded
      let lowestId = null;
      let lowestLevel = Infinity;

      for (const [id, level] of um.weaponSlots.entries()) {
        const maxLv = scene.shipEvolution?.getWeaponMaxLevel() ?? 5;
        if (level < maxLv && level < lowestLevel) {
          lowestLevel = level;
          lowestId = id;
        }
      }

      if (lowestId) {
        const newLevel = lowestLevel + 1;
        um.weaponSlots.set(lowestId, newLevel);
        um.ownedUpgrades.set(lowestId, newLevel);
        scene.weaponManager?.addWeapon?.(lowestId, newLevel);
        scene.events.emit('weaponLevelUp', lowestId, newLevel);

        DebugLogger.instance?.log('BBOX',
          `[Blackbox] Weapon skip applied: ${lowestId} L${lowestLevel} -> L${newLevel}`);
      } else {
        // All weapons max — grant 500 bonus XP
        if (scene.xpManager) {
          scene.xpManager.addXP(250, 'blackbox');
          scene.showFloatingText?.(
            scene.player?.x ?? WORLD.CENTER_X,
            (scene.player?.y ?? WORLD.CENTER_Y) - 30,
            '+250 BONUS XP', '#88ff88');
          DebugLogger.instance?.log('BBOX',
            '[Blackbox] All weapons max — granted 500 bonus XP');
        }
      }
    }
  }

  /**
   * Stat boost reward — apply permanent multiplier via scene-level bonus properties.
   * These are read by weapon/player systems each frame.
   *
   * @param {Object} reward
   */
  _applyStatReward(reward) {
    const scene = this.scene;

    switch (reward.stat) {
      case 'damage':
        scene.blackboxDamageBonus = (scene.blackboxDamageBonus || 0) + reward.value;
        scene.playerStats?.addPercent?.('playerDamage', reward.value);
        break;

      case 'speed':
        scene.blackboxSpeedBonus = (scene.blackboxSpeedBonus || 0) + reward.value;
        scene.playerStats?.addPercent?.('playerSpeed', reward.value);
        break;

      case 'health': {
        scene.blackboxHealthBonus = (scene.blackboxHealthBonus || 0) + reward.value;
        // Increase max HP by percentage and heal to new max
        const hpGain = Math.round((scene.playerMaxHP || 100) * reward.value);
        scene.playerStats?.addFlat?.('playerMaxHP', hpGain);
        scene.hp = Math.min((scene.hp || 1) + hpGain, scene.playerMaxHP);
        break;
      }

      case 'fireRate':
        scene.blackboxFireRateBonus = (scene.blackboxFireRateBonus || 0) + reward.value;
        scene.playerStats?.addPercent?.('playerFireRate', reward.value);
        break;
    }
  }

  /**
   * Ability reward — magnet range doubling, area nuke, or legendary invuln.
   *
   * @param {Object} reward
   */
  _applyAbilityReward(reward) {
    const scene = this.scene;

    switch (reward.id) {
      case 'magnet_range':
        // Double the XP magnet radius via playerStats percent modifier
        scene.playerStats?.addPercent?.('playerMagnet', 1.0); // +100% = double
        DebugLogger.instance?.log('BBOX', '[Blackbox] Magnet range doubled');
        break;

      case 'area_nuke': {
        // Instant screen-clear: kill all on-screen enemies
        const cam = scene.cameras?.main;
        const enemies = scene.enemies?.getChildren?.() || [];
        let nukeKills = 0;
        const attackId = registerPlayerAttack(scene, 'BLACKBOX_NUKE');

        for (let i = enemies.length - 1; i >= 0; i--) {
          const e = enemies[i];
          if (!e.active) continue;

          // Only nuke enemies visible in camera viewport
          if (cam) {
            const inView = (
              e.x >= cam.worldView.x &&
              e.x <= cam.worldView.x + cam.worldView.width &&
              e.y >= cam.worldView.y &&
              e.y <= cam.worldView.y + cam.worldView.height
            );
            if (!inView) continue;
          }

          const result = resolvePlayerDamage(scene, e, {
            weaponId: 'BLACKBOX_NUKE', source: 'blackbox-nuke', attackId,
            finalDamage: Math.max(1, e.getData('hp') || 1),
            critEligible: false, allowLifeSteal: false,
          });
          if (result.killed) nukeKills++;
        }

        // Dramatic flash for the nuke
        scene.cameraFX?.flash(300, 255, 136, 68);
        DebugLogger.instance?.log('BBOX',
          `[Blackbox] Area nuke: ${nukeKills} enemies killed`);
        break;
      }

      case 'legendary_invuln':
        // Store a one-time invulnerability activation on the scene
        // Player can trigger it anytime (auto-activates on next damage taken)
        scene.blackboxPhaseShiftReady = true;
        scene.blackboxPhaseShiftDuration = 5000; // 5 seconds
        DebugLogger.instance?.log('BBOX',
          '[Blackbox] Phase Shift ready — 5s invulnerability stored');
        break;
    }
  }

  /**
   * Drone reward — spawn combat drone(s) with extended 120s lifespan.
   * Delegates to DroneManager.spawnRewardDrone() public API.
   *
   * @param {Object} reward
   */
  _applyDroneReward(reward) {
    const scene = this.scene;
    const dm = scene.droneManager;
    if (!dm) return;

    const droneCount = reward.id === 'legendary_triple_drone' ? 3 : 1;

    for (let i = 0; i < droneCount; i++) {
      dm.spawnRewardDrone(120000); // 120s = double normal 60s
    }

    DebugLogger.instance?.log('BBOX',
      `[Blackbox] Reward drones spawned: ${droneCount} (120s lifespan)`);
  }

  /**
   * Close the reward selection UI, destroy all elements, resume game.
   */
  _closeRewardUI() {
    const scene = this.scene;

    // Remove keyboard listener
    if (this._rewardKeyHandler) {
      scene.input.keyboard?.off('keydown', this._rewardKeyHandler);
      this._rewardKeyHandler = null;
    }

    // Destroy container (takes all children with it)
    if (this._rewardUI) {
      this._rewardUI.destroy(true);
      this._rewardUI = null;
    }

    // Destroy overlay separately (not in container to keep depth ordering simple)
    if (this._rewardOverlay) {
      this._rewardOverlay.destroy();
      this._rewardOverlay = null;
    }

    // Resume game — guard against null physics during scene teardown
    this._rewardPauseToken?.release?.();
    this._rewardPauseToken = null;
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
   * Destroy all Graphics objects, text, reward UI, and reset state.
   */
  destroy() {
    // Close reward UI if open
    this._closeRewardUI();

    // World blackboxes
    for (let i = 0; i < this._worldBlackboxes.length; i++) {
      this._worldBlackboxes[i].gfx?.destroy();
      this._worldBlackboxes[i].sprite?.destroy();
    }
    this._worldBlackboxes = [];

    // Death drops
    for (let i = 0; i < this._deathDrops.length; i++) {
      this._deathDrops[i].gfx?.destroy();
      this._deathDrops[i].sprite?.destroy();
    }
    this._deathDrops = [];

    // Scan stations
    for (let i = 0; i < this._scanStations.length; i++) {
      this._scanStations[i].gfx?.destroy();
      this._scanStations[i].sprite?.destroy();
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
