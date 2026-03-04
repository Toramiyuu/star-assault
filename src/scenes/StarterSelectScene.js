import { Scene } from 'phaser';
import { GAME } from '../config/constants.js';
import { UPGRADES } from '../config/upgrades.js';
import { WEAPON_CONFIGS } from '../config/weapons.js';

// Card constants — match UpgradeCardUI exactly for visual consistency
const CARD_W   = 920;
const CARD_H   = 380;
const CARD_GAP = 16;
const BAND_H   = 54;
const ICON_CX  = -CARD_W / 2 + 126;   // icon circle centre X (relative to card centre)
const ICON_R   = 100;
const CONTENT_X  = ICON_CX + ICON_R + 28;
const CONTENT_RX = CARD_W / 2 - 28;
const CONTENT_W  = CONTENT_RX - CONTENT_X;
// Rarity accent colors for weapon cards
const RARITY_HEX = {
  common: 0x4CAF50,
  rare:   0x2196F3,
  epic:   0x9C27B0,
};
const DEFAULT_ACCENT = 0x4CAF50; // fallback

/**
 * StarterSelectScene — Phase 13-03 (Survivor.io weapon overhaul)
 *
 * Shows 3 vertically-stacked RNG-drawn weapon cards from the full 40-weapon pool.
 * Layout mirrors UpgradeCardUI: rarity band, icon circle, content zone.
 * Player taps a card to select, then taps START RUN.
 *
 * Key: 'StarterSelectScene'
 * Routes to: 'Game' via this.scene.start('Game', { starterWeaponId, seed, dev })
 */
export class StarterSelectScene extends Scene {
  constructor() {
    super('StarterSelectScene');
  }

  create(data) {
    this._seed    = data?.seed || 'starassault-default';
    this._devMode = data?.dev  || false;

    // Per-run random seed so weapon selection changes every game
    const dailySeed = Math.floor(Math.random() * 2147483647);
    this._rng = mulberry32(dailySeed);

    this._selectedId  = null;
    this._cardObjects = []; // { container, weaponId, bg }

    this._buildUI();
  }

  _buildUI() {
    // ── Background ─────────────────────────────────────────────────────────
    this.add.rectangle(GAME.WIDTH / 2, GAME.HEIGHT / 2, GAME.WIDTH, GAME.HEIGHT, 0x000000);

    // Star field
    for (let i = 0; i < 60; i++) {
      const sx   = Phaser.Math.Between(0, GAME.WIDTH);
      const sy   = Phaser.Math.Between(0, GAME.HEIGHT);
      const size = Phaser.Math.FloatBetween(0.5, 2.5);
      this.add.circle(sx, sy, size, 0xffffff, Phaser.Math.FloatBetween(0.2, 0.7));
    }

    // ── Title ──────────────────────────────────────────────────────────────
    this.add.text(GAME.WIDTH / 2, 180, 'CHOOSE YOUR WEAPON', {
      fontFamily: 'Arial Black, Arial',
      fontSize:   '56px',
      color:      '#ffffff',
      fontStyle:  'bold',
      stroke:     '#000000',
      strokeThickness: 5,
    }).setOrigin(0.5);

    this.add.text(GAME.WIDTH / 2, 270, 'Select your starting weapon — auto-fires every run', {
      fontFamily: 'Arial',
      fontSize:   '30px',
      color:      '#dddddd',
      stroke:     '#000000',
      strokeThickness: 3,
    }).setOrigin(0.5);

    // ── Card draw — full 40-weapon pool ───────────────────────────────────
    const allWeapons = UPGRADES.filter(u => u.type === 'weapon' && WEAPON_CONFIGS[u.id]?.starterEligible !== false);
    const shuffled   = shuffleSeeded(allWeapons, this._rng);
    const chosen     = shuffled.slice(0, 3);

    // Vertical stack — 3 cards centred
    const totalH  = chosen.length * CARD_H + (chosen.length - 1) * CARD_GAP;
    const startY  = 380; // top edge of first card
    const cardCX  = GAME.WIDTH / 2;

    chosen.forEach((weapon, idx) => {
      const cardCY = startY + CARD_H / 2 + idx * (CARD_H + CARD_GAP);
      const { container, bg, accentHex } = this._buildCard(cardCX, cardCY, weapon);
      this._cardObjects.push({ container, weaponId: weapon.id, bg, accentHex });
    });

    // ── START RUN button (simple rect + hit zone, NOT a Container) ─────────
    const btnY = startY + totalH + 80;
    this._startBtnY    = btnY;
    this._startBtnGfx  = this.add.graphics().setAlpha(0);
    this._startBtnGfx.fillStyle(0x2a7a2a, 1);
    this._startBtnGfx.fillRoundedRect(GAME.WIDTH / 2 - 220, btnY - 44, 440, 88, 14);
    this._startBtnGfx.lineStyle(3, 0x44ff44, 1);
    this._startBtnGfx.strokeRoundedRect(GAME.WIDTH / 2 - 220, btnY - 44, 440, 88, 14);

    this._startBtnLabel = this.add.text(GAME.WIDTH / 2, btnY, 'START RUN', {
      fontFamily: 'Arial Black, Arial',
      fontSize:   '44px',
      color:      '#ffffff',
      fontStyle:  'bold',
    }).setOrigin(0.5).setAlpha(0);

    // Interactive zone as a plain Rectangle (no Container = no hitAreaCallback crash)
    this._startBtnHit = this.add.rectangle(GAME.WIDTH / 2, btnY, 440, 88, 0x000000, 0);
    this._startBtnHit.setInteractive({ useHandCursor: true });
    this._startBtnHit.setAlpha(0);
    this._startBtnHit.on('pointerdown', () => this._onStartRun());

    // Hint
    this.add.text(GAME.WIDTH / 2, btnY + 80, 'More weapons unlock as you level up during the run', {
      fontFamily: 'Arial',
      fontSize:   '26px',
      color:      '#888888',
      stroke:     '#000000',
      strokeThickness: 2,
    }).setOrigin(0.5);
  }

