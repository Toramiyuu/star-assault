/**
 * Ripcord.js - K05 Kill Weapon
 *
 * Active-button weapon: first press plants a cyan anchor at the player's
 * current position. A tether line extends from anchor to player each frame,
 * dealing 12 DPS to enemies intersecting the tether. A second press detonates
 * the anchor dealing AoE damage at the anchor position.
 *
 * Level 2: wider tether (±25px), bigger detonation (280px, 80 dmg)
 * Level 3: Dead Man's Switch — taking HP damage while ANCHORED auto-detonates
 *          at 150% power and immediately re-anchors.
 */
import { KillWeaponBase } from './KillWeaponBase.js';
import { GAME } from '../config/constants.js';

const STATE = { IDLE: 'IDLE', ANCHORED: 'ANCHORED' };

export class Ripcord extends KillWeaponBase {
  constructor(scene) {
    super(scene);

    // State machine
    this._state = STATE.IDLE;

    // Anchor graphics
    this._anchorGraphics = null;
    this._tetherGraphics = null;
    this._anchorLabel = null;   // "ACT = DETONATE" label near anchor

    // Anchor world position
    this._anchorX = 0;
    this._anchorY = 0;

    // Pulse animation timer
    this._anchorPulseT = 0;

    // Replant cooldown: 3s after manual detonate to prevent spam exploit
    this._replantCooldown = false;

    // Dead Man's Switch: listen for HP damage (L3 only)
    this._dmsBound = null;
  }

  onActivate() {
    // Create persistent graphics objects cleared/drawn each frame
    this._anchorGraphics = this.scene.add.graphics().setDepth(20);
    this._tetherGraphics = this.scene.add.graphics().setDepth(19);
  }

  onDeactivate() {
    if (this._anchorGraphics) { this._anchorGraphics.destroy(); this._anchorGraphics = null; }
    if (this._tetherGraphics) { this._tetherGraphics.destroy(); this._tetherGraphics = null; }
    if (this._anchorLabel) { this._anchorLabel.destroy(); this._anchorLabel = null; }
    this._removeDMSListener();
    this._state = STATE.IDLE;
  }

  onLevelUp(n) {
    // L3: Wire Dead Man's Switch when anchored
    if (n >= 3) {
      this._wireDMSListener();
    } else {
      this._removeDMSListener();
    }
  }

  // ---- Active button ----

  /**
   * Called by WeaponManager.triggerActive().
   * Toggle: first call plants anchor; second call detonates.
   */
  onActivateButton() {
    if (this._state === STATE.IDLE) {
      this._plantAnchor();
    } else {
      this._detonate(false);
    }
  }

  // ---- Per-frame update ----

  onUpdate(delta) {
    if (!this._anchorGraphics || !this._tetherGraphics) return;
    this._anchorPulseT += delta / 1000;
    this._anchorGraphics.clear();
    this._tetherGraphics.clear();

    if (this._state !== STATE.ANCHORED) return;

    const player = this.scene.player;
    if (!player?.active) return;

    const ax = this._anchorX;
    const ay = this._anchorY;
    const px = player.x;
    const py = player.y;

    // Draw anchor: glowing mine/bomb
    this._drawAnchorBomb(ax, ay);

    // Track label position if it exists
    if (this._anchorLabel?.scene) {
      this._anchorLabel.setPosition(ax, ay + 28);
    }

    // Draw glowing weapon tether (tripwire)
    // Outer soft glow pass
    this._tetherGraphics.lineStyle(10, 0x00FFFF, 0.14);
    this._tetherGraphics.beginPath();
    this._tetherGraphics.moveTo(ax, ay);
    this._tetherGraphics.lineTo(px, py);
    this._tetherGraphics.strokePath();
    // Bright core line
    this._tetherGraphics.lineStyle(3, 0x00FFFF, 0.88);
    this._tetherGraphics.beginPath();
    this._tetherGraphics.moveTo(ax, ay);
    this._tetherGraphics.lineTo(px, py);
    this._tetherGraphics.strokePath();

    // Damage enemies that intersect the tether
    const halfWidth = this.level >= 2 ? 25 : 15;
    const dmgPerFrame = 12 * (delta / 1000);
    this._damageTether(ax, ay, px, py, halfWidth, dmgPerFrame);
  }

  // ---- Internal helpers ----

