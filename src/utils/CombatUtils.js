/**
 * CombatUtils.js - Shared combat helper functions
 *
 * killEnemy() consolidates all kill side-effects so every weapon
 * (bullets, TwinLaser, bomb AoE, PhotonDevastator) fires the same
 * event chain: explosion, audio, score, kill streak, XP, ground drop,
 * Nebula Rounds, Death Nova, destroy.
 *
 * flashEnemy() provides a timer-gated hit flash so rapid fire
 * doesn't cause visual stacking/flickering.
 */

import { CameraFXManager } from '../systems/CameraFXManager.js';

/**
 * Play a one-shot Ludo VFX spritesheet at a position, then destroy it.
 * Falls back silently if the texture doesn't exist.
 *
 * @param {Phaser.Scene} scene
 * @param {number} x
 * @param {number} y
 * @param {string} textureKey - spritesheet key (e.g. 'vfx_hit_spark')
 * @param {number} totalFrames - number of frames in the spritesheet
 * @param {number} scale - display scale
 * @param {number} [frameDelay=40] - ms between frames
 * @param {number} [tint] - optional tint color
 */
export function playVFX(scene, x, y, textureKey, totalFrames, scale, frameDelay = 40, tint) {
  if (!scene.textures.exists(textureKey)) return null;
  const spr = scene.add.sprite(x, y, textureKey, 0)
    .setScale(scale).setDepth(22).setBlendMode(Phaser.BlendModes.ADD);
  if (tint !== undefined) spr.setTint(tint);
  let f = 0;
  const timer = scene.time.addEvent({
    delay: frameDelay, loop: true,
    callback: () => {
      f++;
      if (f >= totalFrames || !spr.active) {
        timer.remove();
        if (spr.scene) spr.destroy();
        return;
      }
      spr.setFrame(f);
    },
  });
  return spr;
}

// Per-faction explosion and fragment config — used by killEnemy()
// frames = number of animation frames loaded (0-indexed keys)
// frags  = number of distinct fragment sprites (1-indexed keys)
const FACTION_EXPL = {
  ufo:    { prefix: 'cp_ufo_expl',  frames: 8, fragPrefix: 'cp_ufo_frag',  frags: 4 },
  pirate: { prefix: 'cp_pir_expl',  frames: 7, fragPrefix: 'cp_pir_frag',  frags: 4 },
  enemy:  { prefix: 'cp_enem_expl', frames: 8, fragPrefix: 'cp_enem_frag', frags: 4 },
  red:    { prefix: 'cp_enem_expl', frames: 8, fragPrefix: 'cp_enem_frag', frags: 4 },
  gold:   { prefix: 'cp_pir_expl',  frames: 7, fragPrefix: 'cp_pir_frag',  frags: 4 },
};

/**
 * Kill an enemy and fire all associated side-effects.
 * Safe to call from any weapon — double-call guard prevents issues
 * when multiple damage sources (e.g., TwinLaser linger + next tick) overlap.
 *
 * @param {Phaser.Scene} scene
 * @param {Phaser.GameObjects.Sprite} enemy
 */
