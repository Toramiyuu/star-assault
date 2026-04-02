import { WORLD } from '../config/constants.js';
import { DebugLogger } from './DebugLogger.js';

// ── Shrine configuration ────────────────────────────────────────────────────
const SHRINE = {
  COUNT_MIN: 6,
  COUNT_MAX: 10,
  MIN_SPACING: 2000,        // minimum distance between shrines
  MARGIN: 800,              // distance from world edges
  PLACEMENT_ATTEMPTS: 50,   // rejection sampling limit per shrine
  ACTIVATION_RANGE: 80,     // px — player walks within to activate (instant)
  GLOW_RADIUS: 50,          // pulsing glow circle radius
  ICON_DEPTH: 12,           // above background, below gameplay objects
  GFX_DEPTH: 5,             // ground-level glow layer
  SPRITE_SIZE: 48,          // display size for Ludo shrine sprites (768px source -> 48px)
  ANIM_SPRITE_SIZE: 48,     // display size for animated shrine sprites
};

// ── Shrine type -> animation key mapping (animated spritesheets) ────────────
// shrine_damage has no animation — uses static sprite only
const SHRINE_ANIM_KEYS = {
  HEAL: 'anim_shrine_heal',
  SPEED: 'anim_shrine_speed',
  MYSTERY: 'anim_shrine_mystery',
  CURSED: 'anim_shrine_cursed',
};

// ── Shrine type -> Ludo static sprite key mapping ───────────────────────────
const SHRINE_LUDO_KEYS = {
  HEAL: 'ludo_shrine_heal',
  DAMAGE: 'ludo_shrine_damage',
  SPEED: 'ludo_shrine_speed',
  MYSTERY: 'ludo_shrine_mystery',
  CURSED: 'ludo_shrine_cursed',
};

// ── Shrine type -> animated spritesheet key mapping ─────────────────────────
const SHRINE_ANIM_SHEET_KEYS = {
  HEAL: 'ludo_shrine_heal_anim',
  SPEED: 'ludo_shrine_speed_anim',
  MYSTERY: 'ludo_shrine_mystery_anim',
  CURSED: 'ludo_shrine_cursed_anim',
};

// ── Shrine type definitions ─────────────────────────────────────────────────
// Each type has a color, icon letter, and an apply() that takes (scene, shrine)
const SHRINE_TYPES = {
  HEAL: {
    color: 0x44ff66,
    cssColor: '#44ff66',
    icon: 'H',
    label: 'HEALING SHRINE',
    apply(scene) {
      const maxHP = scene.playerMaxHP || 100;
      const heal = Math.ceil(maxHP * 0.30);
      scene.hp = Math.min((scene.hp || 0) + heal, maxHP);
      scene.showFloatingText?.(scene.player.x, scene.player.y - 80, `+${heal} HP`, '#44ff66');
      scene.cameraFX?.updateHealthVignette(scene.hp, maxHP);
    },
  },
  DAMAGE: {
    color: 0xff4444,
    cssColor: '#ff4444',
    icon: 'D',
    label: 'DAMAGE SHRINE',
    apply(scene) {
      // +25% damage for 30 seconds via percent modifier
      scene.playerStats?.addPercent('playerDamage', 0.25);
      scene.showFloatingText?.(scene.player.x, scene.player.y - 80, '+25% DMG (30s)', '#ff4444');
      scene.time.delayedCall(30000, () => {
        scene.playerStats?.removePercent('playerDamage', 0.25);
      });
    },
  },
  SPEED: {
    color: 0xffdd44,
    cssColor: '#ffdd44',
    icon: 'S',
    label: 'SPEED SHRINE',
    apply(scene) {
      // +30% speed for 20 seconds via percent modifier
      scene.playerStats?.addPercent('playerSpeed', 0.30);
      scene.showFloatingText?.(scene.player.x, scene.player.y - 80, '+30% SPD (20s)', '#ffdd44');
      scene.time.delayedCall(20000, () => {
        scene.playerStats?.removePercent('playerSpeed', 0.30);
      });
    },
  },
  MYSTERY: {
    color: 0xcc44ff,
    cssColor: '#cc44ff',
    icon: '?',
    label: 'MYSTERY SHRINE',
    apply(scene, shrine) {
      // Random positive or negative effect
      const roll = shrine._random();
      if (roll < 0.6) {
        // Positive: full heal + shield
        scene.hp = scene.playerMaxHP || 100;
        scene.playerShieldCurrent = scene.playerShield || 50;
        scene.showFloatingText?.(scene.player.x, scene.player.y - 80, 'FULL RESTORE!', '#cc44ff');
      } else {
        // Negative: lose 15% current HP + slow for 10s
        const loss = Math.ceil((scene.hp || 1) * 0.15);
        scene.hp = Math.max(1, (scene.hp || 1) - loss);
        scene.playerStats?.addPercent('playerSpeed', -0.20);
        scene.showFloatingText?.(scene.player.x, scene.player.y - 80, `CURSED! -${loss} HP, -20% SPD`, '#ff6600');
        scene.time.delayedCall(10000, () => {
          scene.playerStats?.removePercent('playerSpeed', -0.20);
        });
      }
    },
  },
  CURSED: {
    color: 0xaa2222,
    cssColor: '#aa2222',
    icon: '!',
    label: 'CURSED SHRINE',
    apply(scene) {
      // +50% damage permanently but lose 20% max HP permanently
      scene.playerStats?.addPercent('playerDamage', 0.50);
      const hpLoss = Math.ceil((scene.playerMaxHP || 100) * 0.20);
      scene.playerStats?.addFlat('playerMaxHP', -hpLoss);
      // Clamp current HP to new max
      scene.hp = Math.min(scene.hp || 1, scene.playerMaxHP || 1);
      scene.showFloatingText?.(scene.player.x, scene.player.y - 80,
        `+50% DMG FOREVER! -${hpLoss} MAX HP`, '#aa2222');
      scene.cameraFX?.updateHealthVignette(scene.hp, scene.playerMaxHP || 1);
    },
  },
};

