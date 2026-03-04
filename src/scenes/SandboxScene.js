/**
 * SandboxScene.js — Dev testing studio for weapons, upgrades, and enemy behaviors.
 *
 * Mirrors GameScene's system init pattern but strips wave management.
 * All game systems are active so weapon effects, collisions, and audio work correctly.
 * A SandboxPanel (HTML sidebar) exposes controls to equip/remove weapons, apply upgrades,
 * spawn enemies, and toggle debug options.
 *
 * Entry: press S in MenuScene while dev=1 is in URL params.
 */

import { Scene } from 'phaser';
import { GAME } from '../config/constants.js';
import { createSeededRandom } from '../systems/SeededRandom.js';
import { ScrollingBackground } from '../systems/ScrollingBackground.js';
import { AudioManager } from '../systems/AudioManager.js';
import { Explosions } from '../systems/Explosions.js';
import { PlayerStats } from '../systems/PlayerStats.js';
import { WeaponManager } from '../systems/WeaponManager.js';
import { UpgradeManager } from '../systems/UpgradeManager.js';
import { WaveManager } from '../systems/WaveManager.js';
import { ScoreManager } from '../systems/ScoreManager.js';
import { PowerUpManager } from '../systems/PowerUpManager.js';
import { FloatingTextManager } from '../ui/FloatingTextManager.js';
import { SandboxPanel } from '../ui/SandboxPanel.js';
import { UPGRADES } from '../config/upgrades.js';
import {
  createPlayer,
  updateExhaust,
  updatePlayerDamageState,
  handleInput,
  getClosestEnemy,
} from './GameScenePlayer.js';
import { setupCollisions } from './GameSceneCollisions.js';
import { ENEMY_TYPES } from '../config/waves.js';

const ENEMY_SCALES = {
  grunt: 0.08,
  zigzagger: 0.09,
  diver: 0.10,
  formation_leader: 0.12,
  bomber: 0.11,
};

export class SandboxScene extends Scene {
  constructor() {
    super('Sandbox');
  }

  create(data) {
    this.random = createSeededRandom(data?.seed || 12345);
    this.devMode = true;

    // ── Game state ───────────────────────────────────────────────────────────
    this.isGameOver = false;
    this.upgradePaused = false;
    this.cutscenePlaying = false;
    this.godMode = true;       // sandbox defaults to god mode ON
    this.isInvulnerable = false;
    this.score = 0;
    this.killStreak = 0;
    this.killStreakBonus = 0;
    this.shieldActive = false;
    this.lastFireTime = 0;
    this.touchTarget = null;
    this.lifeStealDmgAccum = 0;
    this.nearMissCount = 0;
    this._freezeEnemies = false;

    // Shield recharge state (mirrors GameScene)
    this.shieldDamageCooldown = 0;
    this.shieldRechargeTimer = 0;
    this.shieldRecharging = false;

    // ── Core systems ─────────────────────────────────────────────────────────
    this.playerStats = new PlayerStats(this);
    this.upgradeManager = new UpgradeManager(this, this.random);
    this.upgradeManager.scene = this;
    this.weaponManager = new WeaponManager(this);

    this.hp = this.playerCurrentHP || this.playerMaxHP || 5;

    this.audio = new AudioManager();
    this.audio.init(this);

    this.bg = new ScrollingBackground(this);
    this.bg.setTheme?.(1); // deep_space static — no transitions in sandbox

    this.explosions = new Explosions(this);
    this.scoreManager = new ScoreManager();
    this.powerups = new PowerUpManager(this, this.random);
    this.floatingText = new FloatingTextManager(this);

    // ── Physics groups ───────────────────────────────────────────────────────
    this.createBulletGroups();
    this.enemies = this.physics.add.group({ runChildUpdate: false });

    // ── Player ───────────────────────────────────────────────────────────────
    createPlayer(this);

    // ── Weapon manager ───────────────────────────────────────────────────────
    this.weaponManager.init();

    // ── Wave manager (for enemy update logic only — never started) ───────────
    this.waveManager = new WaveManager(this, this.random);

    // ── Collisions ───────────────────────────────────────────────────────────
    setupCollisions(this);

    // ── Graphics layers ──────────────────────────────────────────────────────
    this.enemyHPBars = this.add.graphics().setDepth(50);
    this._bulletGlowGraphics = this.add.graphics().setDepth(12);

    // ── Input ────────────────────────────────────────────────────────────────
    this.setupInput();

    // ── Sandbox watermark ────────────────────────────────────────────────────
    this.add.text(8, 8, 'SANDBOX MODE', {
      fontFamily: 'Arial',
      fontSize: '24px',
      color: '#ff8800',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 3,
    }).setDepth(200).setScrollFactor(0);

    // ── HTML sidebar panel ───────────────────────────────────────────────────
    this.sandboxPanel = new SandboxPanel(this);
  }

