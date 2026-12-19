// VoidWalkerBoss — hulking horror gunship with living electricity.
// All attacks are camera-relative (worldView-based) so they work anywhere in
// the open world (same pattern as FiggyKunBoss / AreaBoss).
//
// Animations (Phaser spritesheets, 36 frames at 640×640):
//   vw_idle     — crackling electricity idle loop
//   vw_attack1  — triple-cannon blast
//   vw_attack2  — void pulse charge
//   vw_attack3  — lightning spray
//   vw_death    — shaking death rattle (Phaser handles explosion on top)
//
// HP phases:
//   Phase 1 (2200 → 1100): patrol + standard attack rotation
//   Phase 2 (1100 →    0): faster patrol + shorter attack cooldown + red tint

import { applyEnemyBulletGlow } from '../utils/CombatUtils.js';
import { awardBossKill } from '../systems/CombatResolver.js';
import { getRunStream } from '../systems/RunRngService.js';

const BULLET_SPEED   = 380; // px/s — boss bullets
const BOSS_DAMAGE    = 30;  // per bullet
const BULLET_SCALE   = 0.10;
const BOSS_SCALE     = 0.35; // 640px sprite → ~224px on screen (large but fits)
const ENTRY_Y_OFFSET = -280; // start above viewport

// ─── Spritesheet texture keys (loaded in PreloadScene) ────────────────────────
const TEX = {
  idle:    'vw_idle',
  attack1: 'vw_attack1',
  attack2: 'vw_attack2',
  attack3: 'vw_attack3',
  death:   'vw_death',
};

// ─── Phaser animation keys ────────────────────────────────────────────────────
const ANIM = {
  idle:    'vw_anim_idle',
  attack1: 'vw_anim_attack1',
  attack2: 'vw_anim_attack2',
  attack3: 'vw_anim_attack3',
  death:   'vw_anim_death',
};

