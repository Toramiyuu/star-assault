/**
 * CompanionManager.js -- Companion ship lifecycle manager.
 *
 * Implements the second half of System 6 (phase-c-prompt.md):
 *   1. Recruitment: 'distressRescueComplete' event triggers addCompanion()
 *   2. Formation: companions follow player at 200px offset (NOT orbital like drones)
 *   3. Auto-fire: each companion shoots nearest enemy every 1-2s
 *   4. Health: per-companion HP (100), damaged by enemies/boss AoE/solar flares
 *   5. Destruction: explosion VFX + log when HP reaches 0
 *
 * KEY DIFFERENCE from DroneManager:
 *   - Drones ORBIT at 150px radius with 60s timer (crafting reward)
 *   - Companions FOLLOW in formation at 200px offset, persist until destroyed (rescue reward)
 *
 * Phase 35 Plan 02 — completes System 6 (Distress Signal / Escorts).
 */

import { DISTRESS } from '../config/constants.js';
import { DebugLogger } from './DebugLogger.js';
import { flashEnemy } from '../utils/CombatUtils.js';
import { registerPlayerAttack, resolvePlayerDamage } from './CombatResolver.js';
import { getRunStream } from './RunRngService.js';

// Weapon type -> tint color mapping for companion visual identity
const WEAPON_TINTS = {
  pulse:  0x44ccff,  // cyan
  spread: 0x44ff44,  // green
  laser:  0xff4444,  // red
  seeker: 0xffaa00,  // orange
  plasma: 0xff44ff,  // purple
};
const DEFAULT_TINT = 0xcccccc;

// Bullet physics constants (slightly higher than drones — companions are bigger investment)
const BULLET_SPEED = 500;          // px/s
const BULLET_LIFETIME = 1500;      // ms before auto-destroy
const BULLET_HIT_RADIUS = 22;      // px distance check for hit
const BULLET_DAMAGE = 20;          // base damage per hit (drones do 15)
const MAX_BULLETS_PER_COMPANION = 3;
const COMPANION_FIRE_RANGE = 500;  // px max targeting distance

// Companion health constants
const COMPANION_MAX_HP = 100;
const ENEMY_CONTACT_DAMAGE = 1;    // HP per hit from normal enemies
const ENEMY_CONTACT_RADIUS = 40;   // px — collision check radius
const ENEMY_CONTACT_COOLDOWN = 500; // ms between damage per enemy
const BOSS_AOE_DAMAGE = 30;        // HP per boss AoE hit
const SOLAR_FLARE_DAMAGE = 50;     // HP per solar flare hit

// Health bar rendering
const HEALTH_BAR_WIDTH = 30;
const HEALTH_BAR_HEIGHT = 3;
const HEALTH_BAR_OFFSET_Y = 22;    // below companion sprite

// Formation offsets (relative to player) — rotated by facing angle
// Each sub-array entry: [dx, dy]
const FORMATIONS = {
  1: [[0, 200]],                                           // 1 companion: directly behind
  2: [[-150, 180], [150, 180]],                           // 2: left-back, right-back
  3: [[-180, 150], [0, 220], [180, 150]],                 // 3: left, center-back, right
};

export class CompanionManager {
  /**
   * @param {Phaser.Scene} scene -- the GameScene instance
   */
  constructor(scene) {
    this.scene = scene;
    this.random = getRunStream(scene, 'companions/rescued');
    this.randomInt = this.random.int?.bind(this.random)
      || ((min, max) => min + Math.floor(this.random() * (max - min + 1)));

    /** @type {Object[]} Active companion data objects */
    this.companions = [];

    /** @type {Object[]} Active companion bullets */
    this.bullets = [];

    // Graphics object for companion health bars (cleared each frame)
    this._healthGfx = scene.add.graphics().setDepth(50);

    // Listen for distress rescue complete event from DistressManager
    this._onRescueComplete = (data) => this.addCompanion(data);
    scene.events.on('distressRescueComplete', this._onRescueComplete);

    // Listen for boss AoE damage events
    this._onBossAoE = () => this._applyBossAoEDamage();
    scene.events.on('bossAoEDamage', this._onBossAoE);

    // Listen for solar flare sweep events
    this._onSolarFlare = () => this._applySolarFlareDamage();
    scene.events.on('solarFlareSweep', this._onSolarFlare);
  }

