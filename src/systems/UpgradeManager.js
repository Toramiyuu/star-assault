import { GAME, PLAYER } from '../config/constants.js';
import { UPGRADES, RARITY_WEIGHTS } from '../config/upgrades.js';
import { SYNERGIES } from '../config/synergies.js';
import { UpgradeCardUI } from '../ui/UpgradeCardUI.js';

const LUCK_MODIFIERS = {
  GREEN:  0.5,
  BLUE:   0.2,
  PURPLE: 0.1,
  RED:    0.03,
  GOLD:   0.01,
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
    maxLevel: 1,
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
    description: 'Instantly refills shields + permanently adds +1 Max Shield.',
    isMeta: true,
    maxLevel: 1,
    levels: [{ label: 'Full Shield + +1 Max', pros: ['Instantly refills all shields', '+1 Max Shield permanently'], cons: [] }],
    _apply: (scene) => {
      scene.playerStats?.addFlat?.('playerShield', 1);
      scene.playerShieldCurrent = scene.playerShield;
    },
  },
  {
    id: 'META-HP',
    name: 'Emergency Rations',
    rarity: 'GOLD',
    type: 'defense',
    description: 'Restore +1 HP. Permanently increase max HP by 1.',
    isMeta: true,
    maxLevel: 1,
    levels: [{ label: '+1 HP + +1 Max HP', pros: ['+1 HP restored now', '+1 Max HP permanently'], cons: [] }],
    _apply: (scene) => {
      scene.playerStats?.addFlat?.('playerMaxHP', 1);
      scene.hp = Math.min((scene.hp || 0) + 1, scene.playerMaxHP);
    },
  },
];

export class UpgradeManager {
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;
    this.ownedUpgrades = new Map(); // id -> current level (1-based)
    this.activeSynergies = new Set();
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

