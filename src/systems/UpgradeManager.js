import { GAME, PLAYER, WORLD } from '../config/constants.js';
import { UPGRADES, RARITY_WEIGHTS } from '../config/upgrades.js';
import { SYNERGIES } from '../config/synergies.js';
import { UpgradeCardUI } from '../ui/UpgradeCardUI.js';
import { WEAPON_CONFIGS } from '../config/weapons.js';
import {
  getEvolutionProgress,
  getSynergyProgress,
  getWeaponDefinition,
  normalizeWeaponId,
} from '../config/weaponCatalogue.js';
import { PauseReason } from './PauseManager.js';
import { getRunStream } from './RunRngService.js';

const WEAPON_ROLE = {
  W01: 'kill', W06: 'kill', W10: 'kill', W14: 'kill', W18: 'kill', W28: 'kill', W34: 'kill',
  W20: 'control', W32: 'control',
  W23: 'assist',
};

const LUCK_MODIFIERS = {
  common: 0.5,
  rare: 0.2,
  epic: 0.1,
};

// Post-max meta rewards — injected when upgrade pool has fewer than 3 available cards.
// Applied via _apply(scene) in UpgradeCardUI when selected.
const META_REWARDS = [
  {
    id: 'META-SCORE',
    name: 'Score Surge',
    rarity: 'GOLD',
    type: 'utility',
    description: 'Permanent +10% score multiplier on all future kills.',
    isMeta: true,
    maxLevel: 1, repeatable: true,
    levels: [{ label: '×1.10 Score Multiplier', pros: ['+10% permanent score multiplier'], cons: [] }],
    _apply: (scene) => {
      scene.scoreManager?.addMultiplier?.(0.10);
    },
  },
  {
    id: 'META-SHIELD',
    name: 'Emergency Recharge',
    rarity: 'GOLD',
    type: 'defense',
    description: 'Instantly refills shields + permanently adds +25 Max Shield.',
    isMeta: true,
    maxLevel: 1, repeatable: true,
    levels: [{ label: 'Full Shield + +25 Max', pros: ['Instantly refills all shields', '+25 Max Shield permanently'], cons: [] }],
    _apply: (scene) => {
      scene.playerStats?.addFlat?.('playerShield', 25);
      scene.playerShieldCurrent = scene.playerShield;
    },
  },
  {
    id: 'META-HP',
    name: 'Emergency Rations',
    rarity: 'GOLD',
    type: 'defense',
    description: 'Restore +25 HP. Permanently increase max HP by 20.',
    isMeta: true,
    maxLevel: 1, repeatable: true,
    levels: [{ label: '+25 HP + +20 Max HP', pros: ['+25 HP restored now', '+20 Max HP permanently'], cons: [] }],
    _apply: (scene) => {
      scene.playerStats?.addFlat?.('playerMaxHP', 20);
      scene.hp = Math.min((scene.hp || 0) + 25, scene.playerMaxHP);
    },
  },
];

export class UpgradeManager {
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;
    this.critRandom = getRunStream(scene, 'combat/crit');
    this.procRandom = getRunStream(scene, 'combat/procs');
    this.ownedUpgrades = new Map(); // id -> current level (1-based)
    this.activeSynergies = new Set();
    this._progressionBanners = new Set();
    this.cardUI = new UpgradeCardUI(scene, this);
    this.undyingUsed = false;
    this.critChainCount = 0;

    // Singularity Engine multiplier
    this.dmgMultiplier = 1.0;
    // Targeting AI crit damage bonus
    this.critDmgBonus = 0;
    // Death Nova data
    this.deathNovaChance = 0;
    this.deathNovaDamage = 0;
    // Quantum Phase invuln duration
    this.quantumPhaseTime = 0;
    // Pulsar Shield burst damage
    this.pulsarBurstDamage = 0;
    // Crit Cascade chain bonus
    this.critCascadeBonus = 0;
    // Void Shield recharge timer
    this.voidShieldRechargeTime = 0;
    this.voidShieldTimer = 0;

    // Demolitions upgrade level (0=none, 1/2/3 = increasing bomb radius/effect)
    this.demoLevel = 0;

    // Track which meta rewards have been claimed this run
    this._usedMetaIds = new Set();

    // Refresh uses per level-up (1 free reroll per card selection)
    this.refreshesLeft = 0;

    // Selection requests can arrive while another modal is open (notably XP
    // rewards bought in the Scrapyard) or while a previous choice is active.
    // Keep every earned choice and present them one at a time.
    this._pendingLevelUpSelections = 0;
    this._pendingWeaponSelections = 0;
    this._onPauseStateChanged = () => this.flushQueuedSelections();
    scene.events?.on?.('pause-state-changed', this._onPauseStateChanged);

    // 10-weapon system: up to 10 unique weapons active, each stackable 3 times
    this.weaponSlots = new Map();
    // passiveSlots kept as empty stub for legacy backward-compat (no passives in this system)
    this.passiveSlots = new Map();

