import { Scene } from "phaser";
import { GAME, WORLD, PLAYER, ENEMIES } from "../config/constants.js";
import { ParallaxBackground } from "../systems/ParallaxBackground.js";
import { HUD } from "../systems/HUD.js";
import { Explosions } from "../systems/Explosions.js";
import { WaveManager } from "../systems/WaveManager.js";
import { PowerUpManager } from "../systems/PowerUpManager.js";
import { ScoreManager } from "../systems/ScoreManager.js";
import { AudioManager } from "../systems/AudioManager.js";
import { BossManager } from "../systems/BossManager.js";
import { RunRngService } from "../systems/RunRngService.js";
import { SceneResourceRegistry } from "../systems/SceneResourceRegistry.js";
import { PauseManager, PauseReason } from "../systems/PauseManager.js";
import { FeatureGateService } from "../systems/FeatureGateService.js";
import { DeferredStartupOrchestrator } from "../systems/DeferredStartupOrchestrator.js";
import { FEATURE_IDS } from "../config/featureCatalogue.js";
import { configureGameSceneOptionalStartup } from "./GameSceneOptionalStartup.js";
import {
  createPlayer,
  updateExhaust,
  updateAimIndicator,
  updatePlayerBars,
  updatePlayerDamageState,
  handleInput,
  triggerBlink,
  playerDeath,
  getClosestEnemy,
} from "./GameScenePlayer.js";
import { announceGameStatus, getReducedMotion } from '../systems/AccessibilitySettings.js';
import { setupCollisions } from "./GameSceneCollisions.js";
import { handleDevKey } from "./GameSceneDevTools.js";
import { PlayerStats } from "../systems/PlayerStats.js";
import { XPManager } from "../systems/XPManager.js";
import { UpgradeManager } from "../systems/UpgradeManager.js";
import { WeaponManager } from "../systems/WeaponManager.js";
import { GroundDropManager } from "../systems/GroundDropManager.js";
import { DropUnlockManager } from "../systems/DropUnlockManager.js";
import { RadarManager } from "../systems/RadarManager.js";
import { FloatingTextManager } from "../ui/FloatingTextManager.js";
import { PauseMenu } from "../ui/PauseMenu.js";
import { RunStatLogger } from "../systems/RunStatLogger.js";
import { ScrapyardPanel } from "../ui/ScrapyardPanel.js";
import { DialogueOverlay } from "../ui/DialogueOverlay.js";
import { ShipEvolutionManager } from "../systems/ShipEvolutionManager.js";
import { SandboxPanel } from "../ui/SandboxPanel.js";
import { UPGRADES } from "../config/upgrades.js";
import { ENEMY_TYPES } from "../config/waves.js";
import { applyEnemyBulletGlow } from "../utils/CombatUtils.js";
import { CameraFXManager } from "../systems/CameraFXManager.js";
import { SceneTransitionManager } from "../systems/SceneTransitionManager.js";
import { updateTimedRunBuffs } from '../systems/RunBuffService.js';
import { ParticleManager } from "../systems/ParticleManager.js";
import { EdgeIndicatorManager } from "../systems/EdgeIndicatorManager.js";
import { ComboCounter } from "../systems/ComboCounter.js";
import { BossArenaManager } from "../systems/BossArenaManager.js";
import { DebugLogger } from "../systems/DebugLogger.js";
import { LightManager } from "../systems/LightManager.js";
import { RaycastManager } from "../systems/RaycastManager.js";
import { PerfMonitor } from "../systems/PerfMonitor.js";
import {
  bindSceneLifecycle,
  cleanupGameSceneResources,
  resetGameSceneRunState,
} from "./GameSceneLifecycle.js";

const ENEMY_BULLET_SCALE = 0.15;

// Shield recharge constants
const SHIELD_RECHARGE_COOLDOWN = 8000; // 8s after last damage — long enough to feel punishing
const SHIELD_RECHARGE_RATE = 50;      // tick every 50ms for smooth regen
const SHIELD_REGEN_PER_SEC = 10;      // shield HP recovered per second (halved — survival should feel tight)

export class GameScene extends Scene {
  constructor() {
    super("Game");
  }