    // Phase 11: 3-category weapon slot tracking
    // Each Map: weaponId -> currentLevel (1-3), max 3 unique entries per category
    this.killSlots = new Map();    // Kill weapons (K01-K08)
    this.controlSlots = new Map(); // Control weapons (C01-C08)
    this.assistSlots = new Map();  // Assist weapons (A01-A08)
  }

  triggerCardSelection() {
    // Don't interrupt a boss cutscene — the delayedCall chain in triggerHornModeTransition
    // uses scene.time, which would freeze if we set time.paused = true here.
    // Queue the level-up instead and fire it once the cutscene ends.
    if (this.scene.cutscenePlaying) {
      this._queuedLevelUp = true;
      return;
    }

    const cards = this.drawCards(3);
    if (cards.length === 0) return; // no upgrades available

    // Pause game
    this.scene.upgradePaused = true;
    this.scene.physics.pause();
    this.scene.time.paused = true;

    this.cardUI.show(cards);
  }

  drawCards(count) {
    const wave = this.scene.waveManager?.currentWave || 1;
    const luck = this.scene.playerLuck || 0;

    // Build eligible pool
    const pool = UPGRADES.filter((u) => {
      // Wave restrictions
      if (u.rarity === 'RED' && wave < 3) return false;
      if (u.rarity === 'GOLD' && wave < 5) return false;
      // Already at max level
      const owned = this.ownedUpgrades.get(u.id) || 0;
      if (owned >= u.maxLevel) return false;
      // Filter passive CC cards when 3-passive cap is reached (only new passives blocked)
      if (u.type === 'passiveCC') {
        const passiveCCFull = !this.scene.passiveCCManager?.hasCapacity();
        const alreadyOwned = this.ownedUpgrades.get(u.id) || 0;
        // Block NEW passive CC cards when cap is full; existing ones (L2/L3 upgrades) still shown
        if (passiveCCFull && alreadyOwned === 0) return false;
      }
      // Phase 11: slot cap — cannot add a 4th unique type when a category is already at 3 unique types.
      // Leveling up an already-owned weapon (owned > 0) is always allowed.
      if (u.category === 'kill') {
        const alreadyOwned = this.ownedUpgrades.get(u.id) || 0;
        if (alreadyOwned === 0 && this.killSlots.size >= 3) return false;
      }
      if (u.category === 'control') {
        const alreadyOwned = this.ownedUpgrades.get(u.id) || 0;
        if (alreadyOwned === 0 && this.controlSlots.size >= 3) return false;
      }
      if (u.category === 'assist' && (u.id.startsWith('A') && !u.id.startsWith('Au'))) {
        // Only cap the A01-A08 assist weapon slots, not the passive stat assists
        const alreadyOwned = this.ownedUpgrades.get(u.id) || 0;
        if (alreadyOwned === 0 && this.assistSlots.size >= 3) return false;
      }
      return true;
    });

    if (pool.length === 0 && META_REWARDS.every(m => this._usedMetaIds.has(m.id))) return [];

    // Calculate effective weights per rarity
    const weights = { ...RARITY_WEIGHTS };
    for (const [rarity, mod] of Object.entries(LUCK_MODIFIERS)) {
      weights[rarity] = (weights[rarity] || 0) + luck * mod;
    }

    const drawn = [];
    const usedIds = new Set();

    for (let i = 0; i < count && pool.length > 0; i++) {
      // Filter out already drawn IDs
      const available = pool.filter((u) => !usedIds.has(u.id));
      if (available.length === 0) break;

      // Weighted random draw — per-card weight overrides rarity weight (used for AoE card boosting)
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
      });
    }

    // If pool was short of count, pad remaining slots with meta rewards
    if (drawn.length < count) {
      const availableMeta = META_REWARDS.filter(m => !this._usedMetaIds.has(m.id));
      let metaIdx = 0;
      while (drawn.length < count && metaIdx < availableMeta.length) {
        drawn.push({
          upgrade: availableMeta[metaIdx],
          currentLevel: 0,
          isLevelUp: false,
        });
        metaIdx++;
      }
    }

    return drawn;
  }

  applyUpgrade(id) {
    const upgrade = UPGRADES.find((u) => u.id === id);
    if (!upgrade) return;

    const currentLevel = this.ownedUpgrades.get(id) || 0;
    const newLevel = currentLevel + 1;

    // Handle special utility: Hull Patch
    if (upgrade.special === 'heal') {
      this.scene.hp = Math.min(this.scene.hp + 1, this.scene.playerMaxHP);
      // Reset level so it can be offered again
      this.ownedUpgrades.set(id, 0);
      return;
    }

    // Handle cosmic upgrades
    if (upgrade.type === 'cosmic') {
      this._applyCosmicUpgrade(upgrade);
      this.ownedUpgrades.set(id, 1);
      return;
    }

    // Handle passive CC upgrades — route to PassiveCCManager, no stat modification
    if (upgrade.type === 'passiveCC') {
      const newLevel = currentLevel + 1;
      this.scene.passiveCCManager?.addPassive(id, newLevel);
      this.ownedUpgrades.set(id, newLevel);
      return; // passiveCC cards have no levels[n].values — return before _removeUpgradeValues
    }

    // Handle demolitions upgrades — demoLevel stored on UpgradeManager, not PlayerStats
    if (upgrade.type === 'demolitions') {
      const newLevel = currentLevel + 1;
      this.demoLevel = upgrade.levels[newLevel - 1]?.values?.demoLevel || 0;
      this.ownedUpgrades.set(id, newLevel);
      return;
    }

    // Phase 11: Handle Kill weapon cards
    if (upgrade.category === 'kill') {
      const newLevel = currentLevel + 1;
      this.killSlots.set(upgrade.id, newLevel);
      this.ownedUpgrades.set(id, newLevel);
      this._applyKillWeapon(upgrade, newLevel);
      return;
    }

    // Phase 11: Handle Control weapon cards
    if (upgrade.category === 'control') {
      const newLevel = currentLevel + 1;
      this.controlSlots.set(upgrade.id, newLevel);
      this.ownedUpgrades.set(id, newLevel);
      this._applyControlWeapon(upgrade, newLevel);
      return;
    }

    // Phase 11: Handle Assist weapon cards (A01-A08 only, not passive stat assists)
    if (upgrade.category === 'assist' && upgrade.type === 'weapon') {
      const newLevel = currentLevel + 1;
      this.assistSlots.set(upgrade.id, newLevel);
      this.ownedUpgrades.set(id, newLevel);
      this._applyAssistWeapon(upgrade, newLevel);
      return;
    }

    // Remove old level values if upgrading
    if (currentLevel > 0) {
      const oldLevel = upgrade.levels[currentLevel - 1];
      this._removeUpgradeValues(upgrade, oldLevel);
    }

    // Apply new level values
    const newLevelData = upgrade.levels[newLevel - 1];
    this._applyUpgradeValues(upgrade, newLevelData);

    // Handle weapon upgrades
    if (upgrade.type === 'weapon' && upgrade.weaponId) {
      if (this.scene.weaponManager) {
        this.scene.weaponManager.addWeapon(upgrade.weaponId, newLevel);
      }
    }

    // Handle defense upgrades
    if (upgrade.type === 'defense') {
      this._applyDefenseUpgrade(upgrade, newLevelData, newLevel, currentLevel);
    }

    // Handle special passives
    this._applySpecialPassive(upgrade, newLevelData, newLevel);

    this.ownedUpgrades.set(id, newLevel);
  }

  _applyUpgradeValues(upgrade, levelData) {
    if (!levelData.values) return;
    const stats = this.scene.playerStats;
    for (const [stat, val] of Object.entries(levelData.values)) {
      stats.modify(stat, val, upgrade.isPercent || false);
    }
  }

  _removeUpgradeValues(upgrade, levelData) {
    if (!levelData.values) return;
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
      // Also heal 1 HP on pickup
      this.scene.hp = Math.min(this.scene.hp + 1, this.scene.playerMaxHP);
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
      this.undyingUsed = false; // Reset on upgrade
    }

    // Refresh shield current to new max
    if (levelData.values?.playerShield !== undefined) {
      this.scene.playerShieldCurrent = this.scene.playerShield;
    }
  }

  _applySpecialPassive(upgrade, levelData, newLevel) {
    if (upgrade.special === 'singularity') {
      // DMG_MULT_CAP removed in Phase 10 — multiplier is now unbounded (UPGR-01)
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
        // Full HP + 30% all stats
        scene.hp = scene.playerMaxHP;
        stats.addPercent('playerDamage', 0.30);
        stats.addPercent('playerFireRate', 0.30);
        stats.addPercent('playerSpeed', 0.30);
        stats.addPercent('playerMagnet', 0.30);
        stats.addPercent('playerCrit', 0.30);
        stats.addPercent('playerBlastArea', 0.30);
        break;

      case 'supernova':
        // 20s invincible + 500% DMG
        scene.isInvulnerable = true;
        const origDamage = scene.playerDamage;
        stats.addPercent('playerDamage', 5.0);
        scene.time.paused = false; // Ensure timer works
        scene.time.delayedCall(20000, () => {
          scene.isInvulnerable = false;
          stats.removePercent('playerDamage', 5.0);
        });
        break;

      case 'godModeCore':
        // +5 Max HP, +5 Shield, x2 DMG, -50% Cooldown
        stats.addFlat('playerMaxHP', 5);
        stats.addFlat('playerShield', 5);
        stats.addPercent('playerDamage', 1.0); // x2
        stats.addFlat('playerCooldown', 0.50);
        scene.hp = Math.min(scene.hp + 5, scene.playerMaxHP);
        scene.playerShieldCurrent = scene.playerShield;
        break;

      case 'arsenal':
        // Activate all base weapons at level 1
        if (scene.weaponManager) {
          const baseWeapons = ['B01', 'B02', 'B03', 'B04', 'P01', 'P02', 'P03', 'P08', 'R01', 'R02', 'R04'];
          for (const wid of baseWeapons) {
            if (!scene.weaponManager.weapons.has(wid)) {
              scene.weaponManager.addWeapon(wid, 1);
            }
          }
        }
        break;
    }
  }

  checkSynergies() {
    for (const synergy of SYNERGIES) {
      if (this.activeSynergies.has(synergy.name)) continue;

      let matched = false;
      if (synergy.pair[0] === '_ANY_RED' && synergy.pair[1] === '_ANY_GOLD') {
        // Special: any RED + any GOLD
        const hasRed = [...this.ownedUpgrades.keys()].some((id) => {
          const u = UPGRADES.find((up) => up.id === id);
          return u && u.rarity === 'RED';
        });
        const hasGold = [...this.ownedUpgrades.keys()].some((id) => {
          const u = UPGRADES.find((up) => up.id === id);
          return u && u.rarity === 'GOLD';
        });
        matched = hasRed && hasGold;
      } else {
        matched = this.ownedUpgrades.has(synergy.pair[0]) && this.ownedUpgrades.has(synergy.pair[1]);
      }

      if (matched) {
        this.activeSynergies.add(synergy.name);
        this._applySynergyBonus(synergy);
        this._showSynergyBanner(synergy.name);
      }
    }
  }

  _applySynergyBonus(synergy) {
    const stats = this.scene.playerStats;
    const bonus = synergy.bonus;

    if (bonus.playerSpread) {
      stats.addFlat('playerSpread', bonus.playerSpread);
    }
    if (bonus.allStatsPercent) {
      const pct = bonus.allStatsPercent;
      stats.addPercent('playerDamage', pct);
      stats.addPercent('playerFireRate', pct);
      stats.addPercent('playerSpeed', pct);
      stats.addPercent('playerMagnet', pct);
      stats.addPercent('playerCrit', pct);
      stats.addPercent('playerBlastArea', pct);
    }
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

  onCardSelected() {
    // Resume game
    this.scene.upgradePaused = false;
    this.scene.physics.resume();
    this.scene.time.paused = false;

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
  }

  // Calculate final damage for a bullet
  calculateDamage(baseDamage, isCrit) {
    let dmg = baseDamage * this.dmgMultiplier;
    if (isCrit) {
      dmg *= 2;
      dmg += this.critDmgBonus;
      // Singularity Engine L3: crits deal x3 total
      if (this.dmgMultiplier >= 2.5) {
        dmg = baseDamage * 3 + this.critDmgBonus;
      }
    }
    return Math.round(dmg);
  }

  // Roll crit using seeded random
  rollCrit() {
    let critChance = this.scene.playerCrit || 0.05;
    // Crit Cascade bonus
    critChance += this.critChainCount * this.critCascadeBonus;
    critChance = Math.min(critChance, 1.0);
    const isCrit = this.random() < critChance;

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
    const reviveHP = upgrade.levels[level - 1].reviveHP || 1;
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
    if (this.random() >= this.deathNovaChance) return;

    // Explosion at death position
    const damage = this.deathNovaDamage;
    const radius = 120 * (this.scene.playerBlastArea || 1.0);

    this.scene.explosions.play(x, y, 'enemy_explosion', 9, 0.15);

    // Damage nearby enemies
    this.scene.enemies.getChildren().forEach((e) => {
      if (!e.active) return;
      const dx = e.x - x;
      const dy = e.y - y;
      if (Math.sqrt(dx * dx + dy * dy) < radius) {
        let hp = e.getData('hp') - damage;
        e.setData('hp', hp);
        if (hp <= 0) {
          const exh = e.getData?.('exhaustSprite');
          if (exh) exh.destroy();
          this.scene.explosions.play(e.x, e.y, 'enemy_explosion', 9, 0.12);
          e.destroy();
          this.scene.waveManager.onEnemyRemoved();
          // Chain: check again for chaining
          this.checkDeathNova(e.x, e.y);
        }
      }
    });
  }

  // Phase 11: Return current weapon loadout for HUD/pause display
  getLoadout() {
    return {
      kill: [...this.killSlots.entries()].map(([id, lvl]) => ({ id, level: lvl, name: this._nameFor(id) })),
      control: [...this.controlSlots.entries()].map(([id, lvl]) => ({ id, level: lvl, name: this._nameFor(id) })),
      assist: [...this.assistSlots.entries()].map(([id, lvl]) => ({ id, level: lvl, name: this._nameFor(id) })),
    };
  }

  _nameFor(id) {
    const u = UPGRADES.find(x => x.id === id);
    return u ? u.name : id;
  }

  // Phase 11: Wire Kill weapon activation — calls WeaponManager.activateKill()
  _applyKillWeapon(upgrade, level) {
    if (this.scene.weaponManager) {
      this.scene.weaponManager.activateKill(upgrade.id, level, this.scene);
    }
  }

  // Phase 11: Wire Control weapon activation — calls WeaponManager.activateControl()
  _applyControlWeapon(upgrade, level) {
    if (this.scene.weaponManager) {
      this.scene.weaponManager.activateControl(upgrade.id, level, this.scene);
    }
  }

  // Phase 11 stubs — wired in later plan
  _applyAssistWeapon(upgrade, level) { /* wired in later plan */ }
}

