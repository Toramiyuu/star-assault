/**
 * BeaconManager.js -- Beacon Network placement, zone effects, territory system,
 * auto-turrets, beacon health, player repair, and enemy targeting.
 *
 * Implements System 8 (phase-c-prompt.md):
 *   Plan 01: Level-gated placement, zone effects, procedural visuals
 *   Plan 02: Territory detection, energy beams, auto-turrets, HP regen, XP gen,
 *            beacon health, enemy targeting, player repair
 *
 * Territory formation: 3 beacons within TERRITORY_DISTANCE (3000px) auto-connect
 * with energy beam visuals. Inside territory: passive XP (1/s), HP regen (1 HP/3s),
 * auto-turrets fire from each beacon at enemies within TURRET_RANGE (300px).
 *
 * Beacon health: 500HP, destroyed by enemies from wave 10+ (20% targeting chance).
 * Player repair: stand within 100px for 5s to restore to full HP.
 */

import { BEACON, GAME } from '../config/constants.js';
import { DebugLogger } from './DebugLogger.js';
import { flashEnemy } from '../utils/CombatUtils.js';
import { registerPlayerAttack, resolvePlayerDamage } from './CombatResolver.js';

// Turret bullet speed (px/s)
const TURRET_BULLET_SPEED = 400;
// Turret bullet max age (ms)
const TURRET_BULLET_MAX_AGE = 2000;
// Turret bullet hit radius (px)
const TURRET_BULLET_HIT_RADIUS = 20;
// Max turret bullets active across all turrets
const TURRET_BULLET_CAP = 15;
// Territory detection throttle interval (ms)
const TERRITORY_DETECT_INTERVAL = 500;
// Attack warning duration (ms)
const ATTACK_WARNING_DURATION = 1000;
// Damage flash duration (ms)
const DAMAGE_FLASH_DURATION = 100;

export class BeaconManager {
  /**
   * @param {Phaser.Scene} scene - The game scene
   * @param {Function} random - Seeded random function
   */
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;

    // Beacon state
    this._beacons = [];          // array of placed beacon objects
    this._availableCount = 0;    // beacons available to place
    this._totalPlaced = 0;       // total placed this run
    this._lastLevelChecked = 0;  // track last level for earning beacons

    // Graphics layers -- zone radius circles below player, beacon sprites above
    this._gfx = scene.add.graphics().setDepth(6);        // pulsing radius + light beam
    this._beaconGfx = scene.add.graphics().setDepth(7);  // beacon body rendering

    // Plan 02: Territory system
    this._territories = [];       // array of { beacons: [b1, b2, b3], turretLastFired: [0, 0, 0] }
    this._territoryGfx = scene.add.graphics().setDepth(5); // below beacon radius (depth 6)
    this._turretBullets = [];     // manual bullet array for turret projectiles
    this._lastTerritoryDetect = 0; // throttle territory detection
    this._prevTerritoryKeys = new Set(); // track previous territory beacons for lost detection
    this._hpRegenAccum = 0;       // fractional HP regen accumulator

    // Repair state
    this._repairTarget = null;    // beacon being repaired
    this._repairProgress = 0;     // ms of continuous proximity

    // Attack warning state -- screen-edge warning when beacon is attacked
    this._attackWarnings = [];    // { x, y, timer }

    // Warning graphics -- fixed to camera (scrollFactor 0)
    this._warningGfx = scene.add.graphics().setDepth(200).setScrollFactor(0);

    // HUD notification state -- prevent spamming
    this._notificationShown = false;