  _plantAnchor() {
    if (this._replantCooldown) return; // prevent spam: 3s cooldown after manual detonate
    const player = this.scene.player;
    if (!player?.active) return;
    this._anchorX = player.x;
    this._anchorY = player.y;
    this._state = STATE.ANCHORED;

    // "ACT = DETONATE" label that stays near the anchor
    if (this._anchorLabel?.scene) this._anchorLabel.destroy();
    this._anchorLabel = this.scene.add.text(this._anchorX, this._anchorY + 28, 'ACT = DETONATE', {
      fontFamily: 'Arial', fontSize: '14px', fontStyle: 'bold',
      color: '#00FFFF', stroke: '#000000', strokeThickness: 2,
    }).setOrigin(0.5).setDepth(21).setScrollFactor(1);

    // Screen notification so the player sees the state change
    const notice = this.scene.add.text(GAME.WIDTH / 2, 200, 'RIPCORD PLANTED\nACT to DETONATE', {
      fontFamily: 'Arial', fontSize: '26px', fontStyle: 'bold',
      color: '#00FFFF', stroke: '#000000', strokeThickness: 3,
      align: 'center',
    }).setOrigin(0.5).setDepth(30).setScrollFactor(0);
    this.scene.tweens.add({
      targets: notice, alpha: 0, delay: 1400, duration: 400,
      onComplete: () => { if (notice.scene) notice.destroy(); },
    });
  }

  _detonate(isDeadMansSwitch) {
    if (this._state !== STATE.ANCHORED) return;
    this._state = STATE.IDLE;

    const ax = this._anchorX;
    const ay = this._anchorY;

    // Determine blast params by level + trigger type
    let radius, damage;
    if (this.level >= 3 && isDeadMansSwitch) {
      radius = 300;
      damage = 90; // 150% of base L3
    } else if (this.level >= 2) {
      radius = 280;
      damage = 80;
    } else {
      radius = 200;
      damage = 60;
    }

    // Destroy anchor label
    if (this._anchorLabel?.scene) { this._anchorLabel.destroy(); this._anchorLabel = null; }

    // Camera shake
    this.scene.cameras.main.shake(200, 0.01);

    // "DETONATED!" flash text
    const label = isDeadMansSwitch ? "DEAD MAN'S SWITCH!" : 'DETONATED!';
    const flashTxt = this.scene.add.text(ax, ay - 50, label, {
      fontFamily: 'Arial', fontSize: '30px', fontStyle: 'bold',
      color: '#FFFFFF', stroke: '#00FFFF', strokeThickness: 4,
    }).setOrigin(0.5).setDepth(30);
    this.scene.tweens.add({
      targets: flashTxt, y: ay - 160, alpha: 0, duration: 700,
      onComplete: () => { if (flashTxt.scene) flashTxt.destroy(); },
    });

    // AoE explosion effect
    if (this.scene.explosions) {
      this.scene.explosions.play(ax, ay, 'enemy_explosion', 9, 0.16);
    }

    // Flash ring
    this._spawnDetonationRing(ax, ay, radius);

    // Damage enemies in radius
    if (this.scene.weaponManager) {
      this.scene.weaponManager.damageEnemiesInRadius(ax, ay, radius, damage);
    }

    // C03+K05 synergy: if EchoChamber zone overlaps detonation point, boost echo multiplier
    const weaponManager = this.scene.weaponManager;
    const echoChamber = weaponManager?.activeControlWeapons?.get('C03');
    if (echoChamber?._zoneActive && echoChamber?._zoneGraphics) {
      const dist = Math.hypot(ax - echoChamber._zoneX, ay - echoChamber._zoneY);
      const zoneR = echoChamber._zoneRadius ?? 100;
      if (dist <= zoneR + radius) {
        // Detonation overlaps echo zone — activate boost for 2s
        echoChamber._zoneGraphics.setData('echoBoostActive', true);
        this.scene.time.delayedCall(2000, () => {
          if (echoChamber._zoneGraphics?.scene) {
            echoChamber._zoneGraphics.setData('echoBoostActive', false);
          }
        });
      }
    }

    // Clear graphics immediately
    if (this._anchorGraphics) this._anchorGraphics.clear();
    if (this._tetherGraphics) this._tetherGraphics.clear();

    // Replant cooldown — only for manual detonates, not Dead Man's Switch
    if (!isDeadMansSwitch) {
      this._replantCooldown = true;
      this.scene.time.delayedCall(3000, () => { this._replantCooldown = false; });
    }

    // Dead Man's Switch: re-anchor immediately at current player position
    if (this.level >= 3 && isDeadMansSwitch && this.scene.player?.active) {
      this.scene.time.delayedCall(80, () => {
        if (this.active) this._plantAnchor();
      });
    }
  }