  // ── Bullet groups (mirrors GameScene) ────────────────────────────────────

  createBulletGroups() {
    this.playerBullets = this.physics.add.group({
      defaultKey: 'player_bullet_1',
      maxSize: 100,
      runChildUpdate: true,
    });
    this.enemyBullets = this.physics.add.group({
      defaultKey: 'enemy_bullet_1',
      maxSize: 80,
      runChildUpdate: true,
    });
  }

  // ── Input setup ──────────────────────────────────────────────────────────

  setupInput() {
    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd = this.input.keyboard.addKeys({
      up: 'W',
      down: 'S',
      left: 'A',
      right: 'D',
    });

    this.input.on('pointerdown', (p) => {
      this.touchTarget = { x: p.x, y: p.y };
      this.audio.resume();
    });
    this.input.on('pointermove', (p) => {
      if (p.isDown) this.touchTarget = { x: p.x, y: p.y };
    });
    this.input.on('pointerup', () => {
      this.touchTarget = null;
    });

    // Active weapon button (F key)
    this._devKeyState = {};
    this._onDevKeyDown = (e) => {
      const key = e.key.toUpperCase();
      if (!this._devKeyState[key]) {
        this._devKeyState[key] = true;
        if (key === 'F' && !this.upgradePaused) {
          this.weaponManager?.triggerActive();
        }
      }
    };
    this._onDevKeyUp = (e) => {
      this._devKeyState[e.key.toUpperCase()] = false;
    };
    window.addEventListener('keydown', this._onDevKeyDown);
    window.addEventListener('keyup', this._onDevKeyUp);

    // ESC → back to menu
    this.input.keyboard.on('keydown-ESC', () => {
      this._cleanupAndReturn();
    });
  }

  _cleanupAndReturn() {
    if (this.sandboxPanel) {
      this.sandboxPanel.destroy();
      this.sandboxPanel = null;
    }
    this.scene.start('Menu');
  }

  // ── Public API (called by SandboxPanel) ─────────────────────────────────

  /**
   * Equip a Kill (K01-K08) or Control (C01-C08) weapon at the given level.
   * For legacy weapon IDs (MAIN, B01, etc.) falls back to addWeapon().
   */
  equipWeapon(id, level) {
    if (id.startsWith('K')) {
      this.weaponManager.activateKill(id, level, this);
      this.upgradeManager?.killSlots?.set(id, level);
    } else if (id.startsWith('C')) {
      this.weaponManager.activateControl(id, level, this);
      this.upgradeManager?.controlSlots?.set(id, level);
    } else {
      this.weaponManager.addWeapon(id, level);
    }
  }

  /**
   * Remove a weapon that was previously equipped.
   */
  removeWeapon(id) {
    if (id.startsWith('K')) {
      const weapon = this.weaponManager.activeKillWeapons?.get(id);
      if (weapon) {
        weapon.onDestroy?.();
        this.weaponManager.activeKillWeapons.delete(id);
        this.upgradeManager?.killSlots?.delete(id);
      }
    } else if (id.startsWith('C')) {
      const weapon = this.weaponManager.activeControlWeapons?.get(id);
      if (weapon) {
        weapon.onDestroy?.();
        this.weaponManager.activeControlWeapons.delete(id);
        this.upgradeManager?.controlSlots?.delete(id);
      }
    } else {
      this.weaponManager.removeWeapon(id);
    }
  }

  /**
   * Apply a stat/utility upgrade at the given level.
   * Removes any existing level first, then re-applies to reach the target level.
   */
  applyUpgrade(id, level) {
    // Remove existing state for this id first
    this._removeStatUpgrade(id);
    // Apply to desired level
    for (let l = 1; l <= level; l++) {
      this.upgradeManager.applyUpgrade(id);
    }
  }

  /**
   * Remove a stat/utility upgrade (resets PlayerStats and re-applies remaining upgrades).
   * Weapon upgrades (kill/control) are handled separately via removeWeapon().
   */
  removeUpgrade(id) {
    this._removeStatUpgrade(id);
  }

