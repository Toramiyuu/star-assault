import { Scene } from "phaser";
import { GAME, PLAYER, ENEMIES } from "../config/constants.js";
import { ScrollingBackground } from "../systems/ScrollingBackground.js";
import { HUD } from "../systems/HUD.js";
import { Explosions } from "../systems/Explosions.js";
import { WaveManager } from "../systems/WaveManager.js";
import { PowerUpManager } from "../systems/PowerUpManager.js";
import { ScoreManager } from "../systems/ScoreManager.js";
import { AudioManager } from "../systems/AudioManager.js";
import { BossManager } from "../systems/BossManager.js";
import { createSeededRandom } from "../systems/SeededRandom.js";
import {
  createPlayer,
  updateExhaust,
  updatePlayerDamageState,
  handleInput,
  playerDeath,
  getClosestEnemy,
} from "./GameScenePlayer.js";
import { setupCollisions } from "./GameSceneCollisions.js";
import { handleDevKey } from "./GameSceneDevTools.js";
import { PlayerStats } from "../systems/PlayerStats.js";
import { XPManager } from "../systems/XPManager.js";
import { UpgradeManager } from "../systems/UpgradeManager.js";
import { WeaponManager } from "../systems/WeaponManager.js";
import { GroundDropManager } from "../systems/GroundDropManager.js";
import { FloatingTextManager } from "../ui/FloatingTextManager.js";
import { PauseMenu } from "../ui/PauseMenu.js";
import { DialogueOverlay } from "../ui/DialogueOverlay.js";
import { PassiveCCManager } from "../systems/PassiveCCManager.js";
import { SandboxPanel } from "../ui/SandboxPanel.js";
import { UPGRADES } from "../config/upgrades.js";
import { ENEMY_TYPES } from "../config/waves.js";

const ENEMY_BULLET_SCALE = 0.15;

// Shield recharge constants
const SHIELD_RECHARGE_COOLDOWN = 4000; // 4s after last damage
const SHIELD_RECHARGE_RATE = 1000; // 1 charge per second

export class GameScene extends Scene {
  constructor() {
    super("Game");
  }

