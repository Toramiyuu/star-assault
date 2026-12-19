// AAXBoss coordinates are camera.worldView-relative (Phase 22).
// GAME import removed — all positioning uses camera.worldView read fresh each frame.
import {
  fireLasers,
  fireMouthSpread,
  fireSpiralBurst,
  fireScreamBlast,
  fireBulletCurtain,
  fireLaserSweep,
  updateAttackCycleP1,
  updateAttackCycleP2,
  resetAAXPooledBullet,
  trackAAXBulletAnimation,
  cancelAAXBulletAnimation,
} from "./AAXBossAttacks.js";
import {
  triggerHornModeTransition,
  defeatBoss,
  cleanupAlexOrbitals,
  cleanupHornTransition,
  cleanupHornDialogue,
} from "./AAXBossHornMode.js";
import { buildHUD, redrawHUDFill } from "./AAXBossHUD.js";
import {
  updateAura,
  updateLaserCollisions,
  announcePhase,
  startCombatTaunts,
  stopCombatTaunts,
  cleanupPhaseAnnouncement,
  cleanupPhaseTransformation,
} from "./AAXBossEffects.js";
import { resolvePlayerDamage } from "../systems/CombatResolver.js";
import { getRunStream } from '../systems/RunRngService.js';

const PHASE_FRAMES = [
  [3, 4, 5],
  [6, 7, 8],
  [0, 1, 2],
  [0, 1, 2, 9, 10, 11],
];
const PAIN_FRAME = 7;

export class AAXBoss {
  constructor(scene, random, bossManager) {
    this.scene = scene;
    this.random = random || getRunStream(scene, 'boss/aax/gameplay');
    this.cosmeticRandom = getRunStream(scene, 'boss/aax/cosmetic');
    this.bossManager = bossManager;
    this.active = false;
    this._destroyed = false;
    this.sprite = null;
    this.aura = null;
    this.hp = 0;
    this.maxHP = 0;
    this.phase = 1;
    this.entryComplete = false;
    this.hornModeActive = false;
    this.cutsceneActive = false;

    this.animFrame = 0;
    this.animTimer = 0;
    this.painTimer = 0;
    this.painTint = false;

    this.lastLaserTime = -10000;
    this.lastMouthTime = -10000;
    this.lastSpiralTime = -10000;
    this.lastScreamTime = -10000;
    this.activeLasers = [];
    this.spiralAngle = 0;

    // Rhythm-cycle state (Phase 1 / Phase 2 attack sequencing)
    this._rhythmTimer = 0;
    this._laserFired = false;
    this._mouthFired1 = false;
    this._mouthFired2 = false;
    this._diveTelegraphed = false;
    this._diveStarted = false;
    this._rhythmDiveRequested = false;
    this._hornModeTriggered = false;
    this._isPhase2 = false;
    this._hornBeamFired = false;
    this._p2SpiralTimer = 0;
    this._p2ScreamTimer = 0;
    this._p2CycleCount = 0;

    this.movementPauseCount = 0;
    this.pauseTimeAccumulator = 0;
    this.lastPauseStart = 0;

    this.diveState = 'none';
    this.diveTimer = 0;
    this.lastDiveTime = -10000;
    this.diveTargetX = 0;
    // Dive defaults — will be recalculated from camera.worldView at dive start
    this.diveStartX = 0;
    this.diveStartY = 340;
    this._returnStartY = 340;
    this._returnStartX = 0;
    this._diveBurstFired = false;

    this.hudBg = null;
    this.hudFill = null;
    this.hudLabel = null;

    // Phase 4 Fury Mode (triggered at 50% of Horn Mode HP)
    this._furyStarted = false;

    // Phase 12: Alex orbital face-drones (Phase 1) and corrupted orbitals (Horn Mode)
    this._alexCycleCount = 0;
    this._alexOrbitals = [];
    this._alexOrbitalGroup = null;
    this._alexOrbitalAngleOffset = 0;
    this._alexOrbitalsSpawned = false;
    this._alexOrbitalFloorActive = false;
    this._alexHornOrbitalSpawned = false;
    this._alexHornOrbitals = [];
    this._alexHornOrbitalGroup = null;
  }