  /**
   * Internal: remove a stat upgrade by resetting stats + re-applying everything else.
   * Weapon upgrades (kill/control categories) are skipped in re-apply — they remain active.
   */
  _removeStatUpgrade(id) {
    const currentLevel = this.upgradeManager.ownedUpgrades.get(id) || 0;
    if (currentLevel === 0) return;

    // Snapshot all owned stat upgrades except the one being removed
    const savedStat = new Map();
    for (const [uid, lvl] of this.upgradeManager.ownedUpgrades) {
      if (uid === id) continue;
      // Skip weapon categories — those are managed by weaponManager directly
      const u = this._getUpgradeDef(uid);
      if (u && (u.category === 'kill' || u.category === 'control')) continue;
      savedStat.set(uid, lvl);
    }

    // Reset all player stats
    this.playerStats.reset();
    this.hp = this.playerCurrentHP || this.playerMaxHP || 5;

    // Clear stat upgrade tracking (keep weapon category entries intact)
    this.upgradeManager.ownedUpgrades = new Map(
      [...this.upgradeManager.ownedUpgrades].filter(([uid]) => {
        const u = this._getUpgradeDef(uid);
        return u && (u.category === 'kill' || u.category === 'control' || u.category === 'assist');
      })
    );

    // Re-apply remaining stat upgrades
    for (const [uid, lvl] of savedStat) {
      for (let l = 1; l <= lvl; l++) {
        this.upgradeManager.applyUpgrade(uid);
      }
    }
  }

  _getUpgradeDef(id) {
    return UPGRADES.find(u => u.id === id) || null;
  }

  /**
   * Spawn `count` enemies of the given type in the upper third of the screen.
   */
  spawnEnemy(type, count) {
    for (let i = 0; i < count; i++) {
      this._spawnSingleEnemy(type);
    }
  }

  _spawnSingleEnemy(type) {
    const typeDef = ENEMY_TYPES[type];
    if (!typeDef) return;

    // Spawn in upper third, avoiding edges
    const x = 100 + this.random() * (GAME.WIDTH - 200);
    const y = 80 + this.random() * (GAME.HEIGHT * 0.30);

    const spriteKey = typeDef.sprites[Math.floor(this.random() * typeDef.sprites.length)];
    const enemy = this.enemies.create(x, y, spriteKey);
    const scale = ENEMY_SCALES[type] || 0.08;
    enemy.setScale(scale);
    enemy.body.setSize(enemy.width * 0.6, enemy.height * 0.6);

    enemy.setData('spriteKey', spriteKey);
    enemy.setData('faction', typeDef.faction || 'ufo');
    enemy.setData('enemyType', type);
    enemy.setData('hp', typeDef.hp);
    enemy.setData('maxHP', typeDef.hp);
    enemy.setData('speed', typeDef.speed);
    enemy.setData('damaged', false);
    enemy.setData('isElite', false);
    enemy.setData('hpMultiplier', 1);

    const shieldPoints = typeDef.shield || 0;
    enemy.setData('shield', shieldPoints);
    enemy.setData('maxShield', shieldPoints);

    enemy.setData('fireRate', typeDef.fireRate + this.random() * 500);
    enemy.setData('lastFireTime', 0);
    enemy.setData('spawnTime', this.time.now);

    if (type === 'diver') {
      enemy.setData('dived', false);
    }
    if (type === 'bomber') {
      enemy.setData('bomberState', 'approach');
      enemy.setData('telegraphStart', 0);
    }

    // Exhaust sprite
    const faction = typeDef.faction || 'ufo';
    const frameCount = faction === 'ufo' ? 7 : 10;
    const exhSprite = this.add.image(x, y, `cp_${faction}_exh_0`)
      .setDepth(8)
      .setAlpha(0.85)
      .setScale(0.12);
    enemy.setData('exhaustSprite', exhSprite);
    enemy.setData('exhaustFrame', 0);
    enemy.setData('exhaustTimer', 0);
    enemy.setData('exhaustFrameCount', frameCount);
  }

  /**
   * Destroy all active enemies and their exhaust sprites.
   */
  clearEnemies() {
    this.enemies.getChildren().forEach(e => {
      const exh = e.getData('exhaustSprite');
      if (exh) exh.destroy();
      e.destroy();
    });
  }