  // ── Procedural texture generation (call once in GameScene.create) ──────────

  /**
   * Generate a 28x28 procedural companion ship texture and a 5x5 companion bullet.
   * Uses Graphics API — no external assets needed.
   *
   * @param {Phaser.Scene} scene
   */
  static createTextures(scene) {
    // Companion ship — prefer animated spritesheet > static Ludo > procedural
    if (!scene.textures.exists('companion_ship')) {
      if (scene.textures.exists('ludo_companion_anim')) {
        // Animated spritesheet available — flag for consumers to use add.sprite()
        scene._companionUseAnim = true;
      } else if (scene.textures.exists('ludo_companion')) {
        scene.textures.addImage(
          'companion_ship',
          scene.textures.get('ludo_companion').source[0].image,
        );
      } else {
        const size = 28;
        const gfx = scene.add.graphics();

        // Hull body — sleek diamond/arrow shape
        gfx.fillStyle(0xffffff, 1);
        gfx.beginPath();
        gfx.moveTo(14, 2);    // nose
        gfx.lineTo(24, 12);   // right wing
        gfx.lineTo(20, 24);   // right engine
        gfx.lineTo(14, 20);   // tail center
        gfx.lineTo(8, 24);    // left engine
        gfx.lineTo(4, 12);    // left wing
        gfx.closePath();
        gfx.fillPath();

        // Engine glow at rear
        gfx.fillStyle(0x44aaff, 0.9);
        gfx.fillCircle(10, 23, 3);
        gfx.fillCircle(18, 23, 3);

        // Cockpit accent
        gfx.fillStyle(0xaaddff, 0.7);
        gfx.fillCircle(14, 10, 3);

        gfx.generateTexture('companion_ship', size, size);
        gfx.destroy();
      }
    }

    // 5x5 companion bullet — bright circle, slightly larger than drone bullets (4x4)
    if (!scene.textures.exists('companion_bullet')) {
      const bSize = 5;
      const gfx = scene.add.graphics();
      gfx.fillStyle(0xffffff, 1);
      gfx.fillCircle(bSize / 2, bSize / 2, bSize / 2);
      gfx.generateTexture('companion_bullet', bSize, bSize);
      gfx.destroy();
    }
  }

  // ── Companion recruitment ─────────────────────────────────────────────────