  _damageTether(ax, ay, px, py, halfWidth, dmgPerFrame) {
    const dx = px - ax;
    const dy = py - ay;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1) return;

    // Unit vector along tether
    const ux = dx / len;
    const uy = dy / len;

    // Perpendicular
    const nx = -uy;
    const ny = ux;

    this.scene.enemies.getChildren().forEach((e) => {
      if (!e.active) return;

      // Project enemy center onto tether line
      const ex = e.x - ax;
      const ey = e.y - ay;

      // Along-tether distance
      const along = ex * ux + ey * uy;

      // Only intersect within tether segment
      if (along < 0 || along > len) return;

      // Perpendicular distance
      const perp = Math.abs(ex * nx + ey * ny);

      if (perp <= halfWidth) {
        const hp = (e.getData('hp') || 0) - dmgPerFrame;
        e.setData('hp', hp);
        if (hp <= 0) {
          // Kill the enemy properly
          const exh = e.getData?.('exhaustSprite');
          if (exh) exh.destroy();
          if (this.scene.explosions) this.scene.explosions.play(e.x, e.y, 'enemy_explosion', 9, 0.12);
          if (this.scene.audio) this.scene.audio.playEnemyExplosion?.();
          const enemyType = e.getData('enemyType') || 'grunt';
          if (this.scene.xpManager) {
            this.scene.xpManager.spawnOrb(e.x, e.y, this.scene.xpManager.getXPForEnemy(enemyType));
          }
          e.destroy();
          this.scene.waveManager?.onEnemyRemoved?.();
        }
      }
    });
  }

  _drawAnchorBomb(x, y) {
    const g = this._anchorGraphics;
    const pulse = 0.65 + 0.35 * Math.sin(this._anchorPulseT * 5);

    // Outer pulsing glow ring
    g.fillStyle(0x00FFFF, 0.10 * pulse);
    g.fillCircle(x, y, 38);
    g.fillStyle(0x00FFFF, 0.22 * pulse);
    g.fillCircle(x, y, 26);

    // Dark mine body
    g.fillStyle(0x003333, 1.0);
    g.fillCircle(x, y, 16);

    // Pulsing outer ring
    g.lineStyle(2, 0x00FFFF, pulse);
    g.strokeCircle(x, y, 16);

    // X cross — mine pattern
    g.lineStyle(2, 0x00FFFF, pulse * 0.8);
    g.beginPath();
    g.moveTo(x - 9, y - 9); g.lineTo(x + 9, y + 9);
    g.moveTo(x + 9, y - 9); g.lineTo(x - 9, y + 9);
    g.strokePath();

    // Hot center dot
    g.fillStyle(0x00FFFF, pulse);
    g.fillCircle(x, y, 4);
  }

  _spawnDetonationRing(x, y, radius) {
    const scene = this.scene;
    const ring = scene.add.graphics().setDepth(25);
    ring.lineStyle(3, 0x00ffff, 0.9);
    ring.strokeCircle(x, y, 10);
    scene.tweens.add({
      targets: ring,
      scaleX: radius / 10,
      scaleY: radius / 10,
      alpha: 0,
      duration: 300,
      ease: 'Quad.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  // ---- Dead Man's Switch wiring ----

  _wireDMSListener() {
    if (this._dmsBound) return;
    // We watch for playerShieldCurrent changes that happen during damagePlayer.
    // Since there's no event emitter, we poll via a minimal per-damage hook
    // injected onto the scene. GameScene.damagePlayer() does not emit events,
    // so we wrap it once (idempotent wrap guard).
    const scene = this.scene;
    if (!scene._ripcordDMSPatched) {
      scene._ripcordDMSPatched = true;
      const origDamage = scene.damagePlayer.bind(scene);
      scene.damagePlayer = (...args) => {
        const hpBefore = scene.hp;
        origDamage(...args);
        const hpAfter = scene.hp;
        // HP dropped = actual hit (not shield block)
        if (hpAfter < hpBefore && scene._ripcordDMSWeapon?.active) {
          scene._ripcordDMSWeapon._onPlayerHPDamage();
        }
      };
    }
    scene._ripcordDMSWeapon = this;
    this._dmsBound = true;
  }

  _removeDMSListener() {
    if (!this._dmsBound) return;
    if (this.scene._ripcordDMSWeapon === this) {
      this.scene._ripcordDMSWeapon = null;
    }
    this._dmsBound = false;
  }

  _onPlayerHPDamage() {
    // Dead Man's Switch: auto-detonate at 150% power
    if (this._state === STATE.ANCHORED) {
      this._detonate(true);
    }
  }
}