  /**
   * Reset player stats, clear all weapons and upgrades, and refill HP/shield.
   */
  resetPlayer() {
    // Clear all kill weapons
    if (this.weaponManager.activeKillWeapons) {
      for (const [, weapon] of this.weaponManager.activeKillWeapons) {
        weapon.onDestroy?.();
      }
      this.weaponManager.activeKillWeapons.clear();
    }

    // Clear all control weapons
    if (this.weaponManager.activeControlWeapons) {
      for (const [, weapon] of this.weaponManager.activeControlWeapons) {
        weapon.onDestroy?.();
      }
      this.weaponManager.activeControlWeapons.clear();
    }

    // Clear legacy weapons (keep MAIN gun)
    const toRemove = [];
    if (this.weaponManager.weapons) {
      for (const [id] of this.weaponManager.weapons) {
        if (id !== 'MAIN') toRemove.push(id);
      }
    }
    toRemove.forEach(id => this.weaponManager.removeWeapon(id));

    // Reset player stats and upgrade tracking
    this.playerStats.reset();
    this.upgradeManager.ownedUpgrades = new Map();
    this.upgradeManager.killSlots = new Map();
    this.upgradeManager.controlSlots = new Map();
    this.upgradeManager.assistSlots = new Map();
    this.upgradeManager.dmgMultiplier = 1.0;
    this.upgradeManager.critDmgBonus = 0;
    this.upgradeManager.deathNovaChance = 0;
    this.upgradeManager.deathNovaDamage = 0;
    this.upgradeManager.quantumPhaseTime = 0;
    this.upgradeManager.pulsarBurstDamage = 0;

    this.hp = this.playerCurrentHP || this.playerMaxHP || 5;
    this.killStreak = 0;
    this.killStreakBonus = 0;
    this.lifeStealDmgAccum = 0;

    // Notify panel to sync its UI
    this.sandboxPanel?.onReset?.();
  }

  setGodMode(on) {
    this.godMode = on;
  }

  setSlowMo(on) {
    const scale = on ? 0.25 : 1.0;
    this.time.timeScale = scale;
    if (this.physics?.world) this.physics.world.timeScale = scale;
  }

  setFreezeEnemies(on) {
    this._freezeEnemies = on;
  }

  openUpgradeCards() {
    this.upgradeManager.triggerCardSelection();
  }

  // ── Standard scene helpers (mirrors GameScene) ─────────────────────────

  updateAimAngle() {
    if (!this.player?.active) return;
    const closest = getClosestEnemy(this);
    if (closest) {
      this.aimAngle = Math.atan2(closest.y - this.player.y, closest.x - this.player.x);
    } else {
      this.aimAngle = -Math.PI / 2;
    }
  }

  drawEnemyHealthBars() {
    this.enemyHPBars.clear();
    this.enemies.getChildren().forEach(e => {
      if (!e.active) return;
      const hp = e.getData('hp');
      const maxHP = e.getData('maxHP');
      if (!maxHP || hp <= 0) return;

      const ratio = Math.max(0, hp / maxHP);
      const barW = 50;
      const barH = 5;
      const x = e.x - barW / 2;
      let y = e.y - 45;

      // Shield bar
      const shield = e.getData('shield') || 0;
      const maxShield = e.getData('maxShield') || 0;
      if (maxShield > 0) {
        const shieldBarH = 4;
        const shieldY = y - shieldBarH - 2;
        this.enemyHPBars.fillStyle(0x000000, 0.5);
        this.enemyHPBars.fillRect(x - 1, shieldY - 1, barW + 2, shieldBarH + 2);
        if (shield > 0) {
          const pipW = (barW / maxShield) - 1;
          for (let i = 0; i < shield; i++) {
            this.enemyHPBars.fillStyle(0x44ffff, 0.9);
            this.enemyHPBars.fillRect(x + i * (pipW + 1), shieldY, pipW, shieldBarH);
          }
        }
      }

      // HP bar
      this.enemyHPBars.fillStyle(0x000000, 0.5);
      this.enemyHPBars.fillRect(x - 1, y - 1, barW + 2, barH + 2);
      const color = ratio > 0.5 ? 0x00ff00 : ratio > 0.25 ? 0xffff00 : 0xff0000;
      this.enemyHPBars.fillStyle(color, 0.9);
      this.enemyHPBars.fillRect(x, y, barW * ratio, barH);
    });
  }

  /**
   * Fire an enemy bullet toward the player (matches GameScene pattern).
   */
  fireEnemyBullet(enemy) {
    const b = this.enemyBullets.get(enemy.x, enemy.y);
    if (!b) return;
    b.setActive(true).setVisible(true);

    const faction = enemy.getData('faction') || 'ufo';
    const shotKey = `cp_${faction}_shot_1`;
    if (this.textures.exists(shotKey)) {
      b.setTexture(shotKey).clearTint();
      b.setScale(0.08);
    } else {
      b.setScale(0.15).setTintFill(0xFFAA00);
    }
    b.body.enable = true;

    const player = this.player;
    if (player?.active) {
      const angle = Math.atan2(player.y - enemy.y, player.x - enemy.x);
      const BULLET_SPEED = 280;
      b.setVelocity(Math.cos(angle) * BULLET_SPEED, Math.sin(angle) * BULLET_SPEED);
      b.setRotation(angle - Math.PI / 2);
    } else {
      b.setVelocityY(280);
      b.setRotation(0);
    }
    b.body.setSize(b.width * 0.5, b.height * 0.5);
    b.update = function () {
      if (
        this.y > GAME.HEIGHT + 50 ||
        this.y < -50 ||
        this.x < -50 ||
        this.x > GAME.WIDTH + 50
      ) {
        this.setActive(false).setVisible(false);
        this.body.enable = false;
      }
    };
  }