export class VoidWalkerBoss {
  constructor(scene, hpOverride = null) {
    this.scene = scene;
    this.random = getRunStream(scene, 'boss/void-walker/gameplay');
    this.cosmeticRandom = getRunStream(scene, 'boss/void-walker/cosmetic');

    // ── Public API (expected by BossManager) ──────────────────────────────────
    this.sprite      = null;    // Phaser physics sprite — BossManager wires collision on this
    // hpOverride (from waves.js bossHP via BossManager) wins over the hardcoded default.
    // Phase 2 gate uses maxHP * 0.5 so it scales automatically.
    const effectiveMaxHP = (hpOverride != null && hpOverride > 0) ? hpOverride : 2200;
    this.hp          = effectiveMaxHP;
    this.maxHP       = effectiveMaxHP;
    this._isDead     = false;
    this._bossImmune = false;   // unused for now, kept for API compatibility
    this._entering   = true;    // invulnerable during entry tween
    this.cutsceneActive = false;

    // ── Internal state ─────────────────────────────────────────────────────────
    this._phase        = 1;
    this._attackTimer  = 0;   // counts up; fires when >= _attackCooldown
    this._attackCooldown = 2500; // ms between attacks (phase 1)
    this._isAttacking  = false;
    this._destroyed    = false;
    this._patrolTime   = 0;   // used for sine-wave patrol oscillation
    this._looseTimers  = [];  // setTimeout IDs — cleared on death

    this._init();
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  INIT — create sprite, register anims, fly in
  // ══════════════════════════════════════════════════════════════════════════

  _init() {
    const scene = this.scene;
    const wv = scene.cameras.main.worldView;

    this._ensureAnims();

    // Spawn above the top of the viewport
    const spawnX = wv.x + wv.width  / 2;
    const spawnY = wv.y + ENTRY_Y_OFFSET;

    this.sprite = scene.physics.add.sprite(spawnX, spawnY, TEX.idle, 0)
      .setScale(BOSS_SCALE)
      .setDepth(12);

    this.sprite.setActive(true).setVisible(true);
    this.sprite.body.enable    = false;  // disabled until fight starts
    this.sprite.body.immovable = true;
    // Tight hitbox — 70% of rendered size
    this.sprite.body.setSize(
      this.sprite.width  * 0.70,
      this.sprite.height * 0.70,
    );
    this.sprite.setData('isBoss', true);
    this.sprite.setData('bossRef', this);

    // Play idle loop immediately so it doesn't look frozen during entry
    this.sprite.play(ANIM.idle);

    // HUD + audio
    scene.audio?.setMusicPhase?.('boss');
    scene.hud?.showBossHP?.(this.hp, this.maxHP, 2, 'VOID WALKER');

    // Fly in from above
    const homeY = this._homeY;
    scene.tweens.add({
      targets: this.sprite,
      y: homeY,
      duration: 1400,
      ease: 'Sine.easeOut',
      onComplete: () => {
        this._entering = false;
        if (this.sprite?.body) this.sprite.body.enable = true;
        console.log('[VoidWalker] Entry complete — fight started');
      },
    });

    // Watchdog: if the tween is interrupted (scene pause/resume, backgrounding),
    // onComplete may never fire and the boss would be permanently invulnerable.
    // Mirror FiggyKunBoss:322 pattern — force-clear entering after a safe window.
    scene.time.delayedCall(2500, () => {
      if (this._isDead) return;
      if (this._entering) {
        this._entering = false;
        if (this.sprite?.body) this.sprite.body.enable = true;
        console.warn('[VoidWalker] entry watchdog fired — forcing _entering=false');
      }
    });
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  UPDATE — called every frame by BossManager.updateAreaBoss()
  // ══════════════════════════════════════════════════════════════════════════

  update(time, delta) {
    if (this._isDead || this._entering) return;

    this._patrol(delta);
    this._tickAttackTimer(delta);
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  DAMAGE
  // ══════════════════════════════════════════════════════════════════════════

  takeDamage(amount) {
    if (this._isDead || this._entering) return;

    this.hp = Math.max(0, this.hp - amount);
    this.scene.hud?.updateBossHP?.(this.hp, this.maxHP);

    // Flash white on hit
    this.sprite.setTintFill(0xffffff);
    this.scene.time.delayedCall(80, () => {
      if (!this._isDead) this._applyPhaseTint();
    });

    // Phase transition at 50%
    if (this._phase === 1 && this.hp <= this.maxHP * 0.5) {
      this._enterPhase2();
    }

    if (this.hp <= 0) this._die();
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  MOVEMENT — slow sine-wave patrol in the upper quarter of the viewport
  // ══════════════════════════════════════════════════════════════════════════

  _patrol(delta) {
    if (!this.sprite?.active) return;

    const wv   = this.scene.cameras.main.worldView;
    const speed = this._phase === 2 ? 0.0018 : 0.0012; // phase 2 faster

    this._patrolTime += delta;

    // Horizontal oscillation: ±35% of viewport width around center
    const cx      = wv.x + wv.width / 2;
    const swing   = wv.width * 0.32;
    this.sprite.x = cx + Math.sin(this._patrolTime * speed) * swing;

    // Slight vertical bob to feel alive
    const homeY   = this._homeY;
    this.sprite.y = homeY + Math.sin(this._patrolTime * speed * 2.3) * 28;
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  ATTACK DISPATCH
  // ══════════════════════════════════════════════════════════════════════════

  _tickAttackTimer(delta) {
    if (this._isAttacking) return;

    this._attackTimer += delta;
    if (this._attackTimer >= this._attackCooldown) {
      this._attackTimer = 0;
      this._launchRandomAttack();
    }
  }

  _launchRandomAttack() {
    // Weighted random: attack3 (lightning spray) twice as likely — it looks great
    const roll = this.random();
    if (roll < 0.33) {
      this._doAttack1();
    } else if (roll < 0.58) {
      this._doAttack2();
    } else {
      this._doAttack3();
    }
  }

  // ── Attack 1: triple-cannon blast — wide spread fan ──────────────────────
  _doAttack1() {
    this._isAttacking = true;
    this.sprite.play(ANIM.attack1);

    // Fire the cannon spread mid-animation (~frame 12 of 36 at 12fps = 1000ms)
    this._looseTimers.push(this._setTimer(() => {
      if (this._isDead) return;
      const player = this._getPlayerPos();
      if (!player) return;

      const angles = [-28, -14, 0, 14, 28]; // 5-shot fan in degrees
      const baseAngle = Math.atan2(player.y - this.sprite.y, player.x - this.sprite.x);
      angles.forEach(deg => {
        const a = baseAngle + Phaser.Math.DegToRad(deg);
        this._spawnBullet(
          this.sprite.x, this.sprite.y + 80,
          Math.cos(a) * BULLET_SPEED,
          Math.sin(a) * BULLET_SPEED,
          35, // damage — cannon hits hard
        );
      });
      this.scene.audio?.playBossAttack?.();
    }, 1000));

    this.sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      if (!this._isDead) {
        this.sprite.play(ANIM.idle);
        this._isAttacking = false;
      }
    });
  }

  // ── Attack 2: void pulse — slow aimed orb with big damage ────────────────
  _doAttack2() {
    this._isAttacking = true;
    this.sprite.play(ANIM.attack2);

    // Fire the orb after charge animation builds up (~frame 18 = 1500ms)
    this._looseTimers.push(this._setTimer(() => {
      if (this._isDead) return;
      const player = this._getPlayerPos();
      if (!player) return;

      const angle = Math.atan2(player.y - this.sprite.y, player.x - this.sprite.x);
      const speed = 200; // slow but impactful
      this._spawnBullet(
        this.sprite.x, this.sprite.y + 60,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        55, // void pulse hits very hard
        0.18, // larger scale — visible orb
      );
      this.scene.cameras.main.shake(120, 0.005);
      this.scene.audio?.playBossAttack?.();
    }, 1500));

    this.sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      if (!this._isDead) {
        this.sprite.play(ANIM.idle);
        this._isAttacking = false;
      }
    });
  }

  // ── Attack 3: lightning spray — rapid burst of aimed shots ───────────────
  _doAttack3() {
    this._isAttacking = true;
    this.sprite.play(ANIM.attack3);

    const player = this._getPlayerPos();
    if (!player) {
      this.sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
        if (!this._isDead) { this.sprite.play(ANIM.idle); this._isAttacking = false; }
      });
      return;
    }

