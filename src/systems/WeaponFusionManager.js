/**
 * WeaponFusionManager — Phase 39 Weapon Fusion System.
 *
 * Detects when 2+ weapons reach max level, shows a fusion selection prompt,
 * runs a fusion algorithm to blend weapon properties, generates a procedural name,
 * and creates a FusedWeapon instance that replaces both parents.
 *
 * Maximum 2 fusions per run. Fused weapons can level 3 more times via upgrade cards.
 */

import { GAME } from '../config/constants.js';
import { WEAPON_CONFIGS } from '../config/weapons.js';
import { FusedWeapon } from '../weapons/FusedWeapon.js';
import { DebugLogger } from './DebugLogger.js';
import { PauseReason } from './PauseManager.js';
import { getRunStream } from './RunRngService.js';

// Special effects map — each weapon category implies a default special
const WEAPON_SPECIAL_MAP = {
  W01: 'splash',    // PulseRing L4 has splash
  W06: 'homing',    // TrackerBolts are homing
  W10: 'pierce',    // Railgun pierces
  W20: 'chain',     // ArcDischarge chains
  W32: 'freeze',    // FrostPulse freezes
  W18: 'bounce',    // RicochetRound bounces
  W34: 'burn',      // InfernoTrail burns
  W28: 'burn',      // NovaBomb burn zones
  W14: 'splash',    // PlasmaWhip melee arc
  W23: 'pierce',    // OrbitalDrones default
};

export class WeaponFusionManager {
  constructor(scene) {
    this.scene = scene;
    this.random = getRunStream(scene, 'fusion/gameplay');
    this.devRandom = getRunStream(scene, 'dev/fusion');
    this._fusionCount = 0;
    this._maxFusions = 2;
    this._fusionLog = [];
    this._promptActive = false;
    this._checkInterval = 2000; // ms between max-level checks
    this._lastCheck = 0;
    this._fusedWeapons = new Map(); // fusedId -> FusedWeapon instance
    this._selectedWeapons = [];
    this._promptContainer = null;
    this._fusedUpgrades = []; // synthetic upgrade entries for fused weapons
  }

  // ── Update loop (throttled check) ──────────────────────────────────────────

  update(time, delta) {
    // Throttle to avoid per-frame overhead
    if (time - this._lastCheck < this._checkInterval) return;
    this._lastCheck = time;

    // Skip if prompt is active, game paused, or fusion cap reached
    if (this._promptActive) return;
    if (this.scene.upgradePaused) return;
    if (this._fusionCount >= this._maxFusions) return;

    // Defer when a boss encounter is imminent or active — the fusion modal
    // would otherwise block the player just as they're about to engage a boss
    // gate (playtest 2026-04-24: "I crashed here just before being able to
    // enter the Jewelgate"). Re-checks every _checkInterval so fusion pops
    // up naturally after the boss fight ends.
    if (this.scene.boss?.active) return;
    if (this.scene.boss?._figgyGate) return;
    if (this.scene.boss?._figgyArena) return;

    this._checkForFusionCandidates();
  }

  // ── Candidate detection ────────────────────────────────────────────────────

  _checkForFusionCandidates() {
    const upgradeManager = this.scene.upgradeManager;
    if (!upgradeManager?.weaponSlots) return;

    const maxLv = this.scene.shipEvolution?.getWeaponMaxLevel() ?? 4;

    // Collect weapon IDs at max level, excluding already-fused weapons
    const candidates = [];
    for (const [weaponId, level] of upgradeManager.weaponSlots) {
      if (level >= maxLv && !weaponId.startsWith('FUSED_')) {
        candidates.push(weaponId);
      }
    }

    if (candidates.length >= 2 && this._fusionCount < this._maxFusions) {
      // SFX: fusion available prompt sound
      if (this.scene.sound?.get('fusion_ready')) {
        this.scene.sound.play('fusion_ready', { volume: 0.5 });
      }
      this._showFusionPrompt(candidates);
    }
  }

  // ── Fusion prompt UI ───────────────────────────────────────────────────────