  spawn(hp, instant) {
    this.active = true;
    this.hp = hp;
    this.maxHP = hp;
    this._alexOrbitalFloor = Math.floor(hp * 0.75); // 2250 for 3000 HP
    this.phase = 1;
    const scene = this.scene;

    const hasSheet = scene.textures.exists("boss-aax");
    const texKey = hasSheet ? "boss-aax" : "boss_01";
    const initFrame = hasSheet ? 3 : undefined;
    // Spawn in world space — above camera viewport or at homeY offset
    const wv = scene.cameras.main.worldView;
    const homeYWorld = wv.y + 340; // 340px offset from camera top
    this.sprite = scene.add.image(
      wv.x + wv.width / 2,
      instant ? homeYWorld : wv.y - 300,
      texKey,
      initFrame,
    );

    if (hasSheet) {
      const src = scene.textures.get("boss-aax").source[0];
      const scale = 280 / Math.max(src.width / 3, src.height / 4);
      this.sprite.setScale(scale);
    } else {
      this.sprite.setScale(0.5);
    }
    this.sprite.setDepth(12);
    this.sprite.setData?.('isBoss', true);
    this.sprite.setData?.('bossRef', this);

    this.aura = scene.add.graphics().setDepth(11);
    buildHUD(this);

    const beginFight = () => {
      this.entryComplete = true;
      this.announcePhase(1);
      scene.audio.playBossLaughEntry();
      startCombatTaunts(this);
      // Set up initial taunts
      scene.narrative?.onBossPhaseChange('boss_aax', 1);
    };

    if (instant) {
      beginFight();
    } else {
      scene.tweens.add({
        targets: this.sprite,
        y: homeYWorld,
        duration: 1500,
        ease: "Bounce.easeOut",
        onComplete: () => {
          // Narrative: AAX intro cutscene before fight
          if (scene.narrative) {
            scene.narrative.onBossIntro('boss_aax', beginFight);
          } else {
            beginFight();
          }
        },
      });
    }
  }

  _redrawHUDFill() {
    redrawHUDFill(this);
  }

  announcePhase(n) {
    announcePhase(this, n);
  }

  update(time, delta) {
    if (!this.active || !this.sprite?.active) {
      if (this._wasActive !== false) {
        console.warn(
          "[BOSS] update stopped — active:",
          this.active,
          "sprite:",
          this.sprite?.active,
        );
        this._wasActive = false;
      }
      return;
    }
    this._wasActive = true;
    this._updateAnimation(delta);
    this._updateMovement(time);
    updateAura(this, time);
    updateLaserCollisions(this);
    this._checkBulletHits();

    // Narrative: periodic taunts (~every 12s)
    this._tauntTimer = (this._tauntTimer || 0) + delta;
    if (this._tauntTimer >= 12000 && !this.cutsceneActive) {
      this._tauntTimer = 0;
      this.scene.narrative?.triggerTaunt();
    }
    this._checkPlayerCollision();
    // Phase 12: update Alex orbital face-drones and Horn Mode corrupted orbitals
    this._updateAlexOrbitals(delta);
    if (!this.entryComplete || this.cutsceneActive) return;
    this._updateDive(time, delta);

    if (this.diveState !== 'none') return;

    // Phase 4 (Horn Mode) — relentless overlapping attacks
    if (this.hornModeActive) {
      const spd = 1.6; // faster than before (was 1.4)
      if (time - this.lastLaserTime > 2000 / spd) {
        this.lastLaserTime = time;
        fireLasers(this);
        this.scene.time.delayedCall(250, () => {
          if (this.active) fireLasers(this);
        });
      }
      if (time - this.lastMouthTime > 1800 / spd) {
        this.lastMouthTime = time;
        fireMouthSpread(this);
        this.scene.time.delayedCall(350, () => {
          if (this.active) fireMouthSpread(this);
        });
        this.scene.time.delayedCall(700, () => {
          if (this.active) fireMouthSpread(this);
        });
      }
      if (time - this.lastSpiralTime > 1200 / spd) {
        this.lastSpiralTime = time;
        fireSpiralBurst(this);
      }
      if (time - this.lastScreamTime > 3500 / spd) {
        this.lastScreamTime = time;
        fireScreamBlast(this);
      }
      // Horn Mode also gets laser sweep every 5s and bullet curtain every 6s
      this._hornLaserTimer = (this._hornLaserTimer || 0) + (time - (this._hornLastTime || time));
      this._hornCurtainTimer = (this._hornCurtainTimer || 0) + (time - (this._hornLastTime || time));
      this._hornLastTime = time;
      if (this._hornLaserTimer > 5000) {
        this._hornLaserTimer = 0;
        this._hornLaserDir = (this._hornLaserDir || 1) * -1;
        fireLaserSweep(this, this._hornLaserDir);
      }
      if (this._hornCurtainTimer > 6000) {
        this._hornCurtainTimer = 0;
        fireBulletCurtain(this, 3);
      }
      return;
    }

    // Independent overlapping attacks (all pre-horn-mode phases)
    this._aaxLaserSweepTimer = (this._aaxLaserSweepTimer || 0) + delta;
    this._aaxCurtainTimer = (this._aaxCurtainTimer || 0) + delta;

    if (this._isPhase2) {
      // Phase 2: laser sweep every 6s, bullet curtain every 7s
      if (this._aaxLaserSweepTimer > 6000) {
        this._aaxLaserSweepTimer = 0;
        this._aaxLaserDir = (this._aaxLaserDir || 1) * -1;
        fireLaserSweep(this, this._aaxLaserDir);
      }
      if (this._aaxCurtainTimer > 7000) {
        this._aaxCurtainTimer = 0;
        fireBulletCurtain(this, 3);
      }
    } else {
      // Phase 1: laser sweep every 9s
      if (this._aaxLaserSweepTimer > 9000) {
        this._aaxLaserSweepTimer = 0;
        this._aaxLaserDir = (this._aaxLaserDir || 1) * -1;
        fireLaserSweep(this, this._aaxLaserDir);
      }
    }

    // Phase 1 / Phase 2 — choreographed rhythm cycles
    if (this._isPhase2) {
      updateAttackCycleP2(this, delta);
    } else {
      updateAttackCycleP1(this, delta);
    }
  }