    // Persistent HUD text showing available beacon count (top-right, camera-fixed)
    this._beaconHudText = scene.add.text(GAME.WIDTH - 20, 10, '', {
      fontFamily: 'Arial',
      fontSize: '18px',
      color: '#00ccff',
      stroke: '#000000',
      strokeThickness: 3,
    }).setOrigin(1, 0).setDepth(500).setScrollFactor(0).setVisible(false);
  }

  /**
   * Generate procedural textures for beacons and turret placeholder.
   * Called once during GameScene.create() before instantiation.
   * @param {Phaser.Scene} scene
   */
  static createTextures(scene) {
    const size = BEACON.SPRITE_SIZE;

    // Beacon base texture — prefer animated spritesheet > static Ludo > procedural
    if (!scene.textures.exists('beacon_base')) {
      if (scene.textures.exists('ludo_beacon_anim')) {
        // Animated spritesheet — flag for consumers to use add.sprite()
        scene._beaconUseAnim = true;
      } else if (scene.textures.exists('ludo_beacon')) {
        scene.textures.addImage(
          'beacon_base',
          scene.textures.get('ludo_beacon').source[0].image,
        );
      } else {
        const g = scene.add.graphics();

        // Narrow base (dark metallic)
        g.fillStyle(0x336666, 1);
        g.fillRect(size * 0.35, size * 0.55, size * 0.30, size * 0.45);

        // Mid-section (lighter metallic)
        g.fillStyle(0x448888, 1);
        g.fillRect(size * 0.30, size * 0.35, size * 0.40, size * 0.25);

        // Top node glow (cyan core)
        g.fillStyle(0x00ccff, 1);
        g.fillCircle(size * 0.5, size * 0.25, size * 0.18);

        // Inner bright core
        g.fillStyle(0xaaffff, 1);
        g.fillCircle(size * 0.5, size * 0.25, size * 0.08);

        g.generateTexture('beacon_base', size, size);
        g.destroy();
      }
    }

    // Turret texture — use Ludo beacon_turret if available, otherwise procedural 8x8
    if (!scene.textures.exists('beacon_turret')) {
      if (scene.textures.exists('ludo_beacon_turret')) {
        scene.textures.addImage(
          'beacon_turret',
          scene.textures.get('ludo_beacon_turret').source[0].image,
        );
      } else {
        const g = scene.add.graphics();
        g.fillStyle(0x44aacc, 1);
        g.fillRect(1, 1, 6, 6);
        g.fillStyle(0x88ddff, 1);
        g.fillCircle(4, 4, 2);
        g.generateTexture('beacon_turret', 8, 8);
        g.destroy();
      }
    }
  }

  /**
   * Main update loop -- check level milestones, detect territories, draw visuals,
   * apply zone effects, update turrets, update repair, draw warnings.
   * @param {number} time - Current game time in ms
   * @param {number} delta - Frame delta in ms
   */
  update(time, delta) {
    this._checkLevelMilestones();

    // Throttled territory detection (every 500ms, not every frame)
    if (time - this._lastTerritoryDetect >= TERRITORY_DETECT_INTERVAL) {
      this._lastTerritoryDetect = time;
      this._detectTerritories();
    }

    this._drawBeacons(time);
    this._drawTerritoryVisuals(time);
    this._updateZoneEffects();
    this._updateTerritoryEffects(time, delta);
    this._updateAutoTurrets(time, delta);
    this._drawBeaconHealthBars();
    this._updateRepair(time, delta);
    this._updateAttackWarnings(delta);
    this._updateBeaconHud();
  }

  // ── Beacon HUD hint ───────────────────────────────────────────────────────────

  /**
   * Show/hide persistent top-right HUD text: "V = Place Beacon (x{count})".
   * Visible only when the player has earned beacons but hasn't placed them all.
   */
  _updateBeaconHud() {
    if (!this._beaconHudText?.scene) return;

    if (this._availableCount > 0) {
      this._beaconHudText.setText(`V = Place Beacon (x${this._availableCount})`);
      this._beaconHudText.setVisible(true);
    } else {
      this._beaconHudText.setVisible(false);
    }
  }

  // ── Level milestones ──────────────────────────────────────────────────────────

  /**
   * Check if player reached a new level milestone and award a beacon.
   * Unlock at level 5, then every EARN_INTERVAL levels (8, 11, 14, ...).
   */
  _checkLevelMilestones() {
    const currentLevel = this.scene.xpManager?.level ?? 0;
    if (currentLevel <= this._lastLevelChecked) return;

    // Process all levels we may have skipped (e.g., multi-level gain)
    for (let lvl = this._lastLevelChecked + 1; lvl <= currentLevel; lvl++) {
      if (lvl < BEACON.UNLOCK_LEVEL) continue;

      // Level 5 is the first unlock, then every EARN_INTERVAL levels after
      const levelsAfterUnlock = lvl - BEACON.UNLOCK_LEVEL;
      if (levelsAfterUnlock % BEACON.EARN_INTERVAL === 0) {
        // Earn a beacon if we haven't hit the cap
        const canEarn = BEACON.MAX_BEACONS - this._totalPlaced - this._availableCount;
        if (canEarn > 0) {
          this._availableCount++;
          this._showBeaconNotification();

          DebugLogger.instance?.log('GAME',
            `BEACON_EARNED | level=${lvl} available=${this._availableCount} ` +
            `totalPlaced=${this._totalPlaced}`);
        }
      }
    }

    this._lastLevelChecked = currentLevel;
  }

  /**
   * Show a brief floating notification when a beacon becomes available.
   * Uses V key since B is taken by dev tools (skip-to-boss).
   */
  _showBeaconNotification() {
    const cam = this.scene.cameras.main;
    const screenX = cam.worldView.x + GAME.WIDTH / 2;
    const screenY = cam.worldView.y + GAME.HEIGHT - 100;

    this.scene.showFloatingText(screenX, screenY, 'BEACON AVAILABLE (V)', '#00ccff');
  }

  // ── Beacon placement ──────────────────────────────────────────────────────────

  /**
   * Place a beacon at the player's current position.
   * Called when player presses the placement key (V).
   */
  placeBeacon() {
    // Guard: no beacons available or at max capacity
    if (this._availableCount <= 0 || this._totalPlaced >= BEACON.MAX_BEACONS) return;

    const player = this.scene.player;
    if (!player?.active) return;

    const px = player.x;
    const py = player.y;

    // Guard: prevent stacking -- must be MIN_SPACING away from all existing beacons
    for (let i = 0; i < this._beacons.length; i++) {
      const b = this._beacons[i];
      if (b.isDestroyed) continue;
      const dx = px - b.x;
      const dy = py - b.y;
      if (dx * dx + dy * dy < BEACON.MIN_SPACING * BEACON.MIN_SPACING) return;
    }

    // Create beacon sprite — use animated spritesheet when available
    const useAnim = this.scene._beaconUseAnim && this.scene.anims.exists('anim_beacon');
    const bSpriteKey = useAnim ? 'ludo_beacon_anim' : 'beacon_base';
    const beaconSprite = useAnim
      ? this.scene.add.sprite(px, py, bSpriteKey, 0).setDepth(7)
      : this.scene.add.image(px, py, bSpriteKey).setDepth(7);
    if (useAnim) {
      beaconSprite.setDisplaySize(BEACON.SPRITE_SIZE, BEACON.SPRITE_SIZE);
      beaconSprite.play('anim_beacon');
    } else {
      const beaconTexW = beaconSprite.texture.source[0]?.width || BEACON.SPRITE_SIZE;
      if (beaconTexW > BEACON.SPRITE_SIZE) {
        beaconSprite.setDisplaySize(BEACON.SPRITE_SIZE, BEACON.SPRITE_SIZE);
      }
    }

    const beacon = {
      x: px,
      y: py,
      hp: BEACON.BEACON_HP,
      maxHP: BEACON.BEACON_HP,
      sprite: beaconSprite,
      placedAt: this.scene.time.now,
      isDestroyed: false,
    };

    this._beacons.push(beacon);
    this._availableCount--;
    this._totalPlaced++;

    // SFX: beacon placement sound
    if (this.scene.sound?.get('beacon_place')) {
      this.scene.sound.play('beacon_place', { volume: 0.4 });
    }

    // Camera flash (cyan, brief) to confirm placement
    this.scene.cameraFX?.flash(0x00ccff, 200, 0.15);

    DebugLogger.instance?.log('GAME',
      `BEACON_PLACED | pos=(${Math.round(px)},${Math.round(py)}) ` +
      `total=${this._totalPlaced} available=${this._availableCount}`);
  }

  // ── Territory detection ───────────────────────────────────────────────────────

  /**
   * Detect valid territory triangles from all combinations of 3 active beacons.
   * A beacon can only belong to ONE territory (first valid triangle wins).
   * Logs territory formation and loss events.
   */
  _detectTerritories() {
    const active = [];
    for (let i = 0; i < this._beacons.length; i++) {
      if (!this._beacons[i].isDestroyed) active.push(this._beacons[i]);
    }

    const newTerritories = [];
    const usedBeacons = new Set();
    const maxDistSq = BEACON.TERRITORY_DISTANCE * BEACON.TERRITORY_DISTANCE;

    // Check all combinations of 3 active beacons
    for (let i = 0; i < active.length - 2; i++) {
      if (usedBeacons.has(active[i])) continue;
      for (let j = i + 1; j < active.length - 1; j++) {
        if (usedBeacons.has(active[j])) continue;
        for (let k = j + 1; k < active.length; k++) {
          if (usedBeacons.has(active[k])) continue;

          const b1 = active[i], b2 = active[j], b3 = active[k];

          // Check all pairwise distances <= TERRITORY_DISTANCE
          const d12 = (b1.x - b2.x) ** 2 + (b1.y - b2.y) ** 2;
          const d13 = (b1.x - b3.x) ** 2 + (b1.y - b3.y) ** 2;
          const d23 = (b2.x - b3.x) ** 2 + (b2.y - b3.y) ** 2;

          if (d12 <= maxDistSq && d13 <= maxDistSq && d23 <= maxDistSq) {
            newTerritories.push({
              beacons: [b1, b2, b3],
              turretLastFired: [0, 0, 0],
            });
            usedBeacons.add(b1);
            usedBeacons.add(b2);
            usedBeacons.add(b3);
            break; // beacon k used, move on
          }
        }
        if (usedBeacons.has(active[j])) break; // beacon j used, move on
      }
    }

    // Build keys for old and new territories to detect formation/loss
    const newKeys = new Set();
    for (const t of newTerritories) {
      const key = t.beacons.map(b => `${Math.round(b.x)},${Math.round(b.y)}`).sort().join('|');
      newKeys.add(key);
    }

    // Log newly formed territories + SFX
    for (const key of newKeys) {
      if (!this._prevTerritoryKeys.has(key)) {
        // SFX: territory formation sound
        if (this.scene.sound?.get('beacon_territory')) {
          this.scene.sound.play('beacon_territory', { volume: 0.5 });
        }
        DebugLogger.instance?.log('GAME',
          `BEACON_TERRITORY_FORMED | beacons=${key} total=${newTerritories.length}`);
      }
    }

    // Log lost territories
    for (const key of this._prevTerritoryKeys) {
      if (!newKeys.has(key)) {
        DebugLogger.instance?.log('GAME',
          `BEACON_TERRITORY_LOST | beacons=${key} remaining=${newTerritories.length}`);
      }
    }

    // Preserve turretLastFired from matching old territories
    for (const nt of newTerritories) {
      const ntKey = nt.beacons.map(b => `${Math.round(b.x)},${Math.round(b.y)}`).sort().join('|');
      for (const ot of this._territories) {
        const otKey = ot.beacons.map(b => `${Math.round(b.x)},${Math.round(b.y)}`).sort().join('|');
        if (ntKey === otKey) {
          nt.turretLastFired = ot.turretLastFired;
          break;
        }
      }
    }

    this._territories = newTerritories;
    this._prevTerritoryKeys = newKeys;
  }

  // ── Territory visuals ─────────────────────────────────────────────────────────

  /**
   * Draw energy beams connecting territory beacons and territory fill tint.
   * @param {number} time - Current game time for animation
   */
  _drawTerritoryVisuals(time) {
    this._territoryGfx.clear();

    for (let t = 0; t < this._territories.length; t++) {
      const territory = this._territories[t];
      const [b1, b2, b3] = territory.beacons;

      // Oscillating alpha for energy beams (0.3 - 0.6)
      const beamAlpha = 0.3 + 0.15 * (1 + Math.sin(time * 0.002));

      // Draw energy beam lines connecting the 3 beacons
      this._territoryGfx.lineStyle(2, 0x00ccff, beamAlpha);
      this._territoryGfx.beginPath();
      this._territoryGfx.moveTo(b1.x, b1.y);
      this._territoryGfx.lineTo(b2.x, b2.y);
      this._territoryGfx.lineTo(b3.x, b3.y);
      this._territoryGfx.closePath();
      this._territoryGfx.strokePath();

      // Draw territory fill: semi-transparent cyan triangle
      this._territoryGfx.fillStyle(0x00ccff, 0.04);
      this._territoryGfx.fillTriangle(b1.x, b1.y, b2.x, b2.y, b3.x, b3.y);

      // Draw small energy particles along each beam line (simple parametric dots)
      const edges = [[b1, b2], [b2, b3], [b3, b1]];
      for (const [ea, eb] of edges) {
        // 2 particles per edge, sliding along over time
        for (let p = 0; p < 2; p++) {
          const baseT = (p * 0.5 + time * 0.0003) % 1.0;
          const px = ea.x + (eb.x - ea.x) * baseT;
          const py = ea.y + (eb.y - ea.y) * baseT;
          this._territoryGfx.fillStyle(0x88eeff, beamAlpha * 0.8);
          this._territoryGfx.fillCircle(px, py, 3);
        }
      }

      // Draw turret indicators at each beacon in the territory
      for (let i = 0; i < 3; i++) {
        const b = territory.beacons[i];
        // Small rotating square representing the turret
        const angle = time * 0.001 + i * 2.094; // 120 deg offset per turret
        const size = 4;
        this._territoryGfx.fillStyle(0x00ccff, 0.7);
        // Approximate rotated square with 4 corner points
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const cx = b.x;
        const cy = b.y - 14; // above beacon
        this._territoryGfx.fillTriangle(
          cx + cos * size - sin * size, cy + sin * size + cos * size,
          cx - cos * size - sin * size, cy - sin * size + cos * size,
          cx - cos * size + sin * size, cy - sin * size - cos * size,
        );
        this._territoryGfx.fillTriangle(
          cx + cos * size - sin * size, cy + sin * size + cos * size,
          cx - cos * size + sin * size, cy - sin * size - cos * size,
          cx + cos * size + sin * size, cy + sin * size - cos * size,
        );
      }
    }

    // Draw turret bullets
    for (let i = 0; i < this._turretBullets.length; i++) {
      const bullet = this._turretBullets[i];
      this._territoryGfx.fillStyle(0x00ccff, 0.9);
      this._territoryGfx.fillCircle(bullet.x, bullet.y, 3);
      // Small bright core
      this._territoryGfx.fillStyle(0xaaffff, 0.7);
      this._territoryGfx.fillCircle(bullet.x, bullet.y, 1.5);
    }
  }

  // ── Territory effects (XP, HP regen) ──────────────────────────────────────────

  /**
   * Apply territory effects: passive XP and HP regeneration when player is
   * inside any territory triangle.
   * @param {number} _time - Current game time (unused)
   * @param {number} delta - Frame delta in ms
   */
  _updateTerritoryEffects(_time, delta) {
    const player = this.scene.player;
    if (!player?.active) {
      this.scene.inTerritory = false;
      return;
    }

    const px = player.x;
    const py = player.y;
    let insideAny = false;

    for (let t = 0; t < this._territories.length; t++) {
      const [b1, b2, b3] = this._territories[t].beacons;
      if (this._pointInTriangle(px, py, b1.x, b1.y, b2.x, b2.y, b3.x, b3.y)) {
        insideAny = true;
        break;
      }
    }

    this.scene.inTerritory = insideAny;

    if (insideAny) {
      const deltaSec = delta / 1000;

      // Passive XP: TERRITORY_XP_RATE XP per second (1 XP/s)
      this.scene.xpManager?.addXP(BEACON.TERRITORY_XP_RATE * deltaSec, 'beaconTerritory');

      // HP regen: TERRITORY_HP_REGEN HP per second (1 HP / 3s = 0.333 HP/s)
      const maxHP = this.scene.playerMaxHP || 5;
      if ((this.scene.hp || 0) < maxHP) {
        this._hpRegenAccum += BEACON.TERRITORY_HP_REGEN * deltaSec;
        if (this._hpRegenAccum >= 1) {
          const heal = Math.floor(this._hpRegenAccum);
          this.scene.hp = Math.min((this.scene.hp || 0) + heal, maxHP);
          this._hpRegenAccum -= heal;
        }
      }
    }
  }

  // ── Auto-turrets ──────────────────────────────────────────────────────────────

  /**
   * Fire auto-turrets at nearby enemies and update turret bullet positions.
   * @param {number} time - Current game time
   * @param {number} delta - Frame delta in ms
   */
  _updateAutoTurrets(time, delta) {
    // Don't fire turrets during boss fights — the boss arena already handles containment
    // and turrets shooting at boss bullets creates confusing friendly-fire noise.
    if (this.scene.boss?.active) return; // BossManager.active = true while a boss fight is live

    const enemies = this.scene.enemies?.getChildren?.() || [];
    const deltaSec = delta / 1000;

    // Fire turrets from each territory beacon
    for (let t = 0; t < this._territories.length; t++) {
      const territory = this._territories[t];
      for (let i = 0; i < 3; i++) {
        const b = territory.beacons[i];

        // Check fire rate cooldown
        if (time - territory.turretLastFired[i] < BEACON.TURRET_FIRE_RATE) continue;

        // Find nearest active enemy within turret range
        const rangeSq = BEACON.TURRET_RANGE * BEACON.TURRET_RANGE;
        let nearestEnemy = null;
        let nearestDistSq = rangeSq;

        for (let e = 0; e < enemies.length; e++) {
          const enemy = enemies[e];
          if (!enemy.active) continue;
          const dx = enemy.x - b.x;
          const dy = enemy.y - b.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < nearestDistSq) {
            nearestDistSq = distSq;
            nearestEnemy = enemy;
          }
        }

        if (!nearestEnemy) continue;

        // Cap turret bullets to prevent accumulation
        if (this._turretBullets.length >= TURRET_BULLET_CAP) continue;

        // Create turret bullet toward enemy
        const angle = Math.atan2(nearestEnemy.y - b.y, nearestEnemy.x - b.x);
        this._turretBullets.push({
          x: b.x,
          y: b.y - 14, // fire from turret position (above beacon)
          vx: Math.cos(angle) * TURRET_BULLET_SPEED,
          vy: Math.sin(angle) * TURRET_BULLET_SPEED,
          damage: BEACON.TURRET_DAMAGE,
          age: 0,
          attackId: registerPlayerAttack(this.scene, 'ALLY_BEACON'),
        });

        territory.turretLastFired[i] = time;
      }
    }

    // Update all turret bullets: move, age, collision check
    for (let i = this._turretBullets.length - 1; i >= 0; i--) {
      const bullet = this._turretBullets[i];

      // Move
      bullet.x += bullet.vx * deltaSec;
      bullet.y += bullet.vy * deltaSec;
      bullet.age += delta;

      // Remove if max age exceeded
      if (bullet.age >= TURRET_BULLET_MAX_AGE) {
        this._turretBullets.splice(i, 1);
        continue;
      }

      // Collision check against enemies (distance < TURRET_BULLET_HIT_RADIUS)
      let hit = false;
      const hitRadiusSq = TURRET_BULLET_HIT_RADIUS * TURRET_BULLET_HIT_RADIUS;

      for (let e = 0; e < enemies.length; e++) {
        const enemy = enemies[e];
        if (!enemy.active) continue;

        const dx = bullet.x - enemy.x;
        const dy = bullet.y - enemy.y;
        if (dx * dx + dy * dy < hitRadiusSq) {
          // Apply damage
          const result = resolvePlayerDamage(this.scene, enemy, {
            weaponId: 'ALLY_BEACON', source: 'beacon-turret-projectile',
            attackId: bullet.attackId, finalDamage: bullet.damage,
            critEligible: false, allowLifeSteal: false,
          });
          if (!result.killed) {
            flashEnemy(this.scene, enemy, 0x00ccff, 50);
          }

          hit = true;
          break;
        }
      }

      if (hit) {
        this._turretBullets.splice(i, 1);
      }
    }
  }

  // ── Point-in-triangle utility ─────────────────────────────────────────────────

  /**
   * Test if point (px,py) lies inside triangle (ax,ay)-(bx,by)-(cx,cy).
   * Uses cross-product sign test (barycentric coordinate method).
   * @returns {boolean}
   */
  _pointInTriangle(px, py, ax, ay, bx, by, cx, cy) {
    const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
    const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
    const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
    const hasNeg = (d1 < 0) || (d2 < 0) || (d3 < 0);
    const hasPos = (d1 > 0) || (d2 > 0) || (d3 > 0);
    return !(hasNeg && hasPos);
  }

  // ── Beacon health bars ────────────────────────────────────────────────────────

  /**
   * Draw health bars above damaged beacons (only when HP < maxHP).
   * Red background, green fill proportional to HP/maxHP.
   */
  _drawBeaconHealthBars() {
    for (let i = 0; i < this._beacons.length; i++) {
      const b = this._beacons[i];
      if (b.isDestroyed) continue;
      if (b.hp >= b.maxHP) continue; // only show when damaged

      const barW = 40;
      const barH = 4;
      const barX = b.x - barW / 2;
      const barY = b.y - 24; // above beacon sprite

      // Red background
      this._gfx.fillStyle(0xff0000, 0.7);
      this._gfx.fillRect(barX, barY, barW, barH);

      // Green fill proportional to HP
      const fillW = (b.hp / b.maxHP) * barW;
      this._gfx.fillStyle(0x00ff00, 0.8);
      this._gfx.fillRect(barX, barY, fillW, barH);
    }
  }

  // ── Beacon damage + destruction ───────────────────────────────────────────────

  /**
   * Apply damage to a beacon. Flash red briefly, destroy if HP <= 0.
   * @param {Object} beacon - Beacon object from _beacons array
   * @param {number} amount - Damage amount
   */
  damageBeacon(beacon, amount) {
    if (beacon.isDestroyed) return;

    beacon.hp -= amount;

    // Flash beacon sprite red briefly
    if (beacon.sprite?.active) {
      beacon.sprite.setTint(0xff0000);
      this.scene.time.delayedCall(DAMAGE_FLASH_DURATION, () => {
        if (beacon.sprite?.active) beacon.sprite.clearTint();
      });
    }

    // Trigger attack warning at screen edge
    this._addAttackWarning(beacon.x, beacon.y);

    if (beacon.hp <= 0) {
      this._destroyBeacon(beacon);
    }
  }

  /**
   * Destroy a beacon: mark destroyed, remove sprite, recalculate territories.
   * @param {Object} beacon
   */
  _destroyBeacon(beacon) {
    beacon.isDestroyed = true;
    beacon.hp = 0;

    // Remove beacon sprite
    if (beacon.sprite?.active) {
      beacon.sprite.destroy();
      beacon.sprite = null;
    }

    // SFX: beacon destroyed sound
    if (this.scene.sound?.get('beacon_destroyed')) {
      this.scene.sound.play('beacon_destroyed', { volume: 0.5 });
    }

    // Camera shake (small)
    this.scene.cameras.main.shake(200, 0.005);

    // Small explosion visual
    this.scene.explosions?.play(beacon.x, beacon.y, 'enemy_explosion', 9, 0.12);

    // Recalculate territories (any territory containing this beacon is dissolved)
    this._detectTerritories();

    // Reset repair if this was the repair target
    if (this._repairTarget === beacon) {
      this._repairTarget = null;
      this._repairProgress = 0;
    }

    // Count remaining active beacons
    const remaining = this._beacons.filter(b => !b.isDestroyed).length;

    DebugLogger.instance?.log('GAME',
      `BEACON_DESTROYED | pos=(${Math.round(beacon.x)},${Math.round(beacon.y)}) ` +
      `wave=${this.scene.waveManager?.currentWave ?? '?'} remaining=${remaining}`);
  }

  // ── Player repair mechanic ────────────────────────────────────────────────────

  /**
   * Check if player is near a damaged beacon and handle repair progress.
   * After REPAIR_DURATION ms of continuous proximity, restore to full HP.
   * @param {number} _time - Unused
   * @param {number} delta - Frame delta in ms
   */
  _updateRepair(_time, delta) {
    const player = this.scene.player;
    if (!player?.active) {
      this._repairTarget = null;
      this._repairProgress = 0;
      return;
    }

    const px = player.x;
    const py = player.y;
    const repairRadiusSq = BEACON.REPAIR_RADIUS * BEACON.REPAIR_RADIUS;

    // Find nearest damaged beacon within repair radius
    let closestDamaged = null;
    let closestDistSq = repairRadiusSq;

    for (let i = 0; i < this._beacons.length; i++) {
      const b = this._beacons[i];
      if (b.isDestroyed || b.hp >= b.maxHP) continue;

      const dx = px - b.x;
      const dy = py - b.y;
      const distSq = dx * dx + dy * dy;
      if (distSq < closestDistSq) {
        closestDistSq = distSq;
        closestDamaged = b;
      }
    }

    if (closestDamaged) {
      // Same target as before -- accumulate progress
      if (this._repairTarget === closestDamaged) {
        this._repairProgress += delta;

        // Draw repair progress bar (thin blue bar)
        const barW = 40;
        const barH = 3;
        const barX = closestDamaged.x - barW / 2;
        const barY = closestDamaged.y - 30;
        const pct = Math.min(this._repairProgress / BEACON.REPAIR_DURATION, 1);

        this._gfx.fillStyle(0x0044aa, 0.5);
        this._gfx.fillRect(barX, barY, barW, barH);
        this._gfx.fillStyle(0x4488ff, 0.8);
        this._gfx.fillRect(barX, barY, barW * pct, barH);

        // Show "REPAIRING..." text
        // Use floating text if not already showing (throttle via repair target)
        if (this._repairProgress < delta * 2) {
          this.scene.showFloatingText?.(closestDamaged.x, closestDamaged.y - 40,
            'REPAIRING...', '#4488ff');
        }

        // Complete repair after REPAIR_DURATION
        if (this._repairProgress >= BEACON.REPAIR_DURATION) {
          const hpRestored = closestDamaged.maxHP - closestDamaged.hp;
          closestDamaged.hp = closestDamaged.maxHP;
          this._repairTarget = null;
          this._repairProgress = 0;

          this.scene.showFloatingText?.(closestDamaged.x, closestDamaged.y - 40,
            'BEACON REPAIRED!', '#00ff88');

          DebugLogger.instance?.log('GAME',
            `BEACON_REPAIRED | pos=(${Math.round(closestDamaged.x)},${Math.round(closestDamaged.y)}) ` +
            `hpRestored=${hpRestored}`);
        }
      } else {
        // New target -- start repair
        this._repairTarget = closestDamaged;
        this._repairProgress = 0;
      }
    } else {
      // Player moved out of range -- reset repair progress
      this._repairTarget = null;
      this._repairProgress = 0;
    }
  }

  // ── Attack warning indicators ─────────────────────────────────────────────────

  /**
   * Add a screen-edge attack warning pointing toward the attacked beacon.
   * @param {number} bx - Beacon world X
   * @param {number} by - Beacon world Y
   */
  _addAttackWarning(bx, by) {
    // Limit to avoid spam
    if (this._attackWarnings.length >= 3) return;
    this._attackWarnings.push({ x: bx, y: by, timer: ATTACK_WARNING_DURATION });
  }

  /**
   * Update and draw attack warning indicators at screen edge.
   * @param {number} delta - Frame delta in ms
   */
  _updateAttackWarnings(delta) {
    this._warningGfx.clear();

    if (this._attackWarnings.length === 0) return;

    const cam = this.scene.cameras.main;
    const wv = cam.worldView;
    const centerX = GAME.WIDTH / 2;
    const centerY = GAME.HEIGHT / 2;

    for (let i = this._attackWarnings.length - 1; i >= 0; i--) {
      const w = this._attackWarnings[i];
      w.timer -= delta;

      if (w.timer <= 0) {
        this._attackWarnings.splice(i, 1);
        continue;
      }

      // Calculate direction from screen center to beacon (in screen space)
      const screenBX = w.x - wv.x;
      const screenBY = w.y - wv.y;
      const angle = Math.atan2(screenBY - centerY, screenBX - centerX);

      // Position the indicator at screen edge
      const margin = 30;
      const edgeX = Math.max(margin, Math.min(GAME.WIDTH - margin,
        centerX + Math.cos(angle) * (GAME.WIDTH / 2 - margin)));
      const edgeY = Math.max(margin, Math.min(GAME.HEIGHT - margin,
        centerY + Math.sin(angle) * (GAME.HEIGHT / 2 - margin)));

      // Flash alpha
      const alpha = 0.6 + 0.3 * Math.sin(w.timer * 0.01);

      // Draw red exclamation "!" indicator
      this._warningGfx.fillStyle(0xff0000, alpha);
      this._warningGfx.fillCircle(edgeX, edgeY, 10);
      this._warningGfx.fillStyle(0xffffff, alpha);
      // Simple "!" using small rectangles
      this._warningGfx.fillRect(edgeX - 1.5, edgeY - 6, 3, 8);
      this._warningGfx.fillRect(edgeX - 1.5, edgeY + 4, 3, 3);
    }
  }

  // ── Beacon visuals ────────────────────────────────────────────────────────────

  /**
   * Draw all placed beacons with pulsing radius circles and light beams.
   * @param {number} time - Current game time for animation
   */
  _drawBeacons(time) {
    this._gfx.clear();
    this._beaconGfx.clear();

    for (let i = 0; i < this._beacons.length; i++) {
      const b = this._beacons[i];
      if (b.isDestroyed) continue;

      // Pulsing alpha for radius circle: oscillate between 0.08 and 0.15
      const pulseT = Math.sin(time * BEACON.PULSE_SPEED);
      const radiusAlpha = 0.08 + 0.035 * (1 + pulseT); // maps sin to 0.08-0.15

      // Draw pulsing radius circle
      this._gfx.fillStyle(0x00ccff, radiusAlpha);
      this._gfx.fillCircle(b.x, b.y, BEACON.ZONE_RADIUS);

      // Draw radius circle border (slightly brighter)
      this._gfx.lineStyle(1.5, 0x00ccff, radiusAlpha + 0.08);
      this._gfx.strokeCircle(b.x, b.y, BEACON.ZONE_RADIUS);

      // Draw upward light beam from beacon top
      const beamAlpha = 0.25 + 0.1 * pulseT;
      this._gfx.lineStyle(2, 0x00ccff, beamAlpha);
      this._gfx.beginPath();
      this._gfx.moveTo(b.x, b.y);
      this._gfx.lineTo(b.x, b.y - BEACON.LIGHT_BEAM_HEIGHT);
      this._gfx.strokePath();

      // Draw small glow at beacon top node (additive feel)
      const glowAlpha = 0.3 + 0.1 * pulseT;
      this._gfx.fillStyle(0x00ccff, glowAlpha);
      this._gfx.fillCircle(b.x, b.y - BEACON.LIGHT_BEAM_HEIGHT * 0.1, 6);

      // Brighter inner core
      this._gfx.fillStyle(0xaaffff, glowAlpha * 0.6);
      this._gfx.fillCircle(b.x, b.y - BEACON.LIGHT_BEAM_HEIGHT * 0.1, 3);
    }
  }

  // ── Zone effects ──────────────────────────────────────────────────────────────

  /**
   * Apply zone effects based on player proximity to any active beacon.
   * Sets scene-level properties read by WeaponManager/WaveManager (zero coupling).
   */
  _updateZoneEffects() {
    const player = this.scene.player;
    if (!player?.active) {
      this.scene.beaconDamageBoost = 0;
      this.scene.beaconSpawnReduction = 0;
      return;
    }

    const px = player.x;
    const py = player.y;
    const r2 = BEACON.ZONE_RADIUS * BEACON.ZONE_RADIUS;
    let inZone = false;

    for (let i = 0; i < this._beacons.length; i++) {
      const b = this._beacons[i];
      if (b.isDestroyed) continue;
      const dx = px - b.x;
      const dy = py - b.y;
      if (dx * dx + dy * dy <= r2) {
        inZone = true;
        break;
      }
    }

    if (inZone) {
      this.scene.beaconDamageBoost = BEACON.DAMAGE_BOOST;
      this.scene.beaconSpawnReduction = BEACON.SPAWN_REDUCTION;
    } else {
      this.scene.beaconDamageBoost = 0;
      this.scene.beaconSpawnReduction = 0;
    }
  }

  // ── Public API ────────────────────────────────────────────────────────────────

  /**
   * Return array of active (non-destroyed) beacons for minimap and territory queries.
   * @returns {Array} Active beacon objects with {x, y, hp, maxHP, isDestroyed}
   */
  getBeacons() {
    return this._beacons.filter(b => !b.isDestroyed);
  }

  /**
   * Get nearest active beacon to a position. Used by WaveManager for enemy targeting.
   * @param {number} x
   * @param {number} y
   * @returns {Object|null} Nearest active beacon or null
   */
  getNearestBeacon(x, y) {
    let nearest = null;
    let nearestDistSq = Infinity;

    for (let i = 0; i < this._beacons.length; i++) {
      const b = this._beacons[i];
      if (b.isDestroyed) continue;
      const dx = x - b.x;
      const dy = y - b.y;
      const distSq = dx * dx + dy * dy;
      if (distSq < nearestDistSq) {
        nearestDistSq = distSq;
        nearest = b;
      }
    }

    return nearest;
  }

  /**
   * Return count of beacons available to place.
   * @returns {number}
   */
  getAvailableCount() {
    return this._availableCount;
  }

  /**
   * Check if the player is currently inside any beacon zone.
   * @returns {boolean}
   */
  isPlayerInAnyZone() {
    return (this.scene.beaconDamageBoost || 0) > 0;
  }

  /**
   * Get total placed beacon count.
   * @returns {number}
   */
  getTotalPlaced() {
    return this._totalPlaced;
  }

  /**
   * Get current territories array. Used by dev tools for status dump.
   * @returns {Array}
   */
  getTerritories() {
    return this._territories;
  }

  /**
   * Get turret bullet count. Used by dev tools.
   * @returns {number}
   */
  getTurretBulletCount() {
    return this._turretBullets.length;
  }

  /**
   * Check if player is currently inside any territory.
   * @returns {boolean}
   */
  isPlayerInTerritory() {
    return this.scene.inTerritory || false;
  }

  /**
   * Clean up all beacon sprites, graphics objects, and reset scene properties.
   */
  destroy() {
    // Destroy all beacon sprites
    for (let i = 0; i < this._beacons.length; i++) {
      const b = this._beacons[i];
      if (b.sprite) {
        b.sprite.destroy();
        b.sprite = null;
      }
    }
    this._beacons = [];
    this._territories = [];
    this._turretBullets = [];
    this._attackWarnings = [];

    // Destroy graphics layers
    if (this._gfx) {
      this._gfx.destroy();
      this._gfx = null;
    }
    if (this._beaconGfx) {
      this._beaconGfx.destroy();
      this._beaconGfx = null;
    }
    if (this._territoryGfx) {
      this._territoryGfx.destroy();
      this._territoryGfx = null;
    }
    if (this._warningGfx) {
      this._warningGfx.destroy();
      this._warningGfx = null;
    }
    if (this._beaconHudText) {
      this._beaconHudText.destroy();
      this._beaconHudText = null;
    }

    // Reset scene-level properties
    if (this.scene) {
      this.scene.beaconDamageBoost = 0;
      this.scene.beaconSpawnReduction = 0;
      this.scene.inTerritory = false;
    }
  }
}
