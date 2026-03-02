import { GAME, ENEMIES } from "../config/constants.js";

const ENEMY_BULLET_SCALE = 0.15;

// ────────────────────────────────────────────────────────────────────────────
// AreaBoss — craftpix-animated area bosses for wave 4 (boss_01) and wave 8 (boss_02)
//
// Animation pattern: manual setTexture per frame (same as AAXBoss._updateAnimation).
// No Phaser animation API — craftpix ships individual PNGs, not spritesheets.
//
// Attack patterns:
//   Boss_01 (800 HP):
//     Phase 1 (100%-50%): Wing Barrage — sweep + 4 aimed bullets every 1500ms
//     Both phases:        Jaw Cannon  — 5-bullet downward fan every 3000ms
//     Phase 2 (<50%):     Swoop       — dive to y~1100, horizontal spray, return every 6000ms
//
//   Boss_02 (1500 HP):
//     All phases:          Laser Grid    — 3 sequential aimed shots every 2500ms
//     Phase 2 (<66% HP):   Missile Salvo — 6 homing bullets every 5000ms
//     Phase 3 (<33% HP):   Bombardment Dive — 12-ring burst every 7000ms
// ────────────────────────────────────────────────────────────────────────────

export class AreaBoss {
  constructor(scene, type) {
    this.scene = scene;
    this.type = type; // 'boss_01' or 'boss_02'
    this._isDead = false;
    this._atHpFloor = false;

    // Animation state
    this.animTimer = 0;
    this.animFrame = 0;
    this._animSet = 'flight'; // 'flight' | 'atk1' | 'atk2' | 'atk3' | 'death'

    // Attack timing (all use scene.time.now comparison)
    this._lastWingBarrage = -9999;
    this._lastJawCannon = -9999;
    this._lastLaserGrid = -9999;
    this._lastMissile = -9999;
    this._lastBomb = -9999;

    // Swoop / dive state
    this._swoopState = 'idle'; // 'idle' | 'diving' | 'returning'
    this._lastSwoop = -9999;

    // Wing barrage sweep
    this._sweepDir = 1;

    // HP phase
    this._phase = 1;

    const cfg = this._getConfig();
    this.maxHP = cfg.maxHP;
    this.hp = cfg.maxHP;
    this._hpFloor = cfg.hpFloor;
    this._hpFloorOverflowNeeded = cfg.hpFloorOverflowNeeded ?? cfg.hpFloor * 5;
    this._cfg = cfg;

    // Sprite — starts above screen
    const prefix = type === 'boss_01' ? 'boss01' : 'boss02';
    this._prefix = prefix;
    this.sprite = scene.add.image(GAME.WIDTH / 2, -220, `${prefix}_flight_0`);
    this.sprite.setDepth(10);

    // Scale to ~300px tall
    const scale = 300 / Math.max(this.sprite.width, this.sprite.height);
    this.sprite.setScale(scale);

    // Physics body for overlap detection — disabled during entry to prevent off-screen instakill
    scene.physics.add.existing(this.sprite);
    this.sprite.body.setImmovable(true);
    this.sprite.body.setSize(
      this.sprite.width * 0.65,
      this.sprite.height * 0.65,
    );
    this.sprite.body.enable = false; // invulnerable during entry tween

    // HUD — show boss HP bar immediately (phases: boss_01=2, boss_02=3)
    const phases = type === 'boss_01' ? 2 : 3;
    scene.hud?.showBossHP?.(this.hp, this.maxHP, phases);

    // Enter from off-screen top
    scene.tweens.add({
      targets: this.sprite,
      y: cfg.homeY,
      duration: 1200,
      ease: 'Power2',
      onComplete: () => {
        if (!this._isDead) {
          this.sprite.body.enable = true; // now hittable
          this._startAttackCycle();
        }
      },
    });
  }

  // ── Config ──────────────────────────────────────────────────────────────────