export function killEnemy(scene, enemy, attribution = {}) {
  // 1. Double-call guard — prevent double-kill from TwinLaser lingering
  if (!enemy.active || enemy.getData?.('_killResolved')) return 0;
  // Boss guard — NEVER destroy boss sprites via killEnemy; they use takeDamage/_die
  if (enemy.getData('isBoss')) return;
  const areaBoss = scene.boss?._activeAreaBoss;
  if (areaBoss && areaBoss.sprite === enemy) return;
  if (scene.boss?.aaxBoss?.sprite === enemy) return;
  enemy.setData?.('_killResolved', true);
  enemy.setActive(false).setVisible(false);

  // 2. Capture position before deactivation
  const x = enemy.x;
  const y = enemy.y;

  // 3. Read enemy metadata
  const enemyType = enemy.getData('enemyType') || 'grunt';
  const isElite = enemy.getData('isElite') || false;
  const bomberState = enemy.getData('bomberState');
  const faction = enemy.getData('faction') || 'ufo';

  // 3b. Exhaust cleanup — destroy before enemy.destroy() (Rule 2 correctness)
  const exh = enemy.getData('exhaustSprite');
  if (exh) exh.destroy();

  // 4. Explosion + audio — faction-routed craftpix frames
  const explCfg = FACTION_EXPL[faction] || FACTION_EXPL.ufo;
  const explScale = _getExplosionScale(enemyType, isElite);
  scene.explosions.play(x, y, explCfg.prefix, explCfg.frames, explScale);
  scene.audio?.playEnemyDeath(enemyType);

  // PointLight flash on explosion — brief white/warm illumination
  scene.lightManager?.explosionFlash(x, y);
  scene.voice?.fireChatter('enemy_death');

  // Fragment scatter — faction-specific fragments radiate outward, fade + shrink
  _spawnFragments(scene, x, y, isElite ? 1.4 : 1.0, explCfg.fragPrefix, explCfg.frags);

  // Death particles VFX — enhanced kill feedback ring
  playVFX(scene, x, y, 'vfx_death_particles', 9, isElite ? 0.25 : 0.18, 45);

  // PART-01: Death particle burst — color-matched, 8-15 particles, 300-500ms
  // Complements the spritesheet VFX above with physics-based particle scatter.
  // Faction palette uses warm tones that match each faction's explosion aesthetic.
  if (scene.particles) {
    const FACTION_COLORS = {
      ufo:    [0xff4400, 0xff8800, 0xffcc00],
      pirate: [0xff2200, 0xff6600, 0xffaa00],
      enemy:  [0xff4400, 0xff8800, 0xffcc00],
      red:    [0xff2200, 0xff4400, 0xff8800],
      gold:   [0xffaa00, 0xffdd00, 0xffffff],
    };
    const colors = FACTION_COLORS[faction] || FACTION_COLORS.ufo;
    const count = isElite ? 15 : Phaser.Math.Between(8, 12);
    scene.particles.burst(x, y, {
      texture: 'particle_circle',
      count,
      lifespan: { min: 300, max: 500 },
      speed: { min: 50, max: 200 },
      scale: { start: isElite ? 0.5 : 0.35, end: 0 },
      alpha: { start: 1, end: 0 },
      tint: colors,
      angle: { min: 0, max: 360 },
    });
  }

  // 5. Camera shake — centralized via CameraFXManager (Phase 26 FEEL-01)
  scene.cameraFX?.shake(
    CameraFXManager.SHAKE.ENEMY_DEATH.duration,
    CameraFXManager.SHAKE.ENEMY_DEATH.intensity,
  );

  // 6. Score — apply kill-streak multiplier
  const killType = isElite ? 'elite' : 'basic';
  const streak = scene.killStreak || 0; // read BEFORE incrementing (step 8 below)
  const streakMult = scene.scoreManager.getStreakMultiplier(streak);
  const temporaryMultiplier = scene.powerups?.getScoreMultiplier?.() ?? 1;
  const pts = scene.scoreManager.addKill(killType, streakMult, temporaryMultiplier);
  scene.score = scene.scoreManager.score;
  scene.events?.emit?.('scoreAwarded', {
    type: 'kill', points: pts, baseType: killType,
    permanentMultiplier: scene.scoreManager.scoreMultiplier,
    temporaryMultiplier, streakMultiplier: streakMult,
    weaponId: attribution.weaponId || 'unknown', attackId: attribution.attackId || null,
  });
  if (temporaryMultiplier > 1 || streakMult > 1) {
    scene.showFloatingText?.(x, y - 55, `+${pts} SCORE`, '#ffd166');
  }

  // 7b. Credits (Scrapyard currency)
  const CREDIT_TABLE = { grunt: 10, zigzagger: 20, diver: 25, formation_leader: 40, bomber: 80, crimson: 15, sentinel: 12 };
  const creditBase = CREDIT_TABLE[enemyType] || 10;
  const creditAward = isElite ? 60 : creditBase;
  scene.credits = (scene.credits || 0) + creditAward;
  scene.statLogger?.logCredits(creditAward, isElite ? `elite:${enemyType}` : `enemy:${enemyType}`);

  // 8. Kill streak + total kills + stat logging + milestone voice chatter every 5 kills
  scene.totalKills = (scene.totalKills || 0) + 1;
  scene.killStreak = (scene.killStreak || 0) + 1;
  scene.statLogger?.logKill(scene.waveManager?.currentWave ?? 0, isElite);
  if (scene.killStreak % 5 === 0) {
    scene.voice?.fireChatter('kill_streak');
  }
  // Phase 27: record kill for combo counter (x2+ rapid kills in 1s window)
  scene.comboCounter?.recordKill();

  // Phase 24: track kill for group-kill bloom (5+ in 500ms triggers camera bloom flash)
  scene.cameraFX?.recordKill();

  // Phase 26: multi-kill hitStop + upgraded shake (5+ kills in 500ms window)
  const multiKillCount = scene.cameraFX?._recentKillTimestamps?.length || 0;
  if (multiKillCount >= 5) {
    scene.cameraFX?.hitStop(CameraFXManager.HITSTOP.MULTI_KILL);
    scene.cameraFX?.shake(
      CameraFXManager.SHAKE.MULTI_KILL.duration,
      CameraFXManager.SHAKE.MULTI_KILL.intensity,
    );
  }

  // 9. XP orb
  if (scene.xpManager) {
    let xp = scene.xpManager.getXPForEnemy(enemyType);
    if (isElite) xp = Math.round(xp * 2.5);
    scene.xpManager.spawnOrb(x, y, xp);
  }

  // 10. Ground drop — wave-gated pool via DropUnlockManager
  if (scene.groundDrops) {
    if (enemyType === 'bomber' && bomberState !== 'detonate') {
      // Bombers always guarantee a bomb drop regardless of wave gate
      scene.groundDrops.spawnGuaranteed(x, y, 'bomb');
    } else {
      const wave = scene.waveManager?.currentWave ?? 1;
      const allowedTypes = scene.dropUnlockManager?.getPool(wave, isElite) ?? null;
      scene.groundDrops.trySpawnDrop(x, y, isElite, allowedTypes);
    }
  }

  // 11. Nebula Rounds: create poison cloud at kill position
  if (scene.nebulaRoundsActive && scene.weaponManager?.weapons?.get('B07')) {
    scene.weaponManager.weapons.get('B07').createCloud(x, y);
  }

  // 12. Death Nova check
  if (scene.upgradeManager) {
    scene.upgradeManager.checkDeathNova(x, y);
  }

  // Phase 33: Debris fragment spawn — 30% chance, matching enemy type
  scene.debrisManager?.trySpawnDebris(x, y, enemyType);

  // Phase 38: Blackbox drop — 10% chance from elite kills (BBOX-01)
  if (isElite) {
    scene.blackboxManager?.tryDropBlackbox(x, y, true);
  }

  // Phase 40: Track kills inside time dilation field for diagnostic stats
  if (scene.timeDilationManager?.isInsideField(x, y)) {
    const xpValue = scene.xpManager?.getXPForEnemy(enemyType) ?? 0;
    scene.timeDilationManager.incrementKillStats(isElite ? Math.round(xpValue * 2.5) : xpValue);
  }

  // 13. Emit kill event for weapon listeners (Counterbattery L3, SympatheticDetonator, etc.)
  // Must fire BEFORE destroy() so listeners can still access enemy.getData() and position
  scene.events.emit('enemyKilled', enemy, attribution);

  // 14. Cleanup
  enemy.destroy();
  scene.waveManager.onEnemyRemoved();
  return pts;
}