  /**
   * Add a new companion from a rescued NPC ship.
   * Enforces max 3 cap, plays recruitment animation.
   *
   * @param {Object} data -- { weaponType, x, y }
   */
  addCompanion(data) {
    const scene = this.scene;
    const { weaponType, x, y } = data;

    // Enforce max companion cap
    if (this.companions.length >= DISTRESS.COMPANION_MAX) {
      DebugLogger.instance?.log('GAME',
        `DISTRESS_COMPANION_MAX: tried=${weaponType} active=${this.companions.length}`);
      return;
    }

    const player = scene.player;
    if (!player?.active) return;

    const tint = WEAPON_TINTS[weaponType] || DEFAULT_TINT;

    // Destroy the NPC sprite if it was passed (NPC transforms into companion)
    if (data.npcSprite?.active) {
      data.npcSprite.destroy();
    }

    // Create companion sprite at NPC's last position.
    // Use animated spritesheet when available, otherwise static image.
    const useAnim = scene._companionUseAnim && scene.anims.exists('anim_companion');
    const compSpriteKey = useAnim ? 'ludo_companion_anim' : 'companion_ship';
    const sprite = useAnim
      ? scene.add.sprite(x, y, compSpriteKey, 0)
      : scene.add.image(x, y, compSpriteKey);
    sprite
      .setTint(tint)
      .setDepth(25)
      .setScale(0); // starts at 0 for recruitment tween
    if (useAnim) {
      sprite.setDisplaySize(28, 28); // anim frame -> 28px display
      sprite.play('anim_companion');
    }
    const compBaseScale = useAnim
      ? sprite.scaleX
      : Math.min(1.0, 28 / (sprite.texture.source[0]?.width || 28));

    // Build companion data object
    const companion = {
      sprite,
      weaponType,
      hp: COMPANION_MAX_HP,
      maxHP: COMPANION_MAX_HP,
      fireInterval: this.randomInt(1000, 2000),
      lastFireTime: 0,
      bulletCount: 0,
      formationIndex: this.companions.length,
      tint,
      // Per-enemy damage cooldown tracking (prevent rapid damage stacking)
      _enemyDamageCooldowns: new Map(),
    };

    this.companions.push(companion);

    // Recalculate all formation indices
    this._redistributeFormation();

    // ── Recruitment animation ──

    // a. Scale tween 0 -> baseScale with Bounce ease
    scene.tweens.add({
      targets: sprite,
      scaleX: compBaseScale,
      scaleY: compBaseScale,
      duration: 500,
      ease: 'Bounce.easeOut',
    });

    // b. Camera flash (green, 100ms)
    scene.cameraFX?.flash(100, 68, 255, 68);

    // c. Particle burst (10 particles matching tint)
    if (scene.particles) {
      scene.particles.burst(x, y, {
        texture: 'particle_circle',
        count: 10,
        lifespan: { min: 250, max: 400 },
        speed: { min: 60, max: 150 },
        scale: { start: 0.4, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: [tint],
        angle: { min: 0, max: 360 },
      });
    }

    // d. "ESCORT JOINED!" floating text
    const txt = scene.add.text(x, y - 40, 'ESCORT JOINED!', {
      fontSize: '18px',
      fontFamily: 'Arial Black, Arial',
      color: '#' + tint.toString(16).padStart(6, '0'),
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
    })
      .setOrigin(0.5)
      .setDepth(60);

    scene.tweens.add({
      targets: txt,
      y: txt.y - 50,
      alpha: 0,
      duration: 1200,
      ease: 'Power2',
      onComplete: () => txt.destroy(),
    });

    // Log recruitment
    DebugLogger.instance?.log('GAME',
      `DISTRESS_COMPANION_JOINED: weapon=${weaponType} total=${this.companions.length}`);
  }

  // ── Formation calculation ─────────────────────────────────────────────────

  /**
   * Get the formation offset for a companion based on total count and index.
   * Offsets are relative to player, rotated by scene.facingAngle.
   *
   * @param {number} index -- companion's formation index
   * @returns {{ x: number, y: number }} world-space offset from player
   * @private
   */
  _getFormationOffset(index) {
    const count = this.companions.length;
    const formation = FORMATIONS[count] || FORMATIONS[3];
    const offset = formation[index] || [0, 200];

    // Rotate offset by player facing angle
    const angle = this.scene.facingAngle || -Math.PI / 2;
    // Formation is designed with "behind" = positive Y, so rotate relative to facing
    const cos = Math.cos(angle + Math.PI / 2); // add 90 deg because facing is ship-forward
    const sin = Math.sin(angle + Math.PI / 2);
    return {
      x: offset[0] * cos - offset[1] * sin,
      y: offset[0] * sin + offset[1] * cos,
    };
  }

  /**
   * Redistribute formation indices after add/remove.
   * @private
   */
  _redistributeFormation() {
    for (let i = 0; i < this.companions.length; i++) {
      this.companions[i].formationIndex = i;
    }
  }

  // ── Per-frame update ──────────────────────────────────────────────────────

  /**
   * Update all active companions: formation following, enemy damage,
   * health bars, auto-fire. Also updates companion bullets.
   *
   * @param {number} time -- Phaser scene time (ms)
   * @param {number} delta -- ms since last frame
   */
  update(time, delta) {
    const player = this.scene.player;
    if (!player?.active) return;

    this._healthGfx.clear();

    // Update companions (reverse iteration for safe splice)
    for (let i = this.companions.length - 1; i >= 0; i--) {
      const comp = this.companions[i];

      // Guard: sprite destroyed externally
      if (!comp.sprite?.active) {
        this.companions.splice(i, 1);
        this._redistributeFormation();
        continue;
      }

      // Calculate target position from player + formation offset
      const offset = this._getFormationOffset(comp.formationIndex);
      const targetX = player.x + offset.x;
      const targetY = player.y + offset.y;

      // Lerp toward target (0.06 — slightly slower than drones for smoother following)
      comp.sprite.x += (targetX - comp.sprite.x) * 0.06;
      comp.sprite.y += (targetY - comp.sprite.y) * 0.06;

      // Rotate companion sprite to face movement direction
      const dx = targetX - comp.sprite.x;
      const dy = targetY - comp.sprite.y;
      if (dx * dx + dy * dy > 4) { // only rotate if actually moving
        comp.sprite.setRotation(Math.atan2(dy, dx) - Math.PI / 2);
      }

      // Check enemy contact damage (1 HP per hit, 500ms cooldown per enemy)
      this._checkEnemyDamage(comp, time);

      // HP check — destroy if dead
      if (comp.hp <= 0) {
        this._destroyCompanion(comp, i);
        continue;
      }

      // Draw health bar (only when damaged)
      if (comp.hp < comp.maxHP) {
        this._drawHealthBar(comp);
      }

      // Auto-fire at nearest enemy
      if (time - comp.lastFireTime >= comp.fireInterval) {
        this._tryFire(comp, time);
      }
    }

    // Update companion bullets (movement + hit detection)
    this._updateBullets(time, delta);
  }

  // ── Enemy contact damage ──────────────────────────────────────────────────

  /**
   * Check proximity to all active enemies and apply contact damage.
   * Uses per-enemy cooldown to prevent rapid stacking.
   *
   * @param {Object} comp -- companion data object
   * @param {number} time -- current scene time
   * @private
   */
  _checkEnemyDamage(comp, time) {
    const enemies = this.scene.enemies?.getChildren();
    if (!enemies) return;

    for (let j = 0; j < enemies.length; j++) {
      const e = enemies[j];
      if (!e.active) continue;

      const dx = e.x - comp.sprite.x;
      const dy = e.y - comp.sprite.y;
      const distSq = dx * dx + dy * dy;

      if (distSq < ENEMY_CONTACT_RADIUS * ENEMY_CONTACT_RADIUS) {
        // Check per-enemy cooldown
        const enemyId = e.getData('spawnTime') || j; // unique-ish per enemy
        const lastDamageTime = comp._enemyDamageCooldowns.get(enemyId) || 0;

        if (time - lastDamageTime >= ENEMY_CONTACT_COOLDOWN) {
          comp.hp -= ENEMY_CONTACT_DAMAGE;
          comp._enemyDamageCooldowns.set(enemyId, time);

          // Brief red flash on companion
          comp.sprite.setTint(0xff4444);
          this.scene.time.delayedCall(80, () => {
            if (comp.sprite?.active) comp.sprite.setTint(comp.tint);
          });
        }
      }
    }

    // Cleanup stale cooldown entries (prevent memory leak over long runs)
    if (comp._enemyDamageCooldowns.size > 50) {
      const cutoff = time - ENEMY_CONTACT_COOLDOWN * 2;
      for (const [k, v] of comp._enemyDamageCooldowns) {
        if (v < cutoff) comp._enemyDamageCooldowns.delete(k);
      }
    }
  }

  // ── Boss AoE / solar flare damage ─────────────────────────────────────────

  /**
   * Apply boss AoE damage to all active companions.
   * Called via 'bossAoEDamage' event.
   * @private
   */
  _applyBossAoEDamage() {
    for (const comp of this.companions) {
      if (comp.sprite?.active) {
        comp.hp -= BOSS_AOE_DAMAGE;

        // Red flash feedback
        comp.sprite.setTint(0xff4444);
        this.scene.time.delayedCall(100, () => {
          if (comp.sprite?.active) comp.sprite.setTint(comp.tint);
        });
      }
    }
  }

  /**
   * Apply solar flare damage to all active companions.
   * Called via 'solarFlareSweep' event.
   * @private
   */
  _applySolarFlareDamage() {
    for (const comp of this.companions) {
      if (comp.sprite?.active) {
        comp.hp -= SOLAR_FLARE_DAMAGE;

        // Orange flash feedback
        comp.sprite.setTint(0xff8800);
        this.scene.time.delayedCall(100, () => {
          if (comp.sprite?.active) comp.sprite.setTint(comp.tint);
        });
      }
    }
  }

  // ── Companion destruction ─────────────────────────────────────────────────

  /**
   * Destroy a companion with explosion VFX, camera shake, and cleanup.
   *
   * @param {Object} comp -- companion data object
   * @param {number} index -- position in this.companions array
   * @private
   */
  _destroyCompanion(comp, index) {
    const scene = this.scene;
    const { x, y } = comp.sprite;

    // Remove from array immediately
    this.companions.splice(index, 1);

    // Explosion particles (12 red/orange particles)
    if (scene.particles) {
      scene.particles.burst(x, y, {
        texture: 'particle_circle',
        count: 12,
        lifespan: { min: 200, max: 400 },
        speed: { min: 60, max: 160 },
        scale: { start: 0.5, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: [0xff4444, 0xff8800],
        angle: { min: 0, max: 360 },
      });
    }

    // Camera shake (subtle — 0.01 intensity)
    scene.cameras.main.shake(200, 0.01);

    // Explosion VFX
    scene.explosions?.play(x, y, 'cp_ufo_expl', 8, 0.12);

    // Destroy sprite
    if (comp.sprite?.active) comp.sprite.destroy();

    // Redistribute formation for remaining companions
    this._redistributeFormation();

    DebugLogger.instance?.log('GAME',
      `DISTRESS_COMPANION_DESTROYED: weapon=${comp.weaponType} remaining=${this.companions.length}`);
  }

  // ── Health bar rendering ──────────────────────────────────────────────────

  /**
   * Draw a small health bar below a companion sprite.
   * Red background, green fill proportional to HP/maxHP.
   *
   * @param {Object} comp -- companion data object
   * @private
   */
  _drawHealthBar(comp) {
    const x = comp.sprite.x - HEALTH_BAR_WIDTH / 2;
    const y = comp.sprite.y + HEALTH_BAR_OFFSET_Y;
    const ratio = Math.max(0, comp.hp / comp.maxHP);

    // Background (dark)
    this._healthGfx.fillStyle(0x000000, 0.6);
    this._healthGfx.fillRoundedRect(
      x - 1, y - 1,
      HEALTH_BAR_WIDTH + 2, HEALTH_BAR_HEIGHT + 2,
      1
    );

    // Fill (green -> yellow -> red based on ratio)
    const color = ratio > 0.5 ? 0x44cc44 : ratio > 0.25 ? 0xcccc44 : 0xff4444;
    this._healthGfx.fillStyle(color, 0.9);
    if (ratio > 0.02) {
      this._healthGfx.fillRoundedRect(
        x, y,
        HEALTH_BAR_WIDTH * ratio, HEALTH_BAR_HEIGHT,
        1
      );
    }
  }

  // ── Weapon firing ─────────────────────────────────────────────────────────

  /**
   * Attempt to fire a bullet from a companion at the nearest active enemy.
   * Respects per-companion bullet cap.
   *
   * @param {Object} comp -- companion data object
   * @param {number} time -- current scene time
   * @private
   */
  _tryFire(comp, time) {
    const scene = this.scene;

    // Enforce per-companion bullet cap
    if (comp.bulletCount >= MAX_BULLETS_PER_COMPANION) return;

    // Find nearest alive enemy within firing range
    const enemies = scene.enemies?.getChildren?.() || [];
    let nearest = null;
    let nearestDistSq = COMPANION_FIRE_RANGE * COMPANION_FIRE_RANGE;

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.active) continue;

      const dx = e.x - comp.sprite.x;
      const dy = e.y - comp.sprite.y;
      const distSq = dx * dx + dy * dy;

      if (distSq < nearestDistSq) {
        nearestDistSq = distSq;
        nearest = e;
      }
    }

    // No target in range — skip this fire cycle
    if (!nearest) return;

    // Calculate firing angle toward target
    const angle = Math.atan2(nearest.y - comp.sprite.y, nearest.x - comp.sprite.x);

    // Create bullet image
    const img = scene.add.image(comp.sprite.x, comp.sprite.y, 'companion_bullet')
      .setTint(comp.tint)
      .setDepth(22)
      .setBlendMode(Phaser.BlendModes.ADD);

    const bullet = {
      image: img,
      vx: Math.cos(angle) * BULLET_SPEED,
      vy: Math.sin(angle) * BULLET_SPEED,
      spawnTime: time,
      tint: comp.tint,
      sourceCompanion: comp,
      attackId: registerPlayerAttack(this.scene, 'ALLY_COMPANION'),
    };

    comp.bulletCount++;
    this.bullets.push(bullet);

    // Randomize next fire interval for organic feel
    comp.lastFireTime = time;
    comp.fireInterval = this.randomInt(1000, 2000);
  }

