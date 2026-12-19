import { GAME, WORLD, SCORING, BEACON, TIME_DILATION } from "../config/constants.js";
import { MerchantShip } from "../entities/MerchantShip.js";
import { isScrapyardMerchantWave } from '../ui/ScrapyardPanel.js';
import { DebugLogger } from "./DebugLogger.js";
import { getRunStream } from './RunRngService.js';
import { expireWaveScopedBuffs } from './RunBuffService.js';
import { triggerVictory } from "../scenes/GameScenePlayer.js";
import {
  WAVE_CONFIGS,
  ENEMY_TYPES,
  WAVE_COUNT,
  BOSS_WAVES,
} from "../config/waves.js";
import { EVOLUTION_TRIGGERS } from "../config/shipEvolution.js";
import {
  fireAimedBullet,
  fireFormationLeaderBurst,
  fireDiveSpread,
  applySkirmisherAI,
  applyStrikerAI,
  applyOrbiterAI,
} from "../entities/EnemyBehaviors.js";

// Survivor.io: seamless transitions — no pause, no wave text
const CLEAR_PAUSE_MS = 0;
const ANNOUNCE_DURATION_MS = 0;

export function shouldOfferScrapyard({ wave, credits = 0, scrapyardAvailable = true, active = false } = {}) {
  const bossAbilityStop = [4, 8, 10].includes(Number(wave));
  return !!scrapyardAvailable && !active && isScrapyardMerchantWave(wave)
    && (Number(credits) >= 400 || bossAbilityStop);
}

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
  grunt: 0.06,
  zigzagger: 0.065,
  diver: 0.07,
  formation_leader: 0.08,
  bomber: 0.08,
  crimson: 0.07,
  sentinel: 0.065,
};
const DEFAULT_ENEMY_SCALE = 0.06;

// Separation force constants — prevents enemy overlap (Survivor.io readability)
// Bumped from 78/90 to reduce enemy clumping — wider repulsion zone + stronger push
const SEP_RADIUS = 110;
const SEP_RADIUS_SQ = SEP_RADIUS * SEP_RADIUS;
const MAX_SEP_FORCE = 140;

// Elite spawn chance (seeded) — bumped from 0.08 to ensure enough shooting threats
// since only elites fire (Survivor.io horde-rush style)
const ELITE_CHANCE = 0.12;

export class WaveManager {
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;
    this.cosmeticRandom = getRunStream(scene, 'waves/cosmetic');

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
    this._clearingScreen = false;

    // Kill-count pool — shuffled list of enemy types to spawn this wave
    this._spawnPool = [];
    this._spawnsRemaining = 0;

    // Totem spawn surge — TotemManager sets this to 3.0 during activation
    this._totemSpawnMultiplier = 1.0;

    // Misc
    this._lastDelta = 16;
    this.waveDamageTaken = false;

    // Back-compat: waveActive — DevTools and other code check this flag
    this.waveActive = false;
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  /**
   * Public alias called by ScrapyardPanel's close callback — starts the
   * next wave only after the shop has been dismissed.
   */
  scheduleNextWave() {
    this.startNextWave();
  }

  startNextWave() {
    this.currentWave++;
    this.waveDamageTaken = false;
    this.scene.statLogger?.logWaveEvent(this.currentWave, 'start', {
      isBoss: BOSS_WAVES.includes(this.currentWave),
      credits: this.scene.credits || 0,
    });

    DebugLogger.instance?.log('GAME', `Wave ${this.currentWave} STARTING — credits=${this.scene.credits} isBoss=${BOSS_WAVES.includes(this.currentWave)}`);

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
        this._updateSpawning(time);
        this._checkKillCountCompletion();
        break;

      case WaveState.CLEAR:
        this._updateClearPause(delta);
        break;

      // BOSS_ENTRY, BOSS_ACTIVE, VICTORY, IDLE: no per-frame logic needed
    }

