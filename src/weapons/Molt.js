/**
 * Molt.js - K06 Kill Weapon
 *
 * Active-button weapon: pressing the button "molts" the ship, leaving an
 * autonomous turret at the current position while the pilot moves unarmed
 * at +50% speed in an invisible form. Pressing again (or after 8s) re-forms
 * the player at the turret location.
 *
 * Level 2: stronger turret scaling, re-form timeout 10s
 * Level 3: Metamorphosis — re-form grants +30% dmg +20% speed for 5s;
 *          at 1 HP, turret fires at 3x rate.
 */
import { KillWeaponBase } from './KillWeaponBase.js';

const STATE = { MERGED: 'MERGED', MOLTED: 'MOLTED' };

const MOLT_BASE_INTERVAL = 600;    // ms between turret shots (base)
const MOLT_TIMEOUT_L1   = 8000;   // ms before auto-reform (L1/L2 cap)
const MOLT_TIMEOUT_L2   = 10000;  // ms before auto-reform at L2+

export class Molt extends KillWeaponBase {
  constructor(scene) {
    super(scene);

    this._state = STATE.MERGED;

    // Turret
    this._turretSprite  = null;
    this._turretTimer   = null;

    // Reform timeout
    this._reformTimeout = null;

    // Speed override applied while molted
    this._speedBonusApplied = false;

    // Metamorphosis buff timer
    this._metamorphTimer = null;
  }

  onActivate() {
    // Nothing to create — turret is spawned on molt
  }

  onDeactivate() {
    // Clean up any active molt
    if (this._state === STATE.MOLTED) {
      this._reform(false);
    }
    this._clearMetamorphBuff();
  }

  onLevelUp(n) {
    // Level changes are passive — they affect the NEXT molt only.
    // If currently molted, recalculate turret fire rate.
    if (this._state === STATE.MOLTED && this._turretTimer) {
      this._restartTurretTimer();
    }
  }

  // ---- Active button ----

  onActivateButton() {
    if (this._state === STATE.MERGED) {
      this._molt();
    } else {
      this._reform(true); // manual reform = apply metamorphosis
    }
  }

  // ---- Per-frame update ----

  onUpdate(delta) {
    // Turret follows a fixed position; no per-frame movement needed.
    // At L3 check 1-HP condition dynamically.
    if (this._state === STATE.MOLTED && this.level >= 3) {
      const hp = this.scene.hp || 0;
      const turretKey = this._turretFireKey;
      if (hp <= 1 && turretKey !== 'fury') {
        this._turretFireKey = 'fury';
        this._restartTurretTimer();
      } else if (hp > 1 && turretKey === 'fury') {
        this._turretFireKey = 'normal';
        this._restartTurretTimer();
      }
    }
  }

  // ---- Internal helpers ----

  _molt() {
    const scene = this.scene;
    const player = scene.player;
    if (!player?.active) return;

    this._state = STATE.MOLTED;
    this._turretFireKey = 'normal';

    // Spawn turret at player position
    this._spawnTurret(player.x, player.y);

    // Hide player ship sprite but keep physics body
    player.setAlpha(0.2);

    // Apply speed bonus
    if (scene.playerStats) {
      scene.playerStats.addPercent('playerSpeed', 0.5);
      this._speedBonusApplied = true;
    }

    // Reform timeout
    const timeout = this.level >= 2 ? MOLT_TIMEOUT_L2 : MOLT_TIMEOUT_L1;
    this._reformTimeout = scene.time.delayedCall(timeout, () => {
      if (this._state === STATE.MOLTED) this._reform(false);
    });
  }

  _reform(applyMetamorph) {
    const scene = this.scene;
    const player = scene.player;

    // Teleport player to turret position before destroying it
    if (this._turretSprite && player?.active) {
      player.x = this._turretSprite.x;
      player.y = this._turretSprite.y;
    }

    // Destroy turret
    this._destroyTurret();

    // Restore player visibility
    if (player) player.setAlpha(1);

    // Remove speed bonus
    if (this._speedBonusApplied && scene.playerStats) {
      scene.playerStats.removePercent('playerSpeed', 0.5);
      this._speedBonusApplied = false;
    }

    this._state = STATE.MERGED;

    // "REFORMED!" flash at player position
    if (player?.active) {
      const reformTxt = this.scene.add.text(player.x, player.y - 50, 'REFORMED!', {
        fontFamily: 'Arial', fontSize: '24px', fontStyle: 'bold',
        color: '#FF9999', stroke: '#000000', strokeThickness: 3,
      }).setOrigin(0.5).setDepth(30);
      this.scene.tweens.add({
        targets: reformTxt, y: player.y - 130, alpha: 0, duration: 800,
        onComplete: () => { if (reformTxt.scene) reformTxt.destroy(); },
      });
    }

    // Clear reform timeout (in case called manually)
    if (this._reformTimeout) {
      this._reformTimeout.remove();
      this._reformTimeout = null;
    }

    // Metamorphosis (L3, manual reform only)
    if (applyMetamorph && this.level >= 3 && player?.active) {
      this._applyMetamorphBuff();
    }
  }