  // ── Bullet management ─────────────────────────────────────────────────────

  /**
   * Update all active companion bullets: movement, hit detection, cleanup.
   *
   * @param {number} time
   * @param {number} delta
   * @private
   */
  _updateBullets(time, delta) {
    const deltaSec = delta / 1000;
    const enemies = this.scene.enemies?.getChildren?.() || [];

    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const bullet = this.bullets[i];

      // Guard: image destroyed externally
      if (!bullet.image?.active) {
        this._removeBullet(i, bullet);
        continue;
      }

      // Lifetime check
      if (time - bullet.spawnTime > BULLET_LIFETIME) {
        this._removeBullet(i, bullet);
        continue;
      }

      // Move bullet
      bullet.image.x += bullet.vx * deltaSec;
      bullet.image.y += bullet.vy * deltaSec;

      // Hit detection against active enemies (distance check)
      let hit = false;
      for (let j = 0; j < enemies.length; j++) {
        const enemy = enemies[j];
        if (!enemy.active) continue;

        const dx = bullet.image.x - enemy.x;
        const dy = bullet.image.y - enemy.y;
        const distSq = dx * dx + dy * dy;

        if (distSq < BULLET_HIT_RADIUS * BULLET_HIT_RADIUS) {
          // Apply damage
          const result = resolvePlayerDamage(this.scene, enemy, {
            weaponId: 'ALLY_COMPANION', source: 'companion-projectile',
            attackId: bullet.attackId, finalDamage: BULLET_DAMAGE,
            critEligible: false, allowLifeSteal: false,
          });
          if (!result.killed) {
            flashEnemy(this.scene, enemy, bullet.tint, 50);
          }

          hit = true;
          break;
        }
      }

      if (hit) {
        this._removeBullet(i, bullet);
      }
    }
  }

  /**
   * Remove a bullet from the array and clean up.
   *
   * @param {number} index
   * @param {Object} bullet
   * @private
   */
  _removeBullet(index, bullet) {
    if (bullet.image?.active) bullet.image.destroy();
    // Decrement source companion's bullet count
    if (bullet.sourceCompanion) bullet.sourceCompanion.bulletCount--;
    this.bullets.splice(index, 1);
  }

  // ── Public API ────────────────────────────────────────────────────────────

  /**
   * Get the number of active companions.
   * @returns {number}
   */
  getCompanionCount() {
    return this.companions.length;
  }

  // ── Cleanup ───────────────────────────────────────────────────────────────

  /**
   * Destroy all companions, bullets, graphics, and remove event listeners.
   * Called on GameScene shutdown.
   */
  destroy() {
    // Destroy all companion sprites
    for (const comp of this.companions) {
      if (comp.sprite?.active) comp.sprite.destroy();
    }
    this.companions = [];

    // Destroy all active bullets
    for (const bullet of this.bullets) {
      if (bullet.image?.active) bullet.image.destroy();
    }
    this.bullets = [];

    // Destroy health bar graphics
    if (this._healthGfx) {
      this._healthGfx.destroy();
      this._healthGfx = null;
    }

    // Remove event listeners
    this.scene.events.off('distressRescueComplete', this._onRescueComplete);
    this.scene.events.off('bossAoEDamage', this._onBossAoE);
    this.scene.events.off('solarFlareSweep', this._onSolarFlare);
  }
}