  create(data) {
    const seed = data?.seed || "starassault-default";
    this.random = createSeededRandom(seed);
    this.devMode = data?.dev || false;
    // Phase 13-03: starter weapon selected in StarterSelectScene from full 40-weapon pool
    const { starterWeaponId } = data || {};

    this.scoreManager = new ScoreManager();
    this.score = 0;
    this.isInvulnerable = false;
    this.isGameOver = false;
    this.godMode = false;
    this.cutscenePlaying = false;
    this.lastFireTime = 0;
    this.touchTarget = null;
    this.shieldActive = false;
    this._freezeEnemies = false;
    // Phase 13-03: directional weapons read this; default facing up
    this.facingAngle = -Math.PI / 2;

    // Upgrade system
    this.playerStats = new PlayerStats(this);
    this.xpManager = new XPManager(this, this.random);
    this.upgradeManager = new UpgradeManager(this, this.random);
    this.upgradeManager.scene = this; // ensure scene ref for _applyKillWeapon/_applyControlWeapon stubs
    this.weaponManager = new WeaponManager(this);
    // PassiveCCManager retired in Phase 11 — replaced by Control-category weapons
    // this.passiveCCManager = new PassiveCCManager(this);
    this.upgradePaused = false;

    // HP uses playerCurrentHP from PlayerStats reset
    this.hp = this.playerCurrentHP || this.playerMaxHP || 5;

    // Shield recharge state
    this.shieldDamageCooldown = 0; // ms since last damage
    this.shieldRechargeTimer = 0;
    this.shieldRecharging = false;

    this.audio = new AudioManager();
    this.audio.init(this);
    // Load persisted volume preferences (AudioManager.init() also does this, but call
    // here ensures volumes are set before PauseMenu reads them for initial slider positions)
    PauseMenu.loadFromLocalStorage(this.audio);
    this.pauseMenu = new PauseMenu(this, this.audio);
    window.__pauseGame = () => this.pauseMenu?.show();
    this.bg = new ScrollingBackground(this);
    this.explosions = new Explosions(this);
    this.hud = new HUD(this);
    // Phase 12: DialogueOverlay — reusable JRPG-style portrait+dialogue overlay
    // All boss classes access this via this.scene.dialogueOverlay.show({ ... })
    this.dialogueOverlay = new DialogueOverlay(this);
    this.boss = new BossManager(this, this.random);

    createPlayer(this);
    this.createBulletGroups();
    this.weaponManager.init();
    // Phase 13-03: activate chosen starter weapon from full 40-weapon pool
    if (starterWeaponId) {
      this.weaponManager.addWeapon(starterWeaponId, 1);
      this.upgradeManager.weaponSlots.set(starterWeaponId, 1);
      this.upgradeManager.ownedUpgrades.set(starterWeaponId, 1); // CRITICAL — both maps
    }
    // No fallback: if no starterWeaponId, player gets their first weapon from the initial level-up
    this.enemies = this.physics.add.group({ runChildUpdate: false });

    this.powerups = new PowerUpManager(this, this.random);
    this.waveManager = new WaveManager(this, this.random);
    this.groundDrops = new GroundDropManager(this, this.random);

    this.floatingText = new FloatingTextManager(this);

    this.setupInput();
    setupCollisions(this);
    this.enemyHPBars = this.add.graphics().setDepth(50);

    if (this.devMode) {
      this.godMode = true;
      this.add
        .text(8, 8, "DEV  I=god  B=boss  N=next  K=kill  U=lvlup  X=+50xp", {
          fontFamily: "Arial",
          fontSize: "20px",
          color: "#ff4444",
        })
        .setDepth(500)
        .setScrollFactor(0);
    }

    if (this.devMode) {
      this.sandboxPanel = new SandboxPanel(this);
    }

    this.showCountdown(() => {
      this.audio.resume();
      this.audio.startMusic();
      this.waveManager.startNextWave();
    });
  }