  _getConfig() {
    if (this.type === 'boss_01') {
      return {
        maxHP: 800,
        // HP floor: boss sticks at 200 until player has dealt 1200 total overflow damage
        // (≈ 6-8 seconds of sustained fire from a maxed-out player, ~20s at base damage)
        hpFloor: 200,
        hpFloorOverflowNeeded: 1200,
        homeY: 280,
        phase2HP: 400,       // 50% = phase 2
        framePrefix: 'boss01',
      };
    } else {
      return {
        maxHP: 1500,
        hpFloor: 300,
        hpFloorOverflowNeeded: 2000,
        homeY: 260,
        phase2HP: 1000,      // 66% = phase 2
        phase3HP: 500,       // 33% = phase 3
        framePrefix: 'boss02',
      };
    }
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  takeDamage(amount) {
    if (this._isDead) return;

    // HP floor enforcement — once reached, track overflow until floor lifted
    if (this._atHpFloor) {
      // Floor was already hit — count overflow damage; lift floor after threshold absorbed
      this._floorOverflow = (this._floorOverflow || 0) + amount;
      if (this._floorOverflow >= this._hpFloorOverflowNeeded) {
        this._atHpFloor = false;
        this._hpFloor = 0; // lift permanently
        // Don't process this hit — the floor just lifted; next bullet will kill
        return;
      }
      // Still at floor — no further HP reduction
      return;
    }

    const newHP = Math.max(this._hpFloor, this.hp - amount);
    if (newHP <= this._hpFloor && this._hpFloor > 0) {
      this._atHpFloor = true;
      this._floorOverflow = 0;
    }

    this.hp = newHP;
    const phases = this.type === 'boss_01' ? 2 : 3;
    this.scene.hud?.showBossHP?.(this.hp, this.maxHP, phases);

    // Hit flash — restore phase tint after flash (phase 2 boss_01 stays red-tinted)
    this.sprite.setTint(0xff4444);
    this.scene.time.delayedCall(80, () => {
      if (!this.sprite?.active) return;
      if (this._phase >= 2 && this.type === 'boss_01') {
        this.sprite.setTint(0xff8888); // restore phase 2 red tint
      } else if (this._phase >= 3 && this.type === 'boss_02') {
        this.sprite.setTint(0xff4444); // restore phase 3 dark red tint
      } else {
        this.sprite.clearTint();
      }
    });

    this._checkPhaseTransition();

    if (this.hp <= 0 && !this._atHpFloor) {
      this._die();
    }
  }

  update(time, delta) {
    if (this._isDead || !this.sprite?.active) return;

    this._updateAnimation(delta);

    // Don't attack while entering
    if (this._swoopState === 'diving' || this._swoopState === 'returning') return;

    if (this.type === 'boss_01') {
      this._updateBoss01(time, delta);
    } else {
      this._updateBoss02(time, delta);
    }
  }

  // ── Animation ───────────────────────────────────────────────────────────────

  _updateAnimation(delta) {
    if (!this.sprite?.active) return;
    this.animTimer += delta;
    if (this.animTimer > 100) { // 10fps
      this.animTimer = 0;
      this.animFrame = (this.animFrame + 1) % 10;
      this.sprite.setTexture(`${this._prefix}_${this._animSet}_${this.animFrame}`);
    }
  }

  _playAnim(set) {
    if (this._animSet !== set) {
      this._animSet = set;
      this.animFrame = 0;
      this.animTimer = 0;
      if (this.sprite?.active) {
        this.sprite.setTexture(`${this._prefix}_${set}_0`);
      }
    }
  }

  // ── Boss 01 attack logic ────────────────────────────────────────────────────

  _updateBoss01(time, delta) {
    // Wing Barrage — sweep left-right, fire 4 aimed bullets every 1500ms
    if (this._phase === 1 && this._swoopState === 'idle') {
      this._updateSweep(delta);
      if (time - this._lastWingBarrage > 1500) {
        this._lastWingBarrage = time;
        this._fireWingBarrage();
      }
    }

    // Jaw Cannon — 5-bullet downward fan every 3000ms (both phases)
    if (time - this._lastJawCannon > 3000) {
      this._lastJawCannon = time;
      this._playAnim('atk2');
      this.scene.time.delayedCall(300, () => {
        if (!this._isDead) {
          this._fireJawCannon();
          this._playAnim('flight');
        }
      });
    }

    // Swoop — phase 2 only, every 6000ms
    if (this._phase === 2 && this._swoopState === 'idle' && time - this._lastSwoop > 6000) {
      this._lastSwoop = time;
      this._startSwoop();
    }
  }

  _updateSweep(delta) {
    if (!this.sprite?.active) return;
    // SlowField/FrostVeil passive CC: read slowFactor from sprite data
    const slowFactor = this.sprite.getData('slowFactor') ?? 1.0;
    const speed = 120 * (delta / 1000) * slowFactor;
    this.sprite.x += this._sweepDir * speed;
    if (this.sprite.x > GAME.WIDTH - 100) {
      this.sprite.x = GAME.WIDTH - 100;
      this._sweepDir = -1;
    } else if (this.sprite.x < 100) {
      this.sprite.x = 100;
      this._sweepDir = 1;
    }
  }

  _fireWingBarrage() {
    if (!this.sprite?.active) return;
    this._playAnim('atk1');
    // 2 bullets from each wing tip (±70px)
    const offsets = [-70, -35, 35, 70];
    offsets.forEach((ox, i) => {
      this.scene.time.delayedCall(i * 80, () => {
        if (this._isDead || !this.sprite?.active) return;
        const bx = this.sprite.x + ox;
        const by = this.sprite.y + 60;
        this._spawnAimedBullet(bx, by);
      });
    });
    this.scene.time.delayedCall(400, () => {
      if (!this._isDead) this._playAnim('flight');
    });
  }

  _fireJawCannon() {
    if (!this.sprite?.active) return;
    // 5-bullet 90-degree downward fan: -45°,-22.5°,0°,22.5°,45° from straight down
    const angles = [-45, -22.5, 0, 22.5, 45];
    const speed = ENEMIES.BULLET_SPEED;
    angles.forEach(deg => {
      const rad = (90 + deg) * (Math.PI / 180); // 90° = straight down
      const vx = Math.cos(rad) * Math.abs(speed);
      const vy = Math.sin(rad) * Math.abs(speed);
      this._spawnEnemyBullet(this.sprite.x, this.sprite.y + 80, vx, vy);
    });
  }

  _startSwoop() {
    if (!this.sprite?.active || this._swoopState !== 'idle') return;
    this._swoopState = 'diving';
    const homeY = this._cfg.homeY;

    this.scene.tweens.add({
      targets: this.sprite,
      y: 1100,
      duration: 1000,
      ease: 'Power2',
      onComplete: () => {
        if (this._isDead) { this._swoopState = 'idle'; return; }
        // Fire horizontal spray at apex
        this._fireSwoopSpray();
        // Return after brief pause
        this.scene.time.delayedCall(300, () => {
          if (this._isDead) { this._swoopState = 'idle'; return; }
          this._swoopState = 'returning';
          this.scene.tweens.add({
            targets: this.sprite,
            y: homeY,
            duration: 1500,
            ease: 'Power2',
            onComplete: () => {
              this._swoopState = 'idle';
            },
          });
        });
      },
    });
  }

  _fireSwoopSpray() {
    if (!this.sprite?.active) return;
    const speed = ENEMIES.BULLET_SPEED;
    // 8 bullets spread left-right (horizontal)
    for (let i = 0; i < 8; i++) {
      const fraction = i / 7; // 0..1
      const angle = -180 + fraction * 180; // -180° to 0° (full horizontal fan)
      const rad = angle * (Math.PI / 180);
      const vx = Math.cos(rad) * Math.abs(speed);
      const vy = Math.sin(rad) * Math.abs(speed);
      this._spawnEnemyBullet(this.sprite.x, this.sprite.y, vx, vy);
    }
  }

  // ── Boss 02 attack logic ────────────────────────────────────────────────────

  _updateBoss02(time, delta) {
    // Laser Grid — 3 sequential aimed shots, all phases, 2500ms interval
    if (time - this._lastLaserGrid > 2500) {
      this._lastLaserGrid = time;
      this._fireLaserGrid();
    }

    // Missile Salvo — phase 2+, 5000ms interval
    if (this._phase >= 2 && time - this._lastMissile > 5000) {
      this._lastMissile = time;
      this._fireMissileSalvo();
    }

    // Bombardment Dive — phase 3 only, 7000ms interval
    if (this._phase >= 3 && this._swoopState === 'idle' && time - this._lastBomb > 7000) {
      this._lastBomb = time;
      this._startBombardmentDive();
    }
  }

  _fireLaserGrid() {
    if (!this.sprite?.active) return;
    this._playAnim('atk1');
    // 3 sequential aimed shots with 300ms gaps
    for (let i = 0; i < 3; i++) {
      this.scene.time.delayedCall(i * 300, () => {
        if (this._isDead || !this.sprite?.active) return;
        this._spawnAimedBullet(this.sprite.x, this.sprite.y + 60);
      });
    }
    this.scene.time.delayedCall(900, () => {
      if (!this._isDead) this._playAnim('flight');
    });
  }

  _fireMissileSalvo() {
    if (!this.sprite?.active) return;
    this._playAnim('atk2');
    // 6 homing bullets in a spread arc
    const speed = Math.abs(ENEMIES.BULLET_SPEED) * 0.7;
    for (let i = 0; i < 6; i++) {
      const fraction = i / 5; // 0..1
      const angle = 60 + fraction * 60; // 60°..120° downward arc
      const rad = angle * (Math.PI / 180);
      const vx = (Math.cos(rad) - 0.5) * speed; // offset to spread
      const vy = Math.sin(rad) * speed;
      this._spawnHomingMissile(this.sprite.x, this.sprite.y + 60, vx, vy);
    }
    this.scene.time.delayedCall(600, () => {
      if (!this._isDead) this._playAnim('flight');
    });
  }

  _spawnHomingMissile(x, y, vx, vy) {
    const b = this.scene.enemyBullets.get(x, y);
    if (!b) return;
    b.setActive(true).setVisible(true).setScale(ENEMY_BULLET_SCALE * 1.2);
    b.setTintFill(0xFF6600); // orange missile
    b.body.enable = true;
    b.setVelocity(vx, vy);
    b.body.setSize(b.width * 0.5, b.height * 0.5);

    // Homing: turn toward player up to 45°/s, lifetime 4000ms
    b.setData('lifetime', 0);
    b.setData('isHoming', true);
    b.setData('vx', vx);
    b.setData('vy', vy);

    const scene = this.scene;
    const maxTurnRate = (45 * Math.PI / 180); // rad/s

    b.update = function (time, delta) {
      // Expire after 4000ms
      const life = (this.getData('lifetime') || 0) + (delta || 16);
      this.setData('lifetime', life);
      if (life > 4000) {
        this.setActive(false).setVisible(false);
        this.body.enable = false;
        return;
      }

      if (!scene.player?.active) return;

      // Current velocity
      let cvx = this.body.velocity.x;
      let cvy = this.body.velocity.y;
      const spd = Math.hypot(cvx, cvy) || 1;

      // Direction to player
      const dx = scene.player.x - this.x;
      const dy = scene.player.y - this.y;
      const desiredAngle = Math.atan2(dy, dx);
      const currentAngle = Math.atan2(cvy, cvx);

      // Turn toward player (max 45°/s)
      let diff = desiredAngle - currentAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const maxTurn = maxTurnRate * ((delta || 16) / 1000);
      const turn = Math.max(-maxTurn, Math.min(maxTurn, diff));
      const newAngle = currentAngle + turn;
      this.body.setVelocity(Math.cos(newAngle) * spd, Math.sin(newAngle) * spd);

      // Boundary cleanup
      if (this.y > GAME.HEIGHT + 60 || this.y < -60 || this.x < -60 || this.x > GAME.WIDTH + 60) {
        this.setActive(false).setVisible(false);
        this.body.enable = false;
      }
    };
  }

  _startBombardmentDive() {
    if (!this.sprite?.active || this._swoopState !== 'idle') return;
    this._swoopState = 'diving';
    const homeY = this._cfg.homeY;
    const centerY = GAME.HEIGHT * 0.5;

    this._playAnim('atk3');
    this.scene.tweens.add({
      targets: this.sprite,
      y: centerY,
      duration: 800,
      ease: 'Power2',
      onComplete: () => {
        if (this._isDead) { this._swoopState = 'idle'; return; }
        // 12-bullet ring burst
        this._fireBombardmentRing();
        this.scene.time.delayedCall(300, () => {
          if (this._isDead) { this._swoopState = 'idle'; return; }
          this._swoopState = 'returning';
          this._playAnim('flight');
          this.scene.tweens.add({
            targets: this.sprite,
            y: homeY,
            duration: 1200,
            ease: 'Power2',
            onComplete: () => {
              this._swoopState = 'idle';
            },
          });
        });
      },
    });
  }

  _fireBombardmentRing() {
    if (!this.sprite?.active) return;
    const speed = 250;
    const count = 12;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed;
      this._spawnEnemyBullet(this.sprite.x, this.sprite.y, vx, vy);
    }
    this.scene.cameras.main.shake(200, 0.01);
  }