const SHRINE_TYPE_KEYS = Object.keys(SHRINE_TYPES);

/**
 * ShrineManager — Random encounter shrines scattered across the world.
 *
 * Spawns 6-10 shrines at seeded random positions with 5 types:
 * HEAL, DAMAGE, SPEED, MYSTERY, CURSED.
 *
 * Activation: player walks within 80px, shrine activates instantly (one-time use).
 * Visual: animated Ludo sprites per type (or static sprite fallback).
 * Shown on minimap as colored dots (only in explored fog cells).
 */
export class ShrineManager {
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;
    this.shrines = [];

    // World-space graphics for glow VFX overlays (pulsing aura around sprites)
    this.gfx = scene.add.graphics();
    this.gfx.setDepth(SHRINE.GFX_DEPTH);
    this.gfx.setScrollFactor(1);
  }

  // ── Initialization ──────────────────────────────────────────────────────
  init() {
    this._placeShrines();
  }

  // ── Per-frame update ────────────────────────────────────────────────────
  update(time, _delta) {
    this._checkProximity();
    this._drawVisuals(time);
  }

  // ── Placement ───────────────────────────────────────────────────────────

  /**
   * Generate 6-10 shrines via seeded random + rejection sampling.
   * Each shrine must be MIN_SPACING px from all others and MARGIN from world edges.
   * Also respects totem positions to avoid overlap.
   */
  _placeShrines() {
    const count = SHRINE.COUNT_MIN +
      Math.floor(this.random() * (SHRINE.COUNT_MAX - SHRINE.COUNT_MIN + 1));

    for (let i = 0; i < count; i++) {
      let x, y;
      let placed = false;

      for (let attempt = 0; attempt < SHRINE.PLACEMENT_ATTEMPTS; attempt++) {
        x = SHRINE.MARGIN + this.random() * (WORLD.WIDTH - 2 * SHRINE.MARGIN);
        y = SHRINE.MARGIN + this.random() * (WORLD.HEIGHT - 2 * SHRINE.MARGIN);

        if (!this._tooCloseToExisting(x, y)) {
          placed = true;
          break;
        }
      }

      // Pick a shrine type using seeded random
      const typeKey = SHRINE_TYPE_KEYS[Math.floor(this.random() * SHRINE_TYPE_KEYS.length)];
      const typeDef = SHRINE_TYPES[typeKey];

      const shrine = {
        x, y,
        type: typeKey,
        typeDef,
        activated: false,
        pulsePhase: this.random() * Math.PI * 2,
        _iconText: null,
        _sprite: null,     // Ludo animated/static sprite (primary visual)
        _random: this.random, // pass random ref for MYSTERY type
      };

      this.shrines.push(shrine);

      // Create animated/static sprite as the primary visual
      this._createShrineVisual(shrine);
    }

    DebugLogger.instance?.log('GAME', 'SHRINES_PLACED', {
      count: this.shrines.length,
      types: this.shrines.map(s => s.type),
    });
  }

  /**
   * Create the Ludo animated sprite for a shrine. Falls back to static sprite,
   * then to floating icon text if no Ludo art is available.
   *
   * Priority: animated spritesheet > static Ludo image > icon text fallback.
   * Also places a craftpix crystal decorative base beneath the shrine sprite
   * when available (heal=crystal_1, damage=crystal_2, speed=crystal_3).
   */
  _createShrineVisual(shrine) {
    const scene = this.scene;
    const animKey = SHRINE_ANIM_KEYS[shrine.type];
    const sheetKey = SHRINE_ANIM_SHEET_KEYS[shrine.type];
    const staticKey = SHRINE_LUDO_KEYS[shrine.type];

    // Try animated spritesheet first (shrine_damage has none)
    if (animKey && sheetKey && scene.textures.exists(sheetKey)) {
      const sprite = scene.add.sprite(shrine.x, shrine.y, sheetKey, 0)
        .setDepth(SHRINE.ICON_DEPTH)
        .setDisplaySize(SHRINE.ANIM_SPRITE_SIZE, SHRINE.ANIM_SPRITE_SIZE)
        .setScrollFactor(1);

      if (scene.anims.exists(animKey)) {
        sprite.play(animKey);
      }

      // Gentle float animation to match the old icon text behavior
      scene.tweens.add({
        targets: sprite,
        y: shrine.y - 4,
        duration: 1500,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
        delay: shrine.pulsePhase * 200,
      });

      shrine._sprite = sprite;
      this._addCrystalBase(shrine);
      return;
    }

    // Fallback: static Ludo image (e.g. shrine_damage has no animation)
    if (staticKey && scene.textures.exists(staticKey)) {
      const sprite = scene.add.image(shrine.x, shrine.y, staticKey)
        .setDepth(SHRINE.ICON_DEPTH)
        .setDisplaySize(SHRINE.SPRITE_SIZE, SHRINE.SPRITE_SIZE)
        .setScrollFactor(1);

      // Gentle float animation
      scene.tweens.add({
        targets: sprite,
        y: shrine.y - 4,
        duration: 1500,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
        delay: shrine.pulsePhase * 200,
      });

      shrine._sprite = sprite;
      this._addCrystalBase(shrine);
      return;
    }

    // Final fallback: procedural icon text
    this._createIconText(shrine);
  }

  /**
   * Place a small craftpix crystal sprite beneath the shrine as a decorative
   * base. Maps shrine type to crystal variant:
   *   HEAL -> cp_crystal_1, DAMAGE -> cp_crystal_2, SPEED -> cp_crystal_3
   *   MYSTERY/CURSED -> cp_crystal_1 (default)
   */
  _addCrystalBase(shrine) {
    const crystalMap = { HEAL: 1, DAMAGE: 2, SPEED: 3, MYSTERY: 1, CURSED: 1 };
    const crystalKey = `cp_crystal_${crystalMap[shrine.type] || 1}`;

    if (!this.scene.textures.exists(crystalKey)) return;

    const crystal = this.scene.add.image(shrine.x, shrine.y + 10, crystalKey)
      .setDepth(SHRINE.ICON_DEPTH - 1) // one layer below the shrine sprite
      .setAlpha(0.4)
      .setScale(0.15)
      .setScrollFactor(1);

    shrine._crystalBase = crystal;
  }

  /**
   * Create the floating icon letter text for a shrine (fallback only).
   * Shows the shrine type letter (H/D/S/?/!) in the type's color.
   */
  _createIconText(shrine) {
    const text = this.scene.add.text(shrine.x, shrine.y - 30, shrine.typeDef.icon, {
      fontSize: '24px',
      fontFamily: 'Arial Black, Arial',
      color: shrine.typeDef.cssColor,
      stroke: '#000000',
      strokeThickness: 3,
      align: 'center',
    });
    text.setOrigin(0.5);
    text.setDepth(SHRINE.ICON_DEPTH);
    text.setScrollFactor(1); // world-space

    // Gentle float animation
    this.scene.tweens.add({
      targets: text,
      y: shrine.y - 36,
      duration: 1500,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
      delay: shrine.pulsePhase * 200,
    });

    shrine._iconText = text;
  }

  /** Check if (x, y) is too close to any already-placed shrine or totem. */
  _tooCloseToExisting(x, y) {
    // Check against other shrines
    for (let i = 0; i < this.shrines.length; i++) {
      const s = this.shrines[i];
      if (Math.hypot(s.x - x, s.y - y) < SHRINE.MIN_SPACING) return true;
    }
    // Check against totems (avoid overlapping totem positions)
    const totems = this.scene.totemManager?.totems;
    if (totems) {
      for (let i = 0; i < totems.length; i++) {
        if (Math.hypot(totems[i].x - x, totems[i].y - y) < 1200) return true;
      }
    }
    return false;
  }

  // ── Proximity & Activation ──────────────────────────────────────────────

  _checkProximity() {
    const player = this.scene.player;
    if (!player?.active || this.scene.isGameOver) return;

    for (let i = 0; i < this.shrines.length; i++) {
      const shrine = this.shrines[i];
      if (shrine.activated) continue;

      const dist = Math.hypot(player.x - shrine.x, player.y - shrine.y);
      if (dist <= SHRINE.ACTIVATION_RANGE) {
        this._activateShrine(i);
      }
    }
  }

  _activateShrine(index) {
    const shrine = this.shrines[index];
    shrine.activated = true;
    this.scene.audio?.playShrineActivation?.();

    // Apply the shrine effect
    shrine.typeDef.apply(this.scene, shrine);

    // Visual feedback: particle burst in shrine color
    this.scene.particles?.burst(shrine.x, shrine.y, {
      texture: 'particle_soft',
      count: 15,
      lifespan: 600,
      speed: { min: 60, max: 200 },
      scale: { start: 0.5, end: 0 },
      alpha: { start: 1, end: 0 },
      tint: [shrine.typeDef.color, 0xffffff],
      depth: 20,
    });

    // Grey out the sprite on activation — stop animation, tint grey, reduce alpha
    if (shrine._sprite?.scene) {
      if (shrine._sprite.anims) {
        shrine._sprite.stop();
      }
      shrine._sprite.setTint(0x666666);
      shrine._sprite.setAlpha(0.4);
    }

    // Grey out the crystal base on activation
    if (shrine._crystalBase?.scene) {
      shrine._crystalBase.setTint(0x666666);
      shrine._crystalBase.setAlpha(0.2);
    }

    // Grey out the icon text (fallback visuals)
    if (shrine._iconText?.scene) {
      shrine._iconText.setColor('#666666');
      shrine._iconText.setAlpha(0.5);
    }

    // Camera feedback
    this.scene.cameraFX?.shake(100, 0.005);

    // Sound feedback (use existing totem activation SFX if available)
    this.scene.audio?.playWaveCompleteSFX?.();

    DebugLogger.instance?.log('GAME', 'SHRINE_ACTIVATED', {
      index,
      type: shrine.type,
      x: shrine.x,
      y: shrine.y,
    });
  }

  // ── Visuals ─────────────────────────────────────────────────────────────

  _drawVisuals(time) {
    this.gfx.clear();

    for (let i = 0; i < this.shrines.length; i++) {
      const shrine = this.shrines[i];
      this._drawShrine(shrine, time);
    }
  }

  /**
   * Draw VFX overlay for a shrine.
   * When a Ludo sprite exists: thin stroke ring only (no fill).
   * When no sprite exists: full procedural fallback (legacy only).
   */
  _drawShrine(shrine, time) {
    const { x, y, typeDef, activated, pulsePhase } = shrine;

    if (activated) {
      // Dormant: small grey dot only if no sprite (legacy fallback)
      if (!shrine._sprite?.scene) {
        this.gfx.fillStyle(0x444444, 0.3);
        this.gfx.fillCircle(x, y, 15);
      }
      return;
    }

    const pulse = 0.5 + 0.5 * Math.sin(time * 0.004 + pulsePhase);

    if (shrine._sprite?.scene) {
      // Sprite exists: thin stroke glow ring only — no filled circles on top of sprite
      const ringAlpha = 0.12 + 0.08 * pulse;
      this.gfx.lineStyle(1.5, typeDef.color, ringAlpha);
      this.gfx.strokeCircle(x, y, SHRINE.GLOW_RADIUS + 20 * pulse);
    } else {
      // No sprite — full procedural fallback (legacy)
      this.gfx.fillStyle(typeDef.color, 0.06 + 0.04 * pulse);
      this.gfx.fillCircle(x, y, SHRINE.GLOW_RADIUS + 20 * pulse);

      this.gfx.fillStyle(typeDef.color, 0.25 + 0.1 * pulse);
      this.gfx.fillCircle(x, y, 20);

      this.gfx.fillStyle(0xffffff, 0.4 + 0.2 * pulse);
      this.gfx.fillCircle(x, y, 6);
    }
  }

  // ── Public API for MinimapManager ──────────────────────────────────────

  /** Get shrine color for minimap rendering. Returns hex int. */
  getShrineColor(shrine) {
    return shrine.activated ? 0x666666 : shrine.typeDef.color;
  }

  // ── Cleanup ─────────────────────────────────────────────────────────────

  destroy() {
    for (const shrine of this.shrines) {
      if (shrine._iconText?.scene) {
        shrine._iconText.destroy();
      }
      shrine._iconText = null;

      if (shrine._sprite?.scene) {
        shrine._sprite.destroy();
      }
      shrine._sprite = null;

      if (shrine._crystalBase?.scene) {
        shrine._crystalBase.destroy();
      }
      shrine._crystalBase = null;
    }

    if (this.gfx) {
      this.gfx.destroy();
      this.gfx = null;
    }

    this.shrines = [];
  }
}

export { SHRINE_TYPES };
