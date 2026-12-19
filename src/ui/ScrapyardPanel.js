import { GAME } from '../config/constants.js';
import { DebugLogger } from '../systems/DebugLogger.js';
import { PauseReason } from '../systems/PauseManager.js';
import { getRunStream } from '../systems/RunRngService.js';
import { activateAmmoDump, activateTimedAmplifier } from '../systems/RunBuffService.js';

const PANEL_W      = GAME.WIDTH;
const PANEL_H      = 600;
const ITEM_W       = 300;
const ITEM_H       = 420;
const ITEM_GAP     = 24;
const MAX_PURCHASES = 2;

// ─── Tier metadata ───────────────────────────────────────────────────────────
const TIERS = {
  M1: { label: 'M1', accent: 0x66AAFF,  textColor: '#66AAFF'  },
  M2: { label: 'M2', accent: 0x44DDAA,  textColor: '#44DDAA'  },
  M3: { label: 'M3', accent: 0xFFCC33,  textColor: '#FFCC33'  },
  M4: { label: 'M4', accent: 0xFF8833,  textColor: '#FF8833'  },
  M5: { label: 'M5', accent: 0xFF4488,  textColor: '#FF4488'  },
};

// ─── Items per tier ───────────────────────────────────────────────────────────
// Costs are within each tier's bracket:
//   M1: 400–600  M2: 700–1000  M3: 1100–1500  M4: 1600–2100  M5: 2200–4000
export const SCRAPYARD_TIER_ITEMS = {
  M1: [
    { id: 'shield_recharge', name: 'Shield Recharge', cost: 400,
      desc: 'Restore all shields to full.',
      apply: (s) => { s.playerShieldCurrent = s.playerShield; } },
    { id: 'ammo_dump', name: 'Ammo Dump', cost: 450,
      desc: '+50% fire rate for next wave.',
      condition: (s) => !s._ammoDumpActive,
      apply: (s) => { activateAmmoDump(s); } },
    { id: 'hp_patch', name: 'HP Patch', cost: 500,
      desc: 'Restore 25 HP.',
      condition: (s) => s.hp < s.playerMaxHP,
      apply: (s) => { s.hp = Math.min(s.hp + 25, s.playerMaxHP); } },
    { id: 'xp_surge', name: 'XP Surge', cost: 480,
      desc: '+150 XP immediately.',
      apply: (s) => { s.xpManager?.addXP?.(150, 'scrapyard'); } },
    { id: 'shield_boost', name: 'Shield Boost', cost: 550,
      desc: 'Permanently +10 Max Shield.',
      apply: (s) => { s.playerStats?.addFlat?.('playerShield', 10); s.playerShieldCurrent = s.playerShield; } },
    { id: 'dmg_chip_s', name: 'Damage Chip', cost: 520,
      desc: 'Permanently +3 DMG.',
      apply: (s) => { s.playerStats?.addFlat?.('playerDamage', 3); } },
    { id: 'thermal_plating', name: 'Thermal Plating', cost: 450,
      desc: 'Permanently +25 Boost Capacity.',
      apply: (s) => { s.playerStats?.addFlat?.('playerBoostMax', 25); } },
  ],
  M2: [
    { id: 'overclock', name: 'Overclock Core', cost: 700,
      desc: 'Permanently +0.3 Fire Rate.',
      apply: (s) => { s.playerStats?.addFlat?.('playerFireRate', 0.3); } },
    { id: 'unlock_bomb', name: 'Bomb Drop Unlock', cost: 600,
      desc: 'Enemies can drop bombs that destroy all standard enemies on screen.',
      condition: (s) => !s.dropUnlockManager?.unlockedDrops.has('bomb'),
      apply: (s) => { s.dropUnlockManager?.unlockDrop('bomb'); } },
    { id: 'unlock_magnet', name: 'Magnet Drop Unlock', cost: 700,
      desc: 'Enemies can drop magnets that collect every active XP orb.',
      condition: (s) => !s.dropUnlockManager?.unlockedDrops.has('magnet'),
      apply: (s) => { s.dropUnlockManager?.unlockDrop('magnet'); } },
    { id: 'unlock_boost', name: 'Boost Drop Unlock', cost: 800,
      desc: 'Enemies can drop +30% fire rate boosts lasting 10 seconds.',
      condition: (s) => !s.dropUnlockManager?.unlockedDrops.has('boost'),
      apply: (s) => { s.dropUnlockManager?.unlockDrop('boost'); } },
    { id: 'unlock_elite_shard', name: 'Elite Shard Unlock', cost: 1000,
      desc: 'Elite enemies can drop shards worth +100 XP and +100 Credits.',
      condition: (s) => !s.dropUnlockManager?.unlockedDrops.has('elite_shard'),
      apply: (s) => { s.dropUnlockManager?.unlockDrop('elite_shard'); } },
    { id: 'xp_matrix', name: 'XP Matrix', cost: 950,
      desc: '+300 XP immediately.',
      apply: (s) => { s.xpManager?.addXP?.(300, 'scrapyard'); } },
    { id: 'liquid_cooling', name: 'Liquid Cooling', cost: 800,
      desc: 'Permanently +50% Boost Recovery speed.',
      apply: (s) => { s.playerStats?.addFlat?.('playerBoostCooling', 0.2); } },
  ],
  M3: [
    { id: 'weapon_amp', name: 'Weapon Amplifier', cost: 1100,
      desc: '+40% DMG and +20% fire rate for 60s.',
      apply: (s) => activateTimedAmplifier(s, { damageBonus: 0.4, fireRateBonus: 0.2, durationMs: 60000, source: 'weapon_amp' }) },
    // ...
    { id: 'xp_overload', name: 'XP Overload', cost: 1350,
      desc: '+600 XP immediately.',
      apply: (s) => { s.xpManager?.addXP?.(600, 'scrapyard'); } },
    { id: 'overclocked_thrusters', name: 'Nitro Overclock', cost: 1200,
      desc: 'Permanently +0.2x Boost Speed.',
      apply: (s) => { s.playerStats?.addFlat?.('playerBoostSpeed', 0.2); } },
  ],
  M4: [
    { id: 'chrono_amp', name: 'Chrono Amplifier', cost: 1700,
      desc: '+60% DMG and +30% fire rate for 90s.',
      apply: (s) => activateTimedAmplifier(s, { damageBonus: 0.6, fireRateBonus: 0.3, durationMs: 90000, source: 'chrono_amp' }) },
    { id: 'overclock_l', name: 'Overclock Mk3', cost: 1800,
      desc: 'Permanently +1.0 Fire Rate.',
      apply: (s) => { s.playerStats?.addFlat?.('playerFireRate', 1.0); } },
    { id: 'nano_armour', name: 'Nano-Armour', cost: 1900,
      desc: 'Permanently +80 Max Shield.',
      apply: (s) => { s.playerStats?.addFlat?.('playerShield', 80); s.playerShieldCurrent = s.playerShield; } },
    { id: 'dmg_matrix', name: 'Damage Matrix', cost: 2000,
      desc: 'Permanently +20 DMG.',
      apply: (s) => { s.playerStats?.addFlat?.('playerDamage', 20); } },
    { id: 'regen_core', name: 'Regen Core', cost: 1750,
      desc: '+2 HP regen/sec for the run.',
      apply: (s) => { s.playerStats?.addFlat?.('playerHPRegen', 120); } },
    { id: 'life_core', name: 'Life Core', cost: 2100,
      desc: 'Permanently +50 Max HP.',
      apply: (s) => { s.playerStats?.addFlat?.('playerMaxHP', 50); s.hp = Math.min(s.playerMaxHP, (s.hp || 0) + 50); } },
  ],
  M5: [
    { id: 'apex_amp', name: 'Apex Amplifier', cost: 2500,
      desc: '+80% DMG and +40% fire rate for 120s.',
      apply: (s) => activateTimedAmplifier(s, { damageBonus: 0.8, fireRateBonus: 0.4, durationMs: 120000, source: 'apex_amp' }) },
    { id: 'overclock_xl', name: 'Overclock Apex', cost: 2800,
      desc: 'Permanently +1.5 Fire Rate.',
      apply: (s) => { s.playerStats?.addFlat?.('playerFireRate', 1.5); } },
    { id: 'apex_shield', name: 'Apex Shield', cost: 3000,
      desc: 'Permanently +150 Max Shield.',
      apply: (s) => { s.playerStats?.addFlat?.('playerShield', 150); s.playerShieldCurrent = s.playerShield; } },
    { id: 'apex_damage', name: 'Apex Damage', cost: 3200,
      desc: 'Permanently +35 DMG.',
      apply: (s) => { s.playerStats?.addFlat?.('playerDamage', 35); } },
    { id: 'titan_core', name: 'Titan Core', cost: 2800,
      desc: 'Permanently +100 Max HP and full restore.',
      apply: (s) => { s.playerStats?.addFlat?.('playerMaxHP', 100); s.hp = s.playerMaxHP; } },
    { id: 'void_cannon', name: 'Void Cannon', cost: 3500,
      desc: '+100% DMG for 30s.',
      apply: (s) => activateTimedAmplifier(s, { damageBonus: 1.0, fireRateBonus: 0, durationMs: 30000, source: 'void_cannon' }) },
  ],
};