  // ── Phase transitions ───────────────────────────────────────────────────────

  _checkPhaseTransition() {
    const cfg = this._cfg;
    if (this.type === 'boss_01') {
      if (this._phase === 1 && this.hp <= cfg.phase2HP) {
        this._phase = 2;
        this._onBoss01Phase2();
        this._lastSwoop = this.scene.time.now - 4000; // trigger swoop sooner
      }
    } else {
      if (this._phase === 1 && cfg.phase2HP && this.hp <= cfg.phase2HP) {
        this._phase = 2;
        this.scene.cameras.main.shake(300, 0.012);
        this.scene.showFloatingText?.(GAME.WIDTH / 2, 400, 'PHASE 2!', '#ff8800');
        this.scene.voice?.fireChatter?.('boss_50');
        this.scene.hud?.showBossHP?.(this.hp, this.maxHP, 3);
      }
      if (this._phase === 2 && cfg.phase3HP && this.hp <= cfg.phase3HP) {
        this._phase = 3;
        this._onBoss02Phase3();
      }
    }
  }

  _onBoss01Phase2() {
    // 1. Screen flash — white overlay, 400ms
    const flash = this.scene.add.rectangle(
      GAME.WIDTH / 2, GAME.HEIGHT / 2, GAME.WIDTH, GAME.HEIGHT, 0xffffff, 0.6
    ).setDepth(99).setScrollFactor(0);
    this.scene.tweens.add({
      targets: flash, alpha: 0, duration: 400,
      onComplete: () => flash.destroy(),
    });

    // 2. Phase text announce
    const txt = this.scene.add.text(GAME.WIDTH / 2, 800, 'PHASE 2', {
      fontFamily: 'monospace', fontSize: '72px', color: '#ff4444',
      stroke: '#000', strokeThickness: 6,
    }).setOrigin(0.5).setDepth(100).setScrollFactor(0);
    this.scene.tweens.add({
      targets: txt, alpha: 0, y: 700, duration: 1200,
      onComplete: () => txt.destroy(),
    });

    // 3. Boss red tint for phase 2 visual state
    if (this.sprite?.active) this.sprite.setTint(0xff8888);

    // 4. Camera shake
    this.scene.cameras.main.shake(400, 0.012);

    // 5. Voice chatter
    this.scene.voice?.fireChatter?.('boss_50');

    // 6. Audio hook
    this.scene.audio?.playBossPhaseTransition?.();

    // 7. Update segmented HP bar (2 phases for boss_01)
    this.scene.hud?.showBossHP?.(this.hp, this.maxHP, 2);
  }

