import { WeaponSubsystem } from './WeaponSubsystem.js';

/**
 * W09 PhantomNeedles — melee burst hitting all enemies in close range (HoT-style).
 *
 * Damages all enemies within 120-170px on a fast timer (800-350ms).
 * Visual: burst of spark lines radiating from player in random angles.
 * Evolution (L5 + PS09): enemies hit are briefly stunned (velocity zeroed for 400ms).
 */
export class W09_PhantomNeedles extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this.evolved = false;
    this._intervals = [800, 700, 600, 480, 350];
    this._ranges = [120, 130, 140, 155, 170];
    this._damages = [15, 20, 26, 33, 42];
    // Visual burst state
    this._burstActive = false;
    this._burstStartTime = 0;
  }

  getBaseInterval() {
    return this._intervals[(this.level - 1)] ?? 800;
  }

  fire(time) {
    const player = this.scene.player;
    if (!player?.active) return;

    const range = this._ranges[(this.level - 1)] ?? 120;
    const dmg = this._damages[(this.level - 1)] ?? 15;

    const enemies = this.manager.getEnemiesInRadius(player.x, player.y, range);
    this.manager.damageEnemiesInRadius(player.x, player.y, range, dmg);

    // Evolution: stun hit enemies
    if (this.evolved) {
      for (const e of enemies) {
        if (!e.active || !e.body) continue;
        const savedVx = e.body.velocity.x;
        const savedVy = e.body.velocity.y;
        e.body.setVelocity(0, 0);
        this.scene.time.delayedCall(400, () => {
          if (e.active && e.body) {
            e.body.setVelocity(savedVx, savedVy);
          }
        });
      }
    }

    // Sprite burst overlay: 4 needle icons radiate outward at 90° intervals
    const count = 4;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      const img = this.scene.add.image(player.x, player.y, 'weapon_icon_W09')
        .setScale(0.22)
        .setDepth(25)
        .setAlpha(0.85)
        .setRotation(angle)
        .setBlendMode(Phaser.BlendModes.ADD);
      const dist = range * 0.65;
      this.scene.tweens.add({
        targets: img,
        x: player.x + Math.cos(angle) * dist,
        y: player.y + Math.sin(angle) * dist,
        scaleX: 0.06,
        scaleY: 0.06,
        alpha: 0,
        duration: 160,
        ease: 'Quad.easeOut',
        onComplete: () => { if (img?.scene) img.destroy(); },
      });
    }

    // Center flash icon
    const flash = this.scene.add.image(player.x, player.y, 'weapon_icon_W09')
      .setScale(0.28)
      .setDepth(26)
      .setAlpha(0.75)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: flash,
      scaleX: 0.7,
      scaleY: 0.7,
      alpha: 0,
      duration: 200,
      ease: 'Quad.easeOut',
      onComplete: () => { if (flash?.scene) flash.destroy(); },
    });

    // Trigger spark-line overlay (drawEffects)
    this._burstActive = true;
    this._burstStartTime = time;
    this._burstPlayerX = player.x;
    this._burstPlayerY = player.y;
    this._burstRange = range;
  }

  drawEffects(graphics, time) {
    if (!this._burstActive) return;

    const elapsed = time - this._burstStartTime;
    const duration = 80;
    if (elapsed >= duration) {
      this._burstActive = false;
      return;
    }

    const alpha = 1 - elapsed / duration;
    const px = this._burstPlayerX;
    const py = this._burstPlayerY;
    const range = this._burstRange;

    // 4 random spark lines
    const sparkAngles = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
    graphics.lineStyle(2, 0xffff88, alpha);
    for (const baseAngle of sparkAngles) {
      const angle = baseAngle + (Math.random() - 0.5) * 0.8;
      const len = range * (0.5 + Math.random() * 0.5);
      graphics.lineBetween(px, py, px + Math.cos(angle) * len, py + Math.sin(angle) * len);
    }

    // Center flash
    graphics.fillStyle(0xffffff, alpha * 0.6);
    graphics.fillCircle(px, py, 12);
  }

  onEvolution() {
    this.evolved = true;
    console.log('[W09_PhantomNeedles] Evolved — stun on hit');
  }
}