/** Map wave number → merchant tier key. */
export function getScrapyardTierKey(wave) {
  if (wave <= 2)  return 'M1';
  if (wave <= 4)  return 'M2';
  if (wave <= 7) return 'M3';
  if (wave <= 9) return 'M4';
  return 'M5';
}

/** Exact post-wave merchant stops that expose each tier once in progression. */
export const SCRAPYARD_MERCHANT_WAVES = Object.freeze([2, 4, 7, 8, 10]);

export function isScrapyardMerchantWave(wave) {
  return SCRAPYARD_MERCHANT_WAVES.includes(Number(wave));
}

export class ScrapyardPanel {
  constructor(scene) {
    this.scene     = scene;
    this.random    = getRunStream(scene, 'rewards/scrapyard');
    this.container = null;
    this.active    = false;
    this._timerEvent = null;
    this._onClose    = null;
    this._merchantStop = false;
    this._keyHandler = null;
  }

  /**
   * @param {boolean} merchantStop - true when opened at an evolution wave stop
   * @param {Function} onClose     - called once the panel is fully closed
   */
  open(merchantStop, onClose) {
    if (this.active) {
      DebugLogger.instance?.log('WARN', 'ScrapyardPanel.open() called but already active — ignoring');
      return;
    }
    this.active = true;
    DebugLogger.instance?.log('GAME', `ScrapyardPanel OPENED merchantStop=${merchantStop}`);
    this._merchantStop   = merchantStop;
    this._onClose        = onClose;
    this._purchaseCount  = 0;   // tracks purchases this session (max 2)
    this._ammoDumpApplied = false;
    this._cards          = [];  // { item, card, hitZone, nameText, descText, costText, cx, cy }

    const scene   = this.scene;
    const wave    = scene.waveManager?.currentWave ?? 1;
    const tierKey = getScrapyardTierKey(wave);
    const tier    = TIERS[tierKey];

    this._pauseToken = scene.pauseManager?.acquire(PauseReason.MODAL) ?? null;
    if (!this._pauseToken) {
      this.active = false;
      DebugLogger.instance?.log('WARN', 'ScrapyardPanel requires PauseManager');
      return;
    }

    this.container = scene.add.container(0, GAME.HEIGHT).setDepth(350).setScrollFactor(0);

    // Panel background
    const bg = scene.add.graphics();
    bg.fillStyle(0x0a0a1e, 0.95);
    bg.fillRoundedRect(0, 0, PANEL_W, PANEL_H, { tl: 24, tr: 24, bl: 0, br: 0 });
    bg.lineStyle(2, tier.accent, 0.7);
    bg.strokeRoundedRect(0, 0, PANEL_W, PANEL_H, { tl: 24, tr: 24, bl: 0, br: 0 });
    this.container.add(bg);

    // Header row: tier badge + title + credit count
    const credits = scene.credits || 0;
    const tierBadge = scene.add.text(40, 36, `[${tierKey}]`, {
      fontFamily: 'Arial Black, Arial', fontSize: '28px',
      color: tier.textColor, fontStyle: 'bold',
    }).setOrigin(0, 0.5);
    this.container.add(tierBadge);

    const title = scene.add.text(PANEL_W / 2, 36, 'SCRAPYARD  —  MAX 2 UPGRADES', {
      fontFamily: 'Arial Black, Arial', fontSize: '30px', color: '#FF8800',
      fontStyle: 'bold', stroke: '#000000', strokeThickness: 4,
    }).setOrigin(0.5);
    this.container.add(title);

    this._creditsText = scene.add.text(PANEL_W - 40, 20, `${credits} CR`, {
      fontFamily: 'Arial Black, Arial', fontSize: '22px', color: '#FFD700',
      fontStyle: 'bold', stroke: '#000000', strokeThickness: 3,
    }).setOrigin(1, 0);
    this.container.add(this._creditsText);

    this._purchaseLabel = scene.add.text(PANEL_W - 40, 46, '0 / 2 purchased', {
      fontFamily: 'Arial', fontSize: '16px', color: '#AAAAAA',
    }).setOrigin(1, 0);
    this.container.add(this._purchaseLabel);

    // Close button (top-right, manually dismiss)
    const closeBtn = scene.add.text(PANEL_W - 42, PANEL_H - 38, '✕  CLOSE', {
      fontFamily: 'Arial Black, Arial', fontSize: '20px', color: '#888888',
      fontStyle: 'bold', stroke: '#000000', strokeThickness: 2,
    }).setOrigin(1, 0.5).setInteractive({ useHandCursor: true });
    closeBtn.on('pointerover', () => closeBtn.setStyle({ color: '#FFFFFF' }));
    closeBtn.on('pointerout',  () => closeBtn.setStyle({ color: '#888888' }));
    closeBtn.on('pointerdown', () => this.close());
    this.container.add(closeBtn);

    // Draw 3 item cards from this tier
    this._drawItems(scene, tierKey, credits);

    // Gameplay clock is authoritatively frozen; keep the modal static/clickable.
    this.container.setY(GAME.HEIGHT - PANEL_H);

  }

