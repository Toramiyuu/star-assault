import { GAME } from '../config/constants.js';
import { createCombatId, resolvePlayerDamage } from './CombatResolver.js';
import { getRunStream } from './RunRngService.js';
import { activateDropFireRateBoost } from './RunBuffService.js';

// Safe spawn area clamping removed — drops spawn at enemy death positions in world space
// (Phase 18-02: old GAME-relative constants were invalid in open-world coordinates)

// --- Drop type definitions ---
// Drop chances tuned for ~40-enemy waves: total ~15% so ~6 drops per wave on average
const DROPS = {
  heart:       { color: 0xFF4444, chance: 0.03,  label: 'HP',    shape: 'heart' },
  shield:      { color: 0x44FFFF, chance: 0.04,  label: 'SH',    shape: 'shield' },
  bomb:        { color: 0xFF8800, chance: 0.010, label: 'BOMB',  shape: 'bomb' },  // Phase 10: 2.5% → 1.0% (rarer, more special)
  magnet:      { color: 0x4488FF, chance: 0.02,  label: 'MAG',   shape: 'magnet' },
  boost:       { color: 0xFFFF00, chance: 0.03,  label: 'SPD',   shape: 'boost' },
  elite_shard: { color: 0xFF44FF, chance: 0.30,  label: 'SHARD', shape: 'elite_shard' },
};

const DROP_TYPES = Object.keys(DROPS);

// Map drop types to CraftPix bonus icon texture keys.
// _createDrop() tries these first; falls back to programmatic drop_${type}.
const CP_BONUS_MAP = {
  heart:       'cp_bonus_hp',
  shield:      'cp_bonus_armor',
  magnet:      'cp_bonus_magnet',
  boost:       'cp_bonus_rockets',
  bomb:        'cp_bonus_destroy',
  elite_shard: 'drop_elite_shard',
};

// --- Constants ---
const MAX_DROPS   = 12;
const MAX_PER_TYPE = 2;  // Cap per drop type on screen at a time
const LIFETIME    = 10000;
const FADE_TIME   = 2000;
const ATTRACT_DIST = 200;   // increased for open world — player flies past drops fast
const COLLECT_DIST = 50;

// Bob constants (flicker removed — drops persist until wave-end or collection)
const BOB_AMPLITUDE = 8;
const BOB_SPEED     = 0.00418; // rad/ms — 1.5s full cycle (2π / 1500)