// ─── Private helpers (not exported) ────────────────────────────────────────

/**
 * Returns the craftpix explosion scale for a given enemy type and elite status.
 * Bombers get a smaller explosion (their AoE is the real spectacle).
 * Elites get a larger explosion as a reward signal.
 *
 * @param {string} enemyType
 * @param {boolean} isElite
 * @returns {number}
 */
function _getExplosionScale(enemyType, isElite) {
  if (enemyType === 'bomber') return isElite ? 0.14 : 0.10;
  if (isElite) return 0.16;
  if (enemyType === 'diver') return 0.12;
  return 0.10;
}

/**
 * Scatter craftpix fragment sprites radially from the kill position.
 * Fragments fade and shrink to zero, then are destroyed.
 * Math.random() is intentional here — fragments are purely cosmetic.
 *
 * @param {Phaser.Scene} scene
 * @param {number} x
 * @param {number} y
 * @param {number} scaleMultiplier - 1.0 for normal, 1.4 for elite
 * @param {string} fragPrefix - e.g. 'cp_ufo_frag', 'cp_pir_frag', 'cp_enem_frag'
 * @param {number} fragCount  - number of distinct fragment sprites (1-indexed)
 */
function _spawnFragments(scene, x, y, scaleMultiplier, fragPrefix = 'cp_ufo_frag', fragCount = 4) {
  const count = 4;
  for (let i = 0; i < count; i++) {
    const fragIndex = (i % fragCount) + 1;  // 1-indexed
    const angle = (Math.PI * 2 / count) * i + (Math.random() - 0.5) * 0.5;
    const speed = 80 + Math.random() * 60;
    const frag = scene.add.image(x, y, `${fragPrefix}_${fragIndex}`)
      .setScale(scaleMultiplier * (0.3 + Math.random() * 0.2))
      .setDepth(25)
      .setAlpha(1);
    scene.tweens.add({
      targets: frag,
      x: x + Math.cos(angle) * speed,
      y: y + Math.sin(angle) * speed,
      scaleX: 0,
      scaleY: 0,
      alpha: 0,
      duration: 400 + Math.random() * 200,
      ease: 'Quad.easeOut',
      onComplete: () => frag.destroy(),
    });
  }
}