    // Update treasure chests regardless of wave state (they persist across states)
    this.updateChests(time, delta);
  }

  getAliveCount() {
    return this.scene.enemies.getChildren().filter((e) => e.active).length;
  }

  /**
   * Pairwise separation — prevents enemy sprites from overlapping.
   * Optimized: squared distance check avoids sqrt for distant pairs.
   * At 150 enemies, ~11k pairs but most fail the cheap distSq check.
   */
  applySeparationForces(delta) {
    const enemies = this.scene.enemies.getChildren();
    const active = [];
    for (let i = 0; i < enemies.length; i++) {
      if (enemies[i].active) active.push(enemies[i]);
    }
    const n = active.length;
    if (n < 2) return;

    const dt = delta / 1000;
    for (let i = 0; i < n; i++) {
      let fx = 0, fy = 0;
      const ai = active[i];
      for (let j = i + 1; j < n; j++) {
        const aj = active[j];
        const dx = ai.x - aj.x;
        const dy = ai.y - aj.y;
        const distSq = dx * dx + dy * dy;
        // Cheap squared-distance check — skip sqrt for distant pairs
        if (distSq >= SEP_RADIUS_SQ || distSq < 0.01) continue;
        const dist = Math.sqrt(distSq);
        const force = (SEP_RADIUS - dist) / SEP_RADIUS;
        const nx = dx / dist;
        const ny = dy / dist;
        fx += nx * force;
        fy += ny * force;
        aj.x -= nx * force * MAX_SEP_FORCE * dt;
        aj.y -= ny * force * MAX_SEP_FORCE * dt;
      }
      ai.x += fx * MAX_SEP_FORCE * dt;
      ai.y += fy * MAX_SEP_FORCE * dt;
    }
  }

  markDamageTaken() {
    this.waveDamageTaken = true;
  }

  onEnemyRemoved() {
    // Kill-count check: if pool is empty and this was the last enemy, end wave.
    if (this.state === WaveState.ACTIVE) {
      this._checkKillCountCompletion();
    }
  }

  onBossDefeated() {
    // Award boss credit reward from config
    const config = WAVE_CONFIGS[this.currentWave - 1];
    if (config?.bossCredit) {
      this.scene.credits = (this.scene.credits || 0) + config.bossCredit;
      this.scene.statLogger?.logCredits(config.bossCredit, `boss_wave_${this.currentWave}`);
    }

    this._enterClear();
  }

  // ── State transitions ──────────────────────────────────────────────────────

  _enterAnnounce() {
    this.state = WaveState.ANNOUNCE;
    this.announceElapsed = 0;
    this.waveActive = true;

    const config = WAVE_CONFIGS[this.currentWave - 1];

    // Update HUD wave indicator
    this.scene.hud?.setWave?.(this.currentWave);

    // Background crossfade — cycle through all 4 VBG areas
    const w = this.currentWave;
    const areaKey = w <= 3 ? 1 : w <= 6 ? 2 : w <= 9 ? 3 : 4;
    this.scene.bg?.setTheme?.(areaKey);

    // Music phase — Survivor.io: cruise early, combat from wave 3+
    this.scene.audio?.setMusicPhase?.(this.currentWave <= 2 ? 'cruise' : 'combat');

    // Survivor.io: no visible wave announcements — continuous flow
    // Internal wave tracking still used for enemy type progression
  }

  _enterActive() {
    this.state = WaveState.ACTIVE;
    this.waveActive = true;
    this.waveElapsed = 0;
    this.spawnElapsed = 0;
    this._clearingScreen = false;

    const config = WAVE_CONFIGS[this.currentWave - 1];
    this._currentSpawnInterval = config.spawnInterval;
    this._buildSpawnPool(config);
  }

  /**
   * Build a shuffled pool from exact enemy counts.
   * Example: [{type:'grunt', count:40}] → array of 40 'grunt' strings, shuffled.
   * Spawner pops from this pool; wave ends when pool is empty AND no enemies alive.
   */
  _buildSpawnPool(config) {
    const pool = [];
    for (const entry of config.enemies) {
      for (let i = 0; i < entry.count; i++) {
        pool.push(entry.type);
      }
    }
    // Fisher-Yates shuffle using seeded random for reproducibility
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    this._spawnPool = pool;
    this._spawnsRemaining = pool.length;
  }

  _enterClear() {
    this.state = WaveState.CLEAR;
    this.clearElapsed = 0;
    this.waveActive = false;
    this._clearingScreen = false;

    expireWaveScopedBuffs(this.scene, this.currentWave);

    DebugLogger.instance?.log('GAME', `Wave ${this.currentWave} CLEARED — credits=${this.scene.credits} damage=${this.waveDamageTaken}`);
    this.scene.statLogger?.logWaveEvent(this.currentWave, 'clear', {
      credits: this.scene.credits || 0,
      damageTaken: this.waveDamageTaken,
    });

    // Wave-clear score bonus (500 × wave number)
    this.scene.scoreManager?.addWaveClear?.(this.currentWave);

    // Wave complete SFX for all waves
    this.scene.audio?.playWaveCompleteSFX?.();

    // Feature 6: XP Vacuum — magnetize ALL XP orbs in the world on wave clear
    // "VS magnet moment" — all orbs rush to player at once
    const orbs = this.scene.xpManager?.orbs;
    if (orbs) {
      for (let i = 0; i < orbs.length; i++) {
        orbs[i].magnetized = true;
      }
    }
    // Play vacuum sound (use existing magnet SFX if available)
    if (this.scene.cache?.audio?.exists('magnet_activate')) {
      this.scene.sound?.play('magnet_activate', { volume: 0.3 });
    }

    // Feature 2: Spawn treasure chests within camera viewport - REMOVED

    // Survivor.io: seamless transition — no pause, no shop, no wave text
    // Boss defeated gets a brief celebration, regular waves flow instantly
    const isBoss = BOSS_WAVES.includes(this.currentWave);
    if (isBoss) {
      this._showClearText('BOSS DEFEATED!');
      // Breathing room — let the player celebrate before scrapyard/next wave
      this.scene.time.delayedCall(3500, () => {
        if (!this.scene || this.scene.sys?.isDestroyed?.()) return;
        this._doPostWaveFlow();
      });
      return;
    }

    // Kick off the callback chain: merchant (if eligible) → evolution (if triggered) → next wave
    this._doPostWaveFlow();
  }

  // ── Feature 2: Treasure Chest spawning ──────────────────────────────────

  /**
   * Ensure the procedural chest texture exists (created once, reused for all chests).
   * Golden box with lid stripe and gem center — rendered to a reusable texture.
   */
  _ensureChestTexture() {
    if (this.scene.textures.exists('_treasure_chest')) return;

    const gfx = this.scene.make.graphics({ add: false });
    // Golden box body
    gfx.fillStyle(0xffcc00, 0.9);
    gfx.fillRoundedRect(0, 0, 30, 20, 4);
    // Darker lid line
    gfx.fillStyle(0xcc9900, 1);
    gfx.fillRect(0, 0, 30, 4);
    // Bright center gem
    gfx.fillStyle(0xffffff, 0.9);
    gfx.fillCircle(15, 10, 3);
    gfx.generateTexture('_treasure_chest', 30, 20);
    gfx.destroy();
  }

  /**
   * Ensure the light pillar texture exists (vertical gradient white→transparent).
   * Rendered once to a reusable canvas texture — stretched per-pillar via setDisplaySize.
   */
  _ensurePillarTexture() {
    if (this.scene.textures.exists('_light_pillar')) return;

    const w = 4;
    const h = 64;
    const gfx = this.scene.make.graphics({ add: false });
    // Vertical gradient: fully opaque white at bottom, fading to transparent at top
    for (let row = 0; row < h; row++) {
      const alpha = 1 - (row / h); // 1.0 at top (y=0) → 0 at bottom
      gfx.fillStyle(0xffffff, alpha);
      gfx.fillRect(0, row, w, 1);
    }
    gfx.generateTexture('_light_pillar', w, h);
    gfx.destroy();
  }

  /**
   * Spawn 1-3 treasure chests within the camera viewport on wave clear.
   * Each chest uses a reusable Image texture, plus a light pillar VFX beam and sparkle particles.
   */
  _spawnTreasureChests() {
    if (!this._chests) this._chests = [];
    this._ensureChestTexture();

    const cam = this.scene.cameras.main;
    const wv = cam.worldView;
    const count = 1 + Math.floor(this.random() * 3); // 1-3 chests

    for (let i = 0; i < count; i++) {
      // Random position within camera viewport (with padding)
      const cx = wv.x + 100 + this.random() * (wv.width - 200);
      const cy = wv.y + 100 + this.random() * (wv.height - 200);

      // Clamp to world bounds
      const x = Phaser.Math.Clamp(cx, 50, WORLD.WIDTH - 50);
      const y = Phaser.Math.Clamp(cy, 50, WORLD.HEIGHT - 50);

      // Chest Image — prefer craftpix bonus sprite for polished look, fallback to procedural
      const chestKey = this.scene.textures.exists('cp_bonus_rockets')
        ? 'cp_bonus_rockets' : '_treasure_chest';
      const chestImg = this.scene.add.image(x, y, chestKey);
      chestImg.setDepth(14);
      chestImg.setScrollFactor(1);
      // Scale craftpix bonus sprites down to chest-appropriate size (they're large source images)
      if (chestKey === 'cp_bonus_rockets') {
        chestImg.setDisplaySize(36, 36);
        chestImg.setTint(0xffdd44); // golden tint to reinforce "treasure" feel
      }

      // Light pillar — tall golden beam using a stretched Image with ADDITIVE blend.
      // Uses the soft particle texture stretched to a thin tall column for a clean glow effect.
      this._ensurePillarTexture();
      const pillar = this.scene.add.image(x, y - 500, '_light_pillar');
      pillar.setDepth(13);
      pillar.setScrollFactor(1);
      pillar.setDisplaySize(12, 1000); // thin tall beam
      pillar.setTint(0xffcc00);
      pillar.setAlpha(0.35);
      pillar.setBlendMode(Phaser.BlendModes.ADD); // additive glow — no hard edges

      // Sparkle particle effect using ParticleManager
      const sparkle = this.scene.particles?.continuous(x, y, {
        texture: 'particle_soft',
        lifespan: 800,
        speed: { min: 10, max: 40 },
        scale: { start: 0.3, end: 0 },
        alpha: { start: 0.8, end: 0 },
        tint: [0xffcc00, 0xffffff, 0xffdd44],
        frequency: 150,
        quantity: 1,
        angle: { min: 0, max: 360 },
      });
      if (sparkle) sparkle.setDepth(15);

      const chestObj = {
        x, y,
        gfx: chestImg,  // Image instead of Graphics — same interface for destroy/setAlpha
        pillar,
        sparkle,
        collected: false,
        spawnTime: this.scene.time.now,
        lifetime: 30000, // 30 seconds
      };

      this._chests.push(chestObj);
    }

    window.debugLog?.log('GAME', 'CHESTS_SPAWNED', { count });
  }

  /**
   * Update treasure chests — check collection, fade expired ones.
   * Called from the main update loop.
   */
  updateChests(time, _delta) {
    if (!this._chests || this._chests.length === 0) return;

    const player = this.scene.player;
    if (!player?.active) return;

    for (let i = this._chests.length - 1; i >= 0; i--) {
      const ch = this._chests[i];
      if (ch.collected) continue;

      // Check collection (60px radius)
      const dist = Math.hypot(player.x - ch.x, player.y - ch.y);
      if (dist < 60) {
        this._collectChest(ch);
        continue;
      }

      // Check expiry (30s lifetime)
      const age = time - ch.spawnTime;
      if (age > ch.lifetime) {
        this._destroyChest(ch);
        this._chests.splice(i, 1);
        continue;
      }

      // Fade out in last 5 seconds
      if (age > ch.lifetime - 5000) {
        const fadeAlpha = 1 - (age - (ch.lifetime - 5000)) / 5000;
        ch.gfx?.setAlpha(fadeAlpha);
        ch.pillar?.setAlpha(fadeAlpha);
      }
    }
  }

  /**
   * Collect a chest — apply random reward and clean up visuals.
   */
  _collectChest(chest) {
    chest.collected = true;

    // Pick a random reward
    const roll = this.random();
    const px = this.scene.player?.x ?? chest.x;
    const py = this.scene.player?.y ?? chest.y;

    if (roll < 0.25) {
      // +100 XP
      this.scene.xpManager?.addXP(60, 'treasureChest');
      this.scene.showFloatingText?.(px, py - 80, '+60 XP', '#44ffcc');
    } else if (roll < 0.45) {
      // Full HP heal
      const maxHP = this.scene.playerMaxHP || 100;
      this.scene.hp = maxHP;
      this.scene.cameraFX?.updateHealthVignette(this.scene.hp, maxHP);
      this.scene.showFloatingText?.(px, py - 80, 'FULL HEAL!', '#44ff66');
    } else if (roll < 0.65) {
      // Random weapon upgrade card
      this.scene.upgradeManager?.triggerWeaponOnlySelection?.();
      this.scene.showFloatingText?.(px, py - 80, 'WEAPON UPGRADE!', '#ff8800');
    } else if (roll < 0.85) {
      // 3x debris of random type
      if (this.scene.debrisManager) {
        for (let d = 0; d < 3; d++) {
          const dx = chest.x + (this.random() - 0.5) * 40;
          const dy = chest.y + (this.random() - 0.5) * 40;
          this.scene.debrisManager.spawnDebris?.(dx, dy);
        }
      }
      this.scene.showFloatingText?.(px, py - 80, '+3 DEBRIS!', '#cccccc');
    } else {
      // +1 beacon (if beacon system exists)
      if (this.scene.beaconManager) {
        this.scene.beaconManager._availableBeacons =
          (this.scene.beaconManager._availableBeacons || 0) + 1;
        this.scene.showFloatingText?.(px, py - 80, '+1 BEACON!', '#00ccff');
      } else {
        // Fallback: +50 XP
        this.scene.xpManager?.addXP(30, 'treasureChest');
        this.scene.showFloatingText?.(px, py - 80, '+30 XP', '#44ffcc');
      }
    }

    // Collection VFX
    this.scene.particles?.burst(chest.x, chest.y, {
      texture: 'particle_soft',
      count: 12,
      lifespan: 500,
      speed: { min: 50, max: 150 },
      scale: { start: 0.4, end: 0 },
      alpha: { start: 1, end: 0 },
      tint: [0xffcc00, 0xffffff],
      depth: 20,
    });

    this.scene.audio?.playWaveCompleteSFX?.();
    this._destroyChest(chest);

    window.debugLog?.log('GAME', 'CHEST_COLLECTED', { x: chest.x, y: chest.y });
  }

  /** Clean up chest visuals. */
  _destroyChest(chest) {
    if (chest.gfx?.scene) chest.gfx.destroy();
    if (chest.pillar?.scene) chest.pillar.destroy();
    if (chest.sparkle?.scene) {
      chest.sparkle.destroy();
      this.scene.particles?._untrack(chest.sparkle);
    }
    chest.gfx = null;
    chest.pillar = null;
    chest.sparkle = null;
  }

  _updateClearPause(_delta) {
    // No-op — post-wave flow is fully callback-driven from _doPostWaveFlow().
    // State remains CLEAR until startNextWave() is called via the callback chain.
  }

  /**
   * Callback-driven post-wave flow. Called once at the end of _enterClear().
   * Order: merchant (if eligible) → evolution (if triggered) → next wave.
   * At evolution waves the merchant opens first so the player can shop BEFORE
   * the nanobot upgrade screen appears.
   */
  _doPostWaveFlow() {
    const scene = this.scene;
    const hasCredits = (scene.credits || 0) >= 400;
    const scrapyard = scene.scrapyard;
    const targetLevel = EVOLUTION_TRIGGERS[this.currentWave];
    const isEvolutionWave = !!targetLevel;
    const merchantAvailable = shouldOfferScrapyard({
      wave: this.currentWave,
      credits: scene.credits,
      scrapyardAvailable: !!scrapyard,
      active: !!scrapyard?.active,
    });

    DebugLogger.instance?.log('GAME', `PostWaveFlow wave=${this.currentWave} credits=${scene.credits} hasCredits=${hasCredits} isEvolutionWave=${isEvolutionWave} scrapyardActive=${scrapyard?.active} merchantAvailable=${merchantAvailable} merchantShipActive=${this._merchantShip?._active}`);

    if (merchantAvailable) {
      // Lazy-create the merchant ship (persists across waves)
      if (!this._merchantShip) {
        this._merchantShip = new MerchantShip(scene);
      }
      DebugLogger.instance?.log('GAME', `Merchant ship entering — wave=${this.currentWave} shipActive=${this._merchantShip._active}`);
      // Arden flies in, opens the shop internally, then flies out — then we advance
      this._merchantShip.enter(this.currentWave, () => {
        DebugLogger.instance?.log('GAME', 'Merchant ship sequence complete — advancing');
        this._doEvolutionOrAdvance();
      });
    } else {
      DebugLogger.instance?.log('GAME', `Merchant SKIPPED wave=${this.currentWave} reason=${!hasCredits ? 'no-credits' : !scrapyard ? 'no-scrapyard' : 'scrapyard-active'}`);
      this._doEvolutionOrAdvance();
    }
  }

  /**
   * Second step of the post-wave callback chain.
   * Triggers ship evolution (with a callback to advance) if this is an
   * evolution wave; otherwise calls startNextWave() directly.
   */
  _doEvolutionOrAdvance() {
    const triggered = this.scene.shipEvolution?.checkEvolution(
      this.currentWave,
      () => {
        DebugLogger.instance?.log('GAME', `Evolution complete wave=${this.currentWave} — advancing to next wave`);
        this.startNextWave();
      },
    );
    DebugLogger.instance?.log('GAME', `EvolutionOrAdvance wave=${this.currentWave} evolutionTriggered=${!!triggered}`);
    if (!triggered) {
      this.startNextWave();
    }
  }

  _enterBossEntry() {
    this.state = WaveState.BOSS_ENTRY;
    this._clearingScreen = true;
    this.waveActive = false;

    // Cancel any stale boss wait timer from a previous skip
    if (this._bossWaitTimer) {
      this._bossWaitTimer.remove();
      this._bossWaitTimer = null;
    }

    // Stop spawning new enemies — let player clear remaining ones
    // Clear enemy bullets immediately for fairness
    this.scene.enemyBullets?.getChildren?.().forEach(b => {
      if (b.active) {
        b.setActive(false).setVisible(false);
        b.body.enable = false;
      }
    });

    // Show "CLEAR REMAINING ENEMIES" if any are alive
    const aliveCount = this.getAliveCount();
    if (aliveCount > 0) {
      this._showAnnounceText('CLEAR ALL ENEMIES!', false);
      // Poll until all enemies are dead, then spawn boss
      this._bossWaitTimer = this.scene.time.addEvent({
        delay: 200, loop: true,
        callback: () => {
          if (this.scene.isGameOver) { this._bossWaitTimer?.remove(); return; }
          if (this.getAliveCount() <= 0) {
            this._bossWaitTimer.remove();
            this._spawnBossSequence();
          }
        },
      });
    } else {
      this._spawnBossSequence();
    }
  }

  _spawnBossSequence() {
    console.log('[DEBUG] spawning boss sequence, wave:', this.currentWave);
    // Update HUD
    this.scene.hud?.setWave?.(this.currentWave);

    // Boss wave background
    const bossAreaKeys = { 4: 'boss_1', 8: 'boss_2', 12: 'boss_3' };
    const bossAreaKey = bossAreaKeys[this.currentWave];
    if (bossAreaKey !== undefined) this.scene.bg?.setTheme?.(bossAreaKey);

    // Boss music + voice
    this.scene.audio?.setMusicPhase?.('boss');
    this.scene.voice?.fireChatter?.('boss_entry');

    // Phase 22: choose random boss approach direction
    const config = WAVE_CONFIGS[this.currentWave - 1];
    const directions = ['top', 'bottom', 'left', 'right'];
    const direction = config?.boss === 'boss_01'
      ? 'top'
      : directions[Math.floor(this.random() * directions.length)];

    // Boss incoming announcement
    this._showAnnounceText('BOSS INCOMING', true);
    console.log(`[WaveManager] BOSS_ENTRY wave ${this.currentWave} — spawning boss in 1500ms (direction: ${direction})`);

    // Phase 22: show directional warning indicator during pre-spawn delay
    // GameScene stores BossManager as this.boss (not bossManager)
    this.scene.boss?._showWarningIndicator?.(direction);

    // Spawn boss after delay — pass direction for world-space positioning
    this.scene.time.delayedCall(1500, () => {
      if (!this.scene.isGameOver) {
        console.log(`[WaveManager] Spawning boss: ${config.boss} (HP: ${config.bossHP || 'N/A'})`);
        // Phase 22: pass direction as 4th arg (instant=false, direction for world-space spawn)
        this.scene.spawnBoss?.(config.boss, config.bossHP || 0, false, direction);
        this.state = WaveState.BOSS_ACTIVE;
      }
    });
  }

  _enterVictory() {
    if (this.state === WaveState.VICTORY || this._victoryDispatched) return false;
    this._victoryDispatched = true;
    this.state = WaveState.VICTORY;
    this.waveActive = false;
    triggerVictory(this.scene);
    return true;
  }

  destroy() {
    this._bossWaitTimer?.remove?.(false);
    this._bossWaitTimer = null;
    this._merchantShip?.destroy?.();
    this._merchantShip = null;
    this._spawnPool.length = 0;
    this.waveActive = false;
    this.scene = null;
  }

  // ── Wave timer (elapsed only — kill-count waves don't use time-based end) ──

  _updateWaveTimer(delta) {
    // Kept for back-compat (e.g. HUD setWaveTimer callers). Kill-count waves end
    // via _checkKillCountCompletion(), not elapsed time.
    this.waveElapsed += delta;
  }

  // ── Spawning ───────────────────────────────────────────────────────────────

  _updateSpawning(time) {
    if (this._clearingScreen) return;
    if (this._spawnPool.length === 0) return; // pool exhausted — wait for kill-count check

    this.spawnElapsed += this._lastDelta;

    const config = WAVE_CONFIGS[this.currentWave - 1];
    if (!config) return;

    // Density cap — hard limit to prevent FPS death spirals
    const MAX_ENEMIES_ALIVE = 150;
    if (this.getAliveCount() >= MAX_ENEMIES_ALIVE) return;

    // Spawn rate: totem/blackbox multipliers divide interval for surge effects
    const totemMult = this._totemSpawnMultiplier || 1.0;
    const bbMult = 1.0 + (this.scene.blackboxSpawnBonus || 0);
    const combinedMult = Math.min(totemMult * bbMult, 4.0);
    const effectiveInterval = this._currentSpawnInterval / combinedMult;

    if (this.spawnElapsed >= effectiveInterval) {
      this.spawnElapsed = 0;
      this._spawnNextFromPool(config, time);
    }
  }

  /**
   * Pop the next enemy type from the shuffled pool and spawn it.
   * Decrements _spawnsRemaining so the kill-count check can track progress.
   */
  _spawnNextFromPool(config, time) {
    if (this._spawnPool.length === 0) return;
    const enemyTypeName = this._spawnPool.pop();
    this._spawnsRemaining = this._spawnPool.length;
    this._spawnEnemyOfType(enemyTypeName, config, time);
  }

  /**
   * Kill-count completion check — wave ends when pool is exhausted AND all
   * spawned enemies have been killed (getAliveCount() === 0).
   */
  _checkKillCountCompletion() {
    if (this._spawnsRemaining === 0 && this._spawnPool.length === 0 && this.getAliveCount() === 0) {
      this._enterClear();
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
    ).setOrigin(0.5).setDepth(200).setScrollFactor(0);

    // Boss announcements always visible (1500ms); regular wave announcements use config
    const announceDur = isBoss ? 1500 : ANNOUNCE_DURATION_MS;

    // Scale-in entrance for boss announcement
    if (isBoss) {
      txt.setScale(0);
      this.scene.tweens.add({
        targets: txt, scaleX: 1, scaleY: 1,
        duration: 300, ease: 'Back.easeOut',
        onComplete: () => {
          this.scene.tweens.add({
            targets: txt, alpha: 0, y: txt.y - 60,
            delay: announceDur - 500, duration: 500,
            onComplete: () => txt.destroy(),
          });
        },
      });
      this.scene.cameras.main.shake(300, 0.01);
    } else {
      this.scene.tweens.add({
        targets: txt, alpha: 0, y: txt.y - 60,
        duration: announceDur,
        onComplete: () => txt.destroy(),
      });
    }

    // Boss icon removed — CraftPix pirate portrait doesn't fit the game's characters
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
    ).setOrigin(0.5).setDepth(200).setScrollFactor(0).setAlpha(0);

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

  /**
   * Pool-based spawn entry point — pops from shuffled enemy pool.
   * Applies beacon reduction before spawning.
   */
  _spawnEnemyOfType(enemyTypeName, config, time) {
    // Beacon zone spawn reduction — probabilistic skip
    if (this.scene.beaconSpawnReduction > 0 && this.random() < this.scene.beaconSpawnReduction) {
      // Skipped spawn: still consume the pool slot (enemy is "lost" to beacon suppression)
      return;
    }
    this.spawnEnemy(config, time, enemyTypeName);
  }

  spawnEnemy(config, time, enemyTypeName) {
    if (!enemyTypeName) {
      // Legacy fallback for external callers (e.g. swarm burst, totem)
      enemyTypeName = this._pickRandomEnemyType(config.enemies);
    }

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
    if (enemyTypeName === 'grunt' && this.random() < (config.contactRusherRatio || 0)) {
      enemy.setData('contactRusher', true);
    }

    // Elite check (seeded, 8% chance)
    const isElite = this.random() < ELITE_CHANCE;
    if (isElite) {
      hpValue = Math.round(hpValue * 2.5);
      speed = Math.round(speed * 1.3);
      // Cap elite speed — player must ALWAYS be able to outrun (90% of player speed max)
      const playerMaxSpeed = this.scene.playerSpeed || 240;
      speed = Math.min(speed, Math.round(playerMaxSpeed * 0.9));
      scale *= 1.4;
      enemy.setTint(0xffd700); // golden
      enemy.setData('isElite', true);
      this.scene.audio?.playEliteSpawn?.();

      // Elite spawn warning flash — Ludo sprite or Graphics fallback
      if (this.scene.textures.exists('vfx_elite_ring')) {
        const flash = this.scene.add.sprite(x, y, 'vfx_elite_ring', 0)
          .setScale(0.3).setDepth(15).setBlendMode(Phaser.BlendModes.ADD);
        let ef = 0;
        const et = this.scene.time.addEvent({
          delay: 55, loop: true,
          callback: () => {
            ef++;
            if (ef >= 9 || !flash.active) { et.remove(); if (flash.scene) flash.destroy(); return; }
            flash.setFrame(ef);
            flash.setScale(0.3 + ef * 0.09);
            flash.setAlpha(1 - ef / 9);
          },
        });
      } else {
        const flash = this.scene.add.graphics().setDepth(15);
        flash.lineStyle(3, 0xffd700, 1);
        flash.strokeCircle(x, y, 0);
        this.scene.tweens.add({
          targets: flash,
          scaleX: 2, scaleY: 2,
          alpha: 0,
          duration: 500,
          onComplete: () => flash.destroy(),
        });
      }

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
        const tint = GRUNT_TINTS[Math.floor(this.cosmeticRandom() * GRUNT_TINTS.length)];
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

    // Phase 36 Plan 02: beacon targeting — from wave 10+, 20% of enemies target nearest beacon
    if (this.currentWave >= BEACON.ENEMY_TARGET_WAVE &&
        this.random() < BEACON.ENEMY_TARGET_CHANCE) {
      enemy.setData('beaconTarget', true);
      enemy.setData('lastBeaconHitTime', 0); // throttle damage to once per second
    }
  }

  /**
   * Random enemy type picker — used by swarm burst, totem surges, and other
   * external callers that need a random type from the wave's enemy list.
   * Supports both {type, count} (new) and {type, weight} (legacy) formats.
   */
  _pickRandomEnemyType(enemies) {
    if (!enemies || enemies.length === 0) return 'grunt';
    // Use count as weight if weight is absent
    const totalWeight = enemies.reduce((sum, e) => sum + (e.weight ?? e.count ?? 1), 0);
    let roll = this.random() * totalWeight;
    for (const e of enemies) {
      roll -= (e.weight ?? e.count ?? 1);
      if (roll <= 0) return e.type;
    }
    return enemies[enemies.length - 1].type;
  }

  /** @deprecated Use _pickRandomEnemyType — kept for backward compatibility */
  pickEnemyType(enemies) {
    return this._pickRandomEnemyType(enemies);
  }

  getEdgeSpawnPosition() {
    // World-space spawning: enemies appear in a ring around the camera viewport,
    // not around (0,0). Adapts automatically to zoom changes (worldView resizes).
    const cam = this.scene.cameras.main;
    const wv = cam.worldView;
    const margin = 80;
    const roll = this.random();
    let x, y;

    if (roll < 0.25) {
      // Top edge — just above viewport
      x = wv.x + this.random() * wv.width;
      y = wv.y - margin;
    } else if (roll < 0.50) {
      // Bottom edge — just below viewport
      x = wv.x + this.random() * wv.width;
      y = wv.y + wv.height + margin;
    } else if (roll < 0.75) {
      // Left edge — just left of viewport
      x = wv.x - margin;
      y = wv.y + this.random() * wv.height;
    } else {
      // Right edge — just right of viewport
      x = wv.x + wv.width + margin;
      y = wv.y + this.random() * wv.height;
    }

    // Clamp to world bounds so enemies never spawn outside the map
    x = Phaser.Math.Clamp(x, 20, WORLD.WIDTH - 20);
    y = Phaser.Math.Clamp(y, 20, WORLD.HEIGHT - 20);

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

  updateEnemy(enemy, time, delta) {
    if (!enemy.active) return;
    const player = this.scene.player;
    if (!player?.active) return;

    const enemyType = enemy.getData('enemyType');
    const speed = enemy.getData('speed');
    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    const angle = Math.atan2(dy, dx);
    const elapsed = time - enemy.getData('spawnTime');
    let finalAngle = angle; // Initialize finalAngle with a default value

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

    // Phase 40: Time dilation field — enemies inside the field move at reduced speed
    const tdFactor = enemy.getData('timeDilationFactor') ?? 1.0;

    // Phase 36 Plan 02: beacon targeting — enemies with beaconTarget path toward nearest beacon
    if (enemy.getData('beaconTarget')) {
      const targetBeacon = this.scene.beaconManager?.getNearestBeacon(enemy.x, enemy.y);
      if (targetBeacon) {
        const bdx = targetBeacon.x - enemy.x;
        const bdy = targetBeacon.y - enemy.y;
        const bDist = Math.hypot(bdx, bdy);
        const bAngle = Math.atan2(bdy, bdx);

        if (!enemy.getData('_frozen')) {
          // Path toward beacon (apply time dilation factor)
          enemy.body.setVelocity(
            Math.cos(bAngle) * speed * slowFactor * tdFactor,
            Math.sin(bAngle) * speed * slowFactor * tdFactor,
          );
        }

        // Within 50px: deal damage to beacon (throttled to once per second)
        if (bDist < 50) {
          const lastHit = enemy.getData('lastBeaconHitTime') || 0;
          if (time - lastHit >= 1000) {
            enemy.setData('lastBeaconHitTime', time);
            // Base enemy damage: 1 HP per hit
            this.scene.beaconManager?.damageBeacon(targetBeacon, 1);
          }
        }

        // If target beacon is destroyed, clear targeting and resume normal pathing
        if (targetBeacon.isDestroyed) {
          enemy.setData('beaconTarget', false);
        } else {
          // Update rotation to face beacon, then skip to exhaust/firing section
          enemy.setRotation(bAngle + Math.PI / 2);
          // Jump to exhaust and firing (skip normal movement switch)
          this._updateEnemyExhaustAndFiring(enemy, time, enemyType, elapsed);
          return;
        }
      } else {
        // No active beacons left — resume normal player targeting
        enemy.setData('beaconTarget', false);
      }
    }

    // Frozen enemies: skip all movement — W32 FrostCross / W20 ArcDischarge stun
    if (enemy.getData('_frozen')) {
      if (enemy.body) enemy.body.setVelocity(0, 0);
      // Still update exhaust + rotation + firing below, but skip movement
    } else {
    // Homing movement per enemy type
    let finalAngle = angle;
    switch (enemyType) {
      case 'zigzagger': {
        finalAngle = applySkirmisherAI(this.scene, enemy, delta, player, speed, slowFactor, tdFactor);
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
              (dx / dist) * speed * slowFactor * tdFactor,
              (dy / dist) * speed * slowFactor * tdFactor,
            );
            // Only elite divers fire spread shots
            if (enemy.getData('isElite')) fireDiveSpread(this.scene, enemy);
            // 3C: Afterimage trail during lunge — 3 fading copies
            const sprKey = enemy.getData('spriteKey') || enemy.texture.key;
            if (this.scene.textures.exists(sprKey)) {
              for (let ai = 0; ai < 3; ai++) {
                const delay = ai * 60;
                this.scene.time.delayedCall(delay, () => {
                  if (!enemy.active) return;
                  const ghost = this.scene.add.image(enemy.x, enemy.y, sprKey)
                    .setScale(enemy.scaleX).setRotation(enemy.rotation)
                    .setAlpha(0.5 - ai * 0.15).setDepth(7).setTint(0xff6666);
                  this.scene.tweens.add({ targets: ghost, alpha: 0, duration: 300, onComplete: () => ghost.destroy() });
                });
              }
            }
          } else if (elapsed > 500) {
            enemy.setTint(0xff0000);
            const pulse = 1 + 0.15 * Math.sin(elapsed * 0.02);
            enemy.setScale((ENEMY_SCALES.diver || DEFAULT_ENEMY_SCALE) * pulse);
            enemy.body.setVelocity(Math.cos(angle) * 20 * slowFactor * tdFactor, Math.sin(angle) * 20 * slowFactor * tdFactor);
          } else {
            enemy.body.setVelocity(Math.cos(angle) * 40 * slowFactor * tdFactor, Math.sin(angle) * 40 * slowFactor * tdFactor);
          }
        } else {
          finalAngle = applyOrbiterAI(this.scene, enemy, delta, player, speed, slowFactor, tdFactor);
        }
        break;
      }
      case 'bomber': {
        const dist = Math.hypot(dx, dy);
        const state = enemy.getData('bomberState');
        finalAngle = angle;

        if (state === 'approach') {
          enemy.body.setVelocity(
            Math.cos(angle) * speed * slowFactor * tdFactor,
            Math.sin(angle) * speed * slowFactor * tdFactor,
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

          // 3E: Warning pulse VFX every 400ms during telegraph
          const lastWarn = enemy.getData('_lastWarnPulse') || 0;
          if (time - lastWarn >= 400 && this.scene.textures.exists('vfx_warning_pulse')) {
            enemy.setData('_lastWarnPulse', time);
            const wp = this.scene.add.sprite(enemy.x, enemy.y, 'vfx_warning_pulse', 0)
              .setScale(0.3).setDepth(14).setAlpha(0.7).setBlendMode(Phaser.BlendModes.ADD);
            let wf = 0;
            const wt = this.scene.time.addEvent({
              delay: 50, loop: true,
              callback: () => { wf++; if (wf >= 9 || !wp.active) { wt.remove(); if (wp.scene) wp.destroy(); return; } wp.setFrame(wf); wp.setScale(0.3 + wf * 0.06); wp.setAlpha(0.7 * (1 - wf / 9)); },
            });
          }

          if (tElapsed >= 1200) {
            enemy.setData('bomberState', 'detonate');
            this._bomberDetonate(enemy);
          }
        }
        break;
      }
      case 'formation_leader':
        enemy.body.setVelocity(
          Math.cos(angle) * speed * slowFactor * tdFactor,
          Math.sin(angle) * speed * slowFactor * tdFactor,
        );
        // 3D: Shield pulse — cyan ring every 3s when shielded
        if ((enemy.getData('shield') || 0) > 0) {
          const lastPulse = enemy.getData('_lastShieldPulse') || 0;
          if (time - lastPulse >= 3000) {
            enemy.setData('_lastShieldPulse', time);
            if (this.scene.textures.exists('vfx_elite_ring')) {
              const ring = this.scene.add.sprite(enemy.x, enemy.y, 'vfx_elite_ring', 0)
                .setScale(0.15).setDepth(14).setAlpha(0.6).setTint(0x44ddff).setBlendMode(Phaser.BlendModes.ADD);
              let rf = 0;
              const rt = this.scene.time.addEvent({
                delay: 55, loop: true,
                callback: () => { rf++; if (rf >= 9 || !ring.active) { rt.remove(); if (ring.scene) ring.destroy(); return; } ring.setFrame(rf); ring.setScale(0.15 + rf * 0.04); ring.setAlpha(0.6 * (1 - rf / 9)); },
              });
            }
          }
        }
        break;
      case 'sentinel': {
        // 3A: Cloaking — fade to 0.15 alpha after 2s, decloak within 200px of player
        const distToPlayer = Math.hypot(dx, dy);
        const cloaked = enemy.getData('_cloaked') || false;
        if (!cloaked && elapsed > 2000 && distToPlayer > 200) {
          enemy.setData('_cloaked', true);
          this.scene.tweens.add({ targets: enemy, alpha: 0.15, duration: 500 });
          if (this.scene.textures.exists('vfx_cloak_shimmer')) {
            const cs = this.scene.add.sprite(enemy.x, enemy.y, 'vfx_cloak_shimmer', 0)
              .setScale(0.15).setDepth(14).setBlendMode(Phaser.BlendModes.ADD);
            let cf = 0;
            const ct = this.scene.time.addEvent({ delay: 50, loop: true, callback: () => { cf++; if (cf >= 9 || !cs.active) { ct.remove(); if (cs.scene) cs.destroy(); return; } cs.setFrame(cf); } });
          }
        } else if (cloaked && distToPlayer <= 200) {
          enemy.setData('_cloaked', false);
          this.scene.tweens.add({ targets: enemy, alpha: 1, duration: 300 });
          if (this.scene.textures.exists('vfx_cloak_shimmer')) {
            const cs2 = this.scene.add.sprite(enemy.x, enemy.y, 'vfx_cloak_shimmer', 0)
              .setScale(0.15).setDepth(14).setBlendMode(Phaser.BlendModes.ADD);
            let cf2 = 0;
            const ct2 = this.scene.time.addEvent({ delay: 50, loop: true, callback: () => { cf2++; if (cf2 >= 9 || !cs2.active) { ct2.remove(); if (cs2.scene) cs2.destroy(); return; } cs2.setFrame(cf2); } });
          }
        }
        finalAngle = applyStrikerAI(this.scene, enemy, delta, player, speed, slowFactor, tdFactor);
        break;
      }
      case 'crimson': {
        // 3B: Phase shift — teleport every 4s
        const lastPhase = enemy.getData('_lastPhaseShift') || enemy.getData('spawnTime');
        if (time - lastPhase >= 4000 && !enemy.getData('_phasing')) {
          enemy.setData('_phasing', true);
          enemy.setData('_lastPhaseShift', time);
          // Departure VFX
          if (this.scene.textures.exists('vfx_phase_shift')) {
            const ps = this.scene.add.sprite(enemy.x, enemy.y, 'vfx_phase_shift', 0)
              .setScale(0.2).setDepth(14).setBlendMode(Phaser.BlendModes.ADD);
            let pf = 0;
            const pt = this.scene.time.addEvent({ delay: 45, loop: true, callback: () => { pf++; if (pf >= 9 || !ps.active) { pt.remove(); if (ps.scene) ps.destroy(); return; } ps.setFrame(pf); } });
          }
          // Disappear
          enemy.setAlpha(0);
          if (enemy.body) enemy.body.enable = false;
          // Reappear after 600ms at random position near player
          this.scene.time.delayedCall(600, () => {
            if (!enemy.active) return;
            const rAngle = this.random() * Math.PI * 2;
            const rDist = 200 + this.random() * 200;
            const px = this.scene.player?.x || WORLD.CENTER_X;
            const py = this.scene.player?.y || WORLD.CENTER_Y;
            enemy.setPosition(
              Phaser.Math.Clamp(px + Math.cos(rAngle) * rDist, 40, WORLD.WIDTH - 40),
              Phaser.Math.Clamp(py + Math.sin(rAngle) * rDist, 40, WORLD.HEIGHT - 40),
            );
            enemy.setAlpha(1);
            if (enemy.body) enemy.body.enable = true;
            enemy.setData('_phasing', false);
            // Arrival VFX
            if (this.scene.textures.exists('vfx_phase_shift')) {
              const ps2 = this.scene.add.sprite(enemy.x, enemy.y, 'vfx_phase_shift', 0)
                .setScale(0.2).setDepth(14).setBlendMode(Phaser.BlendModes.ADD);
              let pf2 = 0;
              const pt2 = this.scene.time.addEvent({ delay: 45, loop: true, callback: () => { pf2++; if (pf2 >= 9 || !ps2.active) { pt2.remove(); if (ps2.scene) ps2.destroy(); return; } ps2.setFrame(pf2); } });
            }
          });
        }
        if (!enemy.getData('_phasing')) {
          finalAngle = applyStrikerAI(this.scene, enemy, delta, player, speed, slowFactor, tdFactor);
        }
        break;
      }
      default:
        // Grunt: pure homing (or contact rush)
        finalAngle = angle;
        enemy.body.setVelocity(
          Math.cos(angle) * speed * slowFactor * tdFactor,
          Math.sin(angle) * speed * slowFactor * tdFactor,
        );
        break;
    }
    } // end frozen else

    // Rotate sprite to face movement direction
    enemy.setRotation(finalAngle + Math.PI / 2);

    // Exhaust, firing, and safety cleanup (shared with beacon-targeting enemies)
    this._updateEnemyExhaustAndFiring(enemy, time, enemyType, elapsed);
  }

  /**
   * Update exhaust sprite, firing logic, and safety cleanup for an enemy.
   * Extracted as a shared helper so beacon-targeting enemies can also call it.
   */
  _updateEnemyExhaustAndFiring(enemy, time, enemyType, _elapsed) {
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

    // Firing logic — only fire when reasonably on-screen (camera-relative)
    const wv = this.scene.cameras.main.worldView;
    const onScreen =
      enemy.x > wv.x - 40 &&
      enemy.x < wv.x + wv.width + 40 &&
      enemy.y > wv.y - 40 &&
      enemy.y < wv.y + wv.height + 40;

    // Pressure pass: elites still matter most, but late-run faction identities need
    // more than pure body-blocking. Formation leaders and sentinels now fire even
    // when not elite so waves gain readable ranged pressure.
    const canFire = enemy.getData('isElite') || enemyType === 'formation_leader' || enemyType === 'sentinel' || enemyType === 'zigzagger';
    if (onScreen && canFire && !this.scene._empEnemyDisabled) {
      const fireRate = enemy.getData('fireRate');
      const lastFire = enemy.getData('lastFireTime');
      // Phase 40: Time dilation doubles fire interval (50% fire rate) inside field
      const tdFireFactor = enemy.getData('timeDilationFactor') ?? 1.0;
      const effectiveFireRate = fireRate * (tdFireFactor < 1.0 ? TIME_DILATION.ENEMY_FIRE_FACTOR : 1.0);
      if (time - lastFire > effectiveFireRate) {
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

    // Safety cleanup: return enemies that wander far from the visible viewport
    // to the pool instead of destroying them (destroy() removes from the group
    // permanently and prevents recycling — see code-quality audit F2).
    if (
      enemy.x < wv.x - 600 ||
      enemy.x > wv.x + wv.width + 600 ||
      enemy.y < wv.y - 600 ||
      enemy.y > wv.y + wv.height + 600
    ) {
      const marginExh = enemy.getData('exhaustSprite');
      if (marginExh) marginExh.destroy();
      if (enemy.body) enemy.body.enable = false;
      this.scene.enemies.killAndHide(enemy);
      this.onEnemyRemoved();
    }
  }

  _bomberDetonate(enemy) {
    const scene = this.scene;
    const x = enemy.x;
    const y = enemy.y;
    const radius = 180;

    // Return the bomber to the pool — clean up exhaust sprite first.
    // Using killAndHide (not destroy) to keep the sprite recyclable — see
    // code-quality audit F2.
    const bomberExh = enemy.getData('exhaustSprite');
    if (bomberExh) { bomberExh.destroy(); enemy.setData('exhaustSprite', null); }
    scene.explosions.play(x, y, 'cp_enem_expl', 8, 0.15);
    if (enemy.body) enemy.body.enable = false;
    scene.enemies.killAndHide(enemy);
    this.onEnemyRemoved();

    // Visual-only explosion (bomber detonation does NOT damage other enemies)
    scene.cameras.main.shake(300, 0.01);
    scene.audio?.playBombDetonate?.();

    // Expanding ring visual
    if (scene.textures.exists('vfx_bomb_shockwave')) {
      const ring = scene.add.sprite(x, y, 'vfx_bomb_shockwave', 0)
        .setScale(0.15).setDepth(300).setBlendMode(Phaser.BlendModes.ADD);
      let sf = 0;
      const st = scene.time.addEvent({
        delay: 30, loop: true,
        callback: () => {
          sf++;
          if (sf >= 16 || !ring.active) { st.remove(); if (ring.scene) ring.destroy(); return; }
          ring.setFrame(sf);
          ring.setScale(0.15 + sf * 0.05);
          ring.setAlpha(1 - sf / 16);
        },
      });
    }

    // Damage player only if within AoE
    if (scene.player?.active) {
      const pDist = Math.hypot(scene.player.x - x, scene.player.y - y);
      if (pDist < radius) {
        scene.damagePlayer(25, 'bomberAoE'); // bomber AoE damage
      }
    }
  }
}