  _drawItems(scene, tierKey, credits) {
    const tier  = TIERS[tierKey];
    const pool  = (SCRAPYARD_TIER_ITEMS[tierKey] || SCRAPYARD_TIER_ITEMS.M1).filter(
      item => !(item.condition && !item.condition(scene))
    );

    // Pick 3 unique items
    const drawn = [];
    const available = [...pool];
    for (let i = 0; i < 3 && available.length > 0; i++) {
      const idx = Math.floor(this.random() * available.length);
      drawn.push(available.splice(idx, 1)[0]);
    }
    this._lastOfferIds = drawn.map((item) => item.id);

    const totalW = drawn.length * ITEM_W + (drawn.length - 1) * ITEM_GAP;
    const startX = (PANEL_W - totalW) / 2;
    const itemY  = 90;

    drawn.forEach((item, i) => {
      const cx        = startX + i * (ITEM_W + ITEM_GAP);
      const canAfford = credits >= item.cost;

      // Card background
      const card = scene.add.graphics();
      this._drawCard(card, cx, itemY, canAfford, tier.accent);
      this.container.add(card);

      // Tier badge on card
      const badgeText = scene.add.text(cx + 10, itemY + 10, tierKey, {
        fontFamily: 'Arial Black, Arial', fontSize: '16px',
        color: tier.textColor, fontStyle: 'bold',
      });
      this.container.add(badgeText);

      const nameText = scene.add.text(cx + ITEM_W / 2, itemY + 36, item.name, {
        fontFamily: 'Arial Black, Arial', fontSize: '24px',
        color: canAfford ? '#FFFFFF' : '#666666',
        fontStyle: 'bold', stroke: '#000000', strokeThickness: 3,
        wordWrap: { width: ITEM_W - 24 }, align: 'center',
      }).setOrigin(0.5, 0);
      this.container.add(nameText);

      const descText = scene.add.text(cx + ITEM_W / 2, itemY + 108, item.desc, {
        fontFamily: 'Arial', fontSize: '20px',
        color: canAfford ? '#B8CDE0' : '#555555',
        wordWrap: { width: ITEM_W - 30 }, align: 'center', lineSpacing: 4,
      }).setOrigin(0.5, 0);
      this.container.add(descText);

      const costText = scene.add.text(cx + ITEM_W / 2, itemY + ITEM_H - 70, `${item.cost} CR`, {
        fontFamily: 'Arial Black, Arial', fontSize: '30px',
        color: canAfford ? '#FFD700' : '#ff4444',
        fontStyle: 'bold', stroke: '#000000', strokeThickness: 4,
      }).setOrigin(0.5, 0);
      this.container.add(costText);

      const cardRef = {
        item, card, hitZone: null, nameText, descText, costText,
        cx, cy: itemY, purchased: false,
      };
      let hitZone = null;
      if (canAfford) {
        hitZone = scene.add.rectangle(
          cx + ITEM_W / 2, itemY + ITEM_H / 2, ITEM_W, ITEM_H, 0x000000, 0
        ).setInteractive({ useHandCursor: true }).setScrollFactor(0);
        cardRef.hitZone = hitZone;
        this.container.add(hitZone);

        hitZone.on('pointerover', () => {
          card.clear();
          card.fillStyle(0x1a1a44, 0.95);
          card.fillRoundedRect(cx, itemY, ITEM_W, ITEM_H, 12);
          card.lineStyle(3, 0xFFD700, 0.9);
          card.strokeRoundedRect(cx, itemY, ITEM_W, ITEM_H, 12);
        });
        hitZone.on('pointerout', () => this._drawCard(card, cx, itemY, true, tier.accent));
        hitZone.on('pointerdown', () => {
          if (!this.active || this._purchaseCount >= MAX_PURCHASES) return;
          this._purchaseItem(item, cardRef);
        });
      }

      this._cards.push(cardRef);
    });

    // Hint when nothing affordable
    if (drawn.length > 0 && drawn.every(it => credits < it.cost)) {
      const hint = scene.add.text(PANEL_W / 2, itemY + ITEM_H + 18,
        'Insufficient Credits — earn more from enemy kills', {
          fontFamily: 'Arial', fontSize: '20px', color: '#666666',
          align: 'center', wordWrap: { width: PANEL_W - 80 },
        }).setOrigin(0.5, 0);
      this.container.add(hint);
    }

    // Keyboard fallback so the panel is still usable if pointer hitzones misbehave.
    if (!this._keyHandler && scene.input?.keyboard) {
      this._keyHandler = (event) => {
        if (event.key === 'Escape') {
          if (this.active) this.close();
          return;
        }
        const key = String(event.key || '');
        const idx = parseInt(key, 10) - 1;
        if (!this.active || Number.isNaN(idx) || idx < 0 || idx >= this._cards.length) return;
        const card = this._cards[idx];
        if (!card || card.purchased || !card.hitZone) return;
        card.hitZone.emit('pointerdown');
      };
      scene.input.keyboard.on('keydown', this._keyHandler);
    }
  }