  create(data) {
    // Phaser does not invoke a method named shutdown automatically. Register
    // both lifecycle exits so stop/restart/remove all share one idempotent path.
    resetGameSceneRunState(this);
    bindSceneLifecycle(this, this.shutdown);

    const seed = data?.seed ?? this.registry.get("seed") ?? "starassault-default";
    this.runSeed = String(seed);
    this.registry.set("seed", this.runSeed);
    this.rng = new RunRngService(this.runSeed);
    this.random = this.rng.stream('legacy');
    this.resources = new SceneResourceRegistry(this);
    this.pauseManager = new PauseManager(this, this.resources);
    const featureProfile = data?.featureProfile ?? this.registry.get('featureProfile') ?? 'full';
    const featureOverrides = { ...(data?.featureOverrides ?? this.registry.get('featureOverrides') ?? {}) };
    // Canvas fallback is a supported delivery path, but WebGL post-processing
    // providers do not exist there. Report them as intentionally disabled.
    if (!this.game.renderer?.gl) {
      featureOverrides[FEATURE_IDS.GRAVITY_LENS] = false;
      featureOverrides[FEATURE_IDS.SHIELD_BUBBLE] = false;
    }
    this.features = new FeatureGateService({ profile: featureProfile, overrides: featureOverrides });
    // Same-scene restarts and the legacy rift-return path inherit the exact
    // validated run profile instead of silently widening back to `full`.
    this.registry.set('featureProfile', this.features.profile);
    this.registry.set('featureOverrides', featureOverrides);
    this.startup = new DeferredStartupOrchestrator({
      resources: this.resources,
      features: this.features,
      mode: data?.startupMode === 'manual' ? 'manual' : 'scheduled',
    });
    this._onVisibilityChange = () => {
      if (document.hidden) this._visibilityPauseToken = this._visibilityPauseToken
        || this.pauseManager?.acquire(PauseReason.SCENE_HIDDEN);
      else { this._visibilityPauseToken?.release?.(); this._visibilityPauseToken = null; }
    };
    this._onSceneSleep = () => { this._sleepPauseToken = this._sleepPauseToken
      || this.pauseManager?.acquire(PauseReason.SCENE_HIDDEN); };
    this._onSceneWake = () => { this._sleepPauseToken?.release?.(); this._sleepPauseToken = null; };
    document.addEventListener('visibilitychange', this._onVisibilityChange);
    this.events.on('sleep', this._onSceneSleep);
    this.events.on('wake', this._onSceneWake);
    this.devMode = data?.dev || false;
    this.rankedRun = data?.ranked !== false && !this.devMode;
    this.rankedAttemptId = data?.rankedAttemptId || null;
    this.reducedMotion = getReducedMotion();
    window.__SA_ACTIVE_GAME_SCENE = this;
    window.__setGameHudVisible?.(true);
    // Phase 13-03: starter weapon selected in StarterSelectScene from full 40-weapon pool
    const { starterWeaponId } = data || {};

    this.scoreManager = new ScoreManager();
    this.score = 0;
    this.credits = 0; // Scrapyard currency
    this._amplifierActive = false;  // Weapon Amplifier buff (from rift Void Walker)
    this._amplifierExpiry = 0;      // Phaser time.now when buff expires
    this._amplifierDamageMultiplier = 1;
    this._amplifierFireRateMultiplier = 1;
    this._amplifierSource = null;
    this._dropFireRateBoostActive = false;
    this._dropFireRateMultiplier = 1;
    this._dropFireRateBoostExpiry = 0;
    this.isInvulnerable = false;
    this.slingshotDamageMultiplier = 1.0; // Phase 32: 3x during active slingshot
    this.isGameOver = false;
    this.godMode = false;
    this.gameStarted = false; // true after countdown reaches GO
    this.bossEntryShieldOnly = false; // during boss entry, damage only strips shields
    this.cutscenePlaying = false;
    this.controlsLocked = true;
    this.lastFireTime = 0;
    this.touchTarget = null;
    this.shieldActive = false;
    this.playerBoostHeat = 0; // current boost heat (0-100)
    this.playerMaxBoostHeat = 100;
    this.playerBoostRechargeRate = 10; // heat reduction per second
    this.playerBoostDrainRate = 25; // heat increase per second
    this.playerOverheated = false; // true when boost heat hits max
    this.boostUnlocked = false;
    this.driftUnlocked = false;
    this.blinkUnlocked = false;
    this.touchBoostHeld = false;
    this.touchDriftHeld = false;
    this._debugMovementState = null;
    this._freezeEnemies = false;
    // Phase 31: EMP weapon disable flags — reset on scene restart to prevent stale state
    this.weaponsDisabled = false;
    this._empEnemyDisabled = false;
    // Phase 13-03: directional weapons read this; default facing up
    this.facingAngle = -Math.PI / 2;
    this.runElapsed = 0;   // total run time in ms
    this.totalKills = 0;   // total enemies killed this run
    this.statLogger = new RunStatLogger(this);

    // Upgrade system
    this.playerStats = new PlayerStats(this);
    this.xpManager = new XPManager(this, this.rng.stream('drops/xp'));
    this.upgradeManager = new UpgradeManager(this, this.rng.stream('upgrades'));
    this.upgradeManager.scene = this; // ensure scene ref for _applyKillWeapon/_applyControlWeapon stubs
    this.weaponManager = new WeaponManager(this);
    this.shipEvolution = new ShipEvolutionManager(this);
    // PassiveCCManager retired in Phase 11 — replaced by Control-category weapons
    // this.passiveCCManager = new PassiveCCManager(this);
    this.upgradePaused = false;

    // HP uses playerCurrentHP from PlayerStats reset
    this.hp = this.playerCurrentHP || this.playerMaxHP || 5;

    // Shield recharge state
    this.shieldDamageCooldown = 0; // ms since last damage
    this.shieldRechargeTimer = 0;
    this.shieldRecharging = false;

    // Near Miss + Dodge Meter (PRD Chunk E)
    this.nearMissCount = 0;        // total near misses this run
    this.dodgeMeterCharge = 0;     // 0-5 segments
    this.dodgeBurstActive = false;
    this._nearMissBullets = new Set(); // track bullets already counted

    this.audio = new AudioManager();
    this.audio.init(this);
    // Load persisted volume preferences (AudioManager.init() also does this, but call
    // here ensures volumes are set before PauseMenu reads them for initial slider positions)
    PauseMenu.loadFromLocalStorage(this.audio);
    this.pauseMenu = new PauseMenu(this, this.audio);
    this._pauseGameHook = () => {
      if (this.pauseMenu?.isActive) this.pauseMenu.hide();
      else this.pauseMenu?.show();
    };
    window.__pauseGame = this._pauseGameHook;
    this.bg = new ParallaxBackground(this);
    this.explosions = new Explosions(this);
    this.hud = new HUD(this);
    // Phase 27: Kill combo counter — x2+ rapid kills with color escalation
    this.comboCounter = new ComboCounter(this);
    // Phase 24: Camera postFX — vignette (always-on), bloom (boss death / group kills)
    this.cameraFX = new CameraFXManager(this);
    // Phase 25: Centralized particle system with performance budget (PART-08)
    this.particles = new ParticleManager(this);
    // Phase 12: DialogueOverlay — reusable JRPG-style portrait+dialogue overlay
    // All boss classes access this via this.scene.dialogueOverlay.show({ ... })
    this.dialogueOverlay = new DialogueOverlay(this);
    this.narrative = null;
    this.boss = new BossManager(this, this.rng.stream('boss'));
    // Phase 29: boss containment arena (ARENA-01 through ARENA-05)
    this.bossArena = new BossArenaManager(this);

    // Phase 31: Environmental hazard scheduler (asteroid storms, solar flares, etc.)
    this.hazardManager = null;

    // Phase 22: reset camera zoom on scene restart — prevents stale zoom state leaking
    this.cameras.main.setZoom(1.0);

    // Set open world bounds (19200x10800) — Phase 15 WORLD-01
    this.physics.world.setBounds(0, 0, WORLD.WIDTH, WORLD.HEIGHT);
    this.cameras.main.setBounds(0, 0, WORLD.WIDTH, WORLD.HEIGHT);

    createPlayer(this);

    // Smooth camera follow — Phase 15 WORLD-03
    this.cameras.main.startFollow(this.player, true, 0.08, 0.08);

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

    this.powerups = new PowerUpManager(this, this.rng.stream('drops/powerups'));
    this.waveManager = new WaveManager(this, this.rng.stream('waves'));
    this.groundDrops = new GroundDropManager(this, this.rng.stream('drops/ground'));
    this.dropUnlockManager = new DropUnlockManager(this);

    // Phase 20: Totem system — risk/reward power-up stations scattered across world
    this._totemXPMultiplier = 1.0; // XPManager reads this for totem XP surge reward
    this.totemManager = null;

    // Shrine system — random encounter shrines with instant activation rewards
    // Created after totemManager so shrines can check totem positions for spacing
    this.shrineManager = null;

    // Phase 32: Gravity well system — permanent world landmarks with gravitational pull
    // Created after totemManager.init() so wells can check totem positions for spacing
    this.gravityWellManager = null;

    // Phase 33-36: Defer texture generation to spread across frames during countdown.
    // Only managers whose first texture use happens AFTER the first gameplay frame
    // may live in this array.
    this.debrisManager = null;

    // Phase 33 Plan 02: Drone companion system — assembly, orbit, firing, expiry
    this.droneManager = null;

    // Phase 34: Shield surf / ramming build — offensive shield upgrade path
    this.shieldSurfManager = null;

    // Phase 35: Distress signal / escort events — NPC rescue for companion reward
    this.distressManager = null;

    // Phase 35 Plan 02: Companion system — rescued NPCs follow in formation
    this.companionManager = null;

    // Phase 36: Beacon network — level-gated placement with zone effects
    this.beaconManager = null;
    this.beaconDamageBoost = 0;    // read by collision pipeline for +15% damage in beacon zone
    this.beaconSpawnReduction = 0; // read by WaveManager for -30% spawn in beacon zone
    this.inTerritory = false;      // true when player is inside a beacon territory triangle

    // Phase 37: Warp rift system — constructor self-generates textures (WarpRiftManager:101).
    this.warpRiftManager = null;

    // Phase 38: Blackbox bounty system — boss/elite drops, carry penalties, scan stations, decode
    this.blackboxManager = null;
    this.blackboxesCarried = 0;
    this.blackboxSpawnBonus = 0;
    this.blackboxSpeedPenalty = 0;
    this.blackboxAggroMult = 1.0;

    // Phase 39: Weapon fusion system — detect max-level pairs, fusion UI, blended weapons
    this.weaponFusionManager = null;

    // Phase 40: Time dilation field — totem subtype creating slow-motion farming bubble
    this._timeDilationXPMultiplier = 1.0; // read by XPManager.addXP for 2x XP inside field
    this.timeDilationManager = null;

    // Phase 38 P02: Decode event triggers reward selection UI with stacking multiplier
    // Space structure flyover layer — expensive init (_placeStations spawns
    // ~13 stations referencing textures). Placeholder null ref; full init is
    // registered in the background tier and released after the countdown since
    // stations are purely decorative and don't affect wave-1 gameplay.
    this.spaceStructureManager = null;

    // Start the deferred-texture RAF loop NOW — after the array is finalised.
    // Each task runs in its own RAF so textures generate one per frame during countdown.
    this._configureOptionalStartup();
    this.startup.start({ tiers: ['interactive'] });

    // Radar HUD — circular radar display replacing old rectangular minimap
    // Created after all managers so it can read their positions for landmarks
    this.minimapManager = new RadarManager(this);

    // Phase 27: Screen-edge directional arrows for off-screen enemies (UIPOL-04)
    this.edgeIndicators = new EdgeIndicatorManager(this);

    this.scrapyard = new ScrapyardPanel(this);

    this.floatingText = new FloatingTextManager(this);
    // Dodge meter removed

    this.setupInput();
    setupCollisions(this);
    this.enemyHPBars = this.add.graphics().setDepth(50);

    // ── GPU shaders — gravitational lensing + shield bubble ──
    // Registered in the background startup tier (post-countdown, +150ms).
    // Saves ~31ms on the first gameplay frame — these effects aren't used
    // until the player is near a gravity well or has a shield active.
    this._gravityLensShader = null;
    this._shieldBubbleShader = null;

    // ── Dynamic PointLight system — pools of coloured volumetric light ──
    this.lightManager = new LightManager(this);
    this.lightManager.createPlayerLight();
    this.lightManager.createBossLight();

    // ── Raycasting system — beam weapons, LOS checks ──
    this.raycastManager = new RaycastManager(this);

    // ── Performance monitor — FPS/draw call tracker (toggle with P key in dev mode) ──
    this.perfMonitor = new PerfMonitor(this);

    // Phase 16-03: VirtualJoystick for mobile landscape touch input
    // Only show on actual mobile/tablet — NOT on desktop with touchscreens.
    // Check for narrow screen OR lack of mouse (pointer:coarse) as better mobile signals.
    const hasTouchOnly = !!(this.sys.game.device.input.touch)
      && window.matchMedia('(pointer: coarse)').matches
      && window.matchMedia('(max-width: 1366px)').matches;
    this.isMobile = hasTouchOnly;
    if (this.isMobile) {
      this._createVirtualJoystick();
    } else {
      this.joystick = null;
    }
    this._touchGameActionHandler = (action, active) => {
      if (!this.isMobile || this.isGameOver) return;
      if (action === 'boost') this.touchBoostHeld = !!active;
      else if (action === 'drift') this.touchDriftHeld = !!active;
      else if (action === 'blink' && active) triggerBlink(this);
      else if (action === 'beacon' && active && this.gameStarted && this.startup?.isReady('beacons')) {
        this.beaconManager?.placeBeacon();
      }
    };
    window.__touchGameAction = this._touchGameActionHandler;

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

    // Legacy: returnFromRift path is inert since Phase 41 — encounters are in-world now
    if (data?.returnFromRift) {
      this._handleRiftReturn(data);
    } else {
      this.showCountdown(() => {
        this.gameStarted = true;
        this.controlsLocked = false;
        this.audio.resume();
        this.audio.startMusic();
        this.waveManager.startNextWave();
        this._releaseBackgroundStartup();
        this.hud?.showControlsHint?.(this.isMobile);
        announceGameStatus(this.isMobile
          ? 'Run started. Weapons fire automatically. Move with the left joystick. Ability buttons appear on the right when unlocked.'
          : 'Run started. Weapons fire automatically. Move with WASD or arrow keys. Pause with P or Escape.');

        // Ambient audio loops — subtle background atmosphere during gameplay
        if (this.features?.isEnabled(FEATURE_IDS.AMBIENT_AUDIO)) this._startAmbientLoops();
      });
    }
  }

  _configureOptionalStartup() {
    configureGameSceneOptionalStartup(this);
  }

  /**
   * Start ambient background audio loops for immersion.
   * Engine hum and space ambient drone — both very low volume so they sit
   * beneath music and SFX without competing.
   */
  _startAmbientLoops() {
    // Engine hum: audible rumble simulating ship engine — boosted so player can hear it
    if (this.cache.audio.exists('engine_hum') && !this.sound?.get('engine_hum')) {
      this._engineHum = this.sound.add('engine_hum', { volume: 0.25, loop: true });
      this._engineHum.play();
    }
    // Space ambient: subtle cosmic background drone
    if (this.cache.audio.exists('space_ambient') && !this.sound?.get('space_ambient')) {
      this._spaceAmbient = this.sound.add('space_ambient', { volume: 0.12, loop: true });
      this._spaceAmbient.play();
    }
  }

  showCountdown(onComplete) {
    // Fly ship from spawn offset down to world center during countdown
    const targetY = WORLD.CENTER_Y;
    if (this.player) {
      this.tweens.add({
        targets: this.player,
        y: targetY,
        duration: 3200, // matches 3-2-1-GO timing (4 x 800ms)
        ease: 'Sine.easeOut',
      });
      // Exhaust follows via updateExhaust in the main loop
    }

    let count = 3;
    // Position countdown text at world center (camera is following player there)
    const txt = this.add
      .text(WORLD.CENTER_X, WORLD.CENTER_Y, "3", {
        fontFamily: "Arial",
        fontSize: "120px",
        color: "#ffffff",
        fontStyle: "bold",
        stroke: "#000000",
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(5);

    this._countdownTimer = this.time.addEvent({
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
          this._countdownTimer.destroy();
          this._countdownTimer = null;
          this._countdownText = null;
          onComplete();
        }
      },
    });
    this._countdownText = txt;
  }

