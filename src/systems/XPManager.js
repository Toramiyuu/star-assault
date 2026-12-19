import { GAME } from '../config/constants.js';
import { CameraFXManager } from './CameraFXManager.js';

// XP values calibrated to survivor.io pacing:
// ~45-55 level-ups per 15-min run, level 3-4 at ~1:15
const XP_PER_ENEMY = {
  grunt: 2,
  zigzagger: 4,
  diver: 6,
  formation_leader: 12,
  bomber: 10,
  crimson: 8,
  sentinel: 5,
  mine: 1,
  boss: 200,
};

// Player must physically fly near XP to collect — Survivor.io feel.
// Base pull radius is small; the Magnet upgrade cards make this meaningful.
const COLLECT_DISTANCE = 30;   // pixels: overlap-style collect (no cheating)
const BASE_MAGNET_FALLBACK = 50; // used only when playerMagnet stat is missing
const ORB_RADIUS = 7;

export class XPManager {
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;
    this.xp = 0;
    this.level = 0;
    this.orbs = []; // managed manually (graphics objects, not physics group)
  }

  getThreshold() {
    // Survivor.io pacing with 1-hit-kill grunts (high kill volume):
    //   Linear ramp: 40 + level * 35
    //   Level 0→1: 40 XP (~8-13s at ~3-5 kills/sec early)
    //   Level 1→2: 75 XP (~12-15s)
    //   Level 5→6: 215 XP (~15s with mid-game AoE weapons)
    //   Level 15→16: 565 XP (~20s with late-game kill rate)
    //   Target: ~25-30 level-ups in 15 min (matches Survivor.io)
    return 55 + this.level * 45;
  }

  getXPForEnemy(enemyType) {
    return XP_PER_ENEMY[enemyType] || 5;
  }

  spawnOrb(x, y, xpValue) {
    // Random velocity burst on spawn
    const vx = (this.random() - 0.5) * 120;
    const vy = (this.random() - 0.5) * 80 + 30;

    const orb = {
      x, y, vx, vy,
      xp: xpValue,
      age: 0,
      collected: false,
      sprite: null,
      _frame: Math.floor(this.random() * 16), // stagger start frames
    };

    // Create Ludo sprite if available
    if (this.scene.textures.exists('vfx_xp_orb')) {
      orb.sprite = this.scene.add.sprite(x, y, 'vfx_xp_orb', orb._frame)
        .setScale(0.28).setDepth(5).setBlendMode(Phaser.BlendModes.ADD);
      // Pulsing glow — makes XP gems visually magnetic (VFX-05)
      if (orb.sprite.preFX) {
        const fx = orb.sprite.preFX.addGlow(0x00ff88, 2, 0, false, 0.1, 12);
        orb._glowFx = fx; // stored for cleanup
        this.scene.tweens.add({
          targets: fx,
          outerStrength: 6,
          yoyo: true,
          repeat: -1,
          duration: 800,
          ease: 'Sine.easeInOut',
        });
      }
    }

    this.orbs.push(orb);
  }

  _drawOrb(gfx, orb, time) {
    const pulse = 0.7 + 0.3 * Math.sin(time * 0.00785 + orb.x * 0.01);
    // Bloom halo — very faint, large radius for bloom-like effect
    gfx.fillStyle(0x00ff88, 0.04 * pulse);
    gfx.fillCircle(orb.x, orb.y, ORB_RADIUS * 2.5);
    // Outer glow (breathes with pulse) — enhanced alpha for additive glow pop
    gfx.fillStyle(0x00ff88, 0.12 * pulse);
    gfx.fillCircle(orb.x, orb.y, ORB_RADIUS * 2.0);
    // Mid glow
    gfx.fillStyle(0x22ff66, 0.2);
    gfx.fillCircle(orb.x, orb.y, ORB_RADIUS * 1.3);
    // Core (bright green crystal)
    gfx.fillStyle(0x66ff88, 0.7);
    gfx.fillCircle(orb.x, orb.y, ORB_RADIUS);
    // Center dot
    gfx.fillStyle(0xffffff, 0.5);
    gfx.fillCircle(orb.x, orb.y, ORB_RADIUS * 0.3);
  }

  update(time, delta) {
    const player = this.scene.player;
    if (!player?.active) return;
    const px = player.x;
    const py = player.y;
    const magnetRadius = this.scene.playerMagnet;
    const dt = delta / 1000;

    const useLudo = this.scene.textures.exists('vfx_xp_orb');

    // Graphics layer for fallback drawing + magnet trails
    if (!this._gfx) {
      this._gfx = this.scene.add.graphics().setDepth(5).setBlendMode(Phaser.BlendModes.ADD);
    }
    this._gfx.clear();

    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const orb = this.orbs[i];
      orb.age += delta;

      // Remove orbs that drift beyond visible viewport — no auto-magnetize.
      // Players must fly near XP to collect; Magnet upgrade cards expand the pull radius.
      const wv = this.scene.cameras.main.worldView;
      const orbPad = 300;
      if (orb.x < wv.x - orbPad || orb.x > wv.x + wv.width + orbPad ||
          orb.y < wv.y - orbPad || orb.y > wv.y + wv.height + orbPad) {
        if (orb.sprite?.scene) orb.sprite.destroy();
        this.orbs.splice(i, 1);
        continue;
      }

      const dx = px - orb.x;
      const dy = py - orb.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < COLLECT_DISTANCE) {
        this.scene.audio?.playXPCollect();

        // PART-04: XP collection implosion — particles fan toward the player
        if (this.scene.particles) {
          const orbTint = orb.sprite?.tintTopLeft || 0x00ff88;
          const angleToPlayer = Phaser.Math.RadToDeg(Math.atan2(py - orb.y, px - orb.x));
          this.scene.particles.burst(orb.x, orb.y, {
            texture: 'particle_circle',
            count: Phaser.Math.Between(5, 8),
            lifespan: 200,
            speed: { min: 80, max: 160 },
            scale: { start: 0.2, end: 0 },
            alpha: { start: 0.8, end: 0 },
            tint: [orbTint, 0x88ffcc, 0xffffff],
            // 60-degree spread centered on the player direction — "sucked in" effect
            angle: { min: angleToPlayer - 30, max: angleToPlayer + 30 },
          });
        }

        this.addXP(orb.xp, 'xpOrb');
        if (orb.sprite?.scene) orb.sprite.destroy();
        this.orbs.splice(i, 1);
        continue;
      }

      // Pull orbs within the player's magnet radius (earned via upgrades)
      if (dist < magnetRadius) {
        const t = 1 - (dist / magnetRadius);
        const speed = 80 + t * t * 1200;
        const step = Math.min(1, (speed * dt) / dist);
        orb.x += dx * step;
        orb.y += dy * step;
        orb.vx = 0;
        orb.vy = 0;
      } else {
        orb.x += orb.vx * dt;
        orb.y += orb.vy * dt;
        orb.vx *= 0.96;
        orb.vy *= 0.96;
        if (Math.abs(orb.vx) < 1 && Math.abs(orb.vy) < 1) {
          orb.vy = 15;
        }
      }

      // Draw magnet trail when being pulled
      if (dist < magnetRadius) {
        const trailAlpha = 0.08 + 0.08 * (1 - dist / magnetRadius);
        this._gfx.lineStyle(1, 0x00ff88, trailAlpha);
        this._gfx.lineBetween(orb.x, orb.y, orb.x + dx * 0.3, orb.y + dy * 0.3);
      }

      // Update sprite position + frame, or fallback to Graphics draw
      if (orb.sprite) {
        orb.sprite.setPosition(orb.x, orb.y);
        // Animate every ~3 frames (~50ms at 60fps) for gentle glow
        if (orb.age % 150 < delta) {
          orb._frame = (orb._frame + 1) % 16;
          orb.sprite.setFrame(orb._frame);
        }
      } else {
        this._drawOrb(this._gfx, orb, time);
      }
    }
  }

  addXP(amount, source = 'direct') {
    // Totem reward: XP multiplier (set by TotemManager, default 1.0)
    const totemMult = this.scene._totemXPMultiplier || 1.0;
    // Phase 40: Time dilation field 2x XP multiplier (set by TimeDilationManager)
    const tdMult = this.scene._timeDilationXPMultiplier || 1.0;
    const finalAmount = Math.round(amount * totemMult * tdMult);
    this.xp += finalAmount;
    this.scene.statLogger?.logXP(finalAmount, source);
    while (this.xp >= this.getThreshold()) {
      this.xp -= this.getThreshold();
      this.level++;
      this.onLevelUp();
    }
  }

  collectAllOrbs(source = 'magnetDrop') {
    let total = 0;
    for (const orb of this.orbs) {
      if (orb.collected) continue;
      total += Math.max(0, Number(orb.xp) || 0);
      orb.collected = true;
      if (orb.sprite?.scene) orb.sprite.destroy();
    }
    this.orbs = [];
    if (total > 0) {
      this.scene.audio?.playXPCollect?.();
      this.addXP(total, source);
    }
    return total;
  }

  onLevelUp() {
    this.scene.statLogger?.logLevelUp(this.level);
    // Level-up SFX
    this.scene.audio?.playLevelUp();

    // Phase 26: blue camera flash on level-up (FEEL-02)
    const lf = CameraFXManager.FLASH.LEVEL_UP;
    this.scene.cameraFX?.flash(lf.duration, lf.r, lf.g, lf.b);

    // Phase 27: XP bar celebration — white flash, bounce, particle burst (UIPOL-02)
    this.scene.hud?.levelUpCelebration();

    // Ship evolution: swap player sprite to next tier
    this._evolveShip();

    if (this.scene.upgradeManager) {
      this.scene.upgradeManager.triggerCardSelection();
    }
  }

  /** Swap player ship sprite based on XP level tier.
   *  ONLY fires if ShipEvolutionManager is not active — all visual ship
   *  changes go through the nanobot storm animation instead. */
  _evolveShip() {
    // Ship texture is exclusively managed by ShipEvolutionManager's nanobot storm.
    // Skip if the evolution manager exists (it handles all sprite swaps).
    if (this.scene.shipEvolution) return;

    const lv = this.level;
    let tier;
    if (lv >= 9)      tier = 5;
    else if (lv >= 7)  tier = 4;
    else if (lv >= 5)  tier = 3;
    else if (lv >= 3)  tier = 2;
    else               tier = 1;

    const key = `cp_player_lv${tier}`;
    const player = this.scene.player;
    if (!player?.active) return;
    if (player.texture.key === key) return; // already at this tier

    if (!this.scene.textures.exists(key)) return;

    // Save display size, swap texture, restore size
    const savedW = player.displayWidth;
    const savedH = player.displayHeight;
    player.setTexture(key);
    player.setDisplaySize(savedW, savedH);
    player.body.setSize(player.width * 0.6, player.height * 0.7);

    // Evolution SFX + flash effect
    this.scene.audio?.playShipEvolve();
    player.setTint(0xffffff);
    const flash = this.scene.add.graphics().setDepth(400).setScrollFactor(0);
    flash.fillStyle(0x44aaff, 0.15);
    flash.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);
    this.scene.tweens.add({
      targets: flash, alpha: 0, duration: 300,
      onComplete: () => flash.destroy(),
    });

    // "SHIP EVOLVED!" text
    const txt = this.scene.add.text(player.x, player.y - 80, 'SHIP EVOLVED!', {
      fontFamily: 'Arial', fontSize: '32px', color: '#44CCFF',
      fontStyle: 'bold', stroke: '#000000', strokeThickness: 4,
    }).setOrigin(0.5).setDepth(200);
    this.scene.tweens.add({
      targets: txt, y: txt.y - 60, alpha: 0, duration: 1200,
      onComplete: () => txt.destroy(),
    });

    // Restore silver tint after brief white flash
    this.scene.time.delayedCall(200, () => {
      if (player.active) player.setTint(0xdddddd);
    });
  }

  destroy() {
    this.orbs = [];
    if (this._gfx) {
      this._gfx.destroy();
      this._gfx = null;
    }
  }
}
