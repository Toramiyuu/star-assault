import { GAME, SCORING } from "../config/constants.js";
import {
  WAVE_CONFIGS,
  ENEMY_TYPES,
  WAVE_COUNT,
  BOSS_WAVES,
  SWARM_TRIGGER_MS,
  CRESCENDO_START_MS,
  CRESCENDO_SPAWN_MULTIPLIER,
  CLEAR_PAUSE_MS,
  ANNOUNCE_DURATION_MS,
} from "../config/waves.js";
import {
  fireAimedBullet,
  fireFormationLeaderBurst,
  fireDiveSpread,
} from "../entities/EnemyBehaviors.js";

// ── State machine states ──────────────────────────────────────────────────────
export const WaveState = {
  IDLE:        'IDLE',
  ANNOUNCE:    'ANNOUNCE',
  ACTIVE:      'ACTIVE',
  ESCALATE:    'ESCALATE',
  CLEAR:       'CLEAR',
  BOSS_ENTRY:  'BOSS_ENTRY',
  BOSS_ACTIVE: 'BOSS_ACTIVE',
  VICTORY:     'VICTORY',
};

const ENEMY_SCALES = {
  grunt: 0.08,
  zigzagger: 0.09,
  diver: 0.10,
  formation_leader: 0.12,
  bomber: 0.11,
  crimson: 0.10,
  sentinel: 0.09,
};
const DEFAULT_ENEMY_SCALE = 0.08;

// Elite spawn chance (seeded)
const ELITE_CHANCE = 0.08;

export class WaveManager {
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;

    // State machine
    this.state = WaveState.IDLE;
    this.currentWave = 0; // 1-indexed; 0 = not started

    // Timing accumulators
    this.waveElapsed = 0;
    this.clearElapsed = 0;
    this.announceElapsed = 0;
    this.spawnElapsed = 0;

    // Spawn state
    this._currentSpawnInterval = 4000;
    this._inCrescendo = false;
    this._swarmTriggered = false;
    this._clearingScreen = false;

    // Misc
    this._lastDelta = 16;
    this.waveDamageTaken = false;

    // Back-compat: waveActive — DevTools and other code check this flag
    this.waveActive = false;
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  startNextWave() {
    this.currentWave++;
    this.waveDamageTaken = false;

    if (this.currentWave > WAVE_COUNT) {
      this._enterVictory();
      return;
    }

    if (BOSS_WAVES.includes(this.currentWave)) {
      this._enterBossEntry();
    } else {
      this._enterAnnounce();
    }
  }

  update(time, delta) {
    this._lastDelta = delta;

    if (this.scene.isGameOver) return;
    if (this.scene.upgradePaused) return;

    switch (this.state) {
      case WaveState.ANNOUNCE:
        this.announceElapsed += delta;
        if (this.announceElapsed >= ANNOUNCE_DURATION_MS) {
          this._enterActive();
        }
        break;

      case WaveState.ACTIVE:
      case WaveState.ESCALATE:
        this._updateSpawning(time);
        this._updateWaveTimer(delta);
        this.scene.hud?.setWaveTimer?.(this.waveElapsed, 75000);
        break;

      case WaveState.CLEAR:
        this._updateClearPause(delta);
        break;

      // BOSS_ENTRY, BOSS_ACTIVE, VICTORY, IDLE: no per-frame logic needed
    }
  }

  getAliveCount() {
    return this.scene.enemies.getChildren().filter((e) => e.active).length;
  }

  markDamageTaken() {
    this.waveDamageTaken = true;
  }

  onEnemyRemoved() {
    // In the state-machine model, wave advancement is time-based.
    // Kept for compatibility with collision handlers.
  }

  onBossDefeated() {
    this._enterClear();
  }

  // ── State transitions ──────────────────────────────────────────────────────