  /** Render (or re-render) the card base graphic. */
  _drawCard(card, cx, cy, canAfford, accent) {
    card.clear();
    card.fillStyle(canAfford ? 0x111133 : 0x1a1a1a, 0.9);
    card.fillRoundedRect(cx, cy, ITEM_W, ITEM_H, 12);
    card.lineStyle(2, canAfford ? accent : 0x555555, 0.7);
    card.strokeRoundedRect(cx, cy, ITEM_W, ITEM_H, 12);
  }

  _purchaseItem(item, cardRef) {
    const scene = this.scene;
    if (scene.credits < item.cost) return;

    this._purchaseCount++;
    cardRef.purchased = true;
    scene.credits -= item.cost;
    scene.hud?.updateCredits?.(scene.credits);
    scene.statLogger?.logCreditsSpent(item.cost, `scrapyard:${item.id}`);
    scene.audio?.playScrapyardPurchase?.();

    this._creditsText?.setText(`${scene.credits} CR`);
    this._purchaseLabel?.setText(`${this._purchaseCount} / 2 purchased`);

    item.apply(scene);
    scene.showFloatingText?.(GAME.WIDTH / 2, GAME.HEIGHT / 2 - 60, `${item.name}!`, '#FFD700');

    // Mark this card visually as purchased (dim it)
    cardRef.hitZone?.removeAllListeners();
    cardRef.hitZone?.setInteractive(false);
    this._drawCard(cardRef.card, cardRef.cx, cardRef.cy, false, 0x555555);
    cardRef.nameText?.setStyle({ color: '#444444' });
    cardRef.descText?.setStyle({ color: '#333333' });
    cardRef.costText?.setStyle({ color: '#333333' });

    // After 2nd purchase: mark all remaining cards SOLD OUT
    if (this._purchaseCount >= MAX_PURCHASES) {
      this._markRemainingAsSoldOut();
      // The game clock is paused by the modal, so use the UI-native resource
      // clock. Closing reveals any level-up choices earned by shop XP.
      this._timerEvent = scene.resources?.timeout?.(() => {
        this._timerEvent = null;
        this.close();
      }, 350, 'ui') ?? scene.time?.delayedCall?.(350, () => this.close());
    }
  }