  _warmDialoguePortrait(key) {
    if (!this.textures.exists(key)) return;
    const sprite = this.add.sprite(-9999, -9999, key, 0)
      .setVisible(false).setActive(false).setDepth(-1000);
    this.resources.delayedCall(16, () => sprite.destroy(), [], 'gameplay');
  }

  _releaseBackgroundStartup() {
    if (this._backgroundStartupReleased) return;
    this._backgroundStartupReleased = true;
    this.startup?.releaseTier('background');
  }

  createBulletGroups() {
    this.playerBullets = this.physics.add.group({
      defaultKey: "cp_ufo_shot_1",
      maxSize: 100,
      runChildUpdate: true,
      setDepth: { value: 14 },
    });
    this.enemyBullets = this.physics.add.group({
      defaultKey: "cp_ufo_shot_1",
      maxSize: 80,
      runChildUpdate: true,
    });
    // Bullet glow graphics removed — CraftPix bullet sprites already have visual presence
  }

  /**
   * Phase 16-03: Create a rexrainbow VirtualJoystick for mobile landscape input.
   * Left-side placement (15% screen width) with analog movement.
   * Both base and thumb are pinned to the viewport via setScrollFactor(0).
   */
  _createVirtualJoystick() {
    const joystickPlugin = this.plugins.get('rexVirtualJoystick');
    if (!joystickPlugin) {
      console.warn('[Phase16] rexVirtualJoystick plugin not available — skipping joystick');
      this.joystick = null;
      return;
    }

    // Dynamic joystick — hidden by default, appears at thumb position on touch
    const baseRadius = 100;
    const thumbRadius = 40;
    const baseCircle = this.add.circle(-200, -200, baseRadius, 0x888888, 0.3)
      .setDepth(500).setScrollFactor(0).setVisible(false);
    const thumbCircle = this.add.circle(-200, -200, thumbRadius, 0xcccccc, 0.6)
      .setDepth(501).setScrollFactor(0).setVisible(false);

    this.joystick = joystickPlugin.add(this, {
      x: -200, y: -200, // start off-screen
      radius: baseRadius,
      base: baseCircle,
      thumb: thumbCircle,
      dir: '8dir',
      forceMin: 16,
      fixed: false,
      enable: true,
    });

    // Show joystick at touch position, hide on release
    this._onJoystickPointerDown = (pointer) => {
      if (this.upgradePaused || this.cutscenePlaying) return;
      baseCircle.setPosition(pointer.x, pointer.y).setVisible(true);
      thumbCircle.setPosition(pointer.x, pointer.y).setVisible(true);
      this.joystick.setPosition(pointer.x, pointer.y);
    };
    this._onJoystickPointerUp = () => {
      baseCircle.setVisible(false);
      thumbCircle.setVisible(false);
    };
    this.input.on('pointerdown', this._onJoystickPointerDown);
    this.input.on('pointerup', this._onJoystickPointerUp);
  }

  setupInput() {
    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd = this.input.keyboard.addKeys({
      up: "W",
      down: "S",
      left: "A",
      right: "D",
    });
    this.shiftKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);
    this.spaceKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    // Phase 36: V key for beacon placement (B taken by dev tools skip-to-boss)
    if (this.features?.isEnabled(FEATURE_IDS.BEACONS)) {
      this._onBeaconKey = () => {
        if (!this.isGameOver && this.gameStarted && this.startup?.isReady('beacons')) {
          this.beaconManager?.placeBeacon();
        }
      };
      this.input.keyboard.on('keydown-V', this._onBeaconKey);
    } else {
      this._onBeaconKey = null;
    }

    // Use worldX/worldY so touch targets are in world space — Phase 15 (Pitfall 2 fix)
    // On mobile with joystick: disable tap-to-move (joystick handles all movement)
    // On desktop: keep tap-to-move as fallback for mouse-driven movement
    this._onGamePointerDown = (p) => {
      if (!this.isMobile) {
        this.touchTarget = { x: p.worldX, y: p.worldY };
      }
      this.audio.resume();
    };
    this._onGamePointerMove = (p) => {
      if (!this.isMobile && p.isDown) {
        this.touchTarget = { x: p.worldX, y: p.worldY };
      }
    };
    this._onGamePointerUp = () => {
      if (!this.isMobile) {
        this.touchTarget = null;
      }
    };
    this.input.on('pointerdown', this._onGamePointerDown);
    this.input.on('pointermove', this._onGamePointerMove);
    this.input.on('pointerup', this._onGamePointerUp);