  _enterAnnounce() {
    this.state = WaveState.ANNOUNCE;
    this.announceElapsed = 0;
    this.waveActive = true;

    const config = WAVE_CONFIGS[this.currentWave - 1];

    // Background crossfade — cycle through all 4 VBG areas
    const w = this.currentWave;
    const areaKey = w <= 3 ? 1 : w <= 6 ? 2 : w <= 9 ? 3 : 4;
    this.scene.bg?.setTheme?.(areaKey);

    // Music phase
    this.scene.audio?.setMusicPhase?.('cruise');

    // HUD wave label
    this.scene.hud?.setWave?.(this.currentWave);
    this.scene.hud?.setWaveAnnounce?.(this.currentWave);
    // NOTE: HUD.setWaveAnnounce handles the on-screen text — do NOT also call
    // _showAnnounceText here or the text appears twice.

    // Wave start voice chatter
    this.scene.voice?.fireChatter?.('wave_start');
  }

  _enterActive() {
    this.state = WaveState.ACTIVE;
    this.waveActive = true;
    this.waveElapsed = 0;
    this.spawnElapsed = 0;
    this._inCrescendo = false;
    this._swarmTriggered = false;
    this._clearingScreen = false;

    const config = WAVE_CONFIGS[this.currentWave - 1];
    this._currentSpawnInterval = config.spawnInterval;

    // Switch music to combat after announce settles
    this.scene.audio?.setMusicPhase?.(this.currentWave <= 3 ? 'cruise' : 'combat');
  }

  _enterClear() {
    this.state = WaveState.CLEAR;
    this.clearElapsed = 0;
    this.waveActive = false;
    this._clearingScreen = false;

    // Clear any uncollected ground drops (drops persist until wave-end, not 10s timer)
    this.scene.groundDropManager?.clearAllDrops?.();

    // Fill timer bar — wave is done
    this.scene.hud?.setWaveTimer?.(75000, 75000);
    this.scene.hud?.hideWaveTimer?.();

    // Wave-clear score bonus (500 × wave number)
    this.scene.scoreManager?.addWaveClear?.(this.currentWave);

    // Perfect wave bonus
    if (!this.waveDamageTaken) {
      this.scene.score = (this.scene.score || 0) + SCORING.PERFECT_WAVE;
      this.scene.showFloatingText?.(
        GAME.WIDTH / 2,
        GAME.HEIGHT / 2,
        'PERFECT WAVE! +500',
        '#00ff00',
      );
    }

    // Wave clear audio + voice
    this.scene.audio?.playWaveComplete?.();
    this.scene.voice?.fireChatter?.('wave_clear');

    // Wave clear text
    const isBoss = BOSS_WAVES.includes(this.currentWave);
    if (isBoss) {
      this._showClearText('BOSS DEFEATED!');
    } else {
      this._showClearText(`WAVE ${this.currentWave + 1} INCOMING`);
      // Open Scrapyard shop between non-boss waves (after wave 1)
      if (this.currentWave >= 1 && this.scene.scrapyard) {
        this.scene.time.delayedCall(1200, () => {
          if (!this.scene.isGameOver) {
            this.scene.scrapyard.open(() => {
              this.startNextWave();
            });
          }
        });
      }
    }
  }

  _updateClearPause(delta) {
    // If scrapyard is active, don't auto-advance — panel calls startNextWave on close
    if (this.scene.scrapyard?.active) return;

    this.clearElapsed += delta;
    if (this.clearElapsed >= CLEAR_PAUSE_MS) {
      this.startNextWave();
    }
  }

