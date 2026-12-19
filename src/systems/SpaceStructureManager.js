/**
 * SpaceStructureManager.js — Single-sprite station system with turrets & capture.
 *
 * Each station is a single complete Phaser.GameObjects.Image placed at world
 * coordinates. Turrets are separate sprites at offset positions. PointLights
 * provide animated lighting effects.
 *
 * Station types:
 *   - Friendly: HP regen, shield dome, warm lighting
 *   - Derelict: damaged, sparks, hidden loot cache
 *   - Hostile: turrets, warning beacons, capturable
 *
 * Shadow casting, radar integration, and PointLight effects included.
 */

import { WORLD, SPACE_STRUCTURE } from '../config/constants.js';
import { DebugLogger } from './DebugLogger.js';
import { getRunStream } from './RunRngService.js';

// ── Station type definitions ────────────────────────────────────────────────
// Each type has 2 sprite variants, a target display size, and a faction.
const STATION_TYPES = {
  MILITARY: {
    name: 'Large Military Station',
    faction: 'hostile',
    keys: ['station_military_01', 'station_military_02'],
    displayWidth: 2048,
    displayHeight: 1536,
  },
  RESEARCH: {
    name: 'Research Station',
    faction: 'friendly',
    keys: ['station_research_01', 'station_research_02'],
    displayWidth: 1536,
    displayHeight: 1024,
  },
  DERELICT: {
    name: 'Derelict Wreck',
    faction: 'derelict',
    keys: ['station_derelict_01', 'station_derelict_02'],
    displayWidth: 1280,
    displayHeight: 768,
  },
  OUTPOST: {
    name: 'Small Outpost',
    faction: 'friendly',
    keys: ['station_outpost_01', 'station_outpost_02'],
    displayWidth: 768,
    displayHeight: 768,
  },
  FUEL_DEPOT: {
    name: 'Fuel Depot',
    faction: 'hostile',
    keys: ['station_fuel_01', 'station_fuel_02'],
    displayWidth: 1024,
    displayHeight: 640,
  },
};

// ── Turret mount offsets per station type ────────────────────────────────────
const TURRET_MOUNTS = {
  MILITARY: [
    { x: -400, y: -300 },   // top-left corner
    { x: 400, y: -300 },    // top-right corner
    { x: -400, y: 300 },    // bottom-left corner
    { x: 400, y: 300 },     // bottom-right corner
    { x: 0, y: -300 },      // top center
    { x: 0, y: 300 },       // bottom center
    { x: -600, y: 0 },      // left wing
    { x: 600, y: 0 },       // right wing
  ],
  FUEL_DEPOT: [
    { x: -200, y: -100 },
    { x: 200, y: -100 },
    { x: -200, y: 100 },
    { x: 200, y: 100 },
  ],
  // Research and outpost are friendly — no turrets
  // Derelicts are abandoned — no turrets
};

// ── Turret constants ─────────────────────────────────────────────────────────
const TURRET = {
  DETECTION_RANGE: 800,
  FIRE_RATE: 2000,
  ACQUIRE_DELAY: 500,
  PROJECTILE_SPEED: 300,
  PROJECTILE_DAMAGE: 0.15,
  TURRET_HP: 200,
  MAX_PROJECTILES: 30,
  CULL_RANGE: 500,
};

export class SpaceStructureManager {
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;
    this.cosmeticRandom = getRunStream(scene, 'world/structures/cosmetic');

    /** @type {Array<Object>} Placed stations */
    this.structures = [];

    /** @type {Phaser.GameObjects.Image[]} Shadow pool */
    this._shadowPool = [];
    this._shadowActive = [];

    /** @type {Array<Object>} All turrets across all hostile stations */
    this._allTurrets = [];
    this._suppressed = false;