  _updateAnimation(delta) {
    if (this.cutsceneActive) return;
    if (this.painTimer > 0) {
      this.painTimer -= delta;
      if (this.painTimer <= 0) {
        this.painTimer = 0;
        if (this.sprite?.active) this.sprite.clearTint();
      }
      return;
    }
    this.animTimer += delta;
    const fps = this.hornModeActive ? 6 : 8;
    if (this.animTimer > 1000 / fps) {
      this.animTimer = 0;
      if (this.hornModeActive) {
        this.animFrame = (this.animFrame + 1) % 9;
        if (this.sprite?.active) this.sprite.setFrame(this.animFrame);
      } else {
        const frames = PHASE_FRAMES[this.phase - 1];
        this.animFrame = (this.animFrame + 1) % frames.length;
        if (this.sprite?.active && this.scene.textures.exists("boss-aax")) {
          this.sprite.setFrame(frames[this.animFrame]);
        }
      }
    }
  }

  pauseMovement() {
    if (this.movementPauseCount === 0) {
      this.lastPauseStart = this.scene.time.now;
    }
    this.movementPauseCount++;
  }

  resumeMovement() {
    this.movementPauseCount = Math.max(0, this.movementPauseCount - 1);
    if (this.movementPauseCount === 0 && this.lastPauseStart > 0) {
      this.pauseTimeAccumulator += this.scene.time.now - this.lastPauseStart;
      this.lastPauseStart = 0;
    }
  }

  _updateMovement(time) {
    if (!this.entryComplete || !this.sprite?.active || this.cutsceneActive)
      return;
    if (this.movementPauseCount > 0 || this.diveState !== 'none') return;
    // SlowField/FrostVeil passive CC: read slowFactor from sprite data
    const slowFactor = this.sprite.getData('slowFactor') ?? 1.0;
    const effectiveTime = time - this.pauseTimeAccumulator;
    const amplitude = this.phase >= 4 ? 400 : this.phase >= 3 ? 350 : 250;
    const speed = this.phase >= 4 ? 1800 : this.phase >= 3 ? 2200 : 2800;
    // Divide speed by slowFactor to extend the sine period (slower lateral oscillation)
    // Movement oscillation relative to camera viewport center
    const mvWv = this.scene.cameras.main.worldView;
    const newX =
      mvWv.x + mvWv.width / 2 + Math.sin((effectiveTime / (speed / slowFactor)) * Math.PI * 2) * amplitude;
    const bobY = mvWv.y + 340 + Math.sin((effectiveTime / 1500) * Math.PI * 2) * 30;
    this.sprite.setPosition(newX, bobY);
  }

  _startDiveWarning() {
    this.diveState = 'warning';
    this.diveTimer = 0;
    this.pauseMovement();
    if (this.sprite?.active) {
      this.diveStartX = this.sprite.x;
      this.diveStartY = this.sprite.y;
    }
  }