  _showFusionPrompt(candidates) {
    this._promptActive = true;
    this._selectedWeapons = [];

    // Pause game (same pattern as UpgradeManager.triggerCardSelection)
    this._pauseToken = this.scene.pauseManager?.acquire(PauseReason.MODAL) ?? null;
    if (!this._pauseToken) {
      this._promptActive = false;
      return;
    }

    const container = this.scene.add.container(0, 0).setDepth(500).setScrollFactor(0);
    this._promptContainer = container;

    // Dark overlay
    const overlay = this.scene.add.rectangle(
      GAME.WIDTH / 2, GAME.HEIGHT / 2,
      GAME.WIDTH, GAME.HEIGHT,
      0x000000, 0.7
    ).setOrigin(0.5);
    container.add(overlay);

    // Title
    const title = this.scene.add.text(GAME.WIDTH / 2, 120, 'FUSION AVAILABLE', {
      fontFamily: 'Arial',
      fontSize: '48px',
      color: '#FFD700',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 6,
    }).setOrigin(0.5);
    container.add(title);

    // Subtitle
    const subtitle = this.scene.add.text(GAME.WIDTH / 2, 180, 'Select two weapons to fuse', {
      fontFamily: 'Arial',
      fontSize: '24px',
      color: '#ffffff',
      stroke: '#000000',
      strokeThickness: 3,
    }).setOrigin(0.5);
    container.add(subtitle);

    // Fusion count indicator
    const countText = this.scene.add.text(GAME.WIDTH / 2, 215, `Fusions: ${this._fusionCount}/${this._maxFusions}`, {
      fontFamily: 'Arial',
      fontSize: '18px',
      color: '#aaaaaa',
      stroke: '#000000',
      strokeThickness: 2,
    }).setOrigin(0.5);
    container.add(countText);

    // Weapon cards — arranged horizontally centered
    const cardWidth = 180;
    const cardHeight = 200;
    const cardGap = 20;
    const totalWidth = candidates.length * cardWidth + (candidates.length - 1) * cardGap;
    const startX = (GAME.WIDTH - totalWidth) / 2 + cardWidth / 2;
    const cardY = 380;

    this._cardHighlights = [];

    candidates.forEach((weaponId, idx) => {
      const config = WEAPON_CONFIGS[weaponId] || { name: weaponId, glowColor: 0xffffff };
      const cx = startX + idx * (cardWidth + cardGap);

      // Card background
      const cardBg = this.scene.add.rectangle(cx, cardY, cardWidth, cardHeight, 0x1a1a2e, 0.9)
        .setOrigin(0.5).setStrokeStyle(3, config.glowColor || 0x888888);
      container.add(cardBg);

      // Highlight border (hidden initially)
      const highlight = this.scene.add.rectangle(cx, cardY, cardWidth + 8, cardHeight + 8, 0x000000, 0)
        .setOrigin(0.5).setStrokeStyle(5, 0xFFD700).setVisible(false);
      container.add(highlight);
      this._cardHighlights.push(highlight);

      // Weapon name
      const nameText = this.scene.add.text(cx, cardY - 50, config.name, {
        fontFamily: 'Arial',
        fontSize: '20px',
        color: '#ffffff',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 3,
        wordWrap: { width: cardWidth - 20 },
        align: 'center',
      }).setOrigin(0.5);
      container.add(nameText);

      // Colour swatch showing weapon glow
      const swatch = this.scene.add.rectangle(cx, cardY, 40, 40, config.glowColor || 0xffffff, 0.8)
        .setOrigin(0.5);
      container.add(swatch);

      // MAX badge
      const maxBadge = this.scene.add.text(cx, cardY + 50, 'MAX', {
        fontFamily: 'Arial',
        fontSize: '16px',
        color: '#FFD700',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 2,
      }).setOrigin(0.5);
      container.add(maxBadge);

      // Number key label
      const keyLabel = this.scene.add.text(cx, cardY + 80, `[${idx + 1}]`, {
        fontFamily: 'Arial',
        fontSize: '14px',
        color: '#888888',
        stroke: '#000000',
        strokeThickness: 1,
      }).setOrigin(0.5);
      container.add(keyLabel);

      // Make card interactive
      cardBg.setInteractive({ useHandCursor: true });
      cardBg.on('pointerdown', () => {
        this._toggleWeaponSelection(weaponId, idx);
      });
    });

    // FUSE button (hidden until 2 selected)
    this._fuseButton = this.scene.add.text(GAME.WIDTH / 2, 550, 'FUSE', {
      fontFamily: 'Arial',
      fontSize: '36px',
      color: '#000000',
      fontStyle: 'bold',
      backgroundColor: '#FFD700',
      padding: { x: 40, y: 15 },
    }).setOrigin(0.5).setVisible(false).setInteractive({ useHandCursor: true });
    this._fuseButton.on('pointerdown', () => {
      if (this._selectedWeapons.length === 2) {
        this._executeFusion(this._selectedWeapons[0], this._selectedWeapons[1]);
      }
    });
    container.add(this._fuseButton);

    // SKIP button — prominently placed and clearly labeled so players who don't
    // want to engage with fusion can dismiss it (playtest 2026-04-24: user didn't
    // know what fusion was and felt blocked).
    const skipButton = this.scene.add.text(GAME.WIDTH / 2, GAME.HEIGHT - 110, 'SKIP (Press Esc or click)', {
      fontFamily: 'Arial',
      fontSize: '28px',
      color: '#ffffff',
      fontStyle: 'bold',
      backgroundColor: '#552222',
      padding: { x: 28, y: 14 },
      stroke: '#000000',
      strokeThickness: 3,
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    skipButton.on('pointerdown', () => {
      this._closePrompt();
    });
    container.add(skipButton);

    // Keyboard shortcuts — store handler ref for proper cleanup
    this._keyHandlerFn = (event) => {
      if (!this._promptActive) return;
      // Number keys 1-9 toggle selection
      const numKey = parseInt(event.key);
      if (!isNaN(numKey) && numKey >= 1 && numKey <= candidates.length) {
        this._toggleWeaponSelection(candidates[numKey - 1], numKey - 1);
      }
      // Enter to fuse
      if (event.key === 'Enter' && this._selectedWeapons.length === 2) {
        this._executeFusion(this._selectedWeapons[0], this._selectedWeapons[1]);
      }
      // Escape to skip
      if (event.key === 'Escape') {
        this._closePrompt();
      }
    };
    this.scene.input.keyboard.on('keydown', this._keyHandlerFn);
  }

  _toggleWeaponSelection(weaponId, cardIndex) {
    const idx = this._selectedWeapons.indexOf(weaponId);
    if (idx >= 0) {
      // Deselect
      this._selectedWeapons.splice(idx, 1);
      if (this._cardHighlights[cardIndex]) {
        this._cardHighlights[cardIndex].setVisible(false);
      }
    } else {
      // Select (max 2)
      if (this._selectedWeapons.length >= 2) return;
      this._selectedWeapons.push(weaponId);
      if (this._cardHighlights[cardIndex]) {
        this._cardHighlights[cardIndex].setVisible(true);
      }
    }

    // Show/hide FUSE button
    if (this._fuseButton) {
      this._fuseButton.setVisible(this._selectedWeapons.length === 2);
    }
  }

  // ── Fusion execution ───────────────────────────────────────────────────────

  _executeFusion(weaponIdA, weaponIdB) {
    const configA = WEAPON_CONFIGS[weaponIdA] || { name: weaponIdA, glowColor: 0xffffff };
    const configB = WEAPON_CONFIGS[weaponIdB] || { name: weaponIdB, glowColor: 0xffffff };

    // Get weapon instances for stat reading
    const weaponA = this.scene.weaponManager?.weapons?.get(weaponIdA);
    const weaponB = this.scene.weaponManager?.weapons?.get(weaponIdB);

    // Run fusion algorithm
    const fusionStats = this._calculateFusionStats(
      weaponA, configA, weaponIdA,
      weaponB, configB, weaponIdB,
    );

    // Generate procedural name
    const fusedName = this._generateFusionName(configA.name, configB.name);
    fusionStats.name = fusedName;
    fusionStats.parentIdA = weaponIdA;
    fusionStats.parentIdB = weaponIdB;

    // Generate unique fused weapon ID
    const fusedId = `FUSED_${weaponIdA}_${weaponIdB}_${this._fusionCount}`;

    // Create FusedWeapon instance
    const fusedWeapon = new FusedWeapon(
      this.scene,
      this.scene.weaponManager,
      fusedId,
      fusionStats,
    );
    fusedWeapon.onCreate();
    fusedWeapon.setLevel(1);

    // Remove both parent weapons from WeaponManager
    this.scene.weaponManager?.removeWeapon(weaponIdA);
    this.scene.weaponManager?.removeWeapon(weaponIdB);

    // Remove from UpgradeManager tracking
    const um = this.scene.upgradeManager;
    if (um) {
      um.weaponSlots.delete(weaponIdA);
      um.weaponSlots.delete(weaponIdB);
      um.ownedUpgrades.delete(weaponIdA);
      um.ownedUpgrades.delete(weaponIdB);
      um.reconcileSynergies?.({ silent: true });

      // Register fused weapon in both maps
      um.weaponSlots.set(fusedId, 1);
      um.ownedUpgrades.set(fusedId, 1);
    }

    // Register directly in WeaponManager.weapons Map
    this.scene.weaponManager?.weapons?.set(fusedId, fusedWeapon);
    this._fusedWeapons.set(fusedId, fusedWeapon);

    // Register synthetic upgrade entry so fused weapon can appear in upgrade card pool
    this._registerFusedUpgrade(fusedId, fusedName, fusionStats);

    // Increment fusion count
    this._fusionCount++;

    // Calculate strength assessment (DPS comparison with parents)
    const { strengthAssessment, dpsRatio } = this._assessFusionStrength(
      fusionStats, weaponA, weaponB,
    );

    // Log to DebugLogger with DPS ratio
    DebugLogger.instance?.log('FUSION',
      `[WeaponFusion] Fusion #${this._fusionCount} "${fusedName}" assessed as ${strengthAssessment} ` +
      `(DPS ratio: ${dpsRatio.toFixed(2)}x) — ` +
      `dmg=${fusionStats.damagePerHit}, rate=${fusionStats.fireRate}, ` +
      `count=${fusionStats.projectileCount}`);

    // Store in fusion log for metrics (includes strength assessment for game-metrics.json)
    this._fusionLog.push({
      fusionNumber: this._fusionCount,
      parentA: { id: weaponIdA, name: configA.name },
      parentB: { id: weaponIdB, name: configB.name },
      fusedName,
      fusedId,
      fusedStats: {
        damage: fusionStats.damagePerHit,
        fireRate: fusionStats.fireRate,
        projectileCount: fusionStats.projectileCount,
        pattern: fusionStats.pattern,
        specialEffect: fusionStats.specialEffect,
      },
      strengthAssessment,
      dpsRatio,
      timestamp: Date.now(),
    });

    // SFX: fusion merge sound
    if (this.scene.sound?.get('fusion_merge')) {
      this.scene.sound.play('fusion_merge', { volume: 0.5 });
    }

    // Close prompt
    this._closePrompt();

    // Celebration effects
    this._playCelebration(fusedName);
  }

  // ── Fusion algorithm ───────────────────────────────────────────────────────

  _calculateFusionStats(weaponA, configA, idA, weaponB, configB, idB) {
    // Read per-level stats from weapon instances (at max level index)
    const maxIdxA = weaponA ? Math.max(0, weaponA.level - 1) : 3;
    const maxIdxB = weaponB ? Math.max(0, weaponB.level - 1) : 3;

    const dmgA = weaponA?._damages?.[maxIdxA] ?? 30;
    const dmgB = weaponB?._damages?.[maxIdxB] ?? 30;
    const intervalA = weaponA?._intervals?.[maxIdxA] ?? 1000;
    const intervalB = weaponB?._intervals?.[maxIdxB] ?? 1000;
    const countA = weaponA?._counts?.[maxIdxA] ?? 1;
    const countB = weaponB?._counts?.[maxIdxB] ?? 1;

    // Damage: averaged with 1.3x fusion bonus
    const damagePerHit = Math.round((dmgA + dmgB) / 2 * 1.3);

    // Fire rate: faster of the two, 10% bonus
    const fireRate = Math.round(Math.min(intervalA, intervalB) * 0.9);

    // Projectile count: sum of both (capped at 20)
    const projectileCount = Math.min(countA + countB, 20);

    // Primary weapon is the faster-firing one (for projectile style inheritance)
    const primaryWeaponId = intervalA <= intervalB ? idA : idB;

    // Pattern blending
    const catA = configA.category || 'omnidirectional';
    const catB = configB.category || 'omnidirectional';
    const pattern = this._blendPatterns(catA, catB);

    // Special effect: randomly pick from either parent
    const specialA = WEAPON_SPECIAL_MAP[idA] || null;
    const specialB = WEAPON_SPECIAL_MAP[idB] || null;
    let specialEffect;
    if (specialA && specialB) {
      specialEffect = this.random() < 0.5 ? specialA : specialB;
    } else {
      specialEffect = specialA || specialB || 'pierce'; // default fallback
    }

    // Glow colors from both parents
    const glowColorA = configA.glowColor || 0xffffff;
    const glowColorB = configB.glowColor || 0xffffff;

    return {
      damagePerHit,
      fireRate,
      projectileCount,
      pattern,
      specialEffect,
      glowColorA,
      glowColorB,
      primaryWeaponId,
    };
  }

  /**
   * Blend two weapon categories into a firing pattern.
   * - If one is omnidirectional and the other facing-direction -> spiral
   * - Both same category -> intensified version
   * - Otherwise -> the more aggressive pattern
   */
  _blendPatterns(catA, catB) {
    const omni = ['omnidirectional', 'orbital'];
    const directional = ['facing-direction', 'movement'];
    const isOmniA = omni.includes(catA);
    const isOmniB = omni.includes(catB);
    const isDirA = directional.includes(catA);
    const isDirB = directional.includes(catB);

    // Mixed omni + directional = spiral
    if ((isOmniA && isDirB) || (isDirA && isOmniB)) return 'spiral';

    // Both omni = omnidirectional (intensified)
    if (isOmniA && isOmniB) return 'omnidirectional';

    // Both directional = facing-direction
    if (isDirA && isDirB) return 'facing-direction';

    // Auto-targeting involved
    if (catA === 'auto-targeting' || catB === 'auto-targeting') return 'auto-targeting';

    // Bounce involved
    if (catA === 'bounce' || catB === 'bounce') return 'bounce';

    // Chain involved
    if (catA === 'chain' || catB === 'chain') return 'chain';

    // Default fallback
    return 'omnidirectional';
  }

  // ── Strength assessment (FUSION-05: emergent unpredictability) ──────────────

  /**
   * Assess fusion strength by comparing fused DPS to average parent DPS.
   * Does NOT clamp or modify stats — informational only.
   *
   * ratio < 1.0 = 'weak', 1.0-1.5 = 'average', 1.5-2.5 = 'strong', > 2.5 = 'overpowered'
   */
  _assessFusionStrength(fusionStats, weaponA, weaponB) {
    // Fused weapon DPS = damage * projectileCount / (fireRate in seconds)
    const fusedDPS = (fusionStats.damagePerHit * fusionStats.projectileCount) /
      (fusionStats.fireRate / 1000);

    // Read parent weapon stats at their max level
    const maxIdxA = weaponA ? Math.max(0, weaponA.level - 1) : 3;
    const maxIdxB = weaponB ? Math.max(0, weaponB.level - 1) : 3;
    const dmgA = weaponA?._damages?.[maxIdxA] ?? 30;
    const dmgB = weaponB?._damages?.[maxIdxB] ?? 30;
    const intervalA = weaponA?._intervals?.[maxIdxA] ?? 1000;
    const intervalB = weaponB?._intervals?.[maxIdxB] ?? 1000;
    const countA = weaponA?._counts?.[maxIdxA] ?? 1;
    const countB = weaponB?._counts?.[maxIdxB] ?? 1;

    // Average parent DPS
    const dpsA = (dmgA * countA) / (intervalA / 1000);
    const dpsB = (dmgB * countB) / (intervalB / 1000);
    const avgParentDPS = (dpsA + dpsB) / 2;

    // DPS ratio — how the fusion compares to the average of its parents
    const dpsRatio = avgParentDPS > 0 ? fusedDPS / avgParentDPS : 1.0;

    let strengthAssessment;
    if (dpsRatio < 1.0) strengthAssessment = 'weak';
    else if (dpsRatio <= 1.5) strengthAssessment = 'average';
    else if (dpsRatio <= 2.5) strengthAssessment = 'strong';
    else strengthAssessment = 'overpowered';

    return { strengthAssessment, dpsRatio };
  }

  // ── Procedural name generation ─────────────────────────────────────────────

  _generateFusionName(nameA, nameB) {
    const partsA = nameA.split(' ');
    const partsB = nameB.split(' ');

    // Primary: first word of A + last word of B
    const primary = partsA[0] + ' ' + partsB[partsB.length - 1];

    // Fallback: first word of B + last word of A (used if both names are single-word)
    if (partsA.length === 1 && partsB.length === 1) {
      // Both single words — take first 4 chars of A + last 4 chars of B
      const prefixA = nameA.slice(0, Math.min(4, nameA.length));
      const suffixB = nameB.slice(Math.max(0, nameB.length - 4));
      return prefixA + suffixB;
    }

    return primary;
  }

  // ── Register synthetic upgrade for fused weapon leveling ───────────────────

  _registerFusedUpgrade(fusedId, fusedName, fusionStats) {
    const um = this.scene.upgradeManager;
    if (!um) return;

    // Create a synthetic upgrade config that the drawCards filter can include
    const syntheticUpgrade = {
      id: fusedId,
      name: `${fusedName} (Fused)`,
      type: 'weapon',
      rarity: 'GOLD',
      maxLevel: 4, // L1 at creation + 3 additional
      description: `Upgrade ${fusedName} — fused weapon`,
      weight: 15, // Higher weight to make fused upgrades more likely to appear
      isFused: true,
      levels: [
        { label: `${fusedName} L1`, pros: ['Fused weapon active'], cons: [] },
        { label: `${fusedName} L2`, pros: ['+20% damage, +15% fire rate'], cons: [] },
        { label: `${fusedName} L3`, pros: ['+50% damage, +30% fire rate'], cons: [] },
        { label: `${fusedName} L4`, pros: ['2x damage, +45% fire rate, +4 count'], cons: [] },
      ],
    };

    // Store on manager so we can inject into draw pool
    if (!um._fusedUpgrades) um._fusedUpgrades = [];
    um._fusedUpgrades.push(syntheticUpgrade);
  }

  // ── Celebration effects ────────────────────────────────────────────────────

  _playCelebration(fusedName) {
    const scene = this.scene;
    const player = scene.player;
    if (!player?.active) return;

    // Camera flash (purple, 200ms)
    scene.cameraFX?.flash(200, 128, 0, 255);

    // Hitstop 60ms
    if (scene.time) {
      scene.time.timeScale = 0.01;
      const restoreTimeScale = () => {
        scene.time.timeScale = 1.0;
      };
      scene.resources?.timeout?.(restoreTimeScale, 60, 'ui')
        ?? scene.time.delayedCall(60, restoreTimeScale);
    }

    // Particle burst at player position
    if (scene.particles) {
      scene.particles.burst(player.x, player.y, {
        texture: 'particle_circle',
        speed: { min: 100, max: 300 },
        scale: { start: 0.4, end: 0 },
        lifespan: { min: 400, max: 800 },
        tint: [0xFFD700, 0xFF44FF, 0x44FFFF],
        quantity: 30,
      });
    }

    // "FUSION: {fusedName}!" banner text (gold, centered, fades over 2s)
    const banner = scene.add.text(
      GAME.WIDTH / 2, GAME.HEIGHT / 2 - 100,
      `FUSION: ${fusedName}!`,
      {
        fontFamily: 'Arial',
        fontSize: '52px',
        color: '#FFD700',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 6,
      }
    ).setOrigin(0.5).setDepth(500).setScrollFactor(0).setScale(0);

    scene.tweens.add({
      targets: banner,
      scaleX: 1,
      scaleY: 1,
      duration: 300,
      ease: 'Back.easeOut',
      onComplete: () => {
        scene.tweens.add({
          targets: banner,
          alpha: 0,
          delay: 1700,
          duration: 300,
          onComplete: () => banner.destroy(),
        });
      },
    });
  }

  // ── Close prompt ───────────────────────────────────────────────────────────

  _closePrompt() {
    // Destroy the Container and all children
    if (this._promptContainer) {
      this._promptContainer.destroy();
      this._promptContainer = null;
    }

    // Remove keyboard handler
    if (this._keyHandlerFn) {
      this.scene.input.keyboard.off('keydown', this._keyHandlerFn);
      this._keyHandlerFn = null;
    }

    // Clean up card tracking
    this._cardHighlights = [];
    this._fuseButton = null;

    // Resume game
    if (this._pauseToken) {
      this._pauseToken.release();
      this._pauseToken = null;
    }
    this._promptActive = false;

    // Grant 1s invulnerability (same pattern as UpgradeManager.onCardSelected)
    this.scene.isInvulnerable = true;
    this.scene.time.delayedCall(1000, () => {
      this.scene.isInvulnerable = false;
      if (this.scene.player?.active) this.scene.player.setAlpha(1);
    });

    // Flash player
    this.scene.tweens.add({
      targets: this.scene.player,
      alpha: { from: 0.4, to: 1 },
      duration: 150,
      repeat: 3,
    });
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  /**
   * Returns fusion log array for game-metrics.json integration.
   */
  getFusionLog() {
    return this._fusionLog;
  }

  /**
   * Returns current fusion status for dev tools.
   */
  getStatus() {
    // Build active fused weapon summaries (name + level)
    const activeFused = [...this._fusedWeapons.entries()].map(([id, fw]) => ({
      id,
      name: fw.fusionName,
      level: fw.level,
    }));

    return {
      fusionCount: this._fusionCount,
      maxFusions: this._maxFusions,
      promptActive: this._promptActive,
      fusedWeapons: [...this._fusedWeapons.keys()],
      activeFusedWeapons: activeFused,
      fusionLog: this._fusionLog.map(f =>
        `${f.parentA.name}+${f.parentB.name}=${f.fusedName} (${f.strengthAssessment})`),
    };
  }

  /**
   * Dev tool: force 2 random owned weapons to max level for testing fusion.
   */
  forceMaxLevel() {
    const um = this.scene.upgradeManager;
    const wm = this.scene.weaponManager;
    if (!um || !wm) return;

    const maxLv = this.scene.shipEvolution?.getWeaponMaxLevel() ?? 4;
    const owned = [...um.weaponSlots.entries()]
      .filter(([id, lv]) => !id.startsWith('FUSED_') && lv < maxLv);

    // If fewer than 2 owned non-max weapons, add random ones
    while (owned.length < 2) {
      const available = Object.keys(WEAPON_CONFIGS).filter(id =>
        !um.weaponSlots.has(id) && !owned.some(([oid]) => oid === id)
      );
      if (available.length === 0) break;
      const randomId = available[Math.floor(this.devRandom() * available.length)];
      wm.addWeapon(randomId, 1);
      um.weaponSlots.set(randomId, 1);
      um.ownedUpgrades.set(randomId, 1);
      owned.push([randomId, 1]);
    }

    // Set the first 2 to max level
    let count = 0;
    for (const [id] of owned) {
      if (count >= 2) break;
      um.weaponSlots.set(id, maxLv);
      um.ownedUpgrades.set(id, maxLv);
      const weapon = wm.weapons.get(id);
      if (weapon) weapon.setLevel(maxLv);
      count++;
    }

    return count;
  }

  // ── Cleanup ────────────────────────────────────────────────────────────────

  destroy() {
    this._pauseToken?.release?.();
    this._pauseToken = null;
    if (this._promptContainer) {
      this._promptContainer.destroy();
      this._promptContainer = null;
    }
    if (this._keyHandlerFn) {
      this.scene.input?.keyboard?.off('keydown', this._keyHandlerFn);
      this._keyHandlerFn = null;
    }
    this._fusedWeapons.clear();
    this._fusionLog = [];
  }
}