    this._onAbilityUnlocked = (ability) => {
      if (ability === 'boost') {
        this.boostUnlocked = true;
        this.showFloatingText(this.player.x, this.player.y - 80,
          this.isMobile ? 'BOOST UNLOCKED — hold BOOST!' : 'BOOST UNLOCKED — hold SPACE!', '#00ff00');
      } else if (ability === 'drift') {
        this.driftUnlocked = true;
        this.showFloatingText(this.player.x, this.player.y - 80,
          this.isMobile ? 'DRIFT UNLOCKED — hold DRIFT!' : 'DRIFT UNLOCKED — hold SHIFT!', '#00ff00');
      } else if (ability === 'blink') {
        this.blinkUnlocked = true;
        this.showFloatingText(this.player.x, this.player.y - 80,
          this.isMobile ? 'BLINK UNLOCKED — tap BLINK!' : 'BLINK UNLOCKED — double-tap SHIFT!', '#00ff00');
      }
      this._updateTouchActionState();
    };
    this.events.on('ability_unlocked', this._onAbilityUnlocked);
    this._devKeyState = {};
    this._onDevKeyDown = (e) => {
      const key = e.key.toUpperCase();

      // ESC/P owns only the user-pause token. Modal/narrative/finale tokens
      // cannot be dismissed accidentally.
      if (key === 'ESCAPE' || key === 'P') {
        if (this.isGameOver || this.pauseManager?.has(PauseReason.NARRATIVE)) return;
        if (this.pauseMenu?.isActive) {
          this.pauseMenu.hide();
          return;
        }
        if (this.pauseManager?.isPaused) return;
        this.pauseMenu?.show();
        return;
      }

      if (!this._devKeyState[key]) {
        this._devKeyState[key] = true;
        handleDevKey(this, key, e);
      }
    };
    this._onDevKeyUp = (e) => {
      this._devKeyState[e.key.toUpperCase()] = false;
    };
    window.addEventListener("keydown", this._onDevKeyDown);
    window.addEventListener("keyup", this._onDevKeyUp);
  }

  _startDeferredLoads() {
    if (this._deferredLoadsStarted) return this._lateLoadPromise;
    this._deferredLoadsStarted = true;
    let resolveLate;
    let rejectLate;
    let lateSettled = false;
    this._lateLoadPromise = new Promise((resolve, reject) => {
      resolveLate = resolve;
      rejectLate = reject;
    });
    const settleLate = (error = null) => {
      if (lateSettled) return;
      lateSettled = true;
      if (error) rejectLate(error); else resolveLate();
    };
    const delivery = this.registry.get('runtimeAssetDelivery');
    delivery?.beginLate();

    const queued = [];
    const queueImage = (key, assetPath) => {
      if (!this.textures.exists(key)) {
        this.load.image(key, assetPath);
        queued.push(key);
      }
    };
    const queueSheet = (key, assetPath, frameWidth, frameHeight) => {
      if (!this.textures.exists(key)) {
        this.load.spritesheet(key, assetPath, { frameWidth, frameHeight });
        queued.push(key);
      }
    };
    const queueAudio = (key, assetPath) => {
      if (!this.cache.audio.exists(key)) {
        this.load.audio(key, assetPath);
        queued.push(key);
      }
    };

    // Heavy late-run / optional assets only
    queueSheet('vw_idle', 'assets/runtime/bosses/void_walker_spritesheet.webp', 320, 320);
    queueSheet('vw_attack1', 'assets/runtime/bosses/void_walker_attack1_spritesheet.webp', 320, 320);
    queueSheet('vw_attack2', 'assets/runtime/bosses/void_walker_attack2_spritesheet.webp', 320, 320);
    queueSheet('vw_attack3', 'assets/runtime/bosses/void_walker_attack3_spritesheet.webp', 320, 320);
    queueSheet('vw_death', 'assets/runtime/bosses/void_walker_death_spritesheet.webp', 320, 320);
    queueSheet('merchant_enter_ss', 'assets/runtime/ludo/merchant_enter_spritesheet.webp', 320, 320);
    queueSheet('merchant_idle_ss', 'assets/runtime/ludo/merchant_idle_spritesheet.webp', 320, 320);
    queueSheet('nanobot_swarm', 'assets/runtime/nanobots/nanobotswarmanimation.webp', 320, 320);
    queueSheet('jose_talk1', 'assets/runtime/portraits/josetalk1.webp', 248, 432);
    queueSheet('jose_talk2', 'assets/runtime/portraits/josetalk2.webp', 248, 432);
    queueSheet('jose_blink', 'assets/runtime/portraits/joseblink.webp', 248, 432);
    queueSheet('jose_helmeton', 'assets/runtime/portraits/josehelmeton.webp', 248, 432);
    queueSheet('jose_helmetbroken', 'assets/runtime/portraits/josehelmetbroken.webp', 248, 432);
    queueSheet('jose_brokentalk1', 'assets/runtime/portraits/josebrokenhelmettalk1.webp', 248, 432);
    queueSheet('jose_brokentalk2', 'assets/runtime/portraits/josebrokenhelmettalke2.webp', 248, 432);
    queueImage('cp_player_lv6', 'assets/craftpix-981156-space-shooter-game-kit/Spaceship-2d-game-sprites/PNG/Ship_01/Ship_LVL_Final.png');
    queueImage('ship_trans_4_5', 'assets/runtime/evolution/shiplv4-5.webp');
    queueImage('ship_trans_5_6', 'assets/runtime/evolution/shiplv5-6.webp');
    queueImage('boss-aax-img', 'assets/boss-aax.png');
    queueImage('aax-horn-entry-img', 'assets/enteringhornmode.png');
    queueImage('aax-expressions-img', 'assets/expressions.png');
    queueImage('aax-death-img', 'assets/deathanimation.png');
    queueAudio('music_arden', 'assets/audio/music/arden.mp3');

    const bossBase = 'assets/craftpix-981156-space-shooter-game-kit/Boss-spaceship-game-sprites/PNG/';
    for (let i = 0; i <= 9; i++) {
      const n = String(i).padStart(3, '0');
      queueImage(`boss02_flight_${i}`, bossBase + `Boss_02/Boss_Sprites/Flight_${n}.png`);
      queueImage(`boss02_atk1_${i}`, bossBase + `Boss_02/Boss_Sprites/Attack_01_${n}.png`);
      queueImage(`boss02_atk2_${i}`, bossBase + `Boss_02/Boss_Sprites/Attack_02_${n}.png`);
      queueImage(`boss02_atk3_${i}`, bossBase + `Boss_02/Boss_Sprites/Attack_03_${n}.png`);
      queueImage(`boss02_atk4_${i}`, bossBase + `Boss_02/Boss_Sprites/Attack_04_${n}.png`);
      queueImage(`boss02_idle1_${i}`, bossBase + `Boss_02/Boss_Sprites/Idle_01_${n}.png`);
      queueImage(`boss02_idle2_${i}`, bossBase + `Boss_02/Boss_Sprites/Idle_02_${n}.png`);
      queueImage(`boss02_death_${i}`, bossBase + `Boss_02/Boss_Sprites/Death_${n}.png`);
    }
    for (let i = 1; i <= 8; i++) {
      const n = String(i).padStart(3, '0');
      queueImage(`boss02_expl_${i}`, bossBase + `Boss_02/Effects_Sprites/Explosion_${n}.png`);
      queueImage(`boss02_shot_${i}`, bossBase + `Boss_02/Effects_Sprites/Shot_${n}.png`);
    }
    for (let i = 0; i <= 9; i++) {
      const n = String(i).padStart(3, '0');
      queueImage(`boss02_laser_${i}`, bossBase + `Boss_02/Effects_Sprites/Laser_${n}.png`);
      queueImage(`boss02_missile_${i}`, bossBase + `Boss_02/Effects_Sprites/Missile_${n}.png`);
    }
    queueImage('cp_boss_icon_2', bossBase + 'Boss_Icons/Icon_02.png');
    const bg2dBase = 'assets/craftpix-981156-space-shooter-game-kit/Space-shooter-2d-game-backgrounds/PNG/';
    for (let i = 1; i <= 4; i++) {
      const id = String(i).padStart(2, '0');
      queueImage(`cp_bg_planets_${i}`, bg2dBase + `Space_BG_${id}/Layers/Planets.png`);
    }

    delivery?.markLateQueued(queued.length);
    if (queued.length === 0) {
      delivery?.markLateLoaded();
      settleLate();
      return this._lateLoadPromise;
    }

    const onLateProgress = (value) => delivery?.markLateProgress(value);
    const onLateError = (file) => delivery?.markLateFailed(file);
    const cleanupLateListeners = () => {
      this.load.off('progress', onLateProgress);
      this.load.off('loaderror', onLateError);
      this.load.off('complete', onLateComplete);
      this.events.off('shutdown', onLateShutdown);
    };
    const onLateShutdown = () => {
      cleanupLateListeners();
      delivery?.markLateCancelled();
      settleLate(new Error('[assets] Late asset delivery cancelled by scene shutdown.'));
    };
    const onLateComplete = () => {
      cleanupLateListeners();
      try {
      // Deferred animation registration
      if (this.textures.exists('merchant_enter_ss') && !this.anims.exists('merchant_enter')) {
        this.anims.create({
          key: 'merchant_enter',
          frames: this.anims.generateFrameNumbers('merchant_enter_ss', { start: 0, end: 35 }),
          frameRate: 12,
          repeat: 0,
        });
      }
      if (this.textures.exists('merchant_idle_ss') && !this.anims.exists('merchant_idle')) {
        this.anims.create({
          key: 'merchant_idle',
          frames: this.anims.generateFrameNumbers('merchant_idle_ss', { start: 0, end: 35 }),
          frameRate: 12,
          repeat: -1,
        });
      }
      const ensureVwAnim = (animKey, texKey) => {
        if (this.textures.exists(texKey) && !this.anims.exists(animKey)) {
          this.anims.create({
            key: animKey,
            frames: this.anims.generateFrameNumbers(texKey, { start: 0, end: 35 }),
            frameRate: 12,
            repeat: animKey === 'vw_anim_death' ? 0 : -1,
          });
        }
      };
      ensureVwAnim('vw_anim_idle', 'vw_idle');
      ensureVwAnim('vw_anim_attack1', 'vw_attack1');
      ensureVwAnim('vw_anim_attack2', 'vw_attack2');
      ensureVwAnim('vw_anim_attack3', 'vw_attack3');
      ensureVwAnim('vw_anim_death', 'vw_death');

      // Deferred image processing copied from PreloadScene create-path for late assets.
      const removeWhiteBG = (image) => {
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, 0, 0);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const px = data.data;
        const w = canvas.width;
        const h = canvas.height;
        const idx = (x, y) => (y * w + x) * 4;
        const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
        const colorDist = (r, g, b, ref) => Math.abs(r - ref[0]) + Math.abs(g - ref[1]) + Math.abs(b - ref[2]);
        const isNeutral = (r, g, b) => {
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          return (max - min) < 40 && max > 60;
        };
        const edgeColors = new Map();
        const sampleEdge = (ex, ey) => {
          const i = idx(ex, ey);
          const r = px[i], g = px[i + 1], b = px[i + 2];
          if (!isNeutral(r, g, b)) return;
          const qr = Math.round(r / 5) * 5;
          const qg = Math.round(g / 5) * 5;
          const qb = Math.round(b / 5) * 5;
          const key = `${qr},${qg},${qb}`;
          edgeColors.set(key, (edgeColors.get(key) || 0) + 1);
        };
        for (let ex = 0; ex < w; ex += 3) {
          sampleEdge(ex, 0); sampleEdge(ex, 1); sampleEdge(ex, h - 2); sampleEdge(ex, h - 1);
        }
        for (let ey = 0; ey < h; ey += 3) {
          sampleEdge(0, ey); sampleEdge(1, ey); sampleEdge(w - 2, ey); sampleEdge(w - 1, ey);
        }
        if (edgeColors.size === 0) return canvas;
        const sorted = [...edgeColors.entries()].sort((a, b) => b[1] - a[1]);
        const bgPalette = sorted.slice(0, 4).map((e) => e[0].split(',').map(Number));
        const THRESH = 60;
        const isBG = (x, y) => {
          const i = idx(x, y);
          const r = px[i], g = px[i + 1], b = px[i + 2];
          if (!isNeutral(r, g, b)) return false;
          return bgPalette.some((ref) => colorDist(r, g, b, ref) < THRESH);
        };
        const removed = new Uint8Array(w * h);
        const queue = [];
        for (let x = 0; x < w; x++) {
          if (isBG(x, 0)) { removed[x] = 1; queue.push(x); }
          if (isBG(x, h - 1)) { const bi = (h - 1) * w + x; removed[bi] = 1; queue.push(bi); }
        }
        for (let y = 1; y < h - 1; y++) {
          if (isBG(0, y)) { removed[y * w] = 1; queue.push(y * w); }
          if (isBG(w - 1, y)) { const ri = y * w + w - 1; removed[ri] = 1; queue.push(ri); }
        }
        let head = 0;
        while (head < queue.length) {
          const pi = queue[head++];
          const x = pi % w, y = (pi - x) / w;
          for (const [dx, dy] of DIRS) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
            const npi = ny * w + nx;
            if (removed[npi]) continue;
            if (isBG(nx, ny)) { removed[npi] = 1; queue.push(npi); }
          }
        }
        for (let i = 0; i < w * h; i++) {
          if (removed[i]) px[i * 4 + 3] = 0;
        }
        ctx.putImageData(data, 0, 0);
        return canvas;
      };

      if (this.textures.exists('boss-aax-img') && !this.textures.exists('boss-aax')) {
        const src = this.textures.get('boss-aax-img').source[0];
        if (src.width > 32) {
          const img = removeWhiteBG(src.image);
          this.textures.addSpriteSheet('boss-aax', img, {
            frameWidth: Math.floor(src.width / 3),
            frameHeight: Math.floor(src.height / 4),
          });
        }
        this.textures.remove('boss-aax-img');
      }

      const lateSheets = [
        { rawKey: 'aax-horn-entry-img', key: 'aax-horn-entry' },
        { rawKey: 'aax-expressions-img', key: 'aax-expressions' },
        { rawKey: 'aax-death-img', key: 'aax-death' },
      ];
      for (const { rawKey, key } of lateSheets) {
        if (this.textures.exists(rawKey) && !this.textures.exists(key)) {
          const src = this.textures.get(rawKey).source[0];
          if (src.width > 32) {
            const cleaned = removeWhiteBG(src.image);
            this.textures.addSpriteSheet(key, cleaned, {
              frameWidth: 640,
              frameHeight: 736,
            });
          }
          this.textures.remove(rawKey);
        }
      }

      if (this.textures.exists('cp_player_lv6')) {
        const lv6Src = this.textures.get('cp_player_lv6').source[0];
        if (lv6Src.width > 32) {
          const cleaned = removeWhiteBG(lv6Src.image);
          this.textures.remove('cp_player_lv6');
          this.textures.addImage('cp_player_lv6', cleaned);
        }
      }

      if (this.bg?._spawnPlanetScenes && (!this.bg._planetScenes || this.bg._planetScenes.length === 0)) {
        this.bg._spawnPlanetScenes(this);
      }
      const failures = delivery?.late?.failed || [];
      delivery?.markLateLoaded();
      settleLate(failures.length
        ? new Error(`[assets] ${failures.length} late asset(s) failed to load or process.`)
        : null);
      } catch (error) {
        delivery?.markLateFailed({
          key: 'late-post-processing',
          url: 'runtime://late-post-processing',
          type: 'processing',
        });
        delivery?.markLateLoaded();
        settleLate(error instanceof Error ? error : new Error(String(error)));
      }
    };
    this.load.on('progress', onLateProgress);
    this.load.on('loaderror', onLateError);
    this.load.once('complete', onLateComplete);
    this.events.once('shutdown', onLateShutdown);
    this.load.start();
    return this._lateLoadPromise;
  }

  spawnBoss(bossKey, hp, instant, direction) {
    // Area bosses (boss_01, boss_02) use AreaBoss routing in BossManager
    if (bossKey === 'boss_01' || bossKey === 'boss_02' || bossKey === 'boss_03' || bossKey === 'void_walker') {
      // Pass hp through so waves.js bossHP becomes the source of truth
      // (FiggyKun/boss_01 ignores it — its entity constructor doesn't accept an override yet)
      this.boss.spawnBoss(bossKey, direction, hp);
      return;
    }
    this.boss.spawn(bossKey, hp, instant, direction);
  }

  fireEnemyBullet(enemy) {
    const b = this.enemyBullets.get(enemy.x, enemy.y);
    if (!b) return;
    b.setActive(true).setVisible(true);
    // Ludo animated enemy bullet — preferred over CraftPix static frames
    const useLudoBullet = this.textures.exists('vfx_enemy_bullet');
    if (useLudoBullet) {
      b.setTexture('vfx_enemy_bullet', 0).clearTint();
      b.setScale(0.08); // 640px frames, want ~50px on screen
      b.setBlendMode(Phaser.BlendModes.ADD);
      b._bulletFrame = 0;
      b._bulletPrefix = null; // disable old CraftPix animation
      b._ludoBullet = true;
    } else {
    // Apply faction-appropriate bullet sprite (Phase 10-04) — fallback
    // Red/gold factions reuse existing bullet sprites
    const rawFaction = enemy.getData('faction') || 'ufo';
    const bulletFaction = rawFaction === 'red' ? 'enemy' : rawFaction === 'gold' ? 'pirate' : rawFaction;
    const shotPrefix = `cp_${bulletFaction}_shot`;
    const firstKey = `${shotPrefix}_1`;
    if (this.textures.exists(firstKey)) {
      b.setTexture(firstKey).clearTint();
      b.setScale(0.18);
      // Animate through 5 faction bullet frames
      b._bulletFrame = 1;
      b._bulletPrefix = shotPrefix;
    } else {
      b.setScale(ENEMY_BULLET_SCALE).setTintFill(0xFFAA00);
      b._bulletPrefix = null;
    }
    }
    // Red/orange danger glow — communicates threat, distinct from player blue/green
    applyEnemyBulletGlow(b);
    b.body.enable = true;
    // Aim toward player
    const player = this.player;
    if (player?.active) {
      const angle = Math.atan2(player.y - enemy.y, player.x - enemy.x);
      b.setVelocity(
        Math.cos(angle) * ENEMIES.BULLET_SPEED,
        Math.sin(angle) * ENEMIES.BULLET_SPEED,
      );
      b.setRotation(angle + Math.PI / 2);
    } else {
      b.setVelocityY(ENEMIES.BULLET_SPEED);
      b.setRotation(0);
    }
    b.body.setSize(b.width * 0.5, b.height * 0.5);
    this.audio?.playEnemyBulletFire?.();
    b._bulletAnimTimer = 0;
    // Camera-relative cleanup — enemy bullets recycled when 200px beyond visible viewport
    const _cam = this.cameras.main;
    b.update = function (_, delta) {
      const wv = _cam.worldView;
      const pad = 200;
      if (this.x < wv.x - pad || this.x > wv.x + wv.width + pad ||
          this.y < wv.y - pad || this.y > wv.y + wv.height + pad) {
        this.setActive(false).setVisible(false);
        this.body.enable = false;
        return;
      }
      // Ludo animated bullet (36 frames at ~70ms each)
      if (this._ludoBullet) {
        this._bulletAnimTimer = (this._bulletAnimTimer || 0) + (delta || 16);
        if (this._bulletAnimTimer >= 70) {
          this._bulletAnimTimer -= 70;
          this._bulletFrame = (this._bulletFrame + 1) % 36;
          this.setFrame(this._bulletFrame);
        }
      }
      // Animate bullet sprite (5 frames at ~60ms each) — CraftPix fallback
      if (this._bulletPrefix && !this._ludoBullet) {
        this._bulletAnimTimer = (this._bulletAnimTimer || 0) + (delta || 16);
        if (this._bulletAnimTimer >= 60) {
          this._bulletAnimTimer -= 60;
          this._bulletFrame = (this._bulletFrame % 5) + 1;
          this.setTexture(`${this._bulletPrefix}_${this._bulletFrame}`);
        }
      }
    };
  }

  damagePlayer(amount = 10, source = 'unknown') {
    if (
      this.godMode ||
      this.isInvulnerable ||
      this.isGameOver ||
      this.cutscenePlaying
    )
      return;
    this.statLogger?.logDamageTaken(amount, source);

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

    // Armor reduces incoming damage by percentage (0.10 = 10% reduction, capped at 50%)
    const armor = Math.min(this.playerArmor || 0, 0.50);
    let remaining = Math.max(1, Math.ceil(amount * (1 - armor)));

    // Boss entry phase: only strip shields, never damage HP
    if (this.bossEntryShieldOnly) {
      if (this.playerShieldCurrent > 0) {
        const absorbed = Math.min(remaining, this.playerShieldCurrent);
        this.playerShieldCurrent -= absorbed;
        this.showFloatingText(this.player.x, this.player.y - 60, `-${absorbed} SH`, '#44ffff');
        this.audio.playShieldHit();
        this.cameras.main.shake(180, 0.004);
        if (this.playerShieldCurrent <= 0) {
          this.showFloatingText(this.player.x, this.player.y - 90, 'SHIELD DOWN!', '#ff4444');
          this.audio.playShieldBreak();
        }
      }
      return; // never touch HP during boss entry
    }

    // Shield absorbs first — damage cannot overflow from shield to HP (Megabonk rule)
    if (this.playerShieldCurrent > 0) {
      const absorbed = Math.min(remaining, this.playerShieldCurrent);
      this.playerShieldCurrent -= absorbed;
      remaining -= absorbed;
      this.showFloatingText(this.player.x, this.player.y - 60, `-${absorbed} SH`, '#44ffff');
      this.audio.playShieldHit();
      this.cameras.main.shake(180, 0.004);

      // Shield break effects
      if (this.playerShieldCurrent <= 0) {
        this.showFloatingText(this.player.x, this.player.y - 90, 'SHIELD DOWN!', '#ff4444');
        this.audio.playShieldBreak();
        // Shield break VFX — Ludo spritesheet or fallback white flash
        if (this.textures.exists('vfx_shield_break')) {
          _playShieldBreakVFX(this, this.player.x, this.player.y);
        }
        const flash = this.add.graphics().setDepth(400).setScrollFactor(0);
        flash.fillStyle(0xffffff, 0.15);
        flash.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);
        this.time.delayedCall(60, () => flash.destroy());

        // Pulsar Shield burst on shield break
        if (this.upgradeManager?.pulsarBurstDamage > 0) {
          const burstDmg = this.upgradeManager.pulsarBurstDamage;
          const radius = 150 * (this.playerBlastArea || 1);
          this.weaponManager?.damageEnemiesInRadius(this.player.x, this.player.y, radius, burstDmg, {
            weaponId: 'UPGRADE_PULSAR_SHIELD', source: 'shield-break-burst',
            allowLifeSteal: false,
          });
          this.explosions.play(this.player.x, this.player.y, 'cp_ufo_expl', 8, 0.15);
        }
      }
      // Megabonk: damage doesn't overflow from shield to HP
      return;
    }
    if (this.powerups.useShield()) return;

    // Quantum Phase: extended invulnerability
    if (this.upgradeManager?.quantumPhaseTime > 0) {
      this.isInvulnerable = true;
      // Invulnerability shine effect — Quantum Phase path (VFX-02)
      if (this.player?.preFX) {
        this._playerShineFx = this.player.preFX.addShine(0.5, 0.5, 5);
      }
      const phaseTime = this.upgradeManager.quantumPhaseTime;
      this.time.delayedCall(phaseTime, () => {
        this.isInvulnerable = false;
        // Remove Quantum Phase shine (VFX-02)
        if (this._playerShineFx && this.player?.preFX) {
          this.player.preFX.remove(this._playerShineFx);
          this._playerShineFx = null;
        }
        if (this.player?.active) this.player.setAlpha(1);
      });
    }

    this.hp = Math.max(0, this.hp - remaining);
    // Phase 24: update camera vignette intensity based on HP ratio
    this.cameraFX?.updateHealthVignette(this.hp, this.playerMaxHP || 5);
    this.waveManager.markDamageTaken();
    this.audio.playPlayerHit();
    // Phase 26: centralized player damage shake (FEEL-01)
    this.cameraFX?.shake(
      CameraFXManager.SHAKE.PLAYER_DAMAGE.duration,
      CameraFXManager.SHAKE.PLAYER_DAMAGE.intensity,
    );

    // Red damage flash on player glow (VFX-02) — 300ms tween back to shield-based state
    if (this._playerGlowFx) {
      this._playerGlowFx.color = 0xff0000;
      this._playerGlowFx.outerStrength = 8;
      this._damageFlashActive = true;
      this.tweens.add({
        targets: this._playerGlowFx,
        outerStrength: 0, // tween to 0, shield tracker will set correct value next frame
        duration: 300,
        ease: 'Power2',
        onComplete: () => {
          this._damageFlashActive = false;
          // Don't set color here — let updateShieldRecharge handle it
        },
      });
    }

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
    // Invulnerability shine effect (VFX-02)
    if (this.player?.preFX) {
      this._playerShineFx = this.player.preFX.addShine(0.5, 0.5, 5);
    }
    // White-red flash blink — stays visible on dark backgrounds (no alpha dimming)
    let blinkOn = true;
    const blinkTimer = this.reducedMotion ? { remove() {} } : this.time.addEvent({
      delay: 150,
      repeat: Math.floor(PLAYER.INVULNERABILITY_DURATION / 150),
      callback: () => {
        if (!this.player?.active) return;
        blinkOn = !blinkOn;
        this.player.setTint(blinkOn ? 0xff4444 : 0xffffff);
      },
    });
    this.player.setTint(0xff4444);
    this.time.delayedCall(PLAYER.INVULNERABILITY_DURATION, () => {
      blinkTimer.remove(false);
      this.isInvulnerable = false;
      // Remove invulnerability shine (VFX-02)
      if (this._playerShineFx && this.player?.preFX) {
        this.player.preFX.remove(this._playerShineFx);
        this._playerShineFx = null;
      }
      if (this.player?.active) {
        this.player.setAlpha(1);
        this.player.setTint(0xdddddd); // restore default silver tint
      }
    });
  }

  updateShieldRecharge(delta) {
    // No shield regen if shield is full or max shield is 0
    if (this.playerShield <= 0) return;

    // Shield glow tracks shield percentage — fades when broken, returns as it recharges
    // Skip during damage flash tween to avoid fighting with it
    // Shield glow: COMPLETELY REMOVE when shield is empty, re-add when it recharges
    if (!this._damageFlashActive && this.player?.preFX) {
      const shieldRatio = Math.max(0, this.playerShieldCurrent / this.playerShield);
      if (shieldRatio <= 0) {
        // Shield broken — remove glow AND outline entirely (no blue at all)
        if (this._playerGlowFx) {
          this.player.preFX.remove(this._playerGlowFx);
          this._playerGlowFx = null;
        }
        // Remove rexOutline when shield is empty
        const outlinePlugin = this.plugins.get('rexOutlinePipeline');
        if (outlinePlugin && !this._outlineRemoved) {
          outlinePlugin.remove(this.player);
          this._outlineRemoved = true;
        }
        // Dim the player PointLight when shieldless
        if (this.lightManager?._playerLight) {
          this.lightManager._playerLight.intensity = 0.04;
        }
      } else {
        // Shield has charge — ensure glow exists and reflects current state
        if (!this._playerGlowFx) {
          this._playerGlowFx = this.player.preFX.addGlow(0x4488ff, 3 * shieldRatio, 0, false, 0.1, 12);
        } else {
          this._playerGlowFx.outerStrength = 3 * shieldRatio;
          this._playerGlowFx.color = shieldRatio < 0.5 ? 0x224488 : 0x4488ff;
        }
        // Restore rexOutline when shield returns
        if (this._outlineRemoved) {
          const outlinePlugin = this.plugins.get('rexOutlinePipeline');
          if (outlinePlugin) {
            outlinePlugin.add(this.player, {
              thickness: 2,
              outlineColor: 0x44ccff,
              quality: 0.1,
            });
            this._outlineRemoved = false;
          }
        }
        // Restore player PointLight intensity with shield
        if (this.lightManager?._playerLight) {
          this.lightManager._playerLight.intensity = 0.12;
        }
      }
    }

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
      const regenAmount = SHIELD_REGEN_PER_SEC * (SHIELD_RECHARGE_RATE / 1000);
      const before = this.playerShieldCurrent;
      this.playerShieldCurrent = Math.min(
        this.playerShieldCurrent + regenAmount,
        this.playerShield
      );
      const actualRegen = this.playerShieldCurrent - before;
      if (actualRegen > 0) {
        this.statLogger?.logHealing(actualRegen, 'shieldRegen');
        // Play shield recharge SFX every ~2s during regen (not every tick)
        this._shieldRechargeSFXTimer = (this._shieldRechargeSFXTimer || 0) + SHIELD_RECHARGE_RATE;
        if (this._shieldRechargeSFXTimer >= 2000) {
          this._shieldRechargeSFXTimer = 0;
          this.audio?.playShieldRecharge?.();
        }
      }
      if (this.hud) this.hud.update(this.score, this.hp);
    }
  }

  updateHPRegen(delta) {
    if (this.isGameOver || !this.player?.active) return;
    const regenPerMin = this.playerHPRegen || 0;
    if (regenPerMin <= 0) return;
    const maxHP = this.playerMaxHP || 100;
    if (this.hp >= maxHP) return;
    this._hpRegenAccum = (this._hpRegenAccum || 0) + (regenPerMin / 60000) * delta;
    if (this._hpRegenAccum >= 1) {
      const heal = Math.floor(this._hpRegenAccum);
      this._hpRegenAccum -= heal;
      this.hp = Math.min(this.hp + heal, maxHP);
      // Phase 24: restore vignette when HP heals above 25%
      this.cameraFX?.updateHealthVignette(this.hp, maxHP);
      this.statLogger?.logHealing(heal, 'hpRegen');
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

  // ── Near Miss + Dodge Burst (PRD Chunk E) ─────────────────────────────
  _onNearMiss(bx, by) {
    this.nearMissCount++;
    this.dodgeMeterCharge = Math.min(this.dodgeMeterCharge + 1, 5);

    // "LUCKY!" floating text
    const t = this.add.text(this.player.x, this.player.y - 50, 'LUCKY!', {
      fontFamily: 'Arial', fontSize: '28px', color: '#FFC107',
      fontStyle: 'bold', stroke: '#000000', strokeThickness: 3,
    }).setOrigin(0.5).setDepth(200).setScale(0);
    this.tweens.add({
      targets: t, scaleX: 1.2, scaleY: 1.2, duration: 100,
      onComplete: () => this.tweens.add({
        targets: t, scaleX: 1, scaleY: 1, y: t.y - 30, alpha: 0,
        duration: 800, onComplete: () => t.destroy(),
      }),
    });

    // 6 golden star particles
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI * 2 / 6) * i + this.rng.stream('cosmetic/player-hit')() * 0.3;
      const star = this.add.text(bx, by, '★', {
        fontSize: '16px', color: '#FFD700',
      }).setOrigin(0.5).setDepth(200);
      this.tweens.add({
        targets: star,
        x: bx + Math.cos(angle) * 30,
        y: by + Math.sin(angle) * 30,
        alpha: 0, duration: 400,
        onComplete: () => star.destroy(),
      });
    }

    // Every 3 near misses: +3 effective rarity weight to GREEN+ pool
    if (this.nearMissCount % 3 === 0 && this.upgradeManager) {
      this.upgradeManager._nearMissRarityBonus = (this.upgradeManager._nearMissRarityBonus || 0) + 3;
    }

    // Check for Dodge Burst
    if (this.dodgeMeterCharge >= 5) {
      this._triggerDodgeBurst();
    }
  }

  _triggerDodgeBurst() {
    this.dodgeMeterCharge = 0;
    this.dodgeBurstActive = true;

    // "DODGE BURST!" text
    this.showFloatingText(this.player.x, this.player.y - 80, 'DODGE BURST!', '#FFD700');

    // White glow on ship
    this.player.setTint(0xffffff);

    // +60% speed for 1.5s
    const speedBoost = (this.playerSpeed || 450) * 0.6;
    this.playerStats?.addFlat?.('playerSpeed', speedBoost);

    this.time.delayedCall(1500, () => {
      this.dodgeBurstActive = false;
      this.playerStats?.removeFlat?.('playerSpeed', speedBoost);
      if (this.player?.active) {
        this.player.setTint(0xdddddd); // restore silver-white tint
      }
    });
  }

  drawEnemyHealthBars() {
    // Must redraw every frame — enemies move, so bar positions change even when HP doesn't.
    this.enemyHPBars.clear();
    this.enemies.getChildren().forEach(e => {
      if (!e.active) return;
      // Only show HP bars for elites and bosses — regular enemies rely on
      // white flash + death burst + screen shake for damage feedback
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
        this.enemyHPBars.fillStyle(0x000000, 0.6);
        this.enemyHPBars.fillRoundedRect(x - 1, shieldY - 1, barW + 2, shieldBarH + 2, 2);
        // Shield fill (continuous bar)
        if (shield > 0) {
          const sRatio = shield / maxShield;
          this.enemyHPBars.fillStyle(0x44ddff, 0.9);
          this.enemyHPBars.fillRoundedRect(x, shieldY, barW * sRatio, shieldBarH, 2);
        }
      }

      // Health bar background
      this.enemyHPBars.fillStyle(0x000000, 0.6);
      this.enemyHPBars.fillRoundedRect(x - 1, y - 1, barW + 2, barH + 2, 3);
      const color = ratio > 0.5 ? 0x44cc44 : ratio > 0.25 ? 0xcccc44 : 0xff4444;
      this.enemyHPBars.fillStyle(color, 0.9);
      if (ratio > 0.02) this.enemyHPBars.fillRoundedRect(x, y, barW * ratio, barH, 2);
    });
  }

  shutdown() {
    if (!cleanupGameSceneResources(this)) return;

    // Stop ambient audio loops to prevent leaking into other scenes
    if (this._engineHum?.isPlaying) { this._engineHum.stop(); this._engineHum.destroy(); }
    this._engineHum = null;
    if (this._spaceAmbient?.isPlaying) { this._spaceAmbient.stop(); this._spaceAmbient.destroy(); }
    this._spaceAmbient = null;

    if (this._onDevKeyDown) {
      window.removeEventListener("keydown", this._onDevKeyDown);
      window.removeEventListener("keyup", this._onDevKeyUp);
    }
    if (this.floatingText) this.floatingText.reset();
    this.narrative?.destroy();
    this.narrative = null;
    // Phase 16-03: clean up joystick on scene shutdown
    if (this.joystick) {
      this.joystick.destroy();
      this.joystick = null;
    }
    // Phase 21: clean up minimap Graphics on scene shutdown
    if (this.minimapManager) {
      this.minimapManager.destroy();
      this.minimapManager = null;
    }
    // Phase 27: clean up edge indicators on scene shutdown
    if (this.edgeIndicators) {
      this.edgeIndicators.destroy();
      this.edgeIndicators = null;
    }
    // Phase 27: clean up combo counter on scene shutdown
    if (this.comboCounter) {
      this.comboCounter.destroy();
      this.comboCounter = null;
    }
    // Phase 24: clean up camera postFX (vignette, bloom, tint)
    if (this.cameraFX) {
      this.cameraFX.destroy();
      this.cameraFX = null;
    }
    // Phase 25: destroy all tracked particle emitters on scene shutdown
    if (this.particles) {
      this.particles.destroy();
      this.particles = null;
    }
    // Phase 29: clean up boss arena on scene shutdown
    if (this.bossArena) {
      this.bossArena.destroy();
      this.bossArena = null;
    }
    // Phase 31: clean up environmental hazards on scene shutdown
    if (this.hazardManager) {
      this.hazardManager.destroy();
      this.hazardManager = null;
    }
    // Phase 33: clean up debris manager on scene shutdown
    if (this.debrisManager) {
      this.debrisManager.destroy();
      this.debrisManager = null;
    }
    // Phase 33 Plan 02: clean up drone manager on scene shutdown
    if (this.droneManager) {
      this.droneManager.destroy();
      this.droneManager = null;
    }
    // Phase 34: clean up shield surf manager on scene shutdown
    if (this.shieldSurfManager) {
      this.shieldSurfManager.destroy();
      this.shieldSurfManager = null;
    }
    // Phase 35: clean up distress manager on scene shutdown
    if (this.distressManager) {
      this.distressManager.destroy();
      this.distressManager = null;
    }
    // Phase 35 Plan 02: clean up companion manager on scene shutdown
    if (this.companionManager) {
      this.companionManager.destroy();
      this.companionManager = null;
    }
    // Phase 36: clean up beacon manager on scene shutdown
    if (this.beaconManager) {
      this.beaconManager.destroy();
      this.beaconManager = null;
    }
    // Phase 37: clean up warp rift manager on scene shutdown
    if (this.warpRiftManager) {
      this.warpRiftManager.destroy();
      this.warpRiftManager = null;
    }
    // Phase 38: clean up blackbox manager on scene shutdown
    if (this.blackboxManager) {
      this.blackboxManager.destroy();
      this.blackboxManager = null;
    }
    // Phase 39: clean up weapon fusion manager on scene shutdown
    if (this.weaponFusionManager) {
      this.weaponFusionManager.destroy();
      this.weaponFusionManager = null;
    }
    // Phase 40: clean up time dilation manager on scene shutdown
    if (this.timeDilationManager) {
      this.timeDilationManager.destroy();
      this.timeDilationManager = null;
    }
    this._timeDilationXPMultiplier = 1.0;
    this.blackboxesCarried = 0;
    this.blackboxSpawnBonus = 0;
    this.blackboxSpeedPenalty = 0;
    this.blackboxAggroMult = 1.0;
    this.beaconDamageBoost = 0;
    this.beaconSpawnReduction = 0;
    this.inTerritory = false;
    // Clean up shrine manager on scene shutdown
    if (this.shrineManager) {
      this.shrineManager.destroy();
      this.shrineManager = null;
    }
    // Phase 32: clean up gravity wells on scene shutdown
    if (this.gravityWellManager) {
      this.gravityWellManager.destroy();
      this.gravityWellManager = null;
    }
    // Clean up GPU shaders and lights
    if (this._gravityLensShader) { this._gravityLensShader.destroy(); this._gravityLensShader = null; }
    if (this._shieldBubbleShader) { this._shieldBubbleShader.destroy(); this._shieldBubbleShader = null; }
    if (this.lightManager) { this.lightManager.destroy(); this.lightManager = null; }
    if (this.raycastManager) { this.raycastManager.destroy(); this.raycastManager = null; }
    if (this.perfMonitor) { this.perfMonitor.destroy(); this.perfMonitor = null; }
    if (this.spaceStructureManager) { this.spaceStructureManager.destroy(); this.spaceStructureManager = null; }

    // Phase 22: reset camera zoom on shutdown so it never leaks to other scenes
    this.cameras?.main?.setZoom?.(1.0);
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
      const devSpawnRng = this.rng.stream('dev/spawns');
      const x = 100 + devSpawnRng() * (GAME.WIDTH - 200);
      const y = 80 + devSpawnRng() * (GAME.HEIGHT * 0.30);
      const key = def.sprites[Math.floor(devSpawnRng() * def.sprites.length)];
      const e = this.enemies.create(x, y, key);
      e.setScale(SCALES[type] || 0.08); e.body.setSize(e.width*0.6, e.height*0.6);
      e.setData('spriteKey', key); e.setData('faction', def.faction||'ufo'); e.setData('enemyType', type);
      e.setData('hp', def.hp); e.setData('maxHP', def.hp); e.setData('speed', def.speed);
      e.setData('damaged', false); e.setData('isElite', false); e.setData('hpMultiplier', 1);
      e.setData('shield', def.shield||0); e.setData('maxShield', def.shield||0);
      e.setData('fireRate', def.fireRate + devSpawnRng()*500); e.setData('lastFireTime', 0);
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
  _cleanupAndReturn() { if(this.sandboxPanel){this.sandboxPanel.destroy();this.sandboxPanel=null;} SceneTransitionManager.dissolveToScene(this, 'Menu'); }

  // ── Phase 37: Rift return state restoration ──────────────────────────────

  /**
   * Handle returning from the pocket dimension.
   * Restores run state (score, kills, elapsed time), positions the player
   * at the rift entry point, and grants 10s invulnerability with blink effect.
   *
   * @param {Object} data -- transition data (legacy — no longer sent since Phase 41)
   */
  _handleRiftReturn(data) {
    // Restore preserved run state — prevents the run from restarting
    this.runElapsed = data.runElapsed || 0;
    this.score = data.score || 0;
    this.totalKills = data.totalKills || 0;
    this.credits = data.credits || 0;
    this.hp = Math.min(data.playerHP || this.hp, this.playerMaxHP);
    if (data.playerMaxHP) this.playerMaxHP = data.playerMaxHP;
    if (data.playerShield !== undefined) this.playerShieldCurrent = data.playerShield;
    if (data.playerMaxShield !== undefined) this.playerShield = data.playerMaxShield;

    // Position player at rift return point
    if (this.player?.active) {
      this.player.setPosition(data.returnX || WORLD.CENTER_X, data.returnY || WORLD.CENTER_Y);
    }

    // Restore wave state so WaveManager resumes where it left off (not wave 1)
    if (data.currentWave != null && this.waveManager) {
      this.waveManager.currentWave = data.currentWave;
    }

    // Skip countdown — go directly to active gameplay
    this.gameStarted = true;
    this.controlsLocked = false;
    this.audio?.resume?.();
    this.audio?.startMusic?.();
    this.waveManager?.startNextWave();
    this._releaseBackgroundStartup();

    // Ambient audio loops on rift return (no countdown path)
    if (this.features?.isEnabled(FEATURE_IDS.AMBIENT_AUDIO)) this._startAmbientLoops();

    // ── Apply rewards from pocket dimension (Plan 02 — full reward system) ─
    if (data.survived && data.rewards) {
      const rewards = data.rewards;

      // XP reward: spawn 8-10 premium XP gems in a circle around the player
      // Each gem is worth (kills * 5x multiplier) / gem count for satisfying magnet-in
      if (rewards.xpReward && this.xpManager) {
        const gemCount = this.rng.stream('drops/boss-gems').int(8, 10);
        const perGem = Math.max(1, Math.round(rewards.xpReward / gemCount));
        const px = this.player?.x || WORLD.CENTER_X;
        const py = this.player?.y || WORLD.CENTER_Y;
        for (let i = 0; i < gemCount; i++) {
          const angle = (i / gemCount) * Math.PI * 2;
          const ox = px + Math.cos(angle) * 200;
          const oy = py + Math.sin(angle) * 200;
          this.xpManager.spawnOrb(ox, oy, perGem);
        }
      }

      // Weapon upgrade: find the lowest-level owned weapon and bump it by 1
      if (rewards.weaponUpgrade) {
        this._applyRiftWeaponUpgrade();
      }

      DebugLogger.instance?.log('GAME',
        `[WarpRift] Return from rift: ${rewards.enemiesKilled} kills, XP:${rewards.xpReward}, weapon upgrade: ${rewards.weaponUpgrade}`);
    }

    // ── 10-second invulnerability with purple blink effect ─────────────────
    this.isInvulnerable = true;
    let blinkOn = true;
    const blinkTimer = this.reducedMotion ? { remove() {} } : this.time.addEvent({
      delay: 200,
      repeat: 50, // 10s / 200ms = 50 blinks
      callback: () => {
        if (!this.player?.active) return;
        blinkOn = !blinkOn;
        this.player.setTint(blinkOn ? 0xcc88ff : 0xffffff);
      },
    });
    this.player?.setTint(0xcc88ff);

    this.time.delayedCall(10000, () => {
      blinkTimer.remove(false);
      this.isInvulnerable = false;
      if (this.player?.active) {
        this.player.setAlpha(1);
        this.player.setTint(0xdddddd); // restore default silver tint
      }
      DebugLogger.instance?.log('GAME', '[WarpRift] Return invulnerability expired');
    });

    // ── Visual feedback text ──────────────────────────────────────────────
    if (data.survived) {
      const px = this.player?.x || WORLD.CENTER_X;
      const py = this.player?.y || WORLD.CENTER_Y;

      this.showFloatingText(px, py - 100, 'RIFT SURVIVED!', '#cc88ff');

      // Stagger weapon upgrade text slightly below
      if (data.rewards?.weaponUpgrade) {
        this.time.delayedCall(400, () => {
          this.showFloatingText(px, py - 60, 'WEAPON UPGRADED!', '#ffcc00');
        });
      }

      // Camera flash (purple tinted)
      this.cameras.main.flash(200, 170, 100, 255);

      this.scene.events?.emit('riftReturnSurvival');

      DebugLogger.instance?.log('GAME',
        '[WarpRift] Player returned from pocket dimension (survived)');
    }
  }

  /**
   * Apply a weapon upgrade reward from the pocket dimension.
   * Finds the lowest-level owned weapon and bumps it by 1 level.
   * If all weapons are max level, grants 500 bonus XP instead.
   */
  _applyRiftWeaponUpgrade() {
    const um = this.upgradeManager;
    if (!um) return;

    // Find the lowest-level owned weapon
    let lowestId = null;
    let lowestLevel = Infinity;

    for (const [id, level] of um.weaponSlots.entries()) {
      const maxLv = this.shipEvolution?.getWeaponMaxLevel() ?? 5;
      if (level < maxLv && level < lowestLevel) {
        lowestLevel = level;
        lowestId = id;
      }
    }

    if (lowestId) {
      // Apply the upgrade via the same path as normal level-ups
      const newLevel = lowestLevel + 1;
      um.weaponSlots.set(lowestId, newLevel);
      um.ownedUpgrades.set(lowestId, newLevel);
      this.weaponManager?.addWeapon?.(lowestId, newLevel);

      DebugLogger.instance?.log('GAME',
        `[WarpRift] Weapon upgrade applied: ${lowestId} L${lowestLevel} -> L${newLevel}`);
    } else {
      // All weapons at max level — grant bonus XP instead
      if (this.xpManager) {
        this.xpManager.addXP(250, 'warpRift');
        this.showFloatingText(
          this.player?.x || WORLD.CENTER_X,
          (this.player?.y || WORLD.CENTER_Y) - 30,
          '+250 BONUS XP',
          '#88ff88',
        );
        DebugLogger.instance?.log('GAME',
          '[WarpRift] All weapons max level — granted 500 bonus XP instead');
      }
    }
  }

  /**
   * Called by WaveManager._advanceOrOpenScrapyard() at the end of each wave.
   * Opens the Scrapyard shop if the player has earned enough credits (>=20),
   * then resumes wave progression via scheduleNextWave() once the shop closes.
   * If credits are too low, advances immediately.
   */
  _openScrapyardOrAdvance() {
    if (this.credits >= 20 && this.scrapyard && !this.scrapyard.active) {
      this.scrapyard.open(false, () => {
        this.waveManager?.scheduleNextWave?.();
      });
    } else {
      this.waveManager?.scheduleNextWave?.();
    }
  }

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

  _updateTouchActionState() {
    const state = {
      visible: !!this.isMobile && !this.isGameOver,
      boost: !!this.boostUnlocked,
      drift: !!this.driftUnlocked,
      blink: !!this.blinkUnlocked,
      beacon: !!this.beaconManager && !!this.startup?.isReady?.('beacons'),
    };
    const key = JSON.stringify(state);
    if (key === this._touchActionStateKey) return;
    this._touchActionStateKey = key;
    window.__setTouchActionState?.(state);
  }

  update(time, delta) {
    if (this.cutscenePlaying) {
      this._narrativePauseToken = this._narrativePauseToken
        || this.pauseManager?.acquire(PauseReason.NARRATIVE);
    } else if (this._narrativePauseToken) {
      this._narrativePauseToken.release();
      this._narrativePauseToken = null;
    }
    this._updateTouchActionState();
    updateTimedRunBuffs(this, time);
    if (this.isGameOver) return;
    // Check nanobot collection even when paused (nanobots float during wave clear)
    this.shipEvolution?.update();
    if (this.pauseManager?.isPaused || this.upgradePaused) return;
    this.bg.update();

    // Narrative system — poll wave changes, trigger story events
    this.narrative?.update();

    // Phase 25: update particle count + performance budget every frame
    this.particles?.update();

    // Phase 25: sync bullet trail emitter positions + cleanup inactive trails
    this.weaponManager?.updateBulletTrails();

    // Freeze gameplay during dialogue/cutscenes (enemies, weapons, timer, drops all pause)
    if (this.cutscenePlaying) {
      this._wasCutscenePlaying = true;
      // Zero player velocity so ship doesn't drift during cutscene
      if (this.player?.body) {
        this.player.body.setVelocity(0, 0);
        this.player.body.setAcceleration(0, 0);
      }
      updatePlayerBars(this);
      this.drawEnemyHealthBars();
      // Boss update MUST run during cutscenes — visibility watchdog + entry tweens
      if (this.boss) this.boss.updateAreaBoss(time, delta);
      return;
    }

    // Fire any queued upgrades when cutscene just ended (covers Boss.js + all cutscene endpoints)
    if (this._wasCutscenePlaying) {
      this._wasCutscenePlaying = false;
      const um = this.upgradeManager;
      if (um?._queuedWeaponSelection) {
        um._queuedWeaponSelection = false;
        this.time.delayedCall(300, () => um.triggerWeaponOnlySelection());
      } else if (um?._queuedLevelUp) {
        um._queuedLevelUp = false;
        this.time.delayedCall(300, () => um.triggerCardSelection());
      }
    }

    updatePlayerBars(this);
    handleInput(this, delta);
    updateExhaust(this, delta);
    updateAimIndicator(this);
    updatePlayerDamageState(this);
    this.updateAimAngle();

    // EMP hazard: skip weapon firing when disabled
    if (this.gameStarted && !this.weaponsDisabled) this.weaponManager.update(time, delta);

    const suspendWorldSystems = this.boss?.shouldSuspendWorldSystems?.() || false;
    // Also pause waves during gate approach (but don't dim background)
    const gateActive = !!this.boss?._figgyGate;
    if (!suspendWorldSystems && !gateActive) this.waveManager.update(time, delta);
    // Only dim background during active boss fight, never during gate approach
    this.bg?.setSuppressed?.(suspendWorldSystems);
    this.spaceStructureManager?.setSuppressed?.(suspendWorldSystems);

    // Totem proximity checks + visuals (after waveManager so spawn surge reads same frame)
    if (!suspendWorldSystems && this.totemManager) this.totemManager.update(time, delta);

    // Shrine proximity checks + visuals
    if (!suspendWorldSystems && this.shrineManager) this.shrineManager.update(time, delta);

    // Phase 21: Minimap overlay — only during active gameplay (not during countdown)
    if (this.gameStarted && this.minimapManager) this.minimapManager.update(time, delta);

    // Phase 27: Screen-edge enemy indicators (UIPOL-04) — arrows toward off-screen threats
    if (this.gameStarted) this.edgeIndicators?.update();

    this.boss.update(time, delta);
    // Phase 29: update boss containment arena visuals + boundary check
    if (this.bossArena) this.bossArena.update(time, delta);

    // Phase 31: update environmental hazards (asteroid storms, solar flares, etc.)
    if (!suspendWorldSystems) this.hazardManager?.update(time, delta);

    // Phase 32: update gravity wells (visuals, particles, player proximity physics)
    if (!suspendWorldSystems) this.gravityWellManager?.update(time, delta);

    // Phase 33: update debris fragments (rotation, lifetime, magnet collection)
    this.debrisManager?.update(time, delta);

    // Phase 33 Plan 02: update drone companions (orbit, firing, bullet movement)
    this.droneManager?.update(time, delta);

    // Phase 34: shield surf arc rendering, contact damage, knockback
    this.shieldSurfManager?.update(time, delta);

    // Phase 35: distress signal events (schedule, announce, protect, resolve)
    if (!suspendWorldSystems) this.distressManager?.update(time, delta);

    // Phase 35 Plan 02: companion formation following, auto-fire, health
    this.companionManager?.update(time, delta);

    // Phase 36: beacon network — level milestones, zone effects, pulsing visuals
    if (!suspendWorldSystems) this.beaconManager?.update(time, delta);

    // Phase 37: warp rift portals — pacing, visuals, edge indicators
    if (!suspendWorldSystems) this.warpRiftManager?.update(time, delta);

    // Phase 38: blackbox bounty — pickup, carry penalties, decode, death drops
    if (!suspendWorldSystems) this.blackboxManager?.update(time, delta);

    // Phase 39: weapon fusion — throttled max-level detection + prompt trigger
    this.weaponFusionManager?.update(time, delta);

    // Phase 40: time dilation field — enemy modifiers, attraction, dome rendering
    this.timeDilationManager?.update(time, delta);

    // ── Dynamic PointLight updates ──
    this.lightManager?.update(time, delta);

    // ── Space structure shadows ──
    if (!suspendWorldSystems) this.spaceStructureManager?.update(time, delta);

    // ── Performance monitoring ──
    this.perfMonitor?.update(time, delta);

    // ── GPU shader updates — gravity lensing + shield bubble ──
    if (this._gravityLensShader && this.gravityWellManager) {
      this._gravityLensShader.update(
        this.cameras.main,
        this.gravityWellManager.wells,
      );
    }
    if (this._shieldBubbleShader && this.shieldSurfManager?.level > 0) {
      const ssm = this.shieldSurfManager;
      this._shieldBubbleShader.setVisible(true);
      this._shieldBubbleShader.update(
        this.player.x, this.player.y,
        this.facingAngle ?? -Math.PI / 2,
        1.0, // shield HP normalised — always 1.0 when active
        ssm.getShieldRadius(),
        Math.PI * 0.6, // SHIELD_SURF.SHIELD_ARC_ANGLE (~108 degrees)
        ssm.ramActive,
        ssm.ramCooldownRemaining > 0,
      );
    } else if (this._shieldBubbleShader) {
      this._shieldBubbleShader.setVisible(false);
    }

    // Phase 37: check if player has entered a warp rift — stop frame processing on entry
    if (!suspendWorldSystems && this.warpRiftManager?.checkPlayerEntry(this.player.x, this.player.y)) return;

    this.enemies.getChildren().forEach((e) => {
      if (e.active && !this._freezeEnemies) this.waveManager.updateEnemy(e, time, delta);
    });

    // Separation forces — prevent enemy overlap (Survivor.io readability)
    this.waveManager.applySeparationForces(delta);

    // Shield recharge + HP regen
    this.updateShieldRecharge(delta);
    this.updateHPRegen(delta);

    // Ground drops
    if (this.groundDrops) {
      this.groundDrops.update(time, delta);
    }

    this.drawEnemyHealthBars();

    // Run timer + HUD updates
    this.runElapsed += delta;
    this.statLogger?.update(delta);
    this.hud.updateTimer(this.runElapsed);
    this.hud.updateKills(this.totalKills);
    this.hud.updateCredits(this.credits || 0);
    this.xpManager.update(time, delta);
    if (this.upgradeManager) {
      this.upgradeManager.updateVoidShield(delta);
    }
    if (this.hud.updateXPBar && this.xpManager) {
      this.hud.updateXPBar(this.xpManager.xp, this.xpManager.getThreshold(), this.xpManager.level);
    }

    // Enemy bullet glow — removed; CraftPix faction bullet sprites already have
    // sufficient visual presence at 0.18 scale. Graphics API rings were redundant.

    // Near miss + dodge meter removed

    // Kill streak bonus: fire rate boost
    this.killStreakBonus = Math.min(0.5, (this.killStreak || 0) * 0.025);

    // ── System discovery hints — one-time floating text tips ──────────────
    this._checkDiscoveryHints();
  }

  /**
   * Show one-time floating text hints when the player discovers key systems.
   * Each hint is gated by a boolean flag so it only fires once per run.
   */
  _checkDiscoveryHints() {
    const px = this.player?.x ?? 0;
    const py = this.player?.y ?? 0;

    // Beacon unlock hint — fires when player reaches level 5
    if (!this._hintBeaconShown && this.beaconManager && (this.xpManager?.level ?? 0) >= 5) {
      this._hintBeaconShown = true;
      this.showFloatingText(px, py - 80, 'BEACON UNLOCKED - Press V to place!', '#00ccff');
    }

    // Debris crafting hint — fires when 10+ debris fragments are in the world
    if (!this._hintDebrisShown && this.debrisManager && this.debrisManager.getDebrisCount() >= 10) {
      this._hintDebrisShown = true;
      this.showFloatingText(px, py - 80, 'DEBRIS: Collect 15 of same type to build a drone!', '#44ffcc');
    }
  }
}

// Module-level helper — plays shield break VFX without circular import
function _playShieldBreakVFX(scene, x, y) {
  const spr = scene.add.sprite(x, y, 'vfx_shield_break', 0)
    .setScale(0.35).setDepth(22).setBlendMode(Phaser.BlendModes.ADD);
  let f = 0;
  const t = scene.time.addEvent({
    delay: 45, loop: true,
    callback: () => { f++; if (f >= 9 || !spr.active) { t.remove(); if (spr.scene) spr.destroy(); return; } spr.setFrame(f); },
  });
}
