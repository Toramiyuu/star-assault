import { GAME } from '../config/constants.js';

const XP_PER_ENEMY = {
  grunt: 5,
  zigzagger: 12,
  diver: 15,
  formation_leader: 30,
  bomber: 20,
  crimson: 18,
  sentinel: 14,
  mine: 3,
  boss: 500,
};

const COLLECT_DISTANCE = 40;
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
    // Calibrated for 20-30 enemy density at 75s waves
    // Survivor.io pacing: level up every ~4 kills early, scaling up mid/late
    if (this.level < 5)  return 40;           // Levels 1-5:  ~3-4 grunt kills per level
    if (this.level < 10) return 80;           // Levels 6-10: ~6-7 kills per level
    if (this.level < 15) return 140;          // Levels 11-15
    return 200 + (this.level - 15) * 20;     // Levels 16+: gradual slow
  }

  getXPForEnemy(enemyType) {
    return XP_PER_ENEMY[enemyType] || 5;
  }

  spawnOrb(x, y, xpValue) {
    // Random velocity burst on spawn
    const vx = (this.random() - 0.5) * 120;
    const vy = (this.random() - 0.5) * 80 + 30;

    this.orbs.push({
      x, y, vx, vy,
      xp: xpValue,
      age: 0,
      collected: false,
    });
  }

  _drawOrb(gfx, orb, time) {
    const pulse = 0.7 + 0.3 * Math.sin(time * 0.00785 + orb.x * 0.01);
    // Outer glow (breathes with pulse) — cyan, distinct from orange enemy bullets
    gfx.fillStyle(0x00CCFF, 0.15 * pulse);
    gfx.fillCircle(orb.x, orb.y, ORB_RADIUS * 2.5);
    // Mid glow
    gfx.fillStyle(0x22DDFF, 0.4);
    gfx.fillCircle(orb.x, orb.y, ORB_RADIUS * 1.5);
    // Core (bright cyan)
    gfx.fillStyle(0x66EEFF, 0.95);
    gfx.fillCircle(orb.x, orb.y, ORB_RADIUS);
    // Bright center dot
    gfx.fillStyle(0xffffff, 0.8);
    gfx.fillCircle(orb.x, orb.y, ORB_RADIUS * 0.35);
  }

  update(time, delta) {
    const player = this.scene.player;
    if (!player?.active) return;
    const px = player.x;
    const py = player.y;
    const magnetRadius = this.scene.playerMagnet;
    const dt = delta / 1000;

    // Initialize graphics layer if needed
    if (!this._gfx) {
      this._gfx = this.scene.add.graphics().setDepth(5);
    }
    this._gfx.clear();

    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const orb = this.orbs[i];
      orb.age += delta;

      // Remove orbs that fall off screen
      if (orb.y > GAME.HEIGHT + 100 || orb.x < -100 || orb.x > GAME.WIDTH + 100) {
        this.orbs.splice(i, 1);
        continue;
      }

      const dx = px - orb.x;
      const dy = py - orb.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < COLLECT_DISTANCE) {
        this.scene.audio?.playXPCollect();
        this.addXP(orb.xp);
        this.orbs.splice(i, 1);
        continue;
      }

      // Magnetized orbs chase the player's live position each frame
      if (orb.magnetized) {
        const step = Math.min(1, (900 * dt) / Math.max(dist, 1));
        orb.x += dx * step;
        orb.y += dy * step;
        this._gfx.lineStyle(2, 0x00CCFF, 0.35);
        this._gfx.lineBetween(orb.x, orb.y, orb.x + dx * 0.25, orb.y + dy * 0.25);
        this._drawOrb(this._gfx, orb, time);
        continue;
      }

      if (dist < magnetRadius) {
        // Accelerating pull — faster the closer they get
        const t = 1 - (dist / magnetRadius);
        const speed = 80 + t * t * 1200;
        const step = Math.min(1, (speed * dt) / dist);
        orb.x += dx * step;
        orb.y += dy * step;
        orb.vx = 0;
        orb.vy = 0;
      } else {
        // Apply velocity with drag
        orb.x += orb.vx * dt;
        orb.y += orb.vy * dt;
        orb.vx *= 0.96;
        orb.vy *= 0.96;
        // Slow drift down if nearly stationary
        if (Math.abs(orb.vx) < 1 && Math.abs(orb.vy) < 1) {
          orb.vy = 15;
        }
      }

      // Draw magnet trail when being pulled
      if (dist < magnetRadius) {
        const trailAlpha = 0.15 + 0.15 * (1 - dist / magnetRadius);
        this._gfx.lineStyle(2, 0x00CCFF, trailAlpha);
        this._gfx.lineBetween(orb.x, orb.y, orb.x + dx * 0.3, orb.y + dy * 0.3);
      }

      this._drawOrb(this._gfx, orb, time);
    }
  }

  addXP(amount) {
    this.xp += amount;
    const threshold = this.getThreshold();
    if (this.xp >= threshold) {
      this.xp -= threshold;
      this.level++;
      this.onLevelUp();
    }
  }

  onLevelUp() {
    // Ship evolution: swap player sprite to next tier
    this._evolveShip();

    if (this.scene.upgradeManager) {
      this.scene.upgradeManager.triggerCardSelection();
    }
  }

  /** Swap player ship sprite based on XP level tier. */
  _evolveShip() {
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

    // Evolution flash effect
    player.setTint(0xffffff);
    const flash = this.scene.add.graphics().setDepth(400).setScrollFactor(0);
    flash.fillStyle(0x44aaff, 0.15);
    flash.fillRect(0, 0, 1080, 1920);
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