  _enterBossEntry() {
    this.state = WaveState.BOSS_ENTRY;
    this._clearingScreen = true;
    this.waveActive = false;

    // Kill all regular enemies
    this.scene.enemies?.getChildren?.().forEach(e => {
      if (e.active) {
        const exh = e.getData?.('exhaustSprite');
        if (exh) exh.destroy();
        e.destroy();
      }
    });

    // Clear all enemy bullets
    this.scene.enemyBullets?.getChildren?.().forEach(b => {
      if (b.active) {
        b.setActive(false).setVisible(false);
        b.body.enable = false;
      }
    });

    // HUD wave label
    this.scene.hud?.setWave?.(this.currentWave);
    this.scene.hud?.setWaveAnnounce?.(this.currentWave);
    this.scene.hud?.hideWaveTimer?.();

    // Boss wave background — use boss-specific area keys so ScrollingBackground
    // can apply Map_04 base with a distinct tint for each boss encounter
    const bossAreaKeys = { 4: 'boss_1', 8: 'boss_2', 12: 'boss_3' };
    const bossAreaKey = bossAreaKeys[this.currentWave];
    if (bossAreaKey !== undefined) this.scene.bg?.setTheme?.(bossAreaKey);

    // Boss music + voice
    this.scene.audio?.setMusicPhase?.('boss');
    this.scene.voice?.fireChatter?.('boss_entry');

    // Boss incoming announcement
    this._showAnnounceText('BOSS INCOMING', true);

    // Spawn boss after delay
    const config = WAVE_CONFIGS[this.currentWave - 1];
    this.scene.time.delayedCall(1500, () => {
      if (!this.scene.isGameOver) {
        this.scene.spawnBoss?.(config.boss, config.bossHP || 0);
        this.state = WaveState.BOSS_ACTIVE;
      }
    });
  }

  _enterVictory() {
    this.state = WaveState.VICTORY;
    this.waveActive = false;
    this.scene.triggerVictory?.();
  }

  // ── Wave timer / crescendo ─────────────────────────────────────────────────

  _updateWaveTimer(delta) {
    this.waveElapsed += delta;

    // Swarm burst: at 30s, rapid spawn burst from all sides
    if (!this._swarmTriggered && this.waveElapsed >= SWARM_TRIGGER_MS && this.currentWave >= 2) {
      this._swarmTriggered = true;
      this._triggerSwarm();
    }

    // Crescendo: at 50s, halve spawn interval
    if (!this._inCrescendo && this.waveElapsed >= CRESCENDO_START_MS) {
      this._inCrescendo = true;
      this.state = WaveState.ESCALATE;
      this._currentSpawnInterval = Math.max(400, this._currentSpawnInterval * CRESCENDO_SPAWN_MULTIPLIER);
    }

    // Wave ends at 75s
    if (this.waveElapsed >= 75000) {
      this._enterClear();
    }
  }

  // ── Swarm burst ──────────────────────────────────────────────────────────

  _triggerSwarm() {
    const config = WAVE_CONFIGS[this.currentWave - 1];
    if (!config) return;

    // Swarm size scales with wave: 4 + wave * 1.5 (wave2=7, wave7=14, wave11=20)
    // Reduced from 6+wave*2 after density bump made base spawns much heavier
    const swarmCount = Math.min(Math.round(4 + this.currentWave * 1.5), 22);

    // "SWARM INCOMING" announcement
    const txt = this.scene.add.text(
      GAME.WIDTH / 2, GAME.HEIGHT / 2 - 100,
      'SWARM INCOMING!',
      {
        fontFamily: 'Arial Black, Arial',
        fontSize: '60px',
        color: '#FF4444',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 6,
      }
    ).setOrigin(0.5).setDepth(200).setScale(0).setAlpha(1);

    this.scene.tweens.add({
      targets: txt,
      scaleX: 1, scaleY: 1,
      duration: 300,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.scene.tweens.add({
          targets: txt,
          alpha: 0,
          delay: 1000,
          duration: 300,
          onComplete: () => txt.destroy(),
        });
      },
    });

    // Camera shake
    this.scene.cameras.main.shake(300, 0.008);