  _updateDive(time, delta) {
    if (this.diveState === 'none') {
      if (this.cutsceneActive) return;
      if (this.hornModeActive) {
        // Horn Mode uses legacy interval-driven dives
        const interval = 5000;
        if (time - this.lastDiveTime > interval) {
          this._startDiveWarning();
        }
      } else if (this._rhythmDiveRequested) {
        // Rhythm cycle requested a dive
        this._rhythmDiveRequested = false;
        this._startDiveWarning();
      }
      return;
    }

    this.diveTimer += delta;

    switch (this.diveState) {
      case 'warning':
        if (this.sprite?.active) {
          const shakeX = (this.cosmeticRandom() - 0.5) * 8;
          const shakeY = (this.cosmeticRandom() - 0.5) * 8;
          this.sprite.setPosition(this.diveStartX + shakeX, this.diveStartY + shakeY);
          // Rapid alpha + tint flash: 80ms intervals for high-visibility telegraph
          const flashCycle = Math.floor(this.diveTimer / 80) % 2;
          if (flashCycle === 0) {
            this.sprite.setTint(0xff4400);
            this.sprite.setAlpha(1.0);
          } else {
            this.sprite.clearTint();
            this.sprite.setAlpha(0.4);
          }
        }
        if (this.diveTimer >= 800) {
          if (this.sprite?.active) this.sprite.setAlpha(1.0);
          this.diveTimer = 0;
          this.diveState = 'tracking';
          if (this.sprite?.active) this.sprite.clearTint();
          const player = this.scene.player;
          const dvWv = this.scene.cameras.main.worldView;
          this.diveTargetX = player?.active ? player.x : dvWv.x + dvWv.width / 2;
        }
        break;

      case 'tracking':
        if (this.sprite?.active) {
          const player = this.scene.player;
          if (player?.active) this.diveTargetX = player.x;
          const currentX = this.sprite.x;
          this.sprite.setPosition(currentX + (this.diveTargetX - currentX) * 0.03, this.diveStartY);
        }
        if (this.diveTimer >= 1000) {
          this.diveTimer = 0;
          this.diveState = 'diving';
          this._diveBurstFired = false;
          if (this.sprite?.active) this.diveStartX = this.sprite.x;
        }
        break;

      case 'diving': {
        const diveProgress = Math.min(this.diveTimer / 1500, 1);
        const eased = diveProgress * diveProgress;
        const dWv = this.scene.cameras.main.worldView;
        const targetY = dWv.y + dWv.height * 0.75;
        if (this.sprite?.active) {
          const player = this.scene.player;
          if (player?.active) {
            this.sprite.x += (player.x - this.sprite.x) * 0.01;
          }
          this.sprite.y = this.diveStartY + (targetY - this.diveStartY) * eased;
        }
        if (diveProgress >= 0.95 && !this._diveBurstFired) {
          this._diveBurstFired = true;
          this._fireDiveBurst();
        }
        if (this.diveTimer >= 1500) {
          this.diveTimer = 0;
          this.diveState = 'returning';
          if (this.sprite?.active) {
            this._returnStartY = this.sprite.y;
            this._returnStartX = this.sprite.x;
          }
        }
        break;
      }

      case 'returning': {
        const returnProgress = Math.min(this.diveTimer / 1500, 1);
        const eased = 1 - (1 - returnProgress) * (1 - returnProgress);
        if (this.sprite?.active) {
          const rWv = this.scene.cameras.main.worldView;
          const returnHomeY = rWv.y + 340;
          const returnCenterX = rWv.x + rWv.width / 2;
          this.sprite.y = this._returnStartY + (returnHomeY - this._returnStartY) * eased;
          this.sprite.x = this._returnStartX + (returnCenterX - this._returnStartX) * eased;
        }
        if (this.diveTimer >= 1500) {
          this.diveState = 'none';
          this.diveTimer = 0;
          this.lastDiveTime = time;
          this.resumeMovement();
        }
        break;
      }
    }
  }

  _fireDiveBurst() {
    if (!this.sprite?.active) return;
    const cx = this.sprite.x;
    const cy = this.sprite.y;
    const speed = 400;
    const useMissile = this.scene.textures.exists('cp_missile1_fly_0');
    for (let i = 0; i < 12; i++) {
      const angle = Math.PI / 2 + ((i - 5.5) / 12) * (Math.PI * 0.7);
      const b = this.scene.enemyBullets.get(cx, cy);
      if (!b) continue;
      resetAAXPooledBullet(b);
      b.setActive(true).setVisible(true);
      if (useMissile) {
        b.setTexture('cp_missile1_fly_0').clearTint().setScale(0.20).setTint(0xff6600);
        b.setRotation(angle + Math.PI / 2);
        let af = 0;
        trackAAXBulletAnimation(this.scene, b, 60, () => {
          af = (af + 1) % 10;
          b.setTexture(`cp_missile1_fly_${af}`);
        });
      } else {
        b.setScale(0.35).setTintFill(0xff6600);
      }
      b.body.enable = true;
      b.setData('damage', 25);
      b.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
      b.body.setSize(b.width * 0.5, b.height * 0.5);
      const dbScene = this.scene;
      b.update = function () {
        const dbWv = dbScene.cameras.main.worldView;
        if (this.y > dbWv.y + dbWv.height + 300 || this.y < dbWv.y - 300 || this.x < dbWv.x - 300 || this.x > dbWv.x + dbWv.width + 300) {
          this.setActive(false).setVisible(false);
          this.body.enable = false;
          cancelAAXBulletAnimation(this);
        }
      };
    }
  }

