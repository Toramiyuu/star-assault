/**
 * Afterimage.js - K07 Kill Weapon
 *
 * Passive weapon: records a ring buffer of player positions (updated every 50ms).
 * A ghost ship is placed at the player's position from 3s ago (60 entries back)
 * and fires independently at the nearest enemy.
 *
 * Ghost fire rate scales with distance between player and ghost:
 *   interval = BASE_INTERVAL - (distance * 0.002) * 1000ms (lower interval = faster)
 *   (clamped to minimum 200ms)
 *
 * Level 2: ghost follows 4s-ago position (80 entries back); ghost deals 1.3x player damage
 * Level 3: Crossfire Amplification — when player and ghost both target the same enemy,
 *          that enemy takes +50% damage from all sources.
 */
import { KillWeaponBase } from './KillWeaponBase.js';

const BUFFER_SIZE    = 200;   // entries (updates every 50ms → 10s history)
const BUFFER_TICK    = 50;    // ms between position record
const BASE_INTERVAL  = 1200; // ms base fire rate for ghost
const DELAY_L1       = 60;   // entries back → 3s ago
const DELAY_L2       = 80;   // entries back → 4s ago
const MIN_FIRE_DELAY = 200;  // ms minimum fire interval

export class Afterimage extends KillWeaponBase {
  constructor(scene) {
    super(scene);

    // Ring buffer: each entry is {x, y}
    this._posBuffer = new Array(BUFFER_SIZE).fill(null).map(() => ({ x: 0, y: 0 }));
    this._bufferHead = 0;
    this._bufferCount = 0;
    this._bufferTick = 0;

    // Ghost
    this._ghost = null;

    // Fire timer (scene.time event)
    this._fireTimer = null;

    // Crossfire state — which enemy has the amplification flag
    this._crossfireEnemy = null;
  }

  onActivate() {
    const player = this.scene.player;
    const startX = player?.x ?? 540;
    const startY = player?.y ?? 960;

    // Pre-fill buffer with current position so ghost has a place immediately
    for (let i = 0; i < BUFFER_SIZE; i++) {
      this._posBuffer[i] = { x: startX, y: startY };
    }
    this._bufferHead = 0;
    this._bufferCount = BUFFER_SIZE;

    // Create ghost
    this._spawnGhost(startX, startY);

    // Start fire timer
    this._scheduleGhostFire();
  }

  onDeactivate() {
    this._clearCrossfire();
    if (this._ghost) { this._ghost.destroy(); this._ghost = null; }
    if (this._fireTimer) { this._fireTimer.remove(); this._fireTimer = null; }
  }

  onLevelUp(n) {
    // No structural changes needed — DELAY and damage are read in _getGhostPos/_fire
  }

  // ---- Per-frame update ----

  onUpdate(delta) {
    // Tick the position buffer
    this._bufferTick += delta;
    while (this._bufferTick >= BUFFER_TICK) {
      this._bufferTick -= BUFFER_TICK;
      this._recordPosition();
    }

    // Move ghost to its delayed position
    if (this._ghost) {
      const pos = this._getGhostPos();
      if (pos) {
        // Clamp to screen
        const GAME_W = this.scene.game?.config?.width || 1080;
        const GAME_H = this.scene.game?.config?.height || 1920;
        this._ghost.x = Math.max(30, Math.min(GAME_W - 30, pos.x));
        this._ghost.y = Math.max(30, Math.min(GAME_H - 30, pos.y));
      }
    }

    // Crossfire amplification check (L3)
    if (this.level >= 3) {
      this._updateCrossfire();
    }
  }

  // ---- Internal helpers ----

  _recordPosition() {
    const player = this.scene.player;
    if (!player?.active) return;
    this._posBuffer[this._bufferHead] = { x: player.x, y: player.y };
    this._bufferHead = (this._bufferHead + 1) % BUFFER_SIZE;
    if (this._bufferCount < BUFFER_SIZE) this._bufferCount++;
  }

  _getGhostPos() {
    if (this._bufferCount < 1) return null;
    const delay = this.level >= 2 ? DELAY_L2 : DELAY_L1;
    // Index in the ring buffer pointing `delay` entries behind the head
    const idx = (this._bufferHead - delay + BUFFER_SIZE) % BUFFER_SIZE;
    return this._posBuffer[idx];
  }