    // Rapid spawn burst — stagger over 1.5s
    for (let i = 0; i < swarmCount; i++) {
      this.scene.time.delayedCall(i * 50, () => {
        if (this.scene.isGameOver || this.state === WaveState.CLEAR) return;
        this.spawnEnemy(config, this.scene.time.now);
      });
    }
  }

  // ── Spawning ───────────────────────────────────────────────────────────────

  _updateSpawning(time) {
    if (this._clearingScreen) return;

    this.spawnElapsed += this._lastDelta;

    const config = WAVE_CONFIGS[this.currentWave - 1];
    if (!config) return;

    const aliveCount = this.getAliveCount();

    // Density cap — never exceed 250 enemies alive simultaneously
    const MAX_ENEMIES_ALIVE = 250;
    if (aliveCount >= MAX_ENEMIES_ALIVE) return;

    // During crescendo, ignore minAlive floor — spawn aggressively on interval
    if (this._inCrescendo) {
      if (this.spawnElapsed >= this._currentSpawnInterval) {
        this.spawnElapsed = 0;
        this.spawnEnemy(config, time);
      }
      return;
    }

    // Enforce minimum alive — spawn immediately if below min
    if (aliveCount < config.minAlive) {
      this.spawnEnemy(config, time);
      this.spawnElapsed = 0;
      return;
    }

    // Regular spawn interval
    if (this.spawnElapsed >= this._currentSpawnInterval) {
      this.spawnElapsed = 0;
      this.spawnEnemy(config, time);
    }
  }

  // ── Floating text helpers ──────────────────────────────────────────────────

  _showAnnounceText(message, isBoss) {
    const txt = this.scene.add.text(
      GAME.WIDTH / 2,
      200,
      message,
      {
        fontFamily: 'Arial',
        fontSize: isBoss ? '72px' : '64px',
        color: isBoss ? '#ff4444' : '#ffffff',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 5,
      },
    ).setOrigin(0.5).setDepth(200);

    this.scene.tweens.add({
      targets: txt,
      alpha: 0,
      y: txt.y - 60,
      duration: ANNOUNCE_DURATION_MS,
      onComplete: () => txt.destroy(),
    });

    if (isBoss) {
      const bossNum = BOSS_WAVES.indexOf(this.currentWave) + 1;
      const iconKey = `cp_boss_icon_${bossNum}`;
      if (this.scene.textures.exists(iconKey)) {
        const icon = this.scene.add.image(GAME.WIDTH / 2, 320, iconKey)
          .setScale(0.5).setDepth(201).setAlpha(0);
        this.scene.tweens.add({ targets: icon, alpha: 1, duration: 200 });
        this.scene.time.delayedCall(ANNOUNCE_DURATION_MS - 400,
          () => { this.scene.tweens.add({ targets: icon, alpha: 0, duration: 400,
            onComplete: () => icon.destroy() }); });
      }
    }
  }

  _showClearText(message) {
    const txt = this.scene.add.text(
      GAME.WIDTH / 2,
      GAME.HEIGHT / 2,
      message,
      {
        fontFamily: 'Arial',
        fontSize: '56px',
        color: '#00ff88',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 5,
      },
    ).setOrigin(0.5).setDepth(200).setAlpha(0);

    this.scene.tweens.add({
      targets: txt,
      alpha: 1,
      duration: 300,
      hold: 1500,
      yoyo: true,
      onComplete: () => txt.destroy(),
    });
  }

  // ── Enemy spawning (ported from old WaveManager) ───────────────────────────

  getWaveConfig() {
    // Back-compat: return current wave config (or null if out of range)
    if (this.currentWave >= 1 && this.currentWave <= WAVE_COUNT) {
      return WAVE_CONFIGS[this.currentWave - 1];
    }
    return null;
  }

  spawnEnemy(config, time) {
    const enemyTypeName = this.pickEnemyType(config.enemies);
    const typeDef = ENEMY_TYPES[enemyTypeName];
    if (!typeDef) return;

    const { x, y } = this.getEdgeSpawnPosition();
    const spriteKey =
      typeDef.sprites[Math.floor(this.random() * typeDef.sprites.length)];

    const enemy = this.scene.enemies.create(x, y, spriteKey);
    let scale = ENEMY_SCALES[enemyTypeName] || DEFAULT_ENEMY_SCALE;
    enemy.body.setSize(enemy.width * 0.6, enemy.height * 0.6);

    // Store faction metadata for exhaust, damaged swap, and explosion routing
    enemy.setData('spriteKey', spriteKey);
    enemy.setData('faction', typeDef.faction || 'ufo');

    const hpMult = config.hpMultiplier || 1;
    let hpValue = Math.round(typeDef.hp * hpMult);
    let speed = typeDef.speed;

    // Contact rusher flag for grunt — EnemyBehaviors checks this flag
    if (enemyTypeName === 'grunt' && Math.random() < (config.contactRusherRatio || 0)) {
      enemy.setData('contactRusher', true);
    }

    // Elite check (seeded, 8% chance)
    const isElite = this.random() < ELITE_CHANCE;
    if (isElite) {
      hpValue = Math.round(hpValue * 2.5);
      speed = Math.round(speed * 1.3);
      scale *= 1.4;
      enemy.setTint(0xffd700); // golden
      enemy.setData('isElite', true);

      // Elite spawn warning flash
      const flash = this.scene.add.graphics().setDepth(15);
      flash.lineStyle(3, 0xffd700, 1);
      flash.strokeCircle(x, y, 0);
      this.scene.tweens.add({
        targets: flash,
        scaleX: 2,
        scaleY: 2,
        alpha: 0,
        duration: 500,
        onComplete: () => flash.destroy(),
      });

      // Elite warning text
      const warn = this.scene.add.text(x, y - 40, 'ELITE', {
        fontFamily: 'Arial', fontSize: '24px', color: '#FFD700',
        fontStyle: 'bold', stroke: '#000000', strokeThickness: 3,
      }).setOrigin(0.5).setDepth(200);
      this.scene.tweens.add({
        targets: warn,
        y: warn.y - 30, alpha: 0, duration: 800,
        onComplete: () => warn.destroy(),
      });
    } else {
      enemy.setData('isElite', false);
      if (enemyTypeName === 'grunt') {
        // Grunt variety: random warm tints so waves 1-2 aren't all identical teal
        const GRUNT_TINTS = [null, 0xff6666, 0x66ff66, 0xffaa44, 0xdd88ff, 0x66ddff, 0xffff66];
        const tint = GRUNT_TINTS[Math.floor(Math.random() * GRUNT_TINTS.length)];
        if (tint) { enemy.setTint(tint); enemy.setData('baseTint', tint); }
      } else if (typeDef.tint) {
        enemy.setTint(typeDef.tint); enemy.setData('baseTint', typeDef.tint);
      }
    }

    enemy.setScale(scale);
    enemy.setData('hp', hpValue);
    enemy.setData('maxHP', hpValue);
    enemy.setData('enemyType', enemyTypeName);
    enemy.setData('speed', speed);
    enemy.setData('damaged', false);

    // hpMultiplier stored for reference
    enemy.setData('hpMultiplier', hpMult);

    // Enemy shields
    const shieldPoints = typeDef.shield || 0;
    enemy.setData('shield', shieldPoints);
    enemy.setData('maxShield', shieldPoints);

    const fireRateMult = config.fireRateMultiplier || 1;
    enemy.setData(
      'fireRate',
      typeDef.fireRate * fireRateMult + this.random() * 500,
    );
    enemy.setData('lastFireTime', 0);
    enemy.setData('spawnTime', time);

    // Diver starts in pre-lunge phase
    if (enemyTypeName === 'diver') {
      enemy.setData('dived', false);
    }

    // Bomber starts not detonating
    if (enemyTypeName === 'bomber') {
      enemy.setData('bomberState', 'approach'); // approach -> telegraph -> detonate
      enemy.setData('telegraphStart', 0);
      this.scene.voice?.fireChatter?.('bomber_spawn');
    }

    // Exhaust sprite — positioned at ship rear, cycles faction frames
    // Red/gold factions reuse existing exhaust sprites (enemy/pirate)
    const faction = typeDef.faction || 'ufo';
    const exhaustFaction = faction === 'red' ? 'enem' : faction === 'gold' ? 'pir' : faction;
    const frameCount = (exhaustFaction === 'ufo') ? 7 : 10;
    const exhSprite = this.scene.add.image(x, y, `cp_${exhaustFaction}_exh_0`)
      .setDepth(8).setAlpha(0.85);
    const exhScale = isElite ? 0.15 : 0.12;
    exhSprite.setScale(exhScale);
    enemy.setData('exhaustSprite', exhSprite);
    enemy.setData('exhaustFrame', 0);
    enemy.setData('exhaustTimer', 0);
    enemy.setData('exhaustFrameCount', frameCount);
    enemy.setData('exhaustFaction', exhaustFaction);
  }

  pickEnemyType(enemies) {
    const totalWeight = enemies.reduce((sum, e) => sum + e.weight, 0);
    let roll = this.random() * totalWeight;
    for (const e of enemies) {
      roll -= e.weight;
      if (roll <= 0) return e.type;
    }
    return enemies[enemies.length - 1].type;
  }

  getEdgeSpawnPosition() {
    // Survivor.io: equal 25% probability from all 4 edges.
    // Creates 360° pressure — players can no longer camp one side.
    const roll = this.random();
    let x, y;

    if (roll < 0.25) {
      x = this.random() * GAME.WIDTH; y = -60;               // top
    } else if (roll < 0.50) {
      x = this.random() * GAME.WIDTH; y = GAME.HEIGHT + 60;  // bottom
    } else if (roll < 0.75) {
      x = -60; y = this.random() * GAME.HEIGHT;              // left
    } else {
      x = GAME.WIDTH + 60; y = this.random() * GAME.HEIGHT;  // right
    }

    // Safety exclusion: never spawn within 150px of player
    if (this.scene.player?.active) {
      const dist = Math.hypot(x - this.scene.player.x, y - this.scene.player.y);
      if (dist < 150) {
        const angle = Math.atan2(y - this.scene.player.y, x - this.scene.player.x);
        x = this.scene.player.x + Math.cos(angle) * 180;
        y = this.scene.player.y + Math.sin(angle) * 180;
      }
    }

    return { x, y };
  }

  updateEnemy(enemy, time) {
    if (!enemy.active) return;
    const player = this.scene.player;
    if (!player?.active) return;

    const enemyType = enemy.getData('enemyType');
    const speed = enemy.getData('speed');
    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    const angle = Math.atan2(dy, dx);
    const elapsed = time - enemy.getData('spawnTime');

    // Damaged sprite swap below 50% HP — use _dmg suffix, re-apply elite tint
    const hp = enemy.getData('hp');
    const maxHP = enemy.getData('maxHP');
    if (hp < maxHP * 0.5 && !enemy.getData('damaged')) {
      const baseKey = enemy.getData('spriteKey') || enemy.texture.key;
      const dmgKey = baseKey + '_dmg';
      if (this.scene.textures.exists(dmgKey)) {
        const savedW = enemy.displayWidth;
        const savedH = enemy.displayHeight;
        enemy.setTexture(dmgKey);
        enemy.setDisplaySize(savedW, savedH);
        // Re-apply elite tint — setTexture() resets visual state
        if (enemy.getData('isElite')) enemy.setTint(0xffd700);
        enemy.setData('damaged', true);
      }
    }

    // SlowField/FrostVeil passive CC: read slowFactor before any velocity application
    const slowFactor = enemy.getData('slowFactor') ?? 1.0;

    // Frozen enemies: skip all movement — W32 FrostCross / W20 ArcDischarge stun
    if (enemy.getData('_frozen')) {
      if (enemy.body) enemy.body.setVelocity(0, 0);
      // Still update exhaust + rotation + firing below, but skip movement
    } else {
    // Homing movement per enemy type
    switch (enemyType) {
      case 'zigzagger': {
        const sineOffset = Math.sin(elapsed * 0.004) * 60;
        const perpX = -Math.sin(angle) * sineOffset;
        const perpY = Math.cos(angle) * sineOffset;
        enemy.body.setVelocity(
          (Math.cos(angle) * speed + perpX * 2) * slowFactor,
          (Math.sin(angle) * speed + perpY * 2) * slowFactor,
        );
        break;
      }
      case 'diver': {
        if (!enemy.getData('dived')) {
          if (elapsed > 1000) {
            enemy.setData('dived', true);
            enemy.clearTint();
            enemy.setScale(ENEMY_SCALES.diver || DEFAULT_ENEMY_SCALE);
            const dist = Math.hypot(dx, dy) || 1;
            enemy.body.setVelocity(
              (dx / dist) * speed * slowFactor,
              (dy / dist) * speed * slowFactor,
            );
            fireDiveSpread(this.scene, enemy);
          } else if (elapsed > 500) {
            enemy.setTint(0xff0000);
            const pulse = 1 + 0.15 * Math.sin(elapsed * 0.02);
            enemy.setScale((ENEMY_SCALES.diver || DEFAULT_ENEMY_SCALE) * pulse);
            enemy.body.setVelocity(Math.cos(angle) * 20 * slowFactor, Math.sin(angle) * 20 * slowFactor);
          } else {
            enemy.body.setVelocity(Math.cos(angle) * 40 * slowFactor, Math.sin(angle) * 40 * slowFactor);
          }
        } else {
          enemy.body.setVelocity(
            Math.cos(angle) * speed * slowFactor,
            Math.sin(angle) * speed * slowFactor,
          );
        }
        break;
      }
      case 'bomber': {
        const dist = Math.hypot(dx, dy);
        const state = enemy.getData('bomberState');

        if (state === 'approach') {
          enemy.body.setVelocity(
            Math.cos(angle) * speed * slowFactor,
            Math.sin(angle) * speed * slowFactor,
          );
          if (dist <= 220) {
            enemy.setData('bomberState', 'telegraph');
            enemy.setData('telegraphStart', time);
            enemy.body.setVelocity(0, 0);
          }
        } else if (state === 'telegraph') {
          enemy.body.setVelocity(0, 0);
          const tElapsed = time - enemy.getData('telegraphStart');
          const pulse = 1 + 0.2 * Math.sin(tElapsed * 0.015);
          const baseScale = ENEMY_SCALES.bomber || DEFAULT_ENEMY_SCALE;
          const isElite = enemy.getData('isElite');
          enemy.setScale(baseScale * (isElite ? 1.4 : 1) * pulse);
          enemy.setTint(0xff6600);

          if (tElapsed >= 1200) {
            enemy.setData('bomberState', 'detonate');
            this._bomberDetonate(enemy);
          }
        }
        break;
      }
      case 'formation_leader':
        enemy.body.setVelocity(
          Math.cos(angle) * speed * slowFactor,
          Math.sin(angle) * speed * slowFactor,
        );
        break;
      default:
        // Grunt: pure homing (or contact rush)
        enemy.body.setVelocity(
          Math.cos(angle) * speed * slowFactor,
          Math.sin(angle) * speed * slowFactor,
        );
        break;
    }
    } // end frozen else

    // Rotate sprite to face movement direction
    enemy.setRotation(angle + Math.PI / 2);

    // Exhaust update — position at ship rear, cycle frames every 60ms
    const exh = enemy.getData('exhaustSprite');
    if (exh && exh.active) {
      const rear = 30;
      exh.setPosition(
        enemy.x - Math.cos(enemy.rotation - Math.PI / 2) * rear,
        enemy.y - Math.sin(enemy.rotation - Math.PI / 2) * rear,
      );
      exh.setRotation(enemy.rotation);

      let exhTimer = (enemy.getData('exhaustTimer') || 0) + (this._lastDelta || 16);
      if (exhTimer > 60) {
        exhTimer = 0;
        const fc = enemy.getData('exhaustFrameCount') || 10;
        const nextFrame = ((enemy.getData('exhaustFrame') || 0) + 1) % fc;
        exh.setTexture(`cp_${enemy.getData('exhaustFaction') || enemy.getData('faction')}_exh_${nextFrame}`);
        enemy.setData('exhaustFrame', nextFrame);
      }
      enemy.setData('exhaustTimer', exhTimer);
    }

    // Firing logic — only fire when reasonably on-screen
    const onScreen =
      enemy.x > -40 &&
      enemy.x < GAME.WIDTH + 40 &&
      enemy.y > -40 &&
      enemy.y < GAME.HEIGHT + 40;

    // Only shooters fire — grunts/divers/bombers are pure rammers
    if (onScreen && enemyType !== 'grunt' && enemyType !== 'diver' && enemyType !== 'bomber') {
      const fireRate = enemy.getData('fireRate');
      const lastFire = enemy.getData('lastFireTime');
      if (time - lastFire > fireRate) {
        enemy.setData('lastFireTime', time);
        if (enemyType === 'zigzagger') {
          fireAimedBullet(this.scene, enemy);
        } else if (enemyType === 'formation_leader') {
          fireFormationLeaderBurst(this.scene, enemy, time);
        } else {
          this.scene.fireEnemyBullet(enemy);
        }
      }
    }

    // Safety cleanup: destroy enemies that wander far off any edge.
    // 4-edge spawning means bottom-spawners can drift off the top too.
    if (
      enemy.x < -600 ||
      enemy.x > GAME.WIDTH + 600 ||
      enemy.y < -600 ||
      enemy.y > GAME.HEIGHT + 600
    ) {
      const marginExh = enemy.getData('exhaustSprite');
      if (marginExh) marginExh.destroy();
      enemy.destroy();
    }
  }

  _bomberDetonate(enemy) {
    const scene = this.scene;
    const x = enemy.x;
    const y = enemy.y;
    const radius = 180;

    // Destroy the bomber — clean up exhaust sprite first
    const bomberExh = enemy.getData('exhaustSprite');
    if (bomberExh) { bomberExh.destroy(); enemy.setData('exhaustSprite', null); }
    scene.explosions.play(x, y, 'cp_enem_expl', 8, 0.15);
    enemy.destroy();
    this.onEnemyRemoved();

    // Play bomb drama if GroundDropManager exists
    if (scene.groundDrops?._playBombDrama) {
      scene.groundDrops._playBombDrama(x, y);
    } else {
      // Fallback: simple AoE
      scene.cameras.main.shake(400, 0.012);
      const dmg = (scene.playerDamage || 10) * 20;
      scene.enemies.getChildren().forEach(e => {
        if (!e.active) return;
        const edx = e.x - x;
        const edy = e.y - y;
        if (Math.sqrt(edx * edx + edy * edy) < radius) {
          let hp = e.getData('hp') - dmg;
          e.setData('hp', hp);
          if (hp <= 0) {
            scene.explosions.play(e.x, e.y, 'enemy_explosion', 9, 0.12);
            e.destroy();
            this.onEnemyRemoved();
          }
        }
      });
    }

    // Damage player if within AoE
    if (scene.player?.active) {
      const pDist = Math.hypot(scene.player.x - x, scene.player.y - y);
      if (pDist < radius) {
        scene.damagePlayer(25); // bomber AoE damage
      }
    }
  }
}