    // Phase 11 legacy stubs — kept as empty Maps to prevent crashes in GameScene.js
    // and SandboxScene.js call sites that directly set/delete from these Maps.
    // These Maps are no longer authoritative for slot-cap logic.
    this.killSlots = new Map();
    this.controlSlots = new Map();
    this.assistSlots = new Map();
  }

  triggerCardSelection() {
    // Don't interrupt a boss cutscene — the delayedCall chain in triggerHornModeTransition
    // uses scene.time, which would freeze if we set time.paused = true here.
    // Queue the level-up instead and fire it once the cutscene ends.
    if (this.scene.cutscenePlaying) {
      this._queuedLevelUp = true;
      return false;
    }

    this._pendingLevelUpSelections++;
    return this.flushQueuedSelections();
  }

  _showCardSelection(weaponOnly = false) {
    this._clearProgressionBanners();
    const cards = this.drawCards(3, weaponOnly);
    if (cards.length === 0) return true; // request is fulfilled; no eligible upgrades
    this.scene.statLogger?.logUpgradeOffer(weaponOnly ? 'weapon_only' : 'level_up', cards.map((card) => ({
      id: card.upgrade.id,
      rarity: card.upgrade.rarity,
      currentLevel: card.currentLevel,
    })));

    // 1 free refresh per level-up
    this.refreshesLeft = 1;
    if (!this.cardUI.show(cards)) return false;
    this._acquireUpgradePause();
    this.cardUI.settleForPausedClock?.();
    return true;
  }

  flushQueuedSelections() {
    if (!this.scene || !this.cardUI || this.scene.cutscenePlaying || this.cardUI.active) return false;
    if (this.scene.scrapyard?.active || this.scene.pauseManager?.has?.(PauseReason.MODAL)) return false;

    const weaponOnly = this._pendingWeaponSelections > 0;
    if (!weaponOnly && this._pendingLevelUpSelections <= 0) return false;

    if (weaponOnly) this._pendingWeaponSelections--;
    else this._pendingLevelUpSelections--;

    if (this._showCardSelection(weaponOnly)) return true;

    // A defensive UI guard rejected the open; restore the request intact.
    if (weaponOnly) this._pendingWeaponSelections++;
    else this._pendingLevelUpSelections++;
    return false;
  }

  drawCards(count, weaponOnly = false) {
    const wave = this.scene.waveManager?.currentWave || 1;
    const luck = this.scene.playerLuck || 0;

    // Build eligible pool
    const pool = UPGRADES.filter((u) => {
      // Weapon-only mode: skip non-weapon cards (used after ship evolution)
      if (weaponOnly && u.type !== 'weapon') return false;
      // Wave restrictions
      if (u.rarity === 'RED' && wave < 3) return false;
      if (u.rarity === 'GOLD' && wave < 5) return false;
      // Disabled upgrades never appear
      if (u.disabled) return false;
      // Already at max level
      const owned = this.ownedUpgrades.get(u.id) || 0;
      if (owned >= u.maxLevel) return false;
      // Exclude legacy PA (PassiveCC) cards — retired in Phase 11
      if (u.id?.startsWith('PA') || u.type === 'passiveCC') return false;

      // Weapon slot cap — dynamic based on ship evolution level
      if (u.type === 'weapon') {
        const definition = getWeaponDefinition(u.id);
        if (!definition) return false;
        const maxSlots = this.scene.shipEvolution?.getWeaponSlots() ?? 4;
        const alreadyOwned = this.ownedUpgrades.get(u.id) || 0;
        if (alreadyOwned === 0 && this.weaponSlots.size >= maxSlots) return false;
        // Weapon max level cap — ship level gates how high weapons can go
        const shipMaxLv = this.scene.shipEvolution?.getWeaponMaxLevel() ?? definition.maxLevel;
        const weaponMaxLv = Math.min(definition.maxLevel, shipMaxLv);
        if (alreadyOwned >= weaponMaxLv) return false;
      }

      // Relevance filter: if a passive upgrade specifies needsWeapon,
      // only offer it if the player owns at least one of those weapons.
      // Exception: if no weapons owned yet (early game), always allow
      // since the main gun benefits from crit/pierce/fire rate.
      if (u.needsWeapon && this.weaponSlots.size > 0) {
        const hasRelevantWeapon = u.needsWeapon.some(wid => this.weaponSlots.has(wid));
        if (!hasRelevantWeapon) return false;
      }

      return true;
    });

    // Phase 39: inject fused weapon upgrades into the pool
    if (this._fusedUpgrades) {
      for (const fu of this._fusedUpgrades) {
        const owned = this.ownedUpgrades.get(fu.id) || 0;
        if (owned > 0 && owned < fu.maxLevel) {
          pool.push(fu);
        }
      }
    }

    // Calculate effective weights per rarity
    const weights = { ...RARITY_WEIGHTS };
    for (const [rarity, mod] of Object.entries(LUCK_MODIFIERS)) {
      weights[rarity] = (weights[rarity] || 0) + luck * mod;
    }
    // Near Miss rarity bonus: every 3 near misses adds +3 to GREEN+ rarities
    const nmBonus = this._nearMissRarityBonus || 0;
    if (nmBonus > 0) {
      weights.GREEN  = (weights.GREEN  || 0) + nmBonus;
      weights.BLUE   = (weights.BLUE   || 0) + nmBonus;
      weights.PURPLE = (weights.PURPLE || 0) + nmBonus;
      weights.common = (weights.common || 0) + nmBonus;
      weights.rare   = (weights.rare   || 0) + nmBonus;
      weights.epic   = (weights.epic   || 0) + nmBonus;
    }

    // ── Weapon-only mode: prioritize unowned weapons when player has empty slots ──
    if (weaponOnly) {
      const maxSlots = this.scene.shipEvolution?.getWeaponSlots() ?? 4;
      if (this.weaponSlots.size < maxSlots) {
        const unowned = pool.filter(u => !this.ownedUpgrades.has(u.id));
        if (unowned.length >= count) {
          pool.length = 0;
          pool.push(...unowned);
        }
      }
    }

    const drawn = [];
    const usedIds = new Set();

    for (let i = 0; i < count && pool.length > 0; i++) {
      // Filter out already drawn IDs
      const available = pool.filter((u) => !usedIds.has(u.id));
      if (available.length === 0) break;

      // Weighted random draw — per-card weight overrides rarity weight
      const totalWeight = available.reduce((sum, u) => sum + (u.weight ?? weights[u.rarity] ?? 1), 0);
      let roll = this.random() * totalWeight;
      let picked = available[0];

      for (const u of available) {
        roll -= u.weight ?? weights[u.rarity] ?? 1;
        if (roll <= 0) {
          picked = u;
          break;
        }
      }

      usedIds.add(picked.id);
      const currentLevel = this.ownedUpgrades.get(picked.id) || 0;
      drawn.push({
        upgrade: picked,
        currentLevel,
        isLevelUp: currentLevel > 0,
        progress: this.getUpgradeProgress(picked.id),
      });
    }

    // If pool was short of count, pad remaining slots with meta rewards
    if (drawn.length < count) {
      const availableMeta = META_REWARDS.filter(m => m.repeatable || !this._usedMetaIds.has(m.id));
      let metaIdx = 0;
      while (drawn.length < count && metaIdx < availableMeta.length) {
        drawn.push({
          upgrade: availableMeta[metaIdx],
          currentLevel: 0,
          isLevelUp: false,
          progress: null,
        });
        metaIdx++;
      }
    }

    return drawn;
  }

  /** Pure card-facing progression data, previewing the offered weapon pick. */
  getUpgradeProgress(id) {
    const definition = getWeaponDefinition(id);
    if (!definition) return null;
    const canonicalId = definition.id;
    const previewOwned = new Map(this.ownedUpgrades);
    previewOwned.set(canonicalId, Math.min((previewOwned.get(canonicalId) || 0) + 1, definition.maxLevel));
    const synergies = getSynergyProgress(previewOwned)
      .filter((progress) => {
        const recipe = SYNERGIES.find((entry) => entry.id === progress.id);
        return recipe?.pair.some((ingredient) => ingredient === canonicalId || ingredient === `_ANY_${definition.rarity.toUpperCase()}`);
      })
      .map((progress) => ({
        id: progress.id,
        name: progress.name,
        completed: progress.completed,
        total: progress.total,
        readyAfterPick: progress.ready,
        missing: progress.ingredients.filter((item) => !item.complete).map((item) => item.label),
      }))
      .filter((progress) => !this.activeSynergies.has(progress.name));
    const weapon = this.scene.weaponManager?.weapons?.get(canonicalId);
    const evolution = getEvolutionProgress(canonicalId, previewOwned, weapon?.evolved);
    const passiveName = this._nameFor(evolution?.passiveId);
    const summaryLines = [];
    const readySynergies = synergies.filter((entry) => entry.readyAfterPick);
    const nearest = [...synergies].sort((a, b) => b.completed - a.completed)[0];
    if (readySynergies.length > 1) summaryLines.push(`${readySynergies.length} SYNERGIES READY`);
    else if (readySynergies.length === 1) summaryLines.push(`SYNERGY READY: ${readySynergies[0].name}`);
    else if (nearest) summaryLines.push(`SYNERGY ${nearest.completed}/${nearest.total}: ${nearest.name}`);
    if (evolution?.evolved) summaryLines.push('EVOLVED');
    else if (evolution?.ready) summaryLines.push(`EVOLUTION READY: ${passiveName}`);
    else if (evolution) summaryLines.push(`EVOLVE L${evolution.level}/${evolution.maxLevel} + ${passiveName}`);
    return { weaponId: canonicalId, synergies, evolution, summaryLines };
  }

  applyUpgrade(id) {
    id = normalizeWeaponId(id);
    // Handle meta rewards (not in UPGRADES array)
    const metaReward = META_REWARDS.find(m => m.id === id);
    if (metaReward) {
      metaReward._apply?.(this.scene);
      if (!metaReward.repeatable) this._usedMetaIds.add(id);
      this.scene.statLogger?.logUpgradePick(id, 1, 'meta');
      return;
    }

    // Phase 39: handle fused weapon leveling (not in UPGRADES array)
    if (id.startsWith('FUSED_')) {
      const currentLv = this.ownedUpgrades.get(id) || 0;
      const newLv = currentLv + 1;
      this.weaponSlots.set(id, newLv);
      this.ownedUpgrades.set(id, newLv);
      // Find and level the FusedWeapon instance directly
      const weapon = this.scene.weaponManager?.weapons?.get(id);
      if (weapon) {
        weapon.setLevel(newLv);
        weapon._enhancedUntil = this.scene.time.now + 2000;
      }
      this.scene.events.emit('weaponLevelUp', id, newLv);
      this.scene.statLogger?.logUpgradePick(id, newLv, 'fused');
      return;
    }

    const upgrade = UPGRADES.find((u) => u.id === id);
    if (!upgrade) return;

    const currentLevel = this.ownedUpgrades.get(id) || 0;
    if (currentLevel >= upgrade.maxLevel) return;
    const newLevel = currentLevel + 1;

    // Handle special utility: Hull Patch
    if (upgrade.special === 'heal') {
      this.scene.hp = Math.min(this.scene.hp + 25, this.scene.playerMaxHP);
      // Reset level so it can be offered again
      this.ownedUpgrades.set(id, 0);
      this.scene.statLogger?.logUpgradePick(id, 0, upgrade.type);
      return;
    }

    // Handle cosmic upgrades
    if (upgrade.type === 'cosmic') {
      this._applyCosmicUpgrade(upgrade);
      this.ownedUpgrades.set(id, 1);
      this.scene.statLogger?.logUpgradePick(id, 1, upgrade.type);
      return;
    }

    // Handle passive CC upgrades (legacy — route to PassiveCCManager if present)
    if (upgrade.type === 'passiveCC') {
      const nl = currentLevel + 1;
      this.scene.passiveCCManager?.addPassive(id, nl);
      this.ownedUpgrades.set(id, nl);
      this.scene.statLogger?.logUpgradePick(id, nl, upgrade.type);
      return;
    }

    // Handle demolitions upgrades
    if (upgrade.type === 'demolitions') {
      const nl = currentLevel + 1;
      this.demoLevel = upgrade.levels[nl - 1]?.values?.demoLevel || 0;
      this.ownedUpgrades.set(id, nl);
      this.scene.statLogger?.logUpgradePick(id, nl, upgrade.type);
      return;
    }

    // Handle W-series weapon cards
    if (upgrade.type === 'weapon') {
      const weapon = this.scene.weaponManager?.addWeapon?.(id, newLevel);
      if (!weapon || weapon.level !== newLevel) return false;
      this.weaponSlots.set(id, newLevel);
      this.ownedUpgrades.set(id, newLevel);

      // POLISH-01: Weapon level-up feedback — emit event for HUD glow pulse
      // and set 2-second enhanced shot window on the weapon instance.
      this.scene.events.emit('weaponLevelUp', id, newLevel);
      weapon._enhancedUntil = this.scene.time.now + 2000;

      // Power Spike Celebration — milestone when reaching 3 or 5 unique weapons
      this._checkPowerSpike();

      this.scene.audio.playSFX('weapon_switch');
      this.scene.statLogger?.logUpgradePick(id, newLevel, upgrade.type);
      this.checkEvolution(id);

      return true;
    }

    // No passive type handling — passives are removed from this system

    // ── Legacy passive stat cards (no type:'weapon' or type:'passive') ────────
    // Remove old level values if upgrading
    if (currentLevel > 0) {
      const oldLevel = upgrade.levels[currentLevel - 1];
      this._removeUpgradeValues(upgrade, oldLevel);
    }

    // Apply new level values
    const newLevelData = upgrade.levels[newLevel - 1];
    this._applyUpgradeValues(upgrade, newLevelData);

    // Phase 34: Shield Surf level routing — shieldSurfLevel is not a PlayerStats stat,
    // it drives the ShieldSurfManager level directly
    if (newLevelData?.values?.shieldSurfLevel != null) {
      this.scene.shieldSurfManager?.setLevel(newLevelData.values.shieldSurfLevel);
    }

    // Passive stat side effects — heal on max-increase pickups
    if (newLevelData?.values?.playerMaxHP !== undefined) {
      this.scene.hp = Math.min((this.scene.hp || 1) + 20, this.scene.playerMaxHP);
    }
    if (newLevelData?.values?.playerShield !== undefined) {
      this.scene.playerShieldCurrent = this.scene.playerShield;
    }

    // Handle defense upgrades
    if (upgrade.type === 'defense') {
      this._applyDefenseUpgrade(upgrade, newLevelData, newLevel, currentLevel);
    }

    // Handle special passives
    this._applySpecialPassive(upgrade, newLevelData, newLevel);

    this.ownedUpgrades.set(id, newLevel);
    this._checkEvolutionForPassive(id);
    this.scene.statLogger?.logUpgradePick(id, newLevel, upgrade.type);
  }

  // ── Phase 13: Support passive stat application ─────────────────────────────

  _applySupportPassive(id, level) {
    const stats = this.scene.playerStats;
    if (!stats) return;

    // Passives are cumulative total values — remove L(n-1) then apply L(n)
    const upgrade = UPGRADES.find(u => u.id === id);
    if (!upgrade) return;

    const prevLevel = level - 1;
    if (prevLevel > 0) {
      this._removeSupportPassiveLevel(id, prevLevel);
    }
    this._applySupportPassiveLevel(id, level);
  }

  _applySupportPassiveLevel(id, level) {
    const stats = this.scene.playerStats;
    if (!stats) return;

    switch (id) {
      case 'PS01': // Velocity Core — bullet speed
        // bullet speed stored as playerBulletSpeed multiplier on playerStats
        stats.addPercent?.('playerBulletSpeed', [0.15, 0.30, 0.50][level - 1] || 0.15);
        break;
      case 'PS02': // Deflector Plating — max shield
        stats.addFlat?.('playerShield', [25, 50, 75][level - 1] || 25);
        this.scene.playerShieldCurrent = this.scene.playerShield;
        break;
      case 'PS03': // Chronos Drive — cooldown reduction
        stats.addPercent?.('playerCooldown', [0.10, 0.20, 0.30][level - 1] || 0.10);
        break;
      case 'PS04': // Damage Amplifier — weapon damage
        stats.addPercent?.('playerDamage', [0.10, 0.20, 0.35][level - 1] || 0.10);
        break;
      case 'PS05': // Life Conduit — max HP
        stats.addFlat?.('playerMaxHP', [20, 40, 60][level - 1] || 20);
        this.scene.hp = Math.min((this.scene.hp || 1) + 20, this.scene.playerMaxHP);
        break;
      case 'PS06': // Harvest Module — XP range
        stats.addPercent?.('playerMagnet', [0.15, 0.30, 0.50][level - 1] || 0.15);
        break;
    }
  }

  _removeSupportPassiveLevel(id, level) {
    const stats = this.scene.playerStats;
    if (!stats) return;

    switch (id) {
      case 'PS01':
        stats.removePercent?.('playerBulletSpeed', [0.15, 0.30, 0.50][level - 1] || 0.15);
        break;
      case 'PS02':
        stats.removeFlat?.('playerShield', [25, 50, 75][level - 1] || 25);
        break;
      case 'PS03':
        stats.removePercent?.('playerCooldown', [0.10, 0.20, 0.30][level - 1] || 0.10);
        break;
      case 'PS04':
        stats.removePercent?.('playerDamage', [0.10, 0.20, 0.35][level - 1] || 0.10);
        break;
      case 'PS05':
        stats.removeFlat?.('playerMaxHP', [20, 40, 60][level - 1] || 20);
        break;
      case 'PS06':
        stats.removePercent?.('playerMagnet', [0.15, 0.30, 0.50][level - 1] || 0.15);
        break;
    }
  }

  // ── Phase 13: Evolution ────────────────────────────────────────────────────

  /**
   * Check if a weapon is ready to evolve.
   * Conditions: weapon is at its catalogue max + matching passive acquired.
   */
  checkEvolution(weaponId) {
    weaponId = normalizeWeaponId(weaponId);
    const config = getWeaponDefinition(weaponId);
    if (!config) return false;

    // Get weapon from WeaponManager
    const weapon = this.scene.weaponManager?.weapons?.get(weaponId);
    if (!weapon || weapon.evolved) return false;
    const progress = getEvolutionProgress(weaponId, this.ownedUpgrades, weapon.evolved);
    if (!progress?.ready) return false;

    // Trigger evolution
    if (weapon.onEvolution?.() !== true) return false;
    this._showEvolutionBanner(config.name);
    return true;
  }

  /**
   * When a support passive is acquired/levelled, check if any maxed weapon
   * now has its evolution unlocked.
   */
  _checkEvolutionForPassive(passiveId) {
    for (const [weaponId] of this.weaponSlots) {
      const config = WEAPON_CONFIGS[weaponId];
      if (config?.evolutionPassive === passiveId) {
        this.checkEvolution(weaponId);
      }
    }
  }

  /**
   * Display a centered "EVOLVED: {name}!" banner — gold text, 2s fade out.
   */
  _showEvolutionBanner(weaponName) {
    const scene = this.scene;
    if (!scene?.add) return;

    const banner = scene.add.text(
      GAME.WIDTH / 2, 800,
      `EVOLVED: ${weaponName}!`,
      {
        fontFamily: 'Arial',
        fontSize: '52px',
        color: '#FFD700',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 6,
      }
    ).setOrigin(0.5).setDepth(300).setAlpha(1);
    this._progressionBanners.add(banner);

    scene.tweens.add({
      targets: banner,
      alpha: 0,
      delay: 1700,
      duration: 300,
      onComplete: () => { this._progressionBanners.delete(banner); banner.destroy(); },
    });
  }

  // ── Existing helpers (retained from Phase 11) ──────────────────────────────

  _applyUpgradeValues(upgrade, levelData) {
    if (!levelData?.values) return;
    const stats = this.scene.playerStats;
    for (const [stat, val] of Object.entries(levelData.values)) {
      stats.modify(stat, val, upgrade.isPercent || false);
    }
  }

  _removeUpgradeValues(upgrade, levelData) {
    if (!levelData?.values) return;
    const stats = this.scene.playerStats;
    for (const [stat, val] of Object.entries(levelData.values)) {
      if (upgrade.isPercent) {
        stats.removePercent(stat, val);
      } else {
        stats.removeFlat(stat, val);
      }
    }
  }

  _applyDefenseUpgrade(upgrade, levelData, newLevel, oldLevel) {
    if (upgrade.special === 'maxhp') {
      this.scene.hp = Math.min(this.scene.hp + 20, this.scene.playerMaxHP);
    }
    if (upgrade.special === 'voidShield') {
      this.voidShieldRechargeTime = levelData.rechargeTime || 0;
      this.scene.playerShieldCurrent = this.scene.playerShield;
    }
    if (upgrade.special === 'quantumPhase') {
      this.quantumPhaseTime = levelData.invulnTime || 0;
    }
    if (upgrade.special === 'pulsarShield') {
      this.pulsarBurstDamage = levelData.burstDamage || 0;
    }
    if (upgrade.special === 'undying') {
      this.undyingUsed = false;
    }
    if (levelData?.values?.playerShield !== undefined) {
      this.scene.playerShieldCurrent = this.scene.playerShield;
    }
  }

  _applySpecialPassive(upgrade, levelData, newLevel) {
    if (upgrade.special === 'singularity') {
      this.dmgMultiplier = levelData.dmgMultiplier || 1.0;
    }
    if (upgrade.special === 'targetingAI') {
      this.critDmgBonus = levelData.critDmgBonus || 0;
    }
    if (upgrade.special === 'deathNova') {
      this.deathNovaChance = levelData.chance || 0;
      this.deathNovaDamage = levelData.damage || 0;
    }
    if (upgrade.special === 'critCascade') {
      this.critCascadeBonus = levelData.chainBonus || 0;
    }
  }

  _applyCosmicUpgrade(upgrade) {
    const scene = this.scene;
    const stats = scene.playerStats;

    switch (upgrade.special) {
      case 'cosmicRebirth':
        scene.hp = scene.playerMaxHP;
        stats.addPercent('playerDamage', 0.30);
        stats.addPercent('playerFireRate', 0.30);
        stats.addPercent('playerSpeed', 0.30);
        stats.addPercent('playerMagnet', 0.30);
        stats.addPercent('playerCrit', 0.30);
        stats.addPercent('playerBlastArea', 0.30);
        break;

      case 'supernova':
        scene.isInvulnerable = true;
        stats.addPercent('playerDamage', 5.0);
        scene.resources?.delayedCall?.(20000, () => {
          scene.isInvulnerable = false;
          stats.removePercent('playerDamage', 5.0);
        }, [], 'gameplay') ?? scene.time.delayedCall(20000, () => {
          scene.isInvulnerable = false;
          stats.removePercent('playerDamage', 5.0);
        });
        break;

      case 'godModeCore':
        stats.addFlat('playerMaxHP', 100);
        stats.addFlat('playerShield', 100);
        stats.addPercent('playerDamage', 1.0);
        stats.addFlat('playerCooldown', 0.50);
        scene.hp = Math.min(scene.hp + 100, scene.playerMaxHP);
        scene.playerShieldCurrent = scene.playerShield;
        break;

      case 'arsenal':
        // Activate all W-series weapons at level 1
        if (scene.weaponManager) {
          for (const id of Object.keys(WEAPON_CONFIGS)) {
            if (!scene.weaponManager.weapons?.has(id)) {
              scene.weaponManager.addWeapon?.(id, 1);
            }
          }
        }
        break;
    }
  }

  checkSynergies({ silent = false } = {}) {
    const progressById = new Map(getSynergyProgress(this.ownedUpgrades).map((item) => [item.id, item]));
    for (const synergy of SYNERGIES) {
      if (this.activeSynergies.has(synergy.name)) continue;
      const progress = progressById.get(synergy.id);
      if (progress?.ready && this._applySynergyBonus(synergy, progress)) {
        this.activeSynergies.add(synergy.name);
        if (!silent) this._showSynergyBanner(synergy.name);
      }
    }
  }

  reconcileSynergies({ silent = true } = {}) {
    for (const weapon of this.scene.weaponManager?.weapons?.values?.() || []) weapon.resetSynergyEffects?.();
    this.activeSynergies.clear();
    this.checkSynergies({ silent });
    return new Set(this.activeSynergies);
  }

  _applySynergyBonus(synergy, progress) {
    const bindings = progress.ingredients.map((ingredient) => ingredient.ownedId);
    if (bindings.some((id) => !id) || new Set(bindings).size !== bindings.length) return false;
    const weapons = bindings.map((id) => this.scene.weaponManager?.weapons?.get(id));
    if (weapons.some((weapon) => !weapon?.applySynergy)) return false;
    weapons.forEach((weapon, index) => {
      if (!weapon.hasSynergy?.(synergy.id)) weapon.applySynergy(synergy.id, synergy.effects[index]);
    });
    return weapons.every((weapon) => weapon.hasSynergy?.(synergy.id));
  }

  _showSynergyBanner(name) {
    const scene = this.scene;
    const banner = scene.add.text(
      GAME.WIDTH / 2, GAME.HEIGHT / 2 - 200,
      `SYNERGY UNLOCKED: ${name}`,
      {
        fontFamily: 'Arial',
        fontSize: '36px',
        color: '#FFC107',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 4,
      }
    ).setOrigin(0.5).setDepth(400).setScale(0);
    this._progressionBanners.add(banner);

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
          onComplete: () => { this._progressionBanners.delete(banner); banner.destroy(); },
        });
      },
    });
  }

  _clearProgressionBanners() {
    for (const banner of this._progressionBanners) {
      this.scene.tweens?.killTweensOf?.(banner);
      banner?.destroy?.();
    }
    this._progressionBanners.clear();
  }

  /**
   * Returns array of { id, level } for currently equipped weapons.
   */
  // ── Power Spike Celebration ─────────────────────────────────────────────

  /**
   * Check if the player has reached a weapon count milestone (3 or 5).
   * Each milestone triggers a celebratory VFX sequence — once per run.
   */
  _checkPowerSpike() {
    const weaponCount = this.weaponSlots.size;
    const scene = this.scene;

    // 3-weapon milestone: "ARSENAL GROWING!"
    if (weaponCount >= 3 && !this._spike3Triggered) {
      this._spike3Triggered = true;
      this._playPowerSpikeCelebration(scene, 'ARSENAL GROWING!', '#ffaa00', 500, 0.3, 0.9, 20);
      window.debugLog?.log('GAME', 'POWER_SPIKE', { milestone: 3, weapons: weaponCount });
    }

    // 5-weapon milestone: "FULLY ARMED!" — bigger celebration
    if (weaponCount >= 5 && !this._spike5Triggered) {
      this._spike5Triggered = true;
      this._playPowerSpikeCelebration(scene, 'FULLY ARMED!', '#ff4444', 1000, 0.3, 0.85, 40);
      window.debugLog?.log('GAME', 'POWER_SPIKE', { milestone: 5, weapons: weaponCount });
    }
  }

  /**
   * Play a power spike celebration: slow-mo, camera zoom, floating text, bloom, particles.
   * @param {Phaser.Scene} scene
   * @param {string} text — celebration message
   * @param {string} color — CSS color for text
   * @param {number} slowMoDuration — ms of slow-mo
   * @param {number} timeScale — time scale during slow-mo (0.3 = 30%)
   * @param {number} zoomLevel — camera zoom target
   * @param {number} particleCount — burst particle count
   */
  _playPowerSpikeCelebration(scene, text, color, slowMoDuration, timeScale, zoomLevel, particleCount) {
    const px = scene.player?.x ?? WORLD.CENTER_X;
    const py = scene.player?.y ?? WORLD.CENTER_Y;

    // Slow-mo effect
    scene.time.timeScale = timeScale;
    if (scene.physics?.world) scene.physics.world.timeScale = timeScale;

    // Restore normal speed after duration
    scene.time.delayedCall(slowMoDuration, () => {
      scene.time.timeScale = 1.0;
      if (scene.physics?.world) scene.physics.world.timeScale = 1.0;
    });

    // Camera zoom in then back
    const cam = scene.cameras.main;
    const origZoom = cam.zoom;
    scene.tweens.add({
      targets: cam,
      zoom: zoomLevel,
      duration: 200,
      ease: 'Sine.easeOut',
      yoyo: true,
      hold: slowMoDuration - 400,
      onComplete: () => cam.setZoom(origZoom),
    });

    // Camera bloom flash
    scene.cameraFX?.flash(150, 255, 200, 100);

    // Shockwave if available
    scene.cameraFX?.triggerShockwave?.(px, py);

    // Large floating text
    const txt = scene.add.text(px, py - 100, text, {
      fontSize: '40px',
      fontFamily: 'Arial Black, Arial',
      color,
      stroke: '#000000',
      strokeThickness: 5,
      align: 'center',
    });
    txt.setOrigin(0.5).setDepth(25).setScrollFactor(1).setScale(0);

    // Scale bounce animation
    scene.tweens.add({
      targets: txt,
      scale: 1.3,
      duration: 200,
      ease: 'Back.easeOut',
      onComplete: () => {
        scene.tweens.add({
          targets: txt,
          scale: 1.0,
          duration: 100,
          onComplete: () => {
            scene.time.delayedCall(800, () => {
              scene.tweens.add({
                targets: txt,
                y: txt.y - 60,
                alpha: 0,
                duration: 600,
                ease: 'Sine.easeIn',
                onComplete: () => txt.destroy(),
              });
            });
          },
        });
      },
    });

    // Particle burst
    scene.particles?.burst(px, py, {
      texture: 'particle_soft',
      count: particleCount,
      lifespan: 800,
      speed: { min: 80, max: 250 },
      scale: { start: 0.6, end: 0 },
      alpha: { start: 1, end: 0 },
      tint: [0xffcc00, 0xff8800, 0xffffff],
      depth: 20,
    });
  }

  getEquippedWeapons() {
    const result = [];
    for (const [id, level] of this.weaponSlots) {
      result.push({ id, level });
    }
    return result;
  }

  /**
   * Refresh: re-draw cards (uses 1 refresh per level-up).
   */
  /**
   * Force a weapon-only card selection (used after ship evolution grants new weapon slot).
   */
  triggerWeaponOnlySelection() {
    if (this.scene.cutscenePlaying) {
      this._queuedWeaponSelection = true;
      return false;
    }

    this._pendingWeaponSelections++;
    return this.flushQueuedSelections();
  }

  refreshCards() {
    if (this.refreshesLeft <= 0) return;
    this.refreshesLeft--;
    this.cardUI._cleanup();
    const cards = this.drawCards(3);
    if (cards.length === 0) return;
    this.cardUI.show(cards);
    this.cardUI.settleForPausedClock?.();
  }

  onCardSelected() {
    this._releaseUpgradePause();

    // 1s invulnerability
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

    // Check synergies
    this.checkSynergies();
    this.flushQueuedSelections();
  }

  _acquireUpgradePause() {
    if (this._upgradePauseToken && !this._upgradePauseToken.released) return this._upgradePauseToken;
    this._upgradePauseToken = this.scene.pauseManager?.acquire(PauseReason.UPGRADE) ?? null;
    return this._upgradePauseToken;
  }

  _releaseUpgradePause() {
    if (this._upgradePauseToken) {
      this._upgradePauseToken.release();
      this._upgradePauseToken = null;
      return;
    }
  }

  destroy() {
    this._releaseUpgradePause();
    this.scene?.events?.off?.('pause-state-changed', this._onPauseStateChanged);
    this._onPauseStateChanged = null;
    this._pendingLevelUpSelections = 0;
    this._pendingWeaponSelections = 0;
    this.cardUI?._cleanup?.();
    this.cardUI = null;
    this.scene = null;
  }

  // Calculate final damage for a bullet
  calculateDamage(baseDamage, isCrit) {
    let dmg = baseDamage * this.dmgMultiplier;
    if (isCrit) {
      dmg *= 2;
      dmg += this.critDmgBonus;
      if (this.dmgMultiplier >= 2.5) {
        dmg = baseDamage * 3 + this.critDmgBonus;
      }
    }
    return Math.round(dmg);
  }

  // Roll crit using seeded random
  rollCrit() {
    let critChance = this.scene.playerCrit || 0.05;
    critChance += this.critChainCount * this.critCascadeBonus;
    critChance = Math.min(critChance, 1.0);
    const isCrit = this.critRandom() < critChance;

    if (this.critCascadeBonus > 0) {
      if (isCrit) {
        this.critChainCount++;
      } else {
        this.critChainCount = 0;
      }
    }

    return isCrit;
  }

  // Void Shield recharge tick
  updateVoidShield(delta) {
    if (this.voidShieldRechargeTime <= 0) return;
    if (this.scene.playerShieldCurrent >= this.scene.playerShield) return;

    this.voidShieldTimer += delta;
    if (this.voidShieldTimer >= this.voidShieldRechargeTime) {
      this.voidShieldTimer = 0;
      this.scene.playerShieldCurrent = this.scene.playerShield;
    }
  }

  // Check Undying Protocol on death
  checkUndying() {
    const level = this.ownedUpgrades.get('R03') || 0;
    if (level === 0 || this.undyingUsed) return false;

    this.undyingUsed = true;
    const upgrade = UPGRADES.find((u) => u.id === 'R03');
    const reviveHP = upgrade?.levels[level - 1]?.reviveHP || 1;
    this.scene.hp = reviveHP;
    this.scene.isInvulnerable = true;

    if (level >= 3) {
      this.scene.time.delayedCall(2000, () => {
        this.scene.isInvulnerable = false;
      });
    } else {
      this.scene.time.delayedCall(1000, () => {
        this.scene.isInvulnerable = false;
      });
    }

    this.scene.showFloatingText(
      this.scene.player.x, this.scene.player.y - 60,
      'UNDYING PROTOCOL!', '#F44336'
    );

    return true;
  }

  // Current Demolitions upgrade level (0-3)
  getDemoLevel() {
    return this.demoLevel || 0;
  }

  // Death Nova check on enemy kill
  checkDeathNova(x, y) {
    if (this.deathNovaChance <= 0) return;
    if (this.procRandom() >= this.deathNovaChance) return;

    const damage = this.deathNovaDamage;
    const radius = 120 * (this.scene.playerBlastArea || 1.0);

    this.scene.explosions.play(x, y, 'cp_enem_expl', 8, 0.15);
    const attackId = this.scene.weaponManager.beginAttack('UPGRADE_DEATH_NOVA');
    this.scene.weaponManager.damageEnemiesInRadius(x, y, radius, damage, {
      weaponId: 'UPGRADE_DEATH_NOVA', source: 'death-nova', attackId,
      allowLifeSteal: false,
    });
  }

  /**
   * Phase 13: Return current weapon loadout for HUD/pause display.
   * Returns new format { weapons, passives } and legacy format { kill, control, assist }
   * for backward compatibility with PauseMenu and ResultsScene.
   */
  getLoadout() {
    const kill = [], control = [], assist = [];
    for (const [id, lvl] of this.weaponSlots) {
      const role = WEAPON_ROLE[id] || 'kill';
      const entry = { id, level: lvl, name: this._nameFor(id) };
      if (role === 'kill') kill.push(entry);
      else if (role === 'control') control.push(entry);
      else assist.push(entry);
    }
    for (const [id, lvl] of this.passiveSlots) {
      assist.push({ id, level: lvl, name: this._nameFor(id) });
    }
    return {
      weapons: Object.fromEntries(this.weaponSlots),
      passives: Object.fromEntries(this.passiveSlots),
      kill, control, assist,
    };
  }

  _nameFor(id) {
    const u = UPGRADES.find(x => x.id === id);
    return u ? u.name : id;
  }

  // Phase 11 legacy stubs — kept to prevent build errors in GameScene.js/SandboxScene.js call sites
  _applyKillWeapon(upgrade, level) {
    if (this.scene.weaponManager) {
      this.scene.weaponManager.activateKill?.(upgrade.id, level, this.scene);
    }
  }

  _applyControlWeapon(upgrade, level) {
    if (this.scene.weaponManager) {
      this.scene.weaponManager.activateControl?.(upgrade.id, level, this.scene);
    }
  }

  _applyAssistWeapon(upgrade, level) { /* no-op stub */ }
}