  _spawnGhost(x, y) {
    const scene = this.scene;
    const playerTextureKey = scene.player?.texture?.key || 'player_ship';
    this._ghost = scene.add.image(x, y, playerTextureKey)
      .setDepth(14)
      .setAlpha(0.72)
      .setScale(scene.player?.scaleX || 0.12, scene.player?.scaleY || 0.12)
      .setTint(0x8888FF);
  }

  _scheduleGhostFire() {
    if (this._fireTimer) { this._fireTimer.remove(); this._fireTimer = null; }

    const interval = this._getFireInterval();
    this._fireTimer = this.scene.time.addEvent({
      delay: interval,
      loop: false,
      callback: () => {
        this._ghostFire();
        this._scheduleGhostFire(); // reschedule with updated interval
      },
    });
  }

  _getFireInterval() {
    if (!this._ghost || !this.scene.player?.active) return BASE_INTERVAL;
    const dx = this._ghost.x - this.scene.player.x;
    const dy = this._ghost.y - this.scene.player.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    // Farther apart = faster fire rate
    const interval = BASE_INTERVAL - dist * 0.002 * 1000;
    return Math.max(MIN_FIRE_DELAY, interval);
  }

  _ghostFire() {
    if (!this._ghost) return;
    const scene = this.scene;

    // Find nearest enemy to ghost
    const gx = this._ghost.x;
    const gy = this._ghost.y;
    let closest = null;
    let minDist = Infinity;

    scene.enemies.getChildren().forEach((e) => {
      if (!e.active) return;
      const d = Math.hypot(e.x - gx, e.y - gy);
      if (d < minDist) { minDist = d; closest = e; }
    });

    if (!closest) return;

    const angle = Math.atan2(closest.y - gy, closest.x - gx);
    const speed = 500;
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;

    // Base damage
    let damage = scene.playerDamage || 10;
    if (this.level >= 2) damage = Math.round(damage * 1.3);

    // Ghost muzzle flash — small blue pulse at ghost position
    const flash = scene.add.graphics().setDepth(25);
    flash.fillStyle(0x8888FF, 0.7);
    flash.fillCircle(gx, gy, 12);
    scene.tweens.add({
      targets: flash, alpha: 0, duration: 180,
      onComplete: () => { if (flash.scene) flash.destroy(); },
    });

    const b = scene.playerBullets?.get(gx, gy);
    if (!b) return;
    b.setActive(true).setVisible(true);
    b.setScale(0.08);
    b.body.enable = true;
    b.setVelocity(vx, vy);
    b.setRotation(angle + Math.PI / 2);
    b.setTint(0x8888FF);
    b.body.setSize(b.width * 0.4, b.height * 0.6);

    b.setData('damage', damage);
    b.setData('isCrit', false);
    b.setData('pierce', 0);
    b.setData('pierceCount', 0);
    b.setData('fromAfterimage', true);

    b.update = function () {
      if (this.y < -50 || this.y > 2000 || this.x < -50 || this.x > 1200) {
        this.setActive(false).setVisible(false);
        this.body.enable = false;
      }
    };
  }

  _updateCrossfire() {
    if (!this._ghost || !this.scene.player?.active) {
      this._clearCrossfire();
      return;
    }

    // Player's nearest enemy
    const playerNearest = this._getNearestEnemy(this.scene.player.x, this.scene.player.y);
    // Ghost's nearest enemy
    const ghostNearest  = this._getNearestEnemy(this._ghost.x, this._ghost.y);

    // Both must target same enemy
    if (playerNearest && ghostNearest && playerNearest === ghostNearest) {
      if (this._crossfireEnemy !== playerNearest) {
        this._clearCrossfire();
        this._crossfireEnemy = playerNearest;
        playerNearest.setData('crossfire', true);
      }
    } else {
      this._clearCrossfire();
    }
  }

  _clearCrossfire() {
    if (this._crossfireEnemy && this._crossfireEnemy.active) {
      this._crossfireEnemy.setData('crossfire', false);
    }
    this._crossfireEnemy = null;
  }

  _getNearestEnemy(fromX, fromY) {
    let closest = null;
    let minDist = Infinity;
    this.scene.enemies.getChildren().forEach((e) => {
      if (!e.active) return;
      const d = Math.hypot(e.x - fromX, e.y - fromY);
      if (d < minDist) { minDist = d; closest = e; }
    });
    return closest;
  }
}
