import { GAME } from '../config/constants.js';
import { killEnemy } from '../utils/CombatUtils.js';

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
  // Wave 10+ elite-only drop — gives XP + credits as a high-value loot milestone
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
    const eligible = allowedTypes ? DROP_TYPES.filter(t => allowedTypes.includes(t)) : DROP_TYPES;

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
    // Guaranteed drops — heart + shield only (no guaranteed bomb; Phase 10 redesign)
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
      bobPhase: this.random() * Math.PI * 2, // random phase so drops don't sync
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
        // Bomb drama is the feedback — skip collect burst; destroy sprite immediately
        if (drop.sprite) { drop.sprite.destroy(); drop.sprite = null; }
        this._playBombDrama(drop.x, drop.y);
        return; // early return — sprite already gone, skip _playCollectBurst below
      }

      case 'magnet': {
        // Flag all orbs to chase the player's live position each frame (XPManager handles movement).
        // Stagger activation so orbs rush in as a wave rather than all at once.
        if (scene.xpManager && scene.xpManager.orbs) {
          scene.xpManager.orbs.forEach((orb, i) => {
            if (orb.magnetized) return;
            scene.time.delayedCall(i * 30, () => {
              orb.magnetized = true;
            });
          });
        }
        if (drop.sprite) { drop.sprite.destroy(); drop.sprite = null; }
        this._playMagnetPulse(scene.player.x, scene.player.y);
        return; // skip _playCollectBurst — pulse ring is the feedback
      }

      case 'boost': {
        if (scene.playerStats) {
          scene.playerStats.addPercent('playerFireRate', 0.5);
          scene.time.delayedCall(8000, () => {
            scene.playerStats.removePercent('playerFireRate', 0.5);
          });
        }
        break;
      }

      case 'elite_shard': {
        // +100 XP + 20 credits — valuable loot from elite enemies at wave 10+
        scene.xpManager?.addXP?.(100);
        scene.credits = (scene.credits || 0) + 20;
        scene.hud?.updateCredits?.(scene.credits);
        scene.showFloatingText?.(scene.player.x, scene.player.y - 60, '+100 XP  +20 CR', '#FF44FF');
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
  //  Magnet pulse — cyan rings expand from player + floating text
  // -----------------------------------------------------------------

  _playMagnetPulse(x, y) {
    const scene = this.scene;

    // Ludo sprite pulse — 3 staggered rings using animated spritesheet
    if (scene.textures.exists('vfx_magnet_pulse')) {
      for (let i = 0; i < 3; i++) {
        const delay = i * 120;
        const alpha = [0.9, 0.6, 0.4][i];
        scene.time.delayedCall(delay, () => {
          const ring = scene.add.sprite(x, y, 'vfx_magnet_pulse', 0)
            .setScale(0.3).setDepth(20).setAlpha(alpha)
            .setBlendMode(Phaser.BlendModes.ADD);
          let rf = 0;
          const rt = scene.time.addEvent({
            delay: 55, loop: true,
            callback: () => {
              rf++;
              if (rf >= 9 || !ring.active) { rt.remove(); if (ring.scene) ring.destroy(); return; }
              ring.setFrame(rf);
              ring.setScale(0.3 + rf * 0.12); // expand outward (256px frames)
              ring.setAlpha(alpha * (1 - rf / 9));
            },
          });
        });
      }
    } else {
      // Fallback: Graphics rings
      const makeRing = (delay, radius, color, alpha, duration) => {
        const ring = scene.add.graphics().setDepth(20);
        ring.lineStyle(3, color, alpha);
        ring.strokeCircle(0, 0, radius);
        ring.setPosition(x, y);
        scene.tweens.add({
          targets: ring,
          scaleX: 7, scaleY: 7,
          alpha: 0,
          duration,
          delay,
          ease: 'Cubic.easeOut',
          onComplete: () => ring.destroy(),
        });
      };

      makeRing(0,   45, 0x00DDFF, 0.9, 550);
      makeRing(120, 45, 0x44AAFF, 0.6, 450);
      makeRing(240, 45, 0x0088CC, 0.4, 380);
    }

    const txt = scene.add.text(x, y - 50, 'MAGNET!', {
      fontFamily: 'Arial',
      fontSize: '34px',
      color: '#00DDFF',
      fontStyle: 'bold',
      stroke: '#003366',
      strokeThickness: 4,
    }).setOrigin(0.5).setDepth(21);
    scene.tweens.add({
      targets: txt,
      y: y - 130,
      alpha: 0,
      duration: 900,
      ease: 'Quad.easeOut',
      onComplete: () => txt.destroy(),
    });
  }


  // -----------------------------------------------------------------
  //  Bomb drama — PRD Section 12
  // -----------------------------------------------------------------

  _playBombDrama(x, y) {
    const scene = this.scene;

    // Audio: brief duck then massive boom
    scene.audio?.playBombDetonate();

    // 1. Slow-mo: timeScale 0.2 for 300ms, then restore
    scene.time.timeScale = 0.2;
    scene.time.delayedCall(300, () => {
      scene.time.timeScale = 1.0;
    });

    // 2. White flash: fullscreen rect, subtle, fade to 0
    const flash = scene.add.graphics().setDepth(400).setScrollFactor(0);
    flash.fillStyle(0xffffff, 0.2);
    flash.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);
    scene.tweens.add({
      targets: flash,
      alpha: 0,
      duration: 100,
      onComplete: () => flash.destroy(),
    });

    // 3. Expanding ring — Ludo shockwave spritesheet or Graphics fallback
    if (scene.textures.exists('vfx_bomb_shockwave')) {
      const ring = scene.add.sprite(x, y, 'vfx_bomb_shockwave', 0)
        .setScale(0.375).setDepth(300).setBlendMode(Phaser.BlendModes.ADD);
      let sf = 0;
      const st = scene.time.addEvent({
        delay: 25, loop: true,
        callback: () => {
          sf++;
          if (sf >= 16 || !ring.active) { st.remove(); if (ring.scene) ring.destroy(); return; }
          ring.setFrame(sf);
          ring.setScale(0.375 + sf * 0.12); // expand outward — 50% bigger
          ring.setAlpha(1 - sf / 16);
        },
      });
    } else {
      const ring = scene.add.graphics().setDepth(300);
      ring.setPosition(x, y);
      ring.lineStyle(2, 0xFF8800, 0.7);
      ring.strokeCircle(0, 0, 108); // +50% bigger (was 72)
      ring.setScale(0);
      scene.tweens.add({
        targets: ring,
        scaleX: 3.75, scaleY: 3.75, // +50% bigger (was 2.5)
        alpha: 0,
        duration: 400,
        ease: 'Quad.easeOut',
        onComplete: () => ring.destroy(),
      });
    }

    // 4. Camera shake
    scene.cameras.main.shake(400, 0.012);

    // 5a. CraftPix bomb explosion sprite sequence (cp_bomb3_expl, fallback cp_bomb1_expl)
    const explKey = scene.textures.exists('cp_bomb3_expl_0') ? 'cp_bomb3_expl' : (scene.textures.exists('cp_bomb1_expl_0') ? 'cp_bomb1_expl' : null);
    if (explKey) {
      const expl = scene.add.image(x, y, `${explKey}_0`).setDepth(302).setScale(0.35).setAlpha(0.8).setBlendMode(Phaser.BlendModes.ADD);
      let ef = 0;
      scene.time.addEvent({
        delay: 45,
        repeat: 8,
        callback: () => {
          ef++;
          if (ef <= 8 && expl.active) expl.setTexture(`${explKey}_${ef}`);
        },
      });
      scene.time.delayedCall(45 * 9 + 50, () => { if (expl.active) expl.destroy(); });
    }

    // 5b. Particle burst — 8 small circles (reduced from 16)
    for (let i = 0; i < 8; i++) {
      const p = scene.add.graphics().setDepth(300);
      p.setPosition(x, y);
      const pColor = this.random() > 0.5 ? 0xFF8800 : 0xFF4400;
      p.fillStyle(pColor, 0.8);
      p.fillCircle(0, 0, 2);

      const angle = (Math.PI * 2 / 8) * i + (this.random() - 0.5) * 0.4;
      const speed = 80 + this.random() * 120;
      const tx = x + Math.cos(angle) * speed;
      const ty = y + Math.sin(angle) * speed;

      scene.tweens.add({
        targets: p,
        x: tx,
        y: ty,
        alpha: 0,
        duration: 600,
        ease: 'Quad.easeOut',
        onComplete: () => p.destroy(),
      });
    }

    // 6. "BOOM!" text — bigger than normal floating text
    const boomText = scene.add.text(x, y, 'BOOM!', {
      fontFamily: 'Arial',
      fontSize: '48px',
      color: '#FF8800',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
    }).setOrigin(0.5).setDepth(200);

    scene.tweens.add({
      targets: boomText,
      y: y - 80,
      alpha: 0,
      duration: 1200,
      onComplete: () => boomText.destroy(),
    });

    // 7. Demolitions-aware enemy damage
    const demoLevel = scene.upgradeManager?.getDemoLevel?.() || 0;
    let bombRadius, maxEnemiesHit;
    if (demoLevel >= 3) {
      bombRadius = 9999;   // Screen clear
      maxEnemiesHit = 9999;
    } else if (demoLevel === 2) {
      bombRadius = 450;    // Large radius, up to 20 enemies
      maxEnemiesHit = 20;
    } else if (demoLevel === 1) {
      bombRadius = 250;    // Medium radius, up to 8 enemies
      maxEnemiesHit = 8;
    } else {
      bombRadius = 180;    // Original radius, no enemy count limit
      maxEnemiesHit = 9999;
    }

    const dmg = (scene.playerDamage || 10) * 20;
    let enemiesHit = 0;
    scene.enemies.getChildren().forEach(e => {
      if (!e.active || enemiesHit >= maxEnemiesHit) return;
      const dx = e.x - x;
      const dy = e.y - y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < bombRadius) {
        enemiesHit++;
        let hp = e.getData('hp') - dmg;
        e.setData('hp', hp);

        // Knockback
        const kbAngle = Math.atan2(dy, dx);
        e.x += Math.cos(kbAngle) * 40;
        e.y += Math.sin(kbAngle) * 40;

        // Orange tint flash
        e.setTint(0xff8800);
        scene.time.delayedCall(150, () => {
          if (e.active) e.clearTint();
        });

        if (hp <= 0) {
          killEnemy(scene, e);
        }
      }
    });

    // Audio duck removed — user feedback: lowering sound during bomb breaks immersion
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