  _onBoss02Phase3() {
    // 1. Deep red flash + camera shake
    const flash = this.scene.add.rectangle(
      GAME.WIDTH / 2, GAME.HEIGHT / 2, GAME.WIDTH, GAME.HEIGHT, 0xff0000, 0.45
    ).setDepth(99).setScrollFactor(0);
    this.scene.tweens.add({
      targets: flash, alpha: 0, duration: 500,
      onComplete: () => flash.destroy(),
    });
    this.scene.cameras.main.shake(600, 0.018);

    // 2. Phase text
    const txt = this.scene.add.text(GAME.WIDTH / 2, 800, 'FINAL PHASE', {
      fontFamily: 'monospace', fontSize: '72px', color: '#ff0000',
      stroke: '#000', strokeThickness: 8,
    }).setOrigin(0.5).setDepth(100).setScrollFactor(0);
    this.scene.tweens.add({
      targets: txt, alpha: 0, y: 700, duration: 1400,
      onComplete: () => txt.destroy(),
    });

    // 3. Boss dark red tint
    if (this.sprite?.active) this.sprite.setTint(0xff4444);

    // 4. Audio hook
    this.scene.audio?.playBossPhaseTransition?.();

    // 5. Update segmented HP bar (3 phases for boss_02)
    this.scene.hud?.showBossHP?.(this.hp, this.maxHP, 3);

    // 6. Spawn 3 grunt minions (reinforcements)
    let spawnCount = 0;
    const wm = this.scene.waveManager;
    if (wm?.spawnEnemy) {
      [0, 300, 600].forEach(delay => {
        this.scene.time.delayedCall(delay, () => {
          if (!this._isDead) wm.spawnEnemy?.({ type: 'grunt', weight: 1 }, this.scene.time.now);
        });
      });
    }
  }