    // 8 shots staggered from 0.5s to 2.0s — feels like rapid electrical discharge
    const shotCount = 8;
    for (let i = 0; i < shotCount; i++) {
      this._looseTimers.push(this._setTimer(() => {
        if (this._isDead) return;
        const p = this._getPlayerPos();
        if (!p) return;

        // Slight spread jitter for spray feel
        const jitter = (this.random() - 0.5) * 20;
        const angle = Math.atan2(p.y - this.sprite.y, p.x - this.sprite.x);
        const a = angle + Phaser.Math.DegToRad(jitter);
        this._spawnBullet(
          this.sprite.x, this.sprite.y + 70,
          Math.cos(a) * (BULLET_SPEED * 1.15),
          Math.sin(a) * (BULLET_SPEED * 1.15),
          20, // lighter damage per bolt — but 8 of them
        );
      }, 500 + i * 190));
    }

    this.sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      if (!this._isDead) {
        this.sprite.play(ANIM.idle);
        this._isAttacking = false;
      }
    });
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  PHASE 2
  // ══════════════════════════════════════════════════════════════════════════

  _enterPhase2() {
    this._phase = 2;
    this._attackCooldown = 1700; // faster in phase 2
    this._applyPhaseTint();
    this.scene.cameras.main.shake(300, 0.012);
    this.scene.hud?.updateBossPhase?.(2);
    console.log('[VoidWalker] Phase 2 — ENRAGED');
  }

  _applyPhaseTint() {
    if (!this.sprite?.active) return;
    if (this._phase === 2) {
      // Red-violet tint for enraged phase
      this.sprite.setTint(0xff88ff);
    } else {
      this.sprite.clearTint();
    }
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  DEATH
  // ══════════════════════════════════════════════════════════════════════════

  _die() {
    if (this._isDead) return;
    this._isDead = true;
    console.log('[VoidWalker] _die() — boss defeated');

    // Clear all loose timers immediately
    this._clearTimers();

    // Disable physics body — stop all bullet overlap callbacks
    if (this.sprite?.body) this.sprite.body.enable = false;

    // Dissolve the boss arena
    this.scene.bossArena?.dissolve();

    // Voice + music
    this.scene.voice?.fireChatter?.('boss_death');

    // Score
    const pts = awardBossKill(this.scene, this, 'void-walker');
    if (pts) {
      this.scene.showFloatingText?.(this.sprite.x, this.sprite.y - 80, `+${pts}`, '#ffcc00');
    }

    // Clear tint and play death rattle animation
    this.sprite.clearTint();
    this.sprite.play(ANIM.death);

    // Camera shake at death moment
    this.scene.cameras.main.shake(600, 0.022);
    this.scene.cameraFX?.triggerBloom?.();
    this.scene.audio?.playBossDeathExplosion?.();

    // First explosion burst at the moment of death
    this.scene.explosions?.play?.(this.sprite.x, this.sprite.y, 'cp_ufo_expl', 8, 0.30, 1);

    // Staggered secondary explosions while death rattle plays
    for (let i = 0; i < 4; i++) {
      this._looseTimers.push(this._setTimer(() => {
        if (this._destroyed || !this.scene || !this.sprite?.active) return;
        const ox = (this.cosmeticRandom() - 0.5) * 140;
        const oy = (this.cosmeticRandom() - 0.5) * 140;
        this.scene.explosions?.play?.(
          this.sprite.x + ox,
          this.sprite.y + oy,
          'cp_ufo_expl', 8, 0.20, 1,
        );
      }, i * 300));
    }

    // After death rattle finishes (~1.8s) — final mega explosion then clean up
    this._looseTimers.push(this._setTimer(() => {
      if (this._destroyed || !this.scene) return;
      if (this.sprite?.active) {
        // Final shockwave + explosion cluster at centre
        this.scene.cameraFX?.triggerShockwave?.(this.sprite.x, this.sprite.y);
        this.scene.cameras.main.shake(400, 0.028);
        this.scene.explosions?.play?.(this.sprite.x, this.sprite.y, 'cp_ufo_expl', 8, 0.40, 1);
        this.sprite.destroy();
      }

      this.scene.hud?.hideBossHP?.();

      // Clean up BossManager and advance wave
      const bm = this.scene.boss;
      if (bm) {
        bm._activeAreaBoss = null;
        bm.active = false;
        this.scene.areaBoss = null;
      }
      this.scene.boss?._zoomRestore?.();
      this.scene.boss?._logBossDefeat?.('void_walker');
      this.scene.boss?._cleanupWarning?.();
      this.scene.waveManager?.onBossDefeated?.();
    }, 1800));
  }

  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    this._isDead = true;
    this._clearTimers();
    this.sprite?.removeAllListeners?.();
    this.sprite?.destroy?.();
    this.sprite = null;
    this.scene = null;
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  HELPERS
  // ══════════════════════════════════════════════════════════════════════════

  /** Y position for the boss home row: upper-quarter of the current camera view. */
  get _homeY() {
    return this.scene.cameras.main.worldView.y + 190;
  }

  /** Get the player's current world position (null if unavailable). */
  _getPlayerPos() {
    const p = this.scene.player;
    if (!p?.active) return null;
    return { x: p.x, y: p.y };
  }

  /**
   * Spawn a bullet from the enemy bullet pool.
   * @param {number} x, y   - Spawn position (world coords)
   * @param {number} vx, vy - Velocity px/s
   * @param {number} dmg    - Damage per hit
   * @param {number} scale  - Optional visual scale override
   */
  _spawnBullet(x, y, vx, vy, dmg = BOSS_DAMAGE, scale = BULLET_SCALE) {
    const b = this.scene.enemyBullets.get(x, y);
    if (!b) return;
    b.setActive(true).setVisible(true);

    // Use Ludo boss laser if available, otherwise fall back to tinted generic
    const useLudo = this.scene.textures.exists('vfx_boss_laser');
    if (useLudo) {
      b.setTexture('vfx_boss_laser', 0).clearTint().setScale(scale);
      b.setBlendMode(Phaser.BlendModes.ADD);
      b._ludoBullet = true;
      b._bulletFrame = 0;
    } else {
      b.setScale(scale).setTintFill(0xaa44ff); // purple for void energy
    }
    applyEnemyBulletGlow(b);

    b.body.enable = true;
    b.setData('damage', dmg);
    b.setVelocity(vx, vy);
    b.setRotation(Math.atan2(vy, vx) + Math.PI / 2);
    b.body.setSize(b.width * 0.5, b.height * 0.5);

    // Self-cleanup: destroy when outside viewport + 300px
    const scene = this.scene;
    b.update = function (_, delta) {
      const wv = scene.cameras.main.worldView;
      const pad = 300;
      if (
        this.y > wv.y + wv.height + pad || this.y < wv.y - pad ||
        this.x < wv.x - pad           || this.x > wv.x + wv.width + pad
      ) {
        this.setActive(false).setVisible(false);
        this.body.enable = false;
        return;
      }
      // Advance Ludo animated bullet frames
      if (this._ludoBullet) {
        this._bulletAnimTimer = (this._bulletAnimTimer || 0) + (delta || 16);
        if (this._bulletAnimTimer >= 70) {
          this._bulletAnimTimer -= 70;
          this._bulletFrame = (this._bulletFrame + 1) % 36;
          this.setFrame(this._bulletFrame);
        }
      }
    };
  }

  _setTimer(callback, delay) {
    return this.scene?.resources?.timeout?.(() => {
      if (!this._destroyed) callback();
    }, delay, 'gameplay') ?? setTimeout(callback, delay);
  }

  _clearTimers() {
    for (const handle of this._looseTimers) {
      if (!this.scene?.resources?.cancel?.(handle)) clearTimeout(handle);
    }
    this._looseTimers = [];
  }

  /**
   * Register Phaser animation keys — idempotent, safe to call multiple times.
   * All spritesheets are 3840×3840 (6×6 grid) → 36 frames of 640×640.
   */
  _ensureAnims() {
    const anims = this.scene.anims;
    const FRAME_RATE = 12; // 36 frames ÷ 12fps = 3s full cycle

    const defs = [
      { key: ANIM.idle,    tex: TEX.idle,    repeat: -1, frameRate: FRAME_RATE },
      { key: ANIM.attack1, tex: TEX.attack1, repeat:  0, frameRate: FRAME_RATE },
      { key: ANIM.attack2, tex: TEX.attack2, repeat:  0, frameRate: FRAME_RATE },
      { key: ANIM.attack3, tex: TEX.attack3, repeat:  0, frameRate: FRAME_RATE },
      { key: ANIM.death,   tex: TEX.death,   repeat:  0, frameRate: 10 },
    ];

    defs.forEach(({ key, tex, repeat, frameRate }) => {
      if (!anims.exists(key)) {
        anims.create({
          key,
          frames: anims.generateFrameNumbers(tex, { start: 0, end: 35 }),
          frameRate,
          repeat,
        });
      }
    });
  }
}