  // ── Card builder ────────────────────────────────────────────────────────

  _buildCard(cx, cy, weapon) {
    const accentHex = RARITY_HEX[weapon.rarity] ?? DEFAULT_ACCENT;

    const container = this.add.container(cx, cy);

    // Background (rarity-styled)
    const bg = this.add.graphics();
    this._drawCardBg(bg, accentHex, false);
    container.add(bg);

    // Icon zone background
    const iconYOffset = BAND_H / 2 + 8;
    const iconBg = this.add.graphics();
    iconBg.fillStyle(0x010108, 0.95);
    iconBg.fillCircle(ICON_CX, iconYOffset, ICON_R);
    container.add(iconBg);

    // Weapon image or coloured-circle fallback
    const texKey    = `upgrade_${weapon.id}`;
    const hasTexture = this.textures.exists(texKey) &&
                       this.textures.get(texKey).source[0]?.width > 4;
    if (hasTexture) {
      const icon = this.add.image(ICON_CX, iconYOffset, texKey);
      icon.setDisplaySize(ICON_R * 2, ICON_R * 2);
      container.add(icon);
    } else {
      const circ = this.add.graphics();
      circ.fillStyle(accentHex, 0.6);
      circ.fillCircle(ICON_CX, iconYOffset, ICON_R - 8);
      container.add(circ);
      const lt = this.add.text(ICON_CX, iconYOffset, weapon.name[0] || 'W', {
        fontFamily: 'Arial', fontSize: '72px', color: '#ffffff', fontStyle: 'bold',
      }).setOrigin(0.5);
      container.add(lt);
    }

    // Rarity ring over icon
    const ring = this.add.graphics();
    ring.lineStyle(4, accentHex, 0.95);
    ring.strokeCircle(ICON_CX, iconYOffset, ICON_R);
    ring.lineStyle(8, accentHex, 0.20);
    ring.strokeCircle(ICON_CX, iconYOffset, ICON_R + 6);
    container.add(ring);

    // ── Content zone ───────────────────────────────────────────────────────
    const bandBottom = -CARD_H / 2 + BAND_H;
    const contentTop = bandBottom + 16;

    // Rarity label left-aligned in band
    const rarityLabel = (weapon.rarity || 'common').toUpperCase();
    const badgeBg = this.add.graphics();
    badgeBg.fillStyle(accentHex, 1.0);
    badgeBg.fillRoundedRect(-CARD_W / 2 + 10, -CARD_H / 2 + 8, rarityLabel.length * 12 + 20, 30, 6);
    container.add(badgeBg);
    container.add(this.add.text(-CARD_W / 2 + 20 + (rarityLabel.length * 6), -CARD_H / 2 + 23, rarityLabel, {
      fontSize: '16px', fontStyle: 'bold', color: '#FFFFFF',
      stroke: '#000000', strokeThickness: 2,
    }).setOrigin(0.5));

    // WEAPON label right-aligned in band
    container.add(this.add.text(CONTENT_RX, -CARD_H / 2 + BAND_H / 2, 'WEAPON', {
      fontFamily: 'Arial Black, Arial', fontSize: '18px', color: '#000000', fontStyle: 'bold',
    }).setOrigin(1, 0.5));

    // Weapon name
    container.add(this.add.text(CONTENT_X, contentTop, weapon.name, {
      fontFamily: 'Arial Black, Arial',
      fontSize:   '36px',
      color:      '#FFFFFF',
      fontStyle:  'bold',
      wordWrap:   { width: CONTENT_W - 80 },
    }).setOrigin(0, 0));

    // Level stat (hero line)
    container.add(this.add.text(CONTENT_X, contentTop + 52, 'LEVEL 1', {
      fontFamily: 'Arial Black, Arial',
      fontSize:   '38px',
      color:      '#EF9A9A',
      fontStyle:  'bold',
      stroke:     '#000000',
      strokeThickness: 4,
    }).setOrigin(0, 0));

    // Description — anchored to bottom
    const l1Desc = weapon.levels?.[0]?.description || weapon.description || '';
    container.add(this.add.text(CONTENT_X, CARD_H / 2 - 16, l1Desc, {
      fontFamily: 'Arial',
      fontSize:   '21px',
      color:      '#B8CDE0',
      wordWrap:   { width: CONTENT_W },
      lineSpacing: 4,
    }).setOrigin(0, 1));

    // Synergy hint
    if (weapon.synergy) {
      container.add(this.add.text(CONTENT_RX, CARD_H / 2 - 12, `Synergy: ${weapon.synergy}`, {
        fontFamily: 'Arial', fontSize: '17px', color: '#446688',
      }).setOrigin(1, 1));
    }

    // ── Hit zone (plain Rectangle inside container — reliable in Phaser 3) ─
    const hitZone = this.add.rectangle(0, 0, CARD_W, CARD_H, 0x000000, 0);
    hitZone.setInteractive({ useHandCursor: true });
    hitZone.on('pointerover', () => {
      if (this._selectedId === weapon.id) return;
      bg.clear();
      this._drawCardBg(bg, accentHex, true);
      this.tweens.add({ targets: container, scaleX: 1.02, scaleY: 1.02, duration: 80 });
    });
    hitZone.on('pointerout', () => {
      if (this._selectedId === weapon.id) return;
      bg.clear();
      this._drawCardBg(bg, accentHex, false);
      this.tweens.add({ targets: container, scaleX: 1, scaleY: 1, duration: 80 });
    });
    hitZone.on('pointerdown', () => this._selectCard(weapon.id, accentHex));
    container.add(hitZone);

    return { container, bg, accentHex };
  }