  _checkPhase() {
    if (this.cutsceneActive || this.hornModeActive || this._hornModeTriggered) return;
    const ratio = this.hp / this.maxHP;
    if (ratio <= 0.25) {
      this._hornModeTriggered = true;
      // Narrative: AAX phase 4 (horn mode / "FULL SEND")
      this.scene.narrative?.onBossPhaseChange('boss_aax', 4);
      triggerHornModeTransition(this);
      return;
    }
    const newPhase = ratio > 0.75 ? 1 : ratio > 0.5 ? 2 : 3;
    if (newPhase > this.phase) {
      this.phase = newPhase;
      this.animFrame = 0;
      this.scene.cameras.main.shake(300, 0.012);
      this.announcePhase(newPhase);
      // Narrative: AAX phase change
      this.scene.narrative?.onBossPhaseChange('boss_aax', newPhase);
    }
  }

  _checkBulletHits() {
    if (!this.sprite?.active || this.cutsceneActive) return;
    const sx = this.sprite.x;
    const sy = this.sprite.y;
    const hw = this.sprite.displayWidth * 0.35;
    const hh = this.sprite.displayHeight * 0.35;
    this.scene.playerBullets.getChildren().forEach((b) => {
      if (!b.active) return;
      if (b.x > sx - hw && b.x < sx + hw && b.y > sy - hh && b.y < sy + hh) {
        this.onBulletHit(b);
      }
    });
    if (this.scene.weaponManager?.weaponBullets) {
      this.scene.weaponManager.weaponBullets.getChildren().forEach((b) => {
        if (!b.active) return;
        if (b.x > sx - hw && b.x < sx + hw && b.y > sy - hh && b.y < sy + hh) {
          this.onBulletHit(b);
        }
      });
    }
  }

  _checkPlayerCollision() {
    if (!this.sprite?.active || this.cutsceneActive) return;
    const player = this.scene.player;
    if (!player?.active || this.scene.godMode || this.scene.isInvulnerable)
      return;
    const dx = Math.abs(player.x - this.sprite.x);
    const dy = Math.abs(player.y - this.sprite.y);
    const hw = this.sprite.displayWidth * 0.35;
    const hh = this.sprite.displayHeight * 0.35;
    if (dx < hw + 20 && dy < hh + 20) {
      this.scene.damagePlayer(20, 'bossContact'); // boss body contact damage
    }
  }

  onBulletHit(bullet) {
    if (!this.active || !bullet?.active || bullet.getData?.('_hitBoss')) return;
    bullet.setData?.('_hitBoss', true);
    bullet.setActive(false).setVisible(false);
    if (bullet.body) bullet.body.enable = false;
    const damage = bullet.getData('damage') || this.scene.playerDamage || 1;
    const isCrit = bullet.getData('isCrit') || false;

    // takeDamage owns the orbital floor, phase/fury transitions, HUD and defeat.
    const weaponId = bullet.getData('weaponId') || 'mainGun';
    const attackId = bullet.getData('shotId') || `${weaponId}:aax:${this.scene.time.now}`;
    const result = resolvePlayerDamage(this.scene, this.sprite, {
      weaponId,
      source: 'projectile',
      attackId,
      hitId: `${attackId}:boss`,
      finalDamage: damage,
      isCrit,
    });
    if (result.appliedDamage <= 0) return;

    if (this.hp % 50 === 0) console.log("[BOSS] HP:", this.hp, "/", this.maxHP);
    this.sprite.setTint(0xff0000);
    this.painTimer = 700;
    this.painTint = true;
    this.scene.time.delayedCall(200, () => {
      this.painTint = false;
      if (this.sprite?.active) {
        this.sprite.clearTint();
        if (!this.hornModeActive && this.scene.textures.exists("boss-aax"))
          this.sprite.setFrame(PAIN_FRAME);
      }
    });
    if (result.crit) {
      this.scene.showFloatingText(this.sprite.x, this.sprite.y - 80, 'CRIT!', '#ffcc00');
    }
  }