  /**
   * Handle player being hit. In sandbox: god mode skips damage; on HP=0, respawn instead of die.
   */
  damagePlayer() {
    if (this.godMode || this.isInvulnerable || this.isGameOver) return;

    this.shieldDamageCooldown = 0;
    this.shieldRechargeTimer = 0;
    this.shieldRecharging = false;

    if (this.killStreak > 0) {
      this.killStreak = 0;
      this.killStreakBonus = 0;
    }

    if (this.playerShieldCurrent > 0) {
      this.playerShieldCurrent--;
      this.showFloatingText(this.player.x, this.player.y - 60, 'BLOCKED!', '#44ffff');
      this.audio?.playShieldHit?.();
      return;
    }

    this.hp--;
    this.audio?.playPlayerHit?.();
    this.cameras.main.shake(180, 0.004);

    if (this.hp <= 0) {
      // Sandbox: respawn instead of game-over
      this.hp = this.playerMaxHP || 5;
      this.playerShieldCurrent = this.playerShield || 0;
      this.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2 - 60, 'RESPAWNED', '#00ff88');
    }
  }

  showFloatingText(x, y, text, color) {
    const t = this.add
      .text(x, y, text, {
        fontFamily: 'Arial',
        fontSize: '32px',
        color,
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(200);
    this.tweens.add({
      targets: t,
      y: y - 60,
      alpha: 0,
      duration: 1000,
      onComplete: () => t.destroy(),
    });
  }

  updateShieldRecharge(delta) {
    if (this.playerShield <= 0) return;
    if (this.playerShieldCurrent >= this.playerShield) {
      this.shieldRecharging = false;
      return;
    }
    this.shieldDamageCooldown += delta;
    if (this.shieldDamageCooldown < 4000) {
      this.shieldRecharging = false;
      return;
    }
    this.shieldRecharging = true;
    this.shieldRechargeTimer += delta;
    if (this.shieldRechargeTimer >= 1000) {
      this.shieldRechargeTimer -= 1000;
      this.playerShieldCurrent = Math.min(this.playerShieldCurrent + 1, this.playerShield);
    }
  }

  // ── Main update loop ──────────────────────────────────────────────────────

  update(time, delta) {
    if (this.isGameOver) return;
    if (this.upgradePaused) return;

    this.bg.update(delta);
    handleInput(this, delta);
    updateExhaust(this, delta);
    updatePlayerDamageState(this);
    this.updateAimAngle();

    this.weaponManager.update(time, delta);

    // Let WaveManager track _lastDelta so enemy exhaust animation runs correctly
    this.waveManager._lastDelta = delta;

    if (!this._freezeEnemies) {
      this.enemies.getChildren().forEach(e => {
        if (e.active) this.waveManager.updateEnemy(e, time);
      });
    }

    this.updateShieldRecharge(delta);
    this.drawEnemyHealthBars();
    this.killStreakBonus = Math.min(0.5, (this.killStreak || 0) * 0.025);

    // Enemy bullet glow rings
    if (this._bulletGlowGraphics) {
      this._bulletGlowGraphics.clear();
      this.enemyBullets.getChildren().forEach(b => {
        if (!b.active) return;
        this._bulletGlowGraphics.lineStyle(4, 0xff6600, 0.3);
        this._bulletGlowGraphics.strokeCircle(b.x, b.y, 14);
        this._bulletGlowGraphics.lineStyle(2, 0xffaa00, 0.7);
        this._bulletGlowGraphics.strokeCircle(b.x, b.y, 8);
      });
    }
  }

  shutdown() {
    if (this._onDevKeyDown) {
      window.removeEventListener('keydown', this._onDevKeyDown);
      window.removeEventListener('keyup', this._onDevKeyUp);
    }
    if (this.sandboxPanel) {
      this.sandboxPanel.destroy();
      this.sandboxPanel = null;
    }
    if (this.floatingText) this.floatingText.reset?.();
    // Restore time scale in case slow-mo was active
    this.time.timeScale = 1.0;
    if (this.physics?.world) this.physics.world.timeScale = 1.0;
  }
}