export class GroundDropManager {
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;
    this.cosmeticRandom = getRunStream(scene, 'drops/ground/cosmetic');
    this.drops = [];
  }

  // -----------------------------------------------------------------
  //  Spawning
  // -----------------------------------------------------------------

  /**
   * @param {number}   x
   * @param {number}   y
   * @param {boolean}  isElite
   * @param {string[]} [allowedTypes] - optional whitelist from DropUnlockManager;
   *                                    if omitted all types are considered eligible
   */
  trySpawnDrop(x, y, isElite = false, allowedTypes = null) {
    if (this.drops.length >= MAX_DROPS) return;

    const chanceMultiplier = isElite ? 2 : 1;
    // Filter to the wave-unlocked pool when provided; otherwise fall back to all types
    const eligible = allowedTypes ? allowedTypes.filter(t => DROPS[t]) : DROP_TYPES;

    for (let i = 0; i < eligible.length; i++) {
      const type = eligible[i];
      const cfg = DROPS[type];
      if (!cfg) continue;

      const roll = this.random();
      if (roll < cfg.chance * chanceMultiplier) {
        this._createDrop(x, y, type);
        return;
      }
    }
    // No drop rolls succeeded — no drop spawned
  }

  spawnGuaranteed(x, y, type) {
    this._createDrop(x, y, type);
  }

  spawnBossDrops(x, y) {
    // Guaranteed drops — heart + shield only
    this._createDrop(x, y - 30, 'heart');
    this._createDrop(x - 40, y, 'shield');

    // Cluster of 5 XP orbs, 100 XP each, spread around position
    if (this.scene.xpManager) {
      for (let i = 0; i < 5; i++) {
        const ox = (this.random() - 0.5) * 120;
        const oy = (this.random() - 0.5) * 80;
        this.scene.xpManager.spawnOrb(x + ox, y + oy, 100);
      }
    }
  }

  // -----------------------------------------------------------------
  //  Internal — create a single drop object (sprite-based)
  // -----------------------------------------------------------------

  _createDrop(rawX, rawY, type) {
    const cfg = DROPS[type];
    if (!cfg) return;

    // Enforce per-type cap (max 2 of any single drop type on screen)
    const typeCount = this.drops.filter(d => d.type === type && !d.collected).length;
    if (typeCount >= MAX_PER_TYPE) return;

    // Spawn at exact enemy death position — open-world coordinates (Phase 18-02)
    const x = rawX;
    const y = rawY;

    // Use CraftPix bonus icon if loaded, else fall back to programmatic drop texture
    const cpKey = CP_BONUS_MAP[type];
    const texKey = (cpKey && this.scene.textures.exists(cpKey)) ? cpKey : `drop_${type}`;
    const sprite = this.scene.add.image(x, y, texKey);
    sprite.setDepth(8).setBlendMode(Phaser.BlendModes.ADD);
    // Scale to ~35 game units (small, not distracting)
    const texW = sprite.width || 80;
    sprite.setScale(35 / texW);

    // Pulsing glow on pickups — makes them eye-catching (VFX-05)
    let glowFx = null;
    if (sprite.preFX) {
      glowFx = sprite.preFX.addGlow(0xffaa00, 2, 0, false, 0.1, 12);
      this.scene.tweens.add({
        targets: glowFx,
        outerStrength: 5,
        yoyo: true,
        repeat: -1,
        duration: 1000,
        ease: 'Sine.easeInOut',
      });
    }

    const drop = {
      x,
      y,
      baseY: y,
      type,
      color: cfg.color,
      spawnTime: this.scene.time.now,
      bobPhase: this.cosmeticRandom() * Math.PI * 2,
      sprite,
      collected: false,
      attracting: false,
      sparkleTimer: 0,
      frameTimer: null,
      glowFx, // stored for cleanup reference
    };

    this.drops.push(drop);

    // Bomb drops: animate with cp_bomb3_idle frames
    if (type === 'bomb' && this.scene.textures.exists('cp_bomb3_idle_0')) {
      sprite.setTexture('cp_bomb3_idle_0');
      sprite.setScale(40 / Math.max(sprite.width, 1));
      let bf = 0;
      drop.frameTimer = this.scene.time.addEvent({
        delay: 60, loop: true,
        callback: () => {
          if (!drop.sprite?.scene) { drop.frameTimer?.remove(); return; }
          bf = (bf + 1) % 10;
          drop.sprite.setTexture(`cp_bomb3_idle_${bf}`);
        },
      });
    }
  }

  // -----------------------------------------------------------------
  //  Internal — destroy a single drop's sprite
  // -----------------------------------------------------------------

  _destroyDrop(drop) {
    if (drop.frameTimer) {
      drop.frameTimer.remove(false);
      drop.frameTimer = null;
    }
    if (drop.sprite) {
      this.scene.tweens.killTweensOf(drop.sprite);
      drop.sprite.destroy();
      drop.sprite = null;
    }
  }

  // -----------------------------------------------------------------
  //  Update loop
  // -----------------------------------------------------------------

  update(time, delta) {
    const player = this.scene.player;
    if (!player?.active) return;

    const px = player.x;
    const py = player.y;

    for (let i = this.drops.length - 1; i >= 0; i--) {
      const drop = this.drops[i];
      if (drop.collected) {
        this.drops.splice(i, 1);
        continue;
      }

      if (!drop.sprite) {
        this.drops.splice(i, 1);
        continue;
      }

      // --- Alpha — drops persist until wave-end or collection (no timer expiry) ---
      // Phase 10: removed 10s LIFETIME auto-expire and urgency flicker
      drop.sprite.setAlpha(1);

      // --- Distance ---
      const dx = px - drop.x;
      const dy = py - drop.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < COLLECT_DIST) {
        this._collectDrop(drop);
        drop.collected = true;
        this.drops.splice(i, 1);
        continue;
      }

      if (dist < ATTRACT_DIST) {
        drop.attracting = true;
        // Stronger attraction — accelerates as drops get closer
        const pullStrength = 0.08 + 0.12 * (1 - dist / ATTRACT_DIST);
        drop.x += dx * pullStrength;
        drop.y += dy * pullStrength;
        drop.sprite.setPosition(drop.x, drop.y);
      } else {
        // Float downward at 30px/s — creates pressure to collect
        drop.y += 30 * (delta / 1000);
        drop.baseY = drop.y;
        // Camera-relative cleanup — destroy if floated beyond visible viewport
        const wv = this.scene.cameras.main.worldView;
        const dropPad = 200;
        if (drop.y > wv.y + wv.height + dropPad || drop.y < wv.y - dropPad ||
            drop.x < wv.x - dropPad || drop.x > wv.x + wv.width + dropPad) {
          this._destroyDrop(drop);
          drop.collected = true; // flag for removal
          continue;
        }
        // Sinusoidal bob on top of downward drift
        const bobY = drop.baseY + BOB_AMPLITUDE * Math.sin(time * BOB_SPEED + drop.bobPhase);
        drop.sprite.setPosition(drop.x, bobY);

      }
    }
  }

  // -----------------------------------------------------------------
  //  Collection effects
  // -----------------------------------------------------------------

  _collectDrop(drop) {
    const scene = this.scene;

    // Play pickup SFX — handles all 6 drop types + magnet activation via AudioManager mapping
    scene.audio?.playPickup(drop.type);

    switch (drop.type) {
      case 'heart': {
        const before = scene.hp;
        scene.hp = Math.min(scene.hp + 25, scene.playerMaxHP);
        const healed = scene.hp - before;
        if (healed > 0) scene.statLogger?.logHealing(healed, 'heartDrop');
        if (scene.hud) scene.hud.update(scene.score, scene.hp);
        break;
      }

      case 'shield': {
        const beforeSh = scene.playerShieldCurrent;
        scene.playerShieldCurrent = Math.min(
          scene.playerShieldCurrent + 25,
          scene.playerShield
        );
        const shHealed = scene.playerShieldCurrent - beforeSh;
        if (shHealed > 0) scene.statLogger?.logHealing(shHealed, 'shieldDrop');
        if (scene.hud) scene.hud.update(scene.score, scene.hp);
        break;
      }

      case 'bomb': {
        const attackId = createCombatId(scene, 'DROP_BOMB');
        for (const enemy of scene.enemies?.getChildren?.() || []) {
          if (!enemy?.active || enemy.getData?.('isBoss')) continue;
          const hp = Math.max(0, Number(enemy.getData?.('hp')) || 0);
          if (hp <= 0) continue;
          resolvePlayerDamage(scene, enemy, {
            weaponId: 'DROP_BOMB', source: 'bomb-drop', attackId,
            finalDamage: hp, critEligible: false, allowLifeSteal: false,
          });
        }
        scene.cameraFX?.flash?.(180, 255, 160, 40);
        break;
      }

      case 'magnet': {
        const collected = scene.xpManager?.collectAllOrbs?.('magnetDrop') || 0;
        scene.showFloatingText?.(scene.player?.x || 0, (scene.player?.y || 0) - 70,
          `MAGNET +${collected} XP`, '#66aaff');
        break;
      }

      case 'boost': {
        activateDropFireRateBoost(scene, { durationMs: 10000, multiplier: 1.3 });
        scene.showFloatingText?.(scene.player?.x || 0, (scene.player?.y || 0) - 70,
          'FIRE RATE +30% · 10s', '#ffff44');
        break;
      }

      case 'elite_shard': {
        scene.xpManager?.addXP?.(100, 'eliteShard');
        scene.credits = (scene.credits || 0) + 100;
        scene.hud?.updateCredits?.(scene.credits);
        scene.showFloatingText?.(scene.player?.x || 0, (scene.player?.y || 0) - 70,
          '+100 XP · +100 CR', '#ff66ff');
        break;
      }
    }

    // Collect burst for all non-bomb drops
    this._playCollectBurst(drop.sprite);
    drop.sprite = null; // burst tween owns the sprite now
  }

  // -----------------------------------------------------------------
  //  Collect burst — scale 1→1.5x + white flash + fade
  // -----------------------------------------------------------------

  _playCollectBurst(sprite) {
    if (!sprite) return;
    this.scene.tweens.killTweensOf(sprite);
    this.scene.tweens.add({
      targets: sprite,
      scaleX: 0.09,
      scaleY: 0.09,
      duration: 150,
      ease: 'Back.easeOut',
      onComplete: () => {
        sprite.setTint(0xffffff);
        this.scene.tweens.add({
          targets: sprite,
          alpha: 0,
          duration: 100,
          onComplete: () => sprite.destroy(),
        });
      },
    });
  }
  
  // -----------------------------------------------------------------
  //  Cleanup
  // -----------------------------------------------------------------

  /**
   * Clear all active drops at wave-end (drops persist until wave-end, not 10s timer).
   * Called by WaveManager on wave clear event.
   */
  clearAllDrops() {
    for (const drop of this.drops) {
      this._destroyDrop(drop);
    }
    this.drops = [];
  }

  destroy() {
    for (const drop of this.drops) {
      this._destroyDrop(drop);
    }
    this.drops.length = 0;
  }
}