  showCountdown(onComplete) {
    let count = 3;
    const txt = this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT / 2, "3", {
        fontFamily: "Arial",
        fontSize: "120px",
        color: "#ffffff",
        fontStyle: "bold",
        stroke: "#000000",
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(300);

    const timer = this.time.addEvent({
      delay: 800,
      repeat: 3,
      callback: () => {
        count--;
        if (count > 0) {
          txt.setText(String(count));
        } else if (count === 0) {
          txt.setText("GO!");
          txt.setColor("#ffcc00");
        } else {
          txt.destroy();
          timer.destroy();
          onComplete();
        }
      },
    });
  }

  createBulletGroups() {
    this.playerBullets = this.physics.add.group({
      defaultKey: "player_bullet_1",
      maxSize: 100,
      runChildUpdate: true,
    });
    this.enemyBullets = this.physics.add.group({
      defaultKey: "enemy_bullet_1",
      maxSize: 80,
      runChildUpdate: true,
    });
    this._bulletGlowGraphics = this.add.graphics().setDepth(12);
  }

  setupInput() {
    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd = this.input.keyboard.addKeys({
      up: "W",
      down: "S",
      left: "A",
      right: "D",
    });
    this.input.on("pointerdown", (p) => {
      this.touchTarget = { x: p.x, y: p.y };
      this.audio.resume();
    });
    this.input.on("pointermove", (p) => {
      if (p.isDown) this.touchTarget = { x: p.x, y: p.y };
    });
    this.input.on("pointerup", () => {
      this.touchTarget = null;
    });
    this._devKeyState = {};
    this._onDevKeyDown = (e) => {
      const key = e.key.toUpperCase();
      if (!this._devKeyState[key]) {
        this._devKeyState[key] = true;
        handleDevKey(this, key);
      }
    };
    this._onDevKeyUp = (e) => {
      this._devKeyState[e.key.toUpperCase()] = false;
    };
    window.addEventListener("keydown", this._onDevKeyDown);
    window.addEventListener("keyup", this._onDevKeyUp);
  }

  spawnBoss(bossKey, hp, instant) {
    // Area bosses (boss_01, boss_02) use AreaBoss routing in BossManager
    if (bossKey === 'boss_01' || bossKey === 'boss_02') {
      this.boss.spawnBoss(bossKey);
      return;
    }
    this.boss.spawn(bossKey, hp, instant);
  }

  fireEnemyBullet(enemy) {
    const b = this.enemyBullets.get(enemy.x, enemy.y);
    if (!b) return;
    b.setActive(true).setVisible(true);
    // Apply faction-appropriate bullet sprite (Phase 10-04)
    const faction = enemy.getData('faction') || 'ufo';
    const shotKey = `cp_${faction}_shot_1`;
    if (this.textures.exists(shotKey)) {
      b.setTexture(shotKey).clearTint();
      b.setScale(0.08); // faction shots are larger PNGs; scale to ~20px effective size
    } else {
      // Fallback to tinted ellipse if texture not loaded
      b.setScale(ENEMY_BULLET_SCALE).setTintFill(0xFFAA00);
    }
    b.body.enable = true;
    // Aim toward player
    const player = this.player;
    if (player?.active) {
      const angle = Math.atan2(player.y - enemy.y, player.x - enemy.x);
      b.setVelocity(
        Math.cos(angle) * ENEMIES.BULLET_SPEED,
        Math.sin(angle) * ENEMIES.BULLET_SPEED,
      );
      b.setRotation(angle - Math.PI / 2);
    } else {
      b.setVelocityY(ENEMIES.BULLET_SPEED);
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

  damagePlayer() {
    if (
      this.godMode ||
      this.isInvulnerable ||
      this.isGameOver ||
      this.cutscenePlaying
    )
      return;

    // Reset shield recharge cooldown on any damage
    this.shieldDamageCooldown = 0;
    this.shieldRechargeTimer = 0;
    this.shieldRecharging = false;

    // Reset kill streak
    if (this.killStreak > 0) {
      this.showFloatingText(this.player.x, this.player.y - 80, 'STREAK BROKEN', '#999999');
      this.killStreak = 0;
      this.killStreakBonus = 0;
    }

    if (this.playerShieldCurrent > 0) {
      this.playerShieldCurrent--;
      this.showFloatingText(this.player.x, this.player.y - 60, 'BLOCKED!', '#44ffff');
      this.audio.playShieldHit();

      // Camera shake on shield hit
      this.cameras.main.shake(180, 0.004);

      // Shield break effects
      if (this.playerShieldCurrent <= 0) {
        this.showFloatingText(this.player.x, this.player.y - 90, 'SHIELD DOWN!', '#ff4444');
        this.audio.playShieldBreak();
        // Brief white flash
        const flash = this.add.graphics().setDepth(400).setScrollFactor(0);
        flash.fillStyle(0xffffff, 0.15);
        flash.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);
        this.time.delayedCall(60, () => flash.destroy());

        // Pulsar Shield burst on shield break
        if (this.upgradeManager?.pulsarBurstDamage > 0) {
          const burstDmg = this.upgradeManager.pulsarBurstDamage;
          const radius = 150 * (this.playerBlastArea || 1);
          this.weaponManager?.damageEnemiesInRadius(this.player.x, this.player.y, radius, burstDmg);
          this.explosions.play(this.player.x, this.player.y, 'enemy_explosion', 9, 0.15);
        }
      }
      return;
    }
    if (this.powerups.useShield()) return;

    // Quantum Phase: extended invulnerability
    if (this.upgradeManager?.quantumPhaseTime > 0) {
      this.isInvulnerable = true;
      const phaseTime = this.upgradeManager.quantumPhaseTime;
      this.time.delayedCall(phaseTime, () => {
        this.isInvulnerable = false;
        if (this.player?.active) this.player.setAlpha(1);
      });
    }

    this.hp--;
    // VoidShroud (PA09) was PassiveCCManager — retired in Phase 11
    this.waveManager.markDamageTaken();
    this.audio.playPlayerHit();
    this.cameras.main.shake(180, 0.004);

    // Red edge vignette
    const vignette = this.add.graphics().setDepth(399).setScrollFactor(0);
    vignette.fillStyle(0xff0000, 0.12);
    vignette.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);
    this.tweens.add({
      targets: vignette,
      alpha: 0,
      duration: 200,
      onComplete: () => vignette.destroy(),
    });

    if (this.hp <= 0) {
      if (this.upgradeManager?.checkUndying()) {
        this.player.setVisible(true);
        this.player.body.enable = true;
        return;
      }
      playerDeath(this);
      return;
    }
    this.isInvulnerable = true;
    this.tweens.add({
      targets: this.player,
      alpha: { from: 0.2, to: 1 },
      duration: 150,
      repeat: Math.floor(PLAYER.INVULNERABILITY_DURATION / 300),
      onComplete: () => {
        this.isInvulnerable = false;
        this.player.setAlpha(1);
      },
    });
  }

  updateShieldRecharge(delta) {
    // No shield regen if shield is full or max shield is 0
    if (this.playerShield <= 0) return;
    if (this.playerShieldCurrent >= this.playerShield) {
      this.shieldRecharging = false;
      return;
    }

    this.shieldDamageCooldown += delta;

    // Wait for cooldown before recharging
    if (this.shieldDamageCooldown < SHIELD_RECHARGE_COOLDOWN) {
      this.shieldRecharging = false;
      return;
    }

    this.shieldRecharging = true;
    this.shieldRechargeTimer += delta;

    if (this.shieldRechargeTimer >= SHIELD_RECHARGE_RATE) {
      this.shieldRechargeTimer -= SHIELD_RECHARGE_RATE;
      this.playerShieldCurrent = Math.min(
        this.playerShieldCurrent + 1,
        this.playerShield
      );
      this.audio.playShieldRecharge();
      if (this.hud) this.hud.update(this.score, this.hp);
    }
  }

  showFloatingText(x, y, text, color) {
    const t = this.add
      .text(x, y, text, {
        fontFamily: "Arial",
        fontSize: "32px",
        color,
        fontStyle: "bold",
        stroke: "#000000",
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

  drawEnemyHealthBars() {
    // Must redraw every frame — enemies move, so bar positions change even when HP doesn't.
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

      // Draw shield bar above health bar for shielded enemies
      const shield = e.getData('shield') || 0;
      const maxShield = e.getData('maxShield') || 0;
      if (maxShield > 0) {
        const shieldBarH = 4;
        const shieldY = y - shieldBarH - 2;
        // Shield background
        this.enemyHPBars.fillStyle(0x000000, 0.5);
        this.enemyHPBars.fillRect(x - 1, shieldY - 1, barW + 2, shieldBarH + 2);
        // Shield pips
        if (shield > 0) {
          const pipW = (barW / maxShield) - 1;
          for (let i = 0; i < shield; i++) {
            this.enemyHPBars.fillStyle(0x44ffff, 0.9);
            this.enemyHPBars.fillRect(x + i * (pipW + 1), shieldY, pipW, shieldBarH);
          }
        }
      }

      // Health bar background
      this.enemyHPBars.fillStyle(0x000000, 0.5);
      this.enemyHPBars.fillRect(x - 1, y - 1, barW + 2, barH + 2);
      const color = ratio > 0.5 ? 0x00ff00 : ratio > 0.25 ? 0xffff00 : 0xff0000;
      this.enemyHPBars.fillStyle(color, 0.9);
      this.enemyHPBars.fillRect(x, y, barW * ratio, barH);
    });
  }

  shutdown() {
    if (this._onDevKeyDown) {
      window.removeEventListener("keydown", this._onDevKeyDown);
      window.removeEventListener("keyup", this._onDevKeyUp);
    }
    if (this.floatingText) this.floatingText.reset();
    window.__pauseGame = null;
    this.pauseMenu = null;
    if (this.sandboxPanel) { this.sandboxPanel.destroy(); this.sandboxPanel = null; }
    this.time.timeScale = 1.0;
    if (this.physics?.world) this.physics.world.timeScale = 1.0;
  }

  // ── Sandbox dev panel API ────────────────────────────────────────────────

  equipWeapon(id, level) {
    if (id.startsWith('K')) { this.weaponManager.activateKill(id, level, this); this.upgradeManager?.killSlots?.set(id, level); }
    else if (id.startsWith('C')) { this.weaponManager.activateControl(id, level, this); this.upgradeManager?.controlSlots?.set(id, level); }
    else { this.weaponManager.addWeapon(id, level); }
  }

  removeWeapon(id) {
    if (id.startsWith('K')) {
      const w = this.weaponManager.activeKillWeapons?.get(id);
      if (w) { w.onDestroy?.(); this.weaponManager.activeKillWeapons.delete(id); this.upgradeManager?.killSlots?.delete(id); }
    } else if (id.startsWith('C')) {
      const w = this.weaponManager.activeControlWeapons?.get(id);
      if (w) { w.onDestroy?.(); this.weaponManager.activeControlWeapons.delete(id); this.upgradeManager?.controlSlots?.delete(id); }
    } else { this.weaponManager.removeWeapon(id); }
  }

  applyUpgrade(id, level) {
    this._removeSandboxUpgrade(id);
    for (let l = 1; l <= level; l++) this.upgradeManager.applyUpgrade(id);
  }

  removeUpgrade(id) { this._removeSandboxUpgrade(id); }

  _removeSandboxUpgrade(id) {
    const cur = this.upgradeManager.ownedUpgrades.get(id) || 0;
    if (!cur) return;
    const saved = new Map();
    for (const [uid, lvl] of this.upgradeManager.ownedUpgrades) {
      if (uid === id) continue;
      const u = UPGRADES.find(u => u.id === uid);
      if (u && (u.category === 'kill' || u.category === 'control')) continue;
      saved.set(uid, lvl);
    }
    this.playerStats.reset();
    this.hp = this.playerCurrentHP || this.playerMaxHP || 5;
    this.upgradeManager.ownedUpgrades = new Map([...this.upgradeManager.ownedUpgrades].filter(([uid]) => {
      const u = UPGRADES.find(u => u.id === uid); return u && (u.category === 'kill' || u.category === 'control');
    }));
    for (const [uid, lvl] of saved) for (let l = 1; l <= lvl; l++) this.upgradeManager.applyUpgrade(uid);
  }

  spawnEnemy(type, count) {
    const SCALES = { grunt:0.08, zigzagger:0.09, diver:0.10, formation_leader:0.12, bomber:0.11 };
    for (let i = 0; i < count; i++) {
      const def = ENEMY_TYPES[type]; if (!def) continue;
      const x = 100 + Math.random() * (GAME.WIDTH - 200);
      const y = 80 + Math.random() * (GAME.HEIGHT * 0.30);
      const key = def.sprites[Math.floor(Math.random() * def.sprites.length)];
      const e = this.enemies.create(x, y, key);
      e.setScale(SCALES[type] || 0.08); e.body.setSize(e.width*0.6, e.height*0.6);
      e.setData('spriteKey', key); e.setData('faction', def.faction||'ufo'); e.setData('enemyType', type);
      e.setData('hp', def.hp); e.setData('maxHP', def.hp); e.setData('speed', def.speed);
      e.setData('damaged', false); e.setData('isElite', false); e.setData('hpMultiplier', 1);
      e.setData('shield', def.shield||0); e.setData('maxShield', def.shield||0);
      e.setData('fireRate', def.fireRate + Math.random()*500); e.setData('lastFireTime', 0);
      e.setData('spawnTime', this.time.now);
      if (type === 'diver') e.setData('dived', false);
      if (type === 'bomber') { e.setData('bomberState','approach'); e.setData('telegraphStart',0); }
      const faction = def.faction||'ufo';
      const exh = this.add.image(x, y, `cp_${faction}_exh_0`).setDepth(8).setAlpha(0.85).setScale(0.12);
      e.setData('exhaustSprite', exh); e.setData('exhaustFrame', 0); e.setData('exhaustTimer', 0);
      e.setData('exhaustFrameCount', faction==='ufo'?7:10);
    }
  }

  clearEnemies() {
    this.enemies.getChildren().forEach(e => { const exh=e.getData('exhaustSprite'); if(exh) exh.destroy(); e.destroy(); });
  }

  setGodMode(on) { this.godMode = on; }
  setSlowMo(on) { const s=on?0.25:1.0; this.time.timeScale=s; if(this.physics?.world) this.physics.world.timeScale=s; }
  setFreezeEnemies(on) { this._freezeEnemies = on; }
  openUpgradeCards() { this.upgradeManager.triggerCardSelection(); }
  resetPlayer() {
    if (this.weaponManager.activeKillWeapons) { for(const[,w] of this.weaponManager.activeKillWeapons) w.onDestroy?.(); this.weaponManager.activeKillWeapons.clear(); }
    if (this.weaponManager.activeControlWeapons) { for(const[,w] of this.weaponManager.activeControlWeapons) w.onDestroy?.(); this.weaponManager.activeControlWeapons.clear(); }
    this.playerStats.reset(); this.upgradeManager.ownedUpgrades=new Map(); this.upgradeManager.killSlots=new Map(); this.upgradeManager.controlSlots=new Map(); this.upgradeManager.assistSlots=new Map(); this.upgradeManager.weaponSlots=new Map(); this.upgradeManager.passiveSlots=new Map();
    this.hp=this.playerCurrentHP||this.playerMaxHP||5; this.killStreak=0; this.killStreakBonus=0;
    this.sandboxPanel?.onReset?.();
  }
  _cleanupAndReturn() { if(this.sandboxPanel){this.sandboxPanel.destroy();this.sandboxPanel=null;} this.scene.start('Menu'); }

  updateAimAngle() {
    if (!this.player?.active) return;
    const closest = getClosestEnemy(this);
    if (closest) {
      this.aimAngle = Math.atan2(
        closest.y - this.player.y,
        closest.x - this.player.x,
      );
    } else {
      this.aimAngle = -Math.PI / 2; // straight up
    }
    // Ship stays upright — no rotation. Weapons aim via aimAngle independently.
  }

  update(time, delta) {
    if (this.isGameOver) return;
    if (this.upgradePaused) return;
    this.bg.update(delta);
    handleInput(this, delta);
    updateExhaust(this, delta);
    updatePlayerDamageState(this);
    this.updateAimAngle();

    if (!this.cutscenePlaying) {
      this.weaponManager.update(time, delta);
      // PassiveCCManager retired in Phase 11 — replaced by Control-category weapons
      // this.passiveCCManager.update(time, delta);
    }

    this.waveManager.update(time, delta);
    this.boss.update(time, delta);
    this.enemies.getChildren().forEach((e) => {
      if (e.active && !this._freezeEnemies) this.waveManager.updateEnemy(e, time);
    });

    // Shield recharge
    this.updateShieldRecharge(delta);

    // Ground drops
    if (this.groundDrops) {
      this.groundDrops.update(time, delta);
    }

    this.drawEnemyHealthBars();
    this.hud.update(this.score, this.hp);
    this.xpManager.update(time, delta);
    this.hud.updateStreak(this.killStreak || 0);
    if (this.upgradeManager) {
      this.upgradeManager.updateVoidShield(delta);
    }
    if (this.hud.updateXPBar && this.xpManager) {
      this.hud.updateXPBar(this.xpManager.xp, this.xpManager.getThreshold(), this.xpManager.level);
    }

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

    // Kill streak bonus: fire rate boost
    this.killStreakBonus = Math.min(0.5, (this.killStreak || 0) * 0.025);
  }
}