  /** Grey out all unpurchased cards and stamp "SOLD OUT". */
  _markRemainingAsSoldOut() {
    this._cards.forEach(cd => {
      if (cd.purchased) return;

      cd.hitZone?.removeAllListeners();
      cd.hitZone?.setInteractive(false);
      this._drawCard(cd.card, cd.cx, cd.cy, false, 0x333333);
      cd.nameText?.setStyle({ color: '#333333' });
      cd.descText?.setStyle({ color: '#222222' });
      cd.costText?.setStyle({ color: '#222222' });

      const soldOut = this.scene.add.text(
        cd.cx + ITEM_W / 2, cd.cy + ITEM_H / 2, 'SOLD OUT', {
          fontFamily: 'Arial Black, Arial', fontSize: '36px',
          color: '#CC2222', stroke: '#000000', strokeThickness: 5,
        }
      ).setOrigin(0.5).setAngle(-18);
      this.container.add(soldOut);
    });
  }

  close() {
    if (!this.active) return;
    this.active = false;
    DebugLogger.instance?.log('GAME', `ScrapyardPanel CLOSED purchases=${this._purchaseCount}`);

    const scene = this.scene;
    if (this._timerEvent) { this._timerEvent.destroy(); this._timerEvent = null; }
    if (this._keyHandler && scene.input?.keyboard) {
      scene.input.keyboard.off('keydown', this._keyHandler);
      this._keyHandler = null;
    }

    this.container.destroy();
    this.container = null;
    if (this._pauseToken) {
      this._pauseToken.release();
      this._pauseToken = null;
    }
    scene.upgradeManager?.flushQueuedSelections?.();
    if (this._onClose) this._onClose();
  }

  destroy() {
    const scene = this.scene;
    this._timerEvent?.destroy?.();
    this._timerEvent = null;
    if (this._keyHandler && scene?.input?.keyboard) {
      scene.input.keyboard.off('keydown', this._keyHandler);
    }
    this._keyHandler = null;
    this._onClose = null;
    this.container?.destroy?.();
    this._pauseToken?.release?.();
    this._pauseToken = null;
    this.container = null;
    this.active = false;
    this.scene = null;
  }
}