  _startFury() {
    if (this._furyStarted) return;
    this._furyStarted = true;

    // 1. Red flash — screen-space overlay using setScrollFactor(0)
    const cam = this.scene.cameras.main;
    const flash = this.scene.add.rectangle(
      cam.width / 2, cam.height / 2, cam.width, cam.height, 0xff0000, 0.5
    ).setDepth(99).setScrollFactor(0);
    this.scene.tweens.add({
      targets: flash, alpha: 0, duration: 500,
      onComplete: () => flash.destroy(),
    });

    // 2. FURY MODE! text — screen-space, Y as fraction of viewport height
    const txt = this.scene.add.text(cam.width / 2, cam.height * 0.74, 'FURY MODE!', {
      fontFamily: 'monospace', fontSize: '80px', color: '#ff0000',
      stroke: '#000', strokeThickness: 8,
    }).setOrigin(0.5).setDepth(100).setScrollFactor(0);
    this.scene.tweens.add({
      targets: txt, alpha: 0, y: cam.height * 0.63, duration: 1500,
      onComplete: () => txt.destroy(),
    });

    // 3. Full red tint
    if (this.sprite?.active) this.sprite.setTintFill(0xff0000);

    // 4. Camera shake
    this.scene.cameras.main.shake(800, 0.022);

    // 5. Audio
    this.scene.audio?.playBossFury?.();

    // 6. Update HUD HP bar (4 phases for AAXBoss)
    this.scene.hud?.showBossHP?.(this.hp, this.maxHP, 4);
  }

  // ─── Phase 12: Alex Orbital Methods ────────────────────────────────────────

  _spawnAlexOrbitals(count = 4) {
    if (!this.active || !this.sprite?.active) return;
    this._alexOrbitalGroup = this.scene.physics.add.group();
    this.scene.orbitalGroup = this._alexOrbitalGroup;

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const ox = this.sprite.x + Math.cos(angle) * 280;
      const oy = this.sprite.y + Math.sin(angle) * 280;

      let sprite;
      if (this.scene.textures.exists('boss01_flight_0')) {
        sprite = this.scene.physics.add.image(ox, oy, 'boss01_flight_0');
      } else {
        sprite = this.scene.physics.add.image(ox, oy, '__DEFAULT');
      }
      sprite.setScale(0.10).setDepth(11).setTintFill(0xaa44ff);
      sprite.body.enable = true;
      if (sprite.body?.setSize) {
        sprite.body.setSize(sprite.width * 0.6, sprite.height * 0.6);
      }
      this._alexOrbitalGroup.add(sprite);

      this._alexOrbitals.push({ sprite, angle, hp: 150, dead: false, _fireTimer: 0 });
    }

    // Wire overlaps with player bullets
    this.scene.physics.add.overlap(
      this.scene.playerBullets,
      this._alexOrbitalGroup,
      (bullet, orbSprite) => this._onAlexOrbitalHit(bullet, orbSprite)
    );
    if (this.scene.weaponManager?.weaponBullets) {
      this.scene.physics.add.overlap(
        this.scene.weaponManager.weaponBullets,
        this._alexOrbitalGroup,
        (bullet, orbSprite) => this._onAlexOrbitalHit(bullet, orbSprite)
      );
    }