  // ── Death ───────────────────────────────────────────────────────────────────

  _die() {
    if (this._isDead) return;
    this._isDead = true;

    // Death voice
    this.scene.voice?.fireChatter?.('boss_death');

    // Play death animation
    this._playAnim('death');

    // Score for boss kill
    const pts = this.scene.scoreManager?.addBossKill?.(this.scene.waveManager?.currentWave);
    if (pts) {
      this.scene.score = this.scene.scoreManager.score;
      this.scene.showFloatingText?.(
        this.sprite.x,
        this.sprite.y - 80,
        `+${pts}`,
        '#ffcc00',
      );
    }

    // Explosion + camera shake
    this.scene.explosions?.play?.(this.sprite.x, this.sprite.y, 'cp_enem_expl', 8, 0.25);
    this.scene.cameras.main.shake(500, 0.02);
    this.scene.audio?.playBossExplosion?.();

    // Hide HUD HP bar
    this.scene.hud?.hideBossHP?.();

    // Additional explosion flashes
    for (let i = 0; i < 3; i++) {
      this.scene.time.delayedCall(i * 250, () => {
        if (!this.sprite?.active) return;
        const ox = (Math.random() - 0.5) * 100;
        const oy = (Math.random() - 0.5) * 100;
        this.scene.explosions?.play?.(
          this.sprite.x + ox,
          this.sprite.y + oy,
          'cp_enem_expl',
          8,
          0.15,
        );
      });
    }

    // Destroy sprite after death animation plays out, then resume waves
    this.scene.time.delayedCall(1500, () => {
      if (this.sprite?.active) {
        this.sprite.destroy();
      }
      // Resume wave progression
      this.scene.waveManager?.onBossDefeated?.();
    });
  }