    /** @type {Phaser.Physics.Arcade.Group} Turret projectile pool */
    this._turretBullets = null;

  }

  // ── Procedural texture generation (fallback for missing assets) ───────────

  static createTextures(scene) {
    if (scene.textures.exists('structure_shadow')) return;

    // Shadow ellipse (64x64)
    const sc = document.createElement('canvas');
    sc.width = 64; sc.height = 64;
    const sctx = sc.getContext('2d');
    const grad = sctx.createRadialGradient(32, 32, 0, 32, 32, 30);
    grad.addColorStop(0, 'rgba(0,0,0,0.6)');
    grad.addColorStop(0.7, 'rgba(0,0,0,0.25)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    sctx.fillStyle = grad;
    sctx.beginPath();
    sctx.ellipse(32, 32, 30, 22, 0, 0, Math.PI * 2);
    sctx.fill();
    scene.textures.addCanvas('structure_shadow', sc);

    // Fallback turret texture
    if (!scene.textures.exists('turret_idle_base')) {
      const c = document.createElement('canvas');
      c.width = 64; c.height = 64;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#333344';
      ctx.beginPath(); ctx.arc(32, 32, 20, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#555566';
      ctx.fillRect(28, 8, 8, 24);
      ctx.fillStyle = '#444455';
      ctx.beginPath(); ctx.arc(32, 32, 10, 0, Math.PI * 2); ctx.fill();
      scene.textures.addCanvas('turret_idle_base', c);
    }
    if (!scene.textures.exists('turret_bullet')) {
      // Elongated projectile: 32x10 canvas, horizontal bolt pointing right.
      // Bullet is rotated to face direction of travel when fired.
      const bc = document.createElement('canvas');
      bc.width = 32; bc.height = 10;
      const bctx = bc.getContext('2d');

      // Outer glow — wide soft orange halo
      const glow = bctx.createRadialGradient(16, 5, 0, 16, 5, 10);
      glow.addColorStop(0, 'rgba(255,120,30,0.5)');
      glow.addColorStop(1, 'rgba(255,60,0,0)');
      bctx.fillStyle = glow;
      bctx.fillRect(0, 0, 32, 10);

      // Core bolt — elongated bright orange rod
      const coreGrad = bctx.createLinearGradient(0, 5, 32, 5);
      coreGrad.addColorStop(0, 'rgba(255,80,0,0)');
      coreGrad.addColorStop(0.15, 'rgba(255,140,40,0.9)');
      coreGrad.addColorStop(0.5, 'rgba(255,200,80,1)');
      coreGrad.addColorStop(0.85, 'rgba(255,140,40,0.9)');
      coreGrad.addColorStop(1, 'rgba(255,80,0,0)');
      bctx.fillStyle = coreGrad;
      bctx.fillRect(2, 3, 28, 4);

      // Bright white hot centre
      bctx.fillStyle = 'rgba(255,255,200,0.85)';
      bctx.fillRect(8, 4, 16, 2);

      scene.textures.addCanvas('turret_bullet', bc);
    }
    if (!scene.textures.exists('hostile_beacon')) {
      const hc = document.createElement('canvas');
      hc.width = 32; hc.height = 32;
      const hctx = hc.getContext('2d');
      hctx.fillStyle = '#ff2222';
      hctx.beginPath(); hctx.arc(16, 16, 10, 0, Math.PI * 2); hctx.fill();
      hctx.fillStyle = '#ff8844';
      hctx.beginPath(); hctx.arc(16, 16, 5, 0, Math.PI * 2); hctx.fill();
      scene.textures.addCanvas('hostile_beacon', hc);
    }
    if (!scene.textures.exists('friendly_shield')) {
      const fc = document.createElement('canvas');
      fc.width = 256; fc.height = 256;
      const fctx = fc.getContext('2d');
      const fg = fctx.createRadialGradient(128, 128, 60, 128, 128, 120);
      fg.addColorStop(0, 'rgba(68,136,255,0.05)');
      fg.addColorStop(0.8, 'rgba(68,180,255,0.15)');
      fg.addColorStop(1, 'rgba(100,200,255,0.3)');
      fctx.fillStyle = fg;
      fctx.beginPath(); fctx.arc(128, 128, 120, 0, Math.PI * 2); fctx.fill();
      fctx.strokeStyle = 'rgba(100,200,255,0.4)';
      fctx.lineWidth = 2;
      fctx.stroke();
      scene.textures.addCanvas('friendly_shield', fc);
    }

    // Procedural fallback station textures (coloured rectangles)
    for (const [typeKey, cfg] of Object.entries(STATION_TYPES)) {
      for (const key of cfg.keys) {
        if (!scene.textures.exists(key)) {
          const c = document.createElement('canvas');
          // Use a small size for procedural fallback
          c.width = 256; c.height = Math.round(256 * (cfg.displayHeight / cfg.displayWidth));
          const ctx = c.getContext('2d');
          const colors = { MILITARY: '#1a2244', RESEARCH: '#1a3355', DERELICT: '#221a1a', OUTPOST: '#2a2818', FUEL_DEPOT: '#2a1a11' };
          ctx.fillStyle = colors[typeKey] || '#1a2233';
          ctx.fillRect(0, 0, c.width, c.height);
          // Grid lines
          ctx.strokeStyle = 'rgba(100,120,150,0.3)';
          ctx.lineWidth = 0.5;
          for (let x = 0; x < c.width; x += 16) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, c.height); ctx.stroke(); }
          for (let y = 0; y < c.height; y += 16) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(c.width, y); ctx.stroke(); }
          // Center reactor glow
          ctx.fillStyle = cfg.faction === 'derelict' ? '#441111' : '#4466ff';
          ctx.globalAlpha = 0.3;
          ctx.beginPath(); ctx.arc(c.width / 2, c.height / 2, 30, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 1;
          scene.textures.addCanvas(key, c);
        }
      }
    }
  }

  // ── Initialization ─────────────────────────────────────────────────────────

  init() {
    this._createShadowPool();
    this._createTurretBulletPool();
    this._placeStations();

    DebugLogger.instance?.log('GAME',
      `[SpaceStructure] Placed ${this.structures.length} stations (${this._allTurrets.length} turrets total)`);
  }

  setSuppressed(suppressed) {
    if (this._suppressed === suppressed) return;
    this._suppressed = suppressed;
    const spriteAlpha = suppressed ? 0.06 : 1;
    const turretAlpha = suppressed ? 0.04 : 1;
    const shieldAlpha = suppressed ? 0.03 : 0.3;
    const beaconAlpha = suppressed ? 0.03 : 1;
    const lightAlpha = suppressed ? 0 : null;

    for (const station of this.structures) {
      for (const sprite of station.sprites || []) {
        if (!sprite?.active) continue;
        if (sprite === station.shieldSprite) {
          sprite.setAlpha(shieldAlpha);
        } else if (station.beaconSprites?.includes(sprite)) {
          sprite.setAlpha(beaconAlpha);
        } else {
          sprite.setAlpha(spriteAlpha);
        }
      }
      for (const light of station._pointLights || []) {
        if (!light) continue;
        light.intensity = suppressed ? 0 : (light.intensity || 0.2);
      }
      for (const turret of station.turrets || []) {
        if (!turret?.sprite?.active) continue;
        turret.sprite.setAlpha(turretAlpha);
      }
    }

    for (const shadow of this._shadowActive) {
      shadow?.setVisible(!suppressed && shadow.active);
      if (suppressed) shadow?.setActive(false);
    }
  }

  // ── Station placement (strategic) ──────────────────────────────────────────

  _placeStations() {
    // 1. Friendly stations near scan stations (4 stations at 25%/75% positions)
    const scanPositions = [
      { x: WORLD.WIDTH * 0.25, y: WORLD.HEIGHT * 0.25 },
      { x: WORLD.WIDTH * 0.75, y: WORLD.HEIGHT * 0.25 },
      { x: WORLD.WIDTH * 0.25, y: WORLD.HEIGHT * 0.75 },
      { x: WORLD.WIDTH * 0.75, y: WORLD.HEIGHT * 0.75 },
    ];
    const friendlyTypes = ['RESEARCH', 'OUTPOST'];
    for (let i = 0; i < scanPositions.length; i++) {
      const typeKey = friendlyTypes[i % friendlyTypes.length];
      const offset = 400 + this.random() * 200;
      const angle = this.random() * Math.PI * 2;
      const x = scanPositions[i].x + Math.cos(angle) * offset;
      const y = scanPositions[i].y + Math.sin(angle) * offset;
      this._buildStation(typeKey, null, x, y);
    }

    // 2. Hostile stations spread across the map
    const hostileTypes = ['MILITARY', 'FUEL_DEPOT'];
    for (let i = 0; i < 3; i++) {
      const typeKey = hostileTypes[i % hostileTypes.length];
      for (let attempt = 0; attempt < 30; attempt++) {
        const x = SPACE_STRUCTURE.MARGIN + this.random() * (WORLD.WIDTH - 2 * SPACE_STRUCTURE.MARGIN);
        const y = SPACE_STRUCTURE.MARGIN + this.random() * (WORLD.HEIGHT - 2 * SPACE_STRUCTURE.MARGIN);
        if (!this._tooClose(x, y)) {
          this._buildStation(typeKey, null, x, y);
          break;
        }
      }
    }

    // 3. Derelict stations at map edges
    for (let i = 0; i < 4; i++) {
      const edge = Math.floor(this.random() * 4);
      let x, y;
      const em = 1200;
      switch (edge) {
        case 0: x = em + this.random() * (WORLD.WIDTH - 2 * em); y = em * this.random() + 300; break;
        case 1: x = em + this.random() * (WORLD.WIDTH - 2 * em); y = WORLD.HEIGHT - em * this.random() - 300; break;
        case 2: x = em * this.random() + 300; y = em + this.random() * (WORLD.HEIGHT - 2 * em); break;
        case 3: x = WORLD.WIDTH - em * this.random() - 300; y = em + this.random() * (WORLD.HEIGHT - 2 * em); break;
      }
      if (!this._tooClose(x, y)) {
        this._buildStation('DERELICT', null, x, y);
      }
    }

    // 4. Center cluster (spawn area)
    for (let i = 0; i < 2; i++) {
      const typeKey = ['OUTPOST', 'FUEL_DEPOT'][i];
      const cx = WORLD.CENTER_X + (this.random() - 0.5) * 2000;
      const cy = WORLD.CENTER_Y + (this.random() - 0.5) * 1500;
      if (!this._tooClose(cx, cy)) {
        // Override fuel depot faction to friendly for center
        const factionOverride = i === 1 ? 'friendly' : null;
        this._buildStation(typeKey, factionOverride, cx, cy);
      }
    }
  }

  _tooClose(x, y) {
    for (const s of this.structures) {
      if (Math.hypot(s.x - x, s.y - y) < SPACE_STRUCTURE.MIN_SPACING) return true;
    }
    const wells = this.scene.gravityWellManager?.wells;
    if (wells) {
      for (const w of wells) {
        if (Math.hypot(w.x - x, w.y - y) < SPACE_STRUCTURE.GRAVITY_WELL_CLEARANCE) return true;
      }
    }
    return false;
  }

  // ── Station assembly (single sprite + turrets + overlays) ─────────────────

  _buildStation(typeKey, factionOverride, worldX, worldY) {
    const typeCfg = STATION_TYPES[typeKey];
    if (!typeCfg) return;

    const faction = factionOverride || typeCfg.faction;

    // Pick a random variant (0 or 1)
    const variantIdx = Math.floor(this.cosmeticRandom() * typeCfg.keys.length);
    const textureKey = typeCfg.keys[variantIdx];

    // Create the station sprite
    const sprite = this.scene.add.image(worldX, worldY, textureKey)
      .setOrigin(0.5, 0.5)
      .setDepth(SPACE_STRUCTURE.DEPTH)
      .setScrollFactor(1);

    // Scale to target display size (never exceed 2x)
    const texW = sprite.width;
    const texH = sprite.height;
    const scaleX = Math.min(typeCfg.displayWidth / texW, 2.0);
    const scaleY = Math.min(typeCfg.displayHeight / texH, 2.0);
    const scale = Math.min(scaleX, scaleY);
    sprite.setScale(scale);

    const displayW = texW * scale;
    const displayH = texH * scale;

    const station = {
      x: worldX,
      y: worldY,
      width: displayW,
      height: displayH,
      faction,
      name: typeCfg.name,
      typeKey,
      bounds: { x: worldX, y: worldY, w: displayW, h: displayH },
      sprites: [sprite],
      baseSprite: sprite,
      turrets: [],
      captured: false,
      lootCollected: false,
      shieldSprite: null,
      beaconSprites: [],
      _regenTimer: 0,
      _reinforceTimer: 0,
      _pointLights: [],
    };

    // ── Faction glow (preFX) ────────────────────────────────────────────────
    if (sprite.preFX) {
      if (faction === 'friendly') {
        sprite.preFX.addGlow(0x4488ff, 2, 0, false, 0.1, 10);
      } else if (faction === 'hostile') {
        sprite.preFX.addGlow(0xff4444, 2, 0, false, 0.1, 10);
      }
      // Derelict: no glow (dark and dead)
    }

    // ── Animated PointLight elements ────────────────────────────────────────

    this._addStationLights(station, typeKey, faction, worldX, worldY, displayW, displayH);

    // ── Faction-specific overlays ───────────────────────────────────────────

    if (faction === 'friendly') {
      // Shield dome overlay
      if (this.scene.textures.exists('friendly_shield')) {
        const shield = this.scene.add.image(worldX, worldY, 'friendly_shield')
          .setDepth(SPACE_STRUCTURE.DEPTH + 1)
          .setScrollFactor(1)
          .setDisplaySize(displayW * 0.8, displayH * 0.8)
          .setAlpha(0.3)
          .setBlendMode(Phaser.BlendModes.ADD);
        this.scene.tweens.add({
          targets: shield,
          alpha: { from: 0.2, to: 0.4 },
          yoyo: true, repeat: -1,
          duration: 2000,
          ease: 'Sine.easeInOut',
        });
        station.shieldSprite = shield;
        station.sprites.push(shield);
      }
    }

    if (faction === 'hostile') {
      // Warning beacons at corners
      const halfW = displayW / 2;
      const halfH = displayH / 2;
      const corners = [
        { x: worldX - halfW + 64, y: worldY - halfH + 64 },
        { x: worldX + halfW - 64, y: worldY - halfH + 64 },
        { x: worldX - halfW + 64, y: worldY + halfH - 64 },
        { x: worldX + halfW - 64, y: worldY + halfH - 64 },
      ];
      for (const corner of corners) {
        const beaconKey = this.scene.textures.exists('ludo_beacon') ? 'ludo_beacon' : 'hostile_beacon';
        const beacon = this.scene.add.image(corner.x, corner.y, beaconKey)
          .setDepth(SPACE_STRUCTURE.DEPTH + 2)
          .setScrollFactor(1)
          .setDisplaySize(32, 32)
          .setBlendMode(Phaser.BlendModes.ADD);
        this.scene.tweens.add({
          targets: beacon,
          angle: 360,
          repeat: -1,
          duration: 3000,
          ease: 'Linear',
        });
        station.beaconSprites.push(beacon);
        station.sprites.push(beacon);
      }

      // Place turrets
      const mounts = TURRET_MOUNTS[typeKey] || [];
      this._placeTurrets(station, mounts, worldX, worldY);
    }

    this.structures.push(station);
  }

  // ── Animated PointLight elements ──────────────────────────────────────────

  _addStationLights(station, typeKey, faction, cx, cy, w, h) {
    const halfW = w / 2;
    const halfH = h / 2;

    if (typeKey === 'MILITARY') {
      // Reactor glow: pulsing blue-white at center
      const reactor = this.scene.lightManager?.addLight(cx, cy, 0x88aaff, 300, 0.3);
      if (reactor) {
        station._pointLights.push(reactor);
        this.scene.tweens.add({
          targets: reactor,
          intensity: { from: 0.3, to: 0.8 },
          yoyo: true, repeat: -1,
          duration: 2000,
          ease: 'Sine.easeInOut',
        });
      }

      // Engine thrusters: flickering orange at rear
      const engineOffsets = [{ x: -200, y: halfH - 40 }, { x: 200, y: halfH - 40 }];
      for (const off of engineOffsets) {
        const eng = this.scene.lightManager?.addLight(cx + off.x, cy + off.y, 0xff8844, 120, 0.4);
        if (eng) {
          station._pointLights.push(eng);
          this.scene.tweens.add({
            targets: eng,
            intensity: { from: 0.2, to: 0.6 },
            yoyo: true, repeat: -1,
            duration: 150 + this.cosmeticRandom() * 100,
            ease: 'Linear',
          });
        }
      }

      // Running lights along edges (blinking, staggered)
      const edgeLights = [
        { x: cx - halfW + 30, y: cy },
        { x: cx + halfW - 30, y: cy },
        { x: cx, y: cy - halfH + 30 },
        { x: cx, y: cy + halfH - 30 },
      ];
      for (let i = 0; i < edgeLights.length; i++) {
        const el = edgeLights[i];
        const rl = this.scene.lightManager?.addLight(el.x, el.y, 0xffffff, 60, 0.2);
        if (rl) {
          station._pointLights.push(rl);
          this.scene.tweens.add({
            targets: rl,
            intensity: { from: 0, to: 0.3 },
            yoyo: true, repeat: -1,
            duration: 800,
            delay: i * 200,
            ease: 'Stepped',
          });
        }
      }
    }

    if (typeKey === 'RESEARCH') {
      // Blue reactor glow
      const reactor = this.scene.lightManager?.addLight(cx, cy, 0x4466ff, 250, 0.25);
      if (reactor) {
        station._pointLights.push(reactor);
        this.scene.tweens.add({
          targets: reactor,
          intensity: { from: 0.15, to: 0.4 },
          yoyo: true, repeat: -1,
          duration: 2500,
          ease: 'Sine.easeInOut',
        });
      }
      // Warm docking bay light
      const dock = this.scene.lightManager?.addLight(cx + halfW * 0.6, cy, 0xffffaa, 150, 0.3);
      if (dock) station._pointLights.push(dock);
    }

    if (typeKey === 'FUEL_DEPOT') {
      // Orange reactor
      const reactor = this.scene.lightManager?.addLight(cx, cy, 0xff8844, 200, 0.3);
      if (reactor) {
        station._pointLights.push(reactor);
        this.scene.tweens.add({
          targets: reactor,
          intensity: { from: 0.3, to: 0.8 },
          yoyo: true, repeat: -1,
          duration: 2000,
          ease: 'Sine.easeInOut',
        });
      }
    }

    if (typeKey === 'OUTPOST') {
      // Warm interior light
      const warm = this.scene.lightManager?.addLight(cx, cy, 0xffffaa, 200, 0.3);
      if (warm) station._pointLights.push(warm);
    }

    if (typeKey === 'DERELICT' || faction === 'derelict') {
      // Dim red emergency light — slow flicker
      const red = this.scene.lightManager?.addLight(cx, cy, 0xff4422, 200, 0.1);
      if (red) {
        station._pointLights.push(red);
        this.scene.tweens.add({
          targets: red,
          intensity: { from: 0, to: 0.3 },
          yoyo: true, repeat: -1,
          duration: 3000,
          ease: 'Sine.easeInOut',
        });
      }
      // Spark particles at random intervals
      this.scene.time.addEvent({
        delay: 2000 + this.cosmeticRandom() * 2000,
        loop: true,
        callback: () => {
          if (!station.baseSprite?.active) return;
          const sx = cx + (this.cosmeticRandom() - 0.5) * w * 0.6;
          const sy = cy + (this.cosmeticRandom() - 0.5) * h * 0.6;
          this.scene.particles?.burst(sx, sy, {
            tint: 0xff8844,
            count: 3,
            alpha: { start: 0.8, end: 0 },
            scale: { start: 0.15, end: 0.03 },
            lifespan: 350,
            speed: { min: 15, max: 35 },
          });
        },
      });
    }
  }

  // ── Turret system ─────────────────────────────────────────────────────────

  _createTurretBulletPool() {
    this._turretBullets = this.scene.physics.add.group({
      defaultKey: 'turret_bullet',
      maxSize: TURRET.MAX_PROJECTILES,
      runChildUpdate: true,
    });

    // Overlap with player
    this.scene.physics.add.overlap(
      this._turretBullets,
      this.scene.player,
      (player, bullet) => {
        if (!bullet.active || !player.active) return;
        bullet.setActive(false).setVisible(false);
        bullet.body?.stop();
        const dmg = Math.round((this.scene.playerMaxHP || 100) * TURRET.PROJECTILE_DAMAGE);
        this.scene.damagePlayer?.(dmg, 'turret');
      },
    );
  }

  _placeTurrets(station, mounts, centerX, centerY) {
    for (const mount of mounts) {
      const tx = centerX + mount.x;
      const ty = centerY + mount.y;

      const sprite = this.scene.add.image(tx, ty, 'turret_idle_base')
        .setDepth(SPACE_STRUCTURE.DEPTH + 3)
        .setScrollFactor(1)
        .setDisplaySize(64, 64);

      const turret = {
        x: tx, y: ty,
        sprite,
        hp: TURRET.TURRET_HP,
        maxHp: TURRET.TURRET_HP,
        state: 'IDLE',
        station,
        _fireTimer: 0,
        _acquireTimer: 0,
        _laserGfx: this.scene.add.graphics().setDepth(SPACE_STRUCTURE.DEPTH + 2).setScrollFactor(1),
      };

      station.turrets.push(turret);
      this._allTurrets.push(turret);
      station.sprites.push(sprite);
    }
  }

  // ── Per-frame update ──────────────────────────────────────────────────────

  update(time, delta) {
    this._updateTurrets(time, delta);
    this._updateTurretBullets(delta);
    this._checkPlayerBulletsVsTurrets();
    this._updateStationGameplay(delta);
    this._updateShadows();
  }

  _checkPlayerBulletsVsTurrets() {
    if (this._allTurrets.length === 0) return;

    const bulletGroups = [
      this.scene.playerBullets,
      this.scene.weaponManager?.weaponBullets,
    ];

    for (const group of bulletGroups) {
      if (!group) continue;
      const bullets = group.getChildren();
      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        if (!b?.active) continue;
        const dmg = b.getData('damage') || this.scene.playerDamage || 10;
        if (this.checkTurretHit(b.x, b.y, dmg)) {
          b.setActive(false).setVisible(false);
          if (b.body) b.body.enable = false;
        }
      }
    }
  }

  _updateTurrets(time, delta) {
    const player = this.scene.player;
    if (!player?.active) return;

    const cam = this.scene.cameras.main;
    const wv = cam.worldView;
    const cullMinX = wv.x - TURRET.CULL_RANGE;
    const cullMaxX = wv.x + wv.width + TURRET.CULL_RANGE;
    const cullMinY = wv.y - TURRET.CULL_RANGE;
    const cullMaxY = wv.y + wv.height + TURRET.CULL_RANGE;

    for (const turret of this._allTurrets) {
      if (turret.state === 'DESTROYED') {
        turret._laserGfx.clear();
        continue;
      }

      if (turret.x < cullMinX || turret.x > cullMaxX ||
          turret.y < cullMinY || turret.y > cullMaxY) {
        turret._laserGfx.clear();
        continue;
      }

      const dx = player.x - turret.x;
      const dy = player.y - turret.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const angle = Math.atan2(dy, dx);

      if (dist < TURRET.DETECTION_RANGE) {
        turret.sprite.setRotation(angle + Math.PI / 2);
      }

      switch (turret.state) {
        case 'IDLE':
          turret._laserGfx.clear();
          if (dist < TURRET.DETECTION_RANGE) {
            turret.state = 'ACQUIRING';
            turret._acquireTimer = 0;
          }
          break;

        case 'ACQUIRING': {
          turret._acquireTimer += delta;
          // Acquisition beam: dim scanning line — outer glow + faint core
          turret._laserGfx.clear();
          turret._laserGfx.lineStyle(6, 0xff2200, 0.06);
          turret._laserGfx.lineBetween(turret.x, turret.y, player.x, player.y);
          turret._laserGfx.lineStyle(2, 0xff4422, 0.2);
          turret._laserGfx.lineBetween(turret.x, turret.y, player.x, player.y);
          turret._laserGfx.lineStyle(1, 0xff8866, 0.45);
          turret._laserGfx.lineBetween(turret.x, turret.y, player.x, player.y);

          if (dist > TURRET.DETECTION_RANGE * 1.2) {
            turret.state = 'IDLE';
          } else if (turret._acquireTimer >= TURRET.ACQUIRE_DELAY) {
            turret.state = 'FIRING';
            turret._fireTimer = TURRET.FIRE_RATE;
          }
          break;
        }

        case 'FIRING':
          // Full targeting beam: wide outer glow + mid layer + bright core
          turret._laserGfx.clear();
          turret._laserGfx.lineStyle(8, 0xff2200, 0.08);
          turret._laserGfx.lineBetween(turret.x, turret.y, player.x, player.y);
          turret._laserGfx.lineStyle(4, 0xff4422, 0.18);
          turret._laserGfx.lineBetween(turret.x, turret.y, player.x, player.y);
          turret._laserGfx.lineStyle(1.5, 0xffffff, 0.7);
          turret._laserGfx.lineBetween(turret.x, turret.y, player.x, player.y);

          turret._fireTimer += delta;
          if (turret._fireTimer >= TURRET.FIRE_RATE) {
            turret._fireTimer -= TURRET.FIRE_RATE;
            this._fireTurret(turret, angle);
          }

          if (dist > TURRET.DETECTION_RANGE * 1.5) {
            turret.state = 'IDLE';
          }
          break;
      }
    }
  }

  _fireTurret(turret, angle) {
    const bullet = this._turretBullets.get(turret.x, turret.y);
    if (!bullet) return;
    this.scene.audio?.playTurretFire?.();

    // Elongated 32x10 bolt — rotated to face direction of travel.
    // angle is atan2(dy, dx) pointing right (0 rad) by default, matching texture orientation.
    bullet.setActive(true).setVisible(true)
      .setPosition(turret.x, turret.y)
      .setDisplaySize(32, 10)
      .setRotation(angle)
      .setDepth(SPACE_STRUCTURE.DEPTH + 4);

    if (bullet.body) {
      bullet.body.setVelocity(
        Math.cos(angle) * TURRET.PROJECTILE_SPEED,
        Math.sin(angle) * TURRET.PROJECTILE_SPEED,
      );
    }

    this.scene.lightManager?.addLight(turret.x, turret.y, 0xff6622, 100, 0.5, 150);

    this.scene.time.delayedCall(3000, () => {
      if (bullet.active) {
        bullet.setActive(false).setVisible(false);
        bullet.body?.stop();
      }
    });
  }

  _updateTurretBullets(_delta) {
    const children = this._turretBullets?.getChildren();
    if (!children) return;
    for (let i = children.length - 1; i >= 0; i--) {
      const b = children[i];
      if (!b.active) continue;
      if (b.x < -100 || b.x > WORLD.WIDTH + 100 || b.y < -100 || b.y > WORLD.HEIGHT + 100) {
        b.setActive(false).setVisible(false);
        b.body?.stop();
      }
    }
  }

  // ── Station gameplay (regen, capture, loot, reinforcement) ────────────────

  _updateStationGameplay(delta) {
    const player = this.scene.player;
    if (!player?.active) return;

    for (const station of this.structures) {
      const dx = player.x - station.x;
      const dy = player.y - station.y;
      const halfW = station.width / 2;
      const halfH = station.height / 2;
      const playerOnStation = Math.abs(dx) < halfW && Math.abs(dy) < halfH;

      // Friendly HP regen (1HP per second while on station)
      if (station.faction === 'friendly' && playerOnStation) {
        station._regenTimer += delta;
        if (station._regenTimer >= 1000) {
          station._regenTimer -= 1000;
          if (this.scene.hp < this.scene.playerMaxHP) {
            this.scene.hp = Math.min(this.scene.hp + 1, this.scene.playerMaxHP);
          }
        }
      }

      // Derelict hidden loot cache (3-second pickup at center)
      if (station.faction === 'derelict' && !station.lootCollected && playerOnStation) {
        const centerDist = Math.hypot(dx, dy);
        if (centerDist < 200) {
          station._regenTimer += delta;
          if (station._regenTimer >= 3000) {
            station.lootCollected = true;
            const xpAmount = 200 + Math.floor(this.random() * 300);
            this.scene.xpManager?.addXP(xpAmount);
            this.scene.showFloatingText?.(station.x, station.y - 40, `SALVAGE: +${xpAmount} XP`, '#ffcc00');
            this.scene.cameraFX?.flash(200, 255, 200, 50);
          }
        }
      }

      // Hostile capture check
      if (station.faction === 'hostile' && !station.captured) {
        const allDestroyed = station.turrets.every(t => t.state === 'DESTROYED');
        if (allDestroyed && station.turrets.length > 0) {
          this._captureStation(station);
        }
      }

      // Late-game reinforcement (after 12 minutes, enemies recapture)
      if (station.captured && (this.scene.runElapsed || 0) > 720000) {
        const enemies = this.scene.enemies?.getChildren();
        if (enemies) {
          let nearbyCount = 0;
          for (const e of enemies) {
            if (!e.active) continue;
            if (Math.abs(e.x - station.x) < halfW && Math.abs(e.y - station.y) < halfH) {
              nearbyCount++;
            }
          }
          if (nearbyCount >= 5) {
            station._reinforceTimer += delta;
            if (station._reinforceTimer >= 10000) {
              this._revertStation(station);
            }
          } else {
            station._reinforceTimer = 0;
          }
        }
      }
    }
  }

  _captureStation(station) {
    station.captured = true;
    station.faction = 'friendly';

    // Update glow from red to blue
    if (station.baseSprite?.preFX) {
      station.baseSprite.preFX.clear();
      station.baseSprite.preFX.addGlow(0x4488ff, 2, 0, false, 0.1, 10);
    }

    // Stop warning beacons
    for (const beacon of station.beaconSprites) {
      this.scene.tweens.killTweensOf(beacon);
      beacon.setVisible(false);
    }

    // Add shield dome
    if (this.scene.textures.exists('friendly_shield')) {
      const shield = this.scene.add.image(station.x, station.y, 'friendly_shield')
        .setDepth(SPACE_STRUCTURE.DEPTH + 1)
        .setScrollFactor(1)
        .setDisplaySize(station.width * 0.8, station.height * 0.8)
        .setAlpha(0.3)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.scene.tweens.add({
        targets: shield, alpha: { from: 0.2, to: 0.4 },
        yoyo: true, repeat: -1, duration: 2000,
      });
      station.shieldSprite = shield;
      station.sprites.push(shield);
    }

    this.scene.cameraFX?.flash(300, 100, 255, 100);
    this.scene.showFloatingText?.(station.x, station.y - 60, 'STATION CAPTURED!', '#44ff88');

    const xpReward = 500 + Math.floor(this.random() * 300);
    this.scene.xpManager?.addXP(xpReward);
    this.scene.showFloatingText?.(station.x, station.y - 30, `+${xpReward} XP`, '#ffcc00');

    DebugLogger.instance?.log('GAME', `[Station] CAPTURED: ${station.name} at (${Math.round(station.x)},${Math.round(station.y)})`);
  }

  _revertStation(station) {
    station.captured = false;
    station.faction = 'hostile';
    station._reinforceTimer = 0;

    // Restore hostile glow
    if (station.baseSprite?.preFX) {
      station.baseSprite.preFX.clear();
      station.baseSprite.preFX.addGlow(0xff4444, 2, 0, false, 0.1, 10);
    }

    // Restore beacons
    for (const beacon of station.beaconSprites) {
      beacon.setVisible(true);
      this.scene.tweens.add({
        targets: beacon, angle: 360,
        repeat: -1, duration: 3000, ease: 'Linear',
      });
    }

    // Remove shield
    if (station.shieldSprite) {
      station.shieldSprite.destroy();
      station.shieldSprite = null;
    }

    // Reactivate turrets at 50% HP
    for (const turret of station.turrets) {
      turret.state = 'IDLE';
      turret.hp = Math.round(turret.maxHp * 0.5);
      turret.sprite.setVisible(true).setAlpha(1);
    }

    this.scene.showFloatingText?.(station.x, station.y - 60, 'STATION LOST!', '#ff4444');
    DebugLogger.instance?.log('GAME', `[Station] REVERTED: ${station.name}`);
  }

  // ── Turret damage ─────────────────────────────────────────────────────────

  checkTurretHit(x, y, damage) {
    for (const turret of this._allTurrets) {
      if (turret.state === 'DESTROYED') continue;
      if (Math.hypot(x - turret.x, y - turret.y) < 40) {
        turret.hp -= damage;
        turret.sprite.setTintFill(0xffffff);
        this.scene.time.delayedCall(60, () => {
          if (turret.sprite?.active) turret.sprite.clearTint();
        });

        if (turret.hp <= 0) {
          this._destroyTurret(turret);
        }
        return true;
      }
    }
    return false;
  }

  _destroyTurret(turret) {
    turret.state = 'DESTROYED';
    turret._laserGfx.clear();

    this.scene.audio?.playTurretDestroyed?.();
    this.scene.explosions?.play(turret.x, turret.y, 'cp_ufo_expl', 8, 0.15);
    this.scene.lightManager?.explosionFlash(turret.x, turret.y);

    turret.sprite.setAlpha(0.4).setTint(0x444444);

    this.scene.time.addEvent({
      delay: 1500, loop: true,
      callback: () => {
        if (!turret.sprite?.active) return;
        this.scene.particles?.burst(turret.x, turret.y, {
          tint: 0x555555, count: 2,
          alpha: { start: 0.4, end: 0 },
          scale: { start: 0.2, end: 0.05 },
          lifespan: 800, speed: { min: 5, max: 15 },
        });
      },
    });

    DebugLogger.instance?.log('GAME', `[Turret] Destroyed at (${Math.round(turret.x)},${Math.round(turret.y)})`);
  }

  // ── Shadow caster ─────────────────────────────────────────────────────────

  _createShadowPool() {
    for (let i = 0; i < SPACE_STRUCTURE.SHADOW_POOL_MAX; i++) {
      const shadow = this.scene.add.image(0, 0, 'structure_shadow')
        .setDepth(SPACE_STRUCTURE.SHADOW_DEPTH)
        .setScrollFactor(1)
        .setVisible(false).setActive(false);
      this._shadowPool.push(shadow);
    }
  }

  _updateShadows() {
    if (this._suppressed) {
      for (const s of this._shadowActive) {
        s.setVisible(false).setActive(false);
        this._shadowPool.push(s);
      }
      this._shadowActive.length = 0;
      return;
    }

    for (const s of this._shadowActive) {
      s.setVisible(false).setActive(false);
      this._shadowPool.push(s);
    }
    this._shadowActive.length = 0;

    const cam = this.scene.cameras.main;
    const wv = cam.worldView;
    const pad = SPACE_STRUCTURE.SHADOW_VIEWPORT_PAD;
    const entities = this._collectEntities(wv.x - pad, wv.x + wv.width + pad, wv.y - pad, wv.y + wv.height + pad);

    for (const ent of entities) {
      if (this._shadowPool.length === 0) break;
      for (const struct of this.structures) {
        const b = struct.bounds;
        if (ent.x > b.x - b.w / 2 && ent.x < b.x + b.w / 2 &&
            ent.y > b.y - b.h / 2 && ent.y < b.y + b.h / 2) {
          const shadow = this._shadowPool.pop();
          shadow.setPosition(ent.x + SPACE_STRUCTURE.SHADOW_OFFSET_X, ent.y + SPACE_STRUCTURE.SHADOW_OFFSET_Y);
          shadow.setScale(ent.shadowScale).setAlpha(ent.shadowAlpha);
          shadow.setVisible(true).setActive(true);
          this._shadowActive.push(shadow);
          break;
        }
      }
    }
  }

  _collectEntities(minX, maxX, minY, maxY) {
    const result = [];
    const SS = SPACE_STRUCTURE;

    const player = this.scene.player;
    if (player?.active && player.x >= minX && player.x <= maxX && player.y >= minY && player.y <= maxY) {
      result.push({ x: player.x, y: player.y, shadowScale: SS.SHADOW_SCALE_PLAYER, shadowAlpha: SS.SHADOW_ALPHA_PLAYER });
    }

    const enemies = this.scene.enemies?.getChildren();
    if (enemies) {
      let count = 0;
      for (let i = 0; i < enemies.length && count < 30; i++) {
        const e = enemies[i];
        if (!e?.active || e.x < minX || e.x > maxX || e.y < minY || e.y > maxY) continue;
        result.push({ x: e.x, y: e.y, shadowScale: SS.SHADOW_SCALE_ENEMY, shadowAlpha: SS.SHADOW_ALPHA_ENEMY });
        count++;
      }
    }

    const boss = this.scene.boss?._activeAreaBoss?.sprite || this.scene.boss?.aaxBoss?.sprite;
    if (boss?.active && boss.x >= minX && boss.x <= maxX && boss.y >= minY && boss.y <= maxY) {
      result.push({ x: boss.x, y: boss.y, shadowScale: SS.SHADOW_SCALE_BOSS, shadowAlpha: SS.SHADOW_ALPHA_PLAYER });
    }

    return result;
  }

  // ── Public API ────────────────────────────────────────────────────────────

  getStructures() { return this.structures; }
  getStructureBounds() { return this.structures.map(s => s.bounds); }
  getAllTurrets() { return this._allTurrets; }

  // ── Cleanup ───────────────────────────────────────────────────────────────

  destroy() {
    for (const station of this.structures) {
      for (const s of station.sprites) {
        if (s?.active) { this.scene.tweens.killTweensOf(s); s.destroy(); }
      }
      for (const t of station.turrets) {
        t._laserGfx?.destroy();
      }
      for (const l of station._pointLights) {
        this.scene.lightManager?._returnToPool(l);
      }
    }
    this.structures = [];
    this._allTurrets = [];

    for (const s of this._shadowPool) { if (s?.active) s.destroy(); }
    for (const s of this._shadowActive) { if (s?.active) s.destroy(); }
    this._shadowPool = [];
    this._shadowActive = [];

    if (this._turretBullets) {
      this._turretBullets.destroy(true);
      this._turretBullets = null;
    }
  }
}