    this._alexOrbitalsSpawned = true;
    this._alexOrbitalFloorActive = true;
    this.scene.cameras.main.flash(300, 100, 0, 255);
    this.scene.showFloatingText?.(this.sprite.x, this.sprite.y + 60, 'ESCORT DEPLOYED!', '#aa44ff');
  }

  _spawnHornOrbitals(count = 2) {
    if (!this.active || !this.sprite?.active) return;
    this._alexHornOrbitalGroup = this.scene.physics.add.group();

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const ox = this.sprite.x + Math.cos(angle) * 180;
      const oy = this.sprite.y + Math.sin(angle) * 180;

      let sprite;
      if (this.scene.textures.exists('boss01_flight_0')) {
        sprite = this.scene.physics.add.image(ox, oy, 'boss01_flight_0');
      } else {
        sprite = this.scene.physics.add.image(ox, oy, '__DEFAULT');
      }
      sprite.setScale(0.08).setDepth(11).setTintFill(0xff4400);
      sprite.body.enable = true;
      if (sprite.body?.setSize) {
        sprite.body.setSize(sprite.width * 0.6, sprite.height * 0.6);
      }
      this._alexHornOrbitalGroup.add(sprite);

      this._alexHornOrbitals.push({ sprite, angle, hp: 100, dead: false, _fireTimer: 0 });
    }

    // Wire overlaps — no HP floor, corrupted orbitals are secondary threats
    this.scene.physics.add.overlap(
      this.scene.playerBullets,
      this._alexHornOrbitalGroup,
      (bullet, orbSprite) => this._onAlexHornOrbitalHit(bullet, orbSprite)
    );
    if (this.scene.weaponManager?.weaponBullets) {
      this.scene.physics.add.overlap(
        this.scene.weaponManager.weaponBullets,
        this._alexHornOrbitalGroup,
        (bullet, orbSprite) => this._onAlexHornOrbitalHit(bullet, orbSprite)
      );
    }

    this.scene.cameras.main.flash(300, 255, 68, 0);
    this.scene.showFloatingText?.(this.sprite.x, this.sprite.y + 60, 'FINAL FORM!', '#ff4400');
  }

  _updateAlexOrbitals(delta) {
    // Update Phase 1 face-drones
    if (this._alexOrbitalsSpawned && this._alexOrbitals.length > 0) {
      this._alexOrbitalAngleOffset += delta * 0.0008;
      for (const orb of this._alexOrbitals) {
        if (orb.dead || !orb.sprite?.active) continue;
        const ox = this.sprite.x + Math.cos(orb.angle + this._alexOrbitalAngleOffset) * 280;
        const oy = this.sprite.y + Math.sin(orb.angle + this._alexOrbitalAngleOffset) * 280;
        orb.sprite.setPosition(ox, oy);
        orb.sprite.rotation += delta * 0.002;
        orb._fireTimer = (orb._fireTimer || 0) + delta;
        if (orb._fireTimer > 1600) {
          orb._fireTimer = 0;
          this._fireOrbitalShot(ox, oy);
          this.scene.time.delayedCall(80, () => {
            if (this.active && !orb.dead) this._fireOrbitalShot(ox, oy);
          });
        }
      }
    }

    // Update Horn Mode corrupted orbitals (faster rotation, shorter fire interval)
    if (this._alexHornOrbitals.length > 0) {
      // Use a separate angle offset for horn orbitals (faster)
      this._alexHornOrbitalAngleOffset = (this._alexHornOrbitalAngleOffset || 0) + delta * 0.0015;
      for (const orb of this._alexHornOrbitals) {
        if (orb.dead || !orb.sprite?.active) continue;
        const ox = this.sprite.x + Math.cos(orb.angle + this._alexHornOrbitalAngleOffset) * 180;
        const oy = this.sprite.y + Math.sin(orb.angle + this._alexHornOrbitalAngleOffset) * 180;
        orb.sprite.setPosition(ox, oy);
        orb.sprite.rotation += delta * 0.003;
        orb._fireTimer = (orb._fireTimer || 0) + delta;
        if (orb._fireTimer > 1800) {
          orb._fireTimer = 0;
          this._fireOrbitalShot(ox, oy);
        }
      }
    }
  }

  _fireOrbitalShot(ox, oy) {
    if (!this.active) return;
    const player = this.scene.player;
    if (!player?.active) return;
    const angle = Math.atan2(player.y - oy, player.x - ox);
    const b = this.scene.enemyBullets.get(ox, oy);
    if (!b) return;
    resetAAXPooledBullet(b);
    b.setActive(true).setVisible(true);
    if (this.scene.textures.exists('cp_missile3_fly_0')) {
      b.setTexture('cp_missile3_fly_0').clearTint().setScale(0.18).setTint(0xcc66ff);
      b.setRotation(angle + Math.PI / 2);
      let af = 0;
      trackAAXBulletAnimation(this.scene, b, 60, () => {
        af = (af + 1) % 10;
        b.setTexture(`cp_missile3_fly_${af}`);
      });
    } else {
      b.setScale(0.3).setTintFill(0xaa44ff);
    }
    b.body.enable = true;
    b.setData('damage', 25);
    b.setVelocity(Math.cos(angle) * 380, Math.sin(angle) * 380);
    b.body.setSize(b.width * 0.5, b.height * 0.5);
    const osScene = this.scene;
    b.update = function () {
      const osWv = osScene.cameras.main.worldView;
      if (this.y > osWv.y + osWv.height + 300 || this.y < osWv.y - 300 || this.x < osWv.x - 300 || this.x > osWv.x + osWv.width + 300) {
        this.setActive(false).setVisible(false);
        this.body.enable = false;
        cancelAAXBulletAnimation(this);
      }
    };
  }

  _onAlexOrbitalHit(bullet, orbSprite) {
    if (!bullet.active || !orbSprite.active) return;
    const damage = bullet.getData('damage') || this.scene.playerDamage || 1;
    bullet.setActive(false).setVisible(false);
    if (bullet.body) bullet.body.enable = false;

    const orb = this._alexOrbitals.find(o => o.sprite === orbSprite);
    if (!orb || orb.dead) return;
    orb.hp -= damage;
    if (orb.hp <= 0) {
      orb.dead = true;
      this.scene.explosions?.play(orbSprite.x, orbSprite.y, 'cp_enem_expl', 5, 0.15);
      orbSprite.destroy();
      // Check if all orbitals are dead
      const alive = this._alexOrbitals.filter(o => !o.dead);
      if (alive.length === 0) {
        this._liftAlexOrbitalFloor();
      }
    }
  }

  _onAlexHornOrbitalHit(bullet, orbSprite) {
    if (!bullet.active || !orbSprite.active) return;
    const damage = bullet.getData('damage') || this.scene.playerDamage || 1;
    bullet.setActive(false).setVisible(false);
    if (bullet.body) bullet.body.enable = false;

    const orb = this._alexHornOrbitals.find(o => o.sprite === orbSprite);
    if (!orb || orb.dead) return;
    orb.hp -= damage;
    if (orb.hp <= 0) {
      orb.dead = true;
      this.scene.explosions?.play(orbSprite.x, orbSprite.y, 'cp_enem_expl', 5, 0.15);
      orbSprite.destroy();
      // Check if all horn orbitals are dead
      const alive = this._alexHornOrbitals.filter(o => !o.dead);
      if (alive.length === 0) {
        this.scene.showFloatingText?.(this.sprite.x, this.sprite.y + 60, 'CORRUPTED SHIELDS CLEARED!', '#ffcc00');
      }
    }
  }

  _liftAlexOrbitalFloor() {
    this._alexOrbitalFloorActive = false;
    this._alexOrbitalsSpawned = false;
    this.scene.cameras.main.flash(200, 255, 255, 0);
    this.scene.showFloatingText?.(this.sprite.x, this.sprite.y + 60, 'ESCORT ELIMINATED!', '#ffcc00');
  }

  // ─── End Phase 12 Orbital Methods ───────────────────────────────────────────

  /**
   * Central damage entry point for non-bullet sources (weapons, auras, beams).
   * Respects orbital HP floor and triggers phase checks.
   */
  takeDamage(amount) {
    if (!this.active || this._isDead) return;

    // Phase 12: Orbital HP floor
    if (this._alexOrbitalFloorActive && this.hp - amount < this._alexOrbitalFloor) {
      this.hp = this._alexOrbitalFloor;
      this._redrawHUDFill?.();
      this._checkPhase?.();
      return;
    }

    this.hp -= amount;
    this.scene.audio?.playBossHit?.();

    // Hit flash
    if (this.sprite?.active) {
      this.sprite.setTint(0xff0000);
      this.scene.time.delayedCall(100, () => {
        if (this.sprite?.active) this.sprite.clearTint();
      });
    }

    this._checkPhase?.();

    // Fury check for Horn Mode
    if (this.hornModeActive && !this._furyStarted && this.hp < this.maxHP * 0.5) {
      this._startFury();
      if (!this._alexHornOrbitalSpawned) {
        this._alexHornOrbitalSpawned = true;
        this.scene.time.delayedCall(1500, () => {
          if (this.active) this._spawnHornOrbitals(2);
        });
      }
    }

    redrawHUDFill(this);
    if (this.hp <= 0) this.defeat();
  }

  defeat() {
    defeatBoss(this);
  }

  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    this.active = false;
    this._deathFrameTimer?.destroy?.();
    this._deathFrameTimer = null;
    this._defeatFinalizeTimer?.remove?.(false);
    this._defeatFallbackTimer?.remove?.(false);
    this._defeatQueueTimer?.remove?.(false);
    this._defeatFinalizeTimer = null;
    this._defeatFallbackTimer = null;
    this._defeatQueueTimer = null;
    stopCombatTaunts(this);
    cleanupPhaseAnnouncement(this);
    cleanupPhaseTransformation(this);
    cleanupHornTransition(this);
    cleanupHornDialogue(this);
    cleanupAlexOrbitals(this, { preserveSceneCutscene: true });
    this.scene?.enemyBullets?.getChildren?.().forEach((bullet) => {
      if (!bullet?.getData?.('_aaxGeneration')) return;
      resetAAXPooledBullet(bullet);
    });
    this.activeLasers?.forEach((laser) => laser.graphics?.destroy?.());
    this.activeLasers = [];
    [this.hudBg, this.hudFill, this.hudLabel, this.aura, this.sprite]
      .forEach((object) => object?.destroy?.());
    this.hudBg = this.hudFill = this.hudLabel = null;
    this.aura = null;
    this.sprite = null;
    this.scene = null;
    this.bossManager = null;
  }
}