  _drawCardBg(bg, rarityHex, highlighted) {
    const hw = CARD_W / 2;
    const hh = CARD_H / 2;

    if (highlighted) {
      bg.lineStyle(28, rarityHex, 0.18);
      bg.strokeRoundedRect(-hw - 12, -hh - 12, CARD_W + 24, CARD_H + 24, 24);
      bg.lineStyle(14, rarityHex, 0.38);
      bg.strokeRoundedRect(-hw - 6, -hh - 6, CARD_W + 12, CARD_H + 12, 20);
      bg.lineStyle(5, rarityHex, 0.65);
      bg.strokeRoundedRect(-hw - 1, -hh - 1, CARD_W + 2, CARD_H + 2, 16);
    } else {
      bg.lineStyle(20, rarityHex, 0.08);
      bg.strokeRoundedRect(-hw - 8, -hh - 8, CARD_W + 16, CARD_H + 16, 24);
      bg.lineStyle(10, rarityHex, 0.18);
      bg.strokeRoundedRect(-hw - 4, -hh - 4, CARD_W + 8, CARD_H + 8, 20);
      bg.lineStyle(3, rarityHex, 0.40);
      bg.strokeRoundedRect(-hw - 1, -hh - 1, CARD_W + 2, CARD_H + 2, 16);
    }

    // Card body
    bg.fillStyle(highlighted ? 0x0e0e2a : 0x09091e, 0.98);
    bg.fillRoundedRect(-hw, -hh, CARD_W, CARD_H, 16);

    // Rarity header band
    bg.fillStyle(rarityHex, highlighted ? 0.92 : 0.82);
    bg.fillRoundedRect(-hw, -hh, CARD_W, BAND_H, { tl: 16, tr: 16, bl: 0, br: 0 });

    // Diagonal stripe texture on band
    bg.lineStyle(1, 0xffffff, highlighted ? 0.12 : 0.07);
    for (let sx = -hw - BAND_H; sx < hw + BAND_H; sx += 36) {
      bg.lineBetween(sx, -hh + BAND_H, sx + BAND_H, -hh);
    }

    // Rarity wash on body
    bg.fillStyle(rarityHex, highlighted ? 0.12 : 0.07);
    bg.fillRoundedRect(-hw, -hh + BAND_H, CARD_W, CARD_H - BAND_H, { tl: 0, tr: 0, bl: 16, br: 16 });

    // Separator above description
    const sepY = CARD_H / 2 - 72;
    bg.lineStyle(1, rarityHex, highlighted ? 0.50 : 0.30);
    bg.lineBetween(CONTENT_X, sepY, hw - 28, sepY);

    // Border
    bg.lineStyle(highlighted ? 3 : 2, highlighted ? 0xffffff : rarityHex, highlighted ? 0.95 : 0.80);
    bg.strokeRoundedRect(-hw, -hh, CARD_W, CARD_H, 16);
  }