// ─── Enemy Bullet Glow ──────────────────────────────────────────────────────

/**
 * Apply a red/orange danger glow to an enemy bullet via preFX.
 * Clears any existing preFX first to prevent shader stacking on
 * recycled pooled bullets. The glow color (0xff2200) contrasts with
 * the player weapon palette (blue/green/purple) for instant threat readability.
 *
 * @param {Phaser.GameObjects.Sprite} bullet - the enemy bullet sprite
 */
export function applyEnemyBulletGlow(bullet) {
  if (bullet?.preFX) {
    bullet.preFX.clear();
    bullet.preFX.addGlow(0xff2200, 3, 0, false, 0.1, 10);
  }
}

// ─── Public exports ──────────────────────────────────────────────────────────

/**
 * Flash an enemy sprite with a color for a short duration.
 * Timer-gate pattern: cancels any pending restore before setting a new one,
 * so rapid fire doesn't stack flashes or leave enemies stuck in tint.
 *
 * After the flash duration, restores the appropriate tint:
 *   - Elite enemies (isElite data = true): gold tint 0xffd700
 *   - Enemies with baseTint data: restores that tint
 *   - All others: clearTint()
 *
 * @param {Phaser.Scene} scene
 * @param {Phaser.GameObjects.Sprite} enemy
 * @param {number} flashColor  - Phaser color integer (e.g. 0xffffff, 0xff2222, 0x44ffff)
 * @param {number} duration    - Flash duration in ms (e.g. 50)
 */
export function flashEnemy(scene, enemy, flashColor, duration) {
  if (!enemy.active) return;

  // Hit spark VFX — throttled to 1 per 120ms per enemy to avoid visual spam
  const lastSpark = enemy.getData('_lastSparkTime') || 0;
  const now = scene.time.now;
  if (now - lastSpark >= 120) {
    enemy.setData('_lastSparkTime', now);
    playVFX(scene, enemy.x, enemy.y, 'vfx_hit_spark', 9, 0.12, 30);

    // PART-02: Hit spark particles — 3-5 tiny white/yellow sparks, 80-120ms
    // Layered on top of the spritesheet VFX above for sizzle. Inside the
    // same 120ms throttle gate so it doesn't spam during rapid fire.
    if (scene.particles) {
      scene.particles.burst(enemy.x, enemy.y, {
        texture: 'particle_spark',
        count: Phaser.Math.Between(3, 5),
        lifespan: { min: 80, max: 120 },
        speed: { min: 200, max: 400 },
        scale: { start: 0.3, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: [0xffffff, 0xffff88, 0xffffcc],
        angle: { min: 0, max: 360 },
      });
    }
  }

  // Cancel any pending flash-restore timer
  const existingTimer = enemy.getData('_flashTimer');
  if (existingTimer) {
    existingTimer.remove(false);
    enemy.setData('_flashTimer', null);
  }

  // Apply flash
  enemy.setTintFill(flashColor);

  // Schedule restore
  const timer = scene.time.delayedCall(duration, () => {
    if (enemy.active) {
      if (enemy.getData('isElite')) {
        enemy.setTint(0xffd700);
      } else {
        // Restore CC tint (e.g., SlowField blue) if active, otherwise bare clear
        const ccTint = enemy.getData('ccTint');
        if (ccTint) {
          enemy.setTintFill(ccTint);
        } else {
          const bt = enemy.getData('baseTint');
          bt ? enemy.setTint(bt) : enemy.clearTint();
        }
      }
    }
    enemy.setData('_flashTimer', null);
  });

  enemy.setData('_flashTimer', timer);
}