  _spawnTurret(x, y) {
    const scene = this.scene;

    // Create turret using player texture
    const playerTextureKey = scene.player?.texture?.key || 'player_ship';
    this._turretSprite = scene.add.image(x, y, playerTextureKey)
      .setDepth(15)
      .setScale(scene.player?.scaleX || 0.12, scene.player?.scaleY || 0.12)
      .setTint(0xFF4444);

    // "TURRET ONLINE" flash
    const onlineTxt = scene.add.text(x, y - 44, 'TURRET\nONLINE', {
      fontFamily: 'Arial', fontSize: '20px', fontStyle: 'bold',
      color: '#FF8888', stroke: '#000000', strokeThickness: 2,
      align: 'center',
    }).setOrigin(0.5).setDepth(30);
    scene.tweens.add({
      targets: onlineTxt, y: y - 120, alpha: 0, delay: 300, duration: 600,
      onComplete: () => { if (onlineTxt.scene) onlineTxt.destroy(); },
    });

    // Begin firing
    this._startTurretFiring();
  }

  _destroyTurret() {
    if (this._turretTimer) {
      this._turretTimer.remove();
      this._turretTimer = null;
    }
    if (this._turretSprite) {
      this._turretSprite.destroy();
      this._turretSprite = null;
    }
  }

  _startTurretFiring() {
    this._restartTurretTimer();
  }

  _restartTurretTimer() {
    if (this._turretTimer) {
      this._turretTimer.remove();
      this._turretTimer = null;
    }
    if (this._state !== STATE.MOLTED) return;

    const interval = this._getTurretInterval();
    this._turretTimer = this.scene.time.addEvent({
      delay: interval,
      loop: false,
      callback: () => {
        this._turretFire();
        // Reschedule (dynamic interval for L3 fury)
        this._restartTurretTimer();
      },
    });
  }

  _getTurretInterval() {
    const scene = this.scene;
    const hp = scene.hp || 1;
    const maxHP = scene.playerMaxHP || 5;
    const hpLost = Math.max(0, maxHP - hp);

    // L1: base + hpLost * 5ms bonus per HP missing
    // L2: hpLost * 15ms bonus (3x scaling)
    let bonus;
    if (this.level >= 2) {
      bonus = hpLost * 15;
    } else {
      bonus = hpLost * 5;
    }

    // Fury mode at L3: 3x fire rate when at 1 HP
    if (this.level >= 3 && hp <= 1) {
      return Math.max(50, Math.floor((MOLT_BASE_INTERVAL - bonus) / 3));
    }

    return Math.max(100, MOLT_BASE_INTERVAL - bonus);
  }

  _turretFire() {
    if (!this._turretSprite || !this._turretSprite.active) return;
    const scene = this.scene;

    // Find nearest enemy to turret
    const tx = this._turretSprite.x;
    const ty = this._turretSprite.y;
    let closest = null;
    let minDist = Infinity;

    scene.enemies.getChildren().forEach((e) => {
      if (!e.active) return;
      const d = Math.hypot(e.x - tx, e.y - ty);
      if (d < minDist) { minDist = d; closest = e; }
    });

    if (!closest) return;

    // Aim at closest enemy
    const angle = Math.atan2(closest.y - ty, closest.x - tx);
    const speed = 500;
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;

    // Spawn bullet from playerBullets pool with red-orange tint (turret color)
    const b = scene.playerBullets?.get(tx, ty);
    if (!b) return;
    b.setActive(true).setVisible(true);
    b.setScale(0.08);
    b.body.enable = true;
    b.setVelocity(vx, vy);
    b.setRotation(angle + Math.PI / 2);
    b.setTint(0xFF6644);
    b.body.setSize(b.width * 0.4, b.height * 0.6);

    const damage = scene.playerDamage || 10;
    b.setData('damage', damage);
    b.setData('isCrit', false);
    b.setData('pierce', 0);
    b.setData('pierceCount', 0);
    b.setData('fromTurret', true);

    b.update = function () {
      if (this.y < -50 || this.y > 2000 || this.x < -50 || this.x > 1200) {
        this.setActive(false).setVisible(false);
        this.body.enable = false;
      }
    };
  }

  _applyMetamorphBuff() {
    const scene = this.scene;
    this._clearMetamorphBuff();

    if (scene.playerStats) {
      scene.playerStats.addPercent('playerDamage', 0.30);
      scene.playerStats.addPercent('playerSpeed', 0.20);
    }

    scene.showFloatingText?.(scene.player?.x || 540, (scene.player?.y || 960) - 80,
      'METAMORPHOSIS!', '#FF4444');

    this._metamorphTimer = scene.time.delayedCall(5000, () => {
      this._clearMetamorphBuff();
    });
  }

  _clearMetamorphBuff() {
    if (!this._metamorphTimer) return;
    this._metamorphTimer.remove();
    this._metamorphTimer = null;

    const scene = this.scene;
    if (scene.playerStats) {
      scene.playerStats.removePercent('playerDamage', 0.30);
      scene.playerStats.removePercent('playerSpeed', 0.20);
    }
  }
}