  // ── Selection logic ────────────────────────────────────────────────────

  _selectCard(weaponId, _accentHex) {
    this._selectedId = weaponId;

    this._cardObjects.forEach(({ container, weaponId: wid, bg, accentHex: cardAccent }) => {
      if (wid === weaponId) {
        bg.clear();
        this._drawCardBg(bg, cardAccent, true);
        this.tweens.add({ targets: container, scaleX: 1.03, scaleY: 1.03, duration: 100 });
        container.setAlpha(1.0);
      } else {
        bg.clear();
        this._drawCardBg(bg, cardAccent, false);
        this.tweens.add({ targets: container, scaleX: 1, scaleY: 1, duration: 100 });
        container.setAlpha(0.45);
      }
    });

    // Show START RUN button if not yet visible
    if (this._startBtnGfx.alpha === 0) {
      this.tweens.add({
        targets: [this._startBtnGfx, this._startBtnLabel, this._startBtnHit],
        alpha: 1,
        duration: 220,
      });
      // Pulse tween on label
      this.tweens.add({
        targets: this._startBtnLabel,
        scaleX: { from: 1, to: 1.04 },
        scaleY: { from: 1, to: 1.04 },
        duration: 600,
        yoyo: true,
        repeat: -1,
        delay: 250,
      });
    }
  }

  _onStartRun() {
    if (!this._selectedId) return;
    // Stop menu music that carried over from MenuScene
    this.game.registry.get('menuMusic')?.stop();
    this.game.registry.remove('menuMusic');
    this.scene.start('Game', {
      seed:            this._seed,
      dev:             this._devMode,
      starterWeaponId: this._selectedId,
    });
  }
}

// ── Utilities ──────────────────────────────────────────────────────────────

function mulberry32(seed) {
  let s = seed >>> 0;
  return function () {
    s |= 0;
    s = s + 0x6d2b79f5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function shuffleSeeded(arr, rng) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