  // ── Bullet helpers ──────────────────────────────────────────────────────────

  _spawnAimedBullet(x, y) {
    const player = this.scene.player;
    if (!player?.active) return;
    const angle = Math.atan2(player.y - y, player.x - x);
    const speed = Math.abs(ENEMIES.BULLET_SPEED);
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;
    this._spawnEnemyBullet(x, y, vx, vy);
  }

  _spawnEnemyBullet(x, y, vx, vy) {
    const b = this.scene.enemyBullets.get(x, y);
    if (!b) return;
    b.setActive(true).setVisible(true).setScale(ENEMY_BULLET_SCALE);
    b.setTintFill(0xFFAA00); // orange-yellow per Phase 07-03 bullet readability fix
    b.body.enable = true;
    b.setVelocity(vx, vy);
    b.body.setSize(b.width * 0.5, b.height * 0.5);
    b.update = function () {
      if (
        this.y > GAME.HEIGHT + 60 ||
        this.y < -60 ||
        this.x < -60 ||
        this.x > GAME.WIDTH + 60
      ) {
        this.setActive(false).setVisible(false);
        this.body.enable = false;
      }
    };
  }

  _startAttackCycle() {
    // Brief delay before first attack so player sees the boss settle in
    this.scene.time.delayedCall(800, () => {
      if (!this._isDead) {
        // Prime attack timers so first attacks fire shortly after entry
        const now = this.scene.time.now;
        this._lastWingBarrage = now - 1000;
        this._lastJawCannon = now - 2500;
        this._lastLaserGrid = now - 2000;
        this._lastMissile = now - 4000;
        this._lastBomb = now - 6000;
        this._lastSwoop = now - 5000;
      }
    });
  }
}
