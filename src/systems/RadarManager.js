/**
 * RadarManager.js — Circular radar-style minimap centered on the player.
 *
 * Replaces the old rectangular MinimapManager with a spaceship radar display:
 *   - Circular 180px diameter, player always at center
 *   - Nearby enemies as red dots (max 30), density glow arcs for distant groups
 *   - Landmarks always visible regardless of range (totems, stations, boss)
 *   - Directional threat indicator on outer edge (8 segments)
 *   - Boss approach warning (border colour shift)
 *   - Hazard indicators (solar flare direction, EMP ring, asteroid dots)
 *   - Zoom toggle (close 3000px / far full map)
 *
 * Updates every 3 frames for performance. Exploration reward tracking preserved.
 */

import { GAME, WORLD, RADAR, GRAVITY_WELL, BEACON, SPACE_STRUCTURE } from '../config/constants.js';
import { TotemState } from './TotemManager.js';
import { DebugLogger } from './DebugLogger.js';

const FOG_COLS = Math.ceil(WORLD.WIDTH / RADAR.FOG_CELL_SIZE);
const FOG_ROWS = Math.ceil(WORLD.HEIGHT / RADAR.FOG_CELL_SIZE);
const TWO_PI = Math.PI * 2;
const HALF_PI = Math.PI / 2;
const SEG_ANGLE = TWO_PI / RADAR.DENSITY_SEGMENTS;

export class RadarManager {
  constructor(scene) {
    this.scene = scene;

    // Radar center in screen space (bottom-right)
    const r = RADAR.DIAMETER / 2;
    this._cx = GAME.WIDTH - RADAR.MARGIN - r;
    this._cy = GAME.HEIGHT - RADAR.MARGIN - r;
    this._radius = r;

    // Graphics for dynamic content (cleared each update)
    this.gfx = scene.add.graphics().setDepth(RADAR.DEPTH).setScrollFactor(0);

    // Static background graphics (drawn once)
    this._bgGfx = scene.add.graphics().setDepth(RADAR.DEPTH - 1).setScrollFactor(0);
    this._drawStaticBackground();

    // Exploration tracking (preserved from MinimapManager)
    this._fogCols = FOG_COLS;
    this._fogRows = FOG_ROWS;
    this._exploredGrid = new Uint8Array(FOG_COLS * FOG_ROWS);
    this._totalCells = FOG_COLS * FOG_ROWS;
    this._explored25 = false;
    this._explored50 = false;
    this._explored75 = false;
    this._explored100 = false;
    this._exploreCheckCounter = 0;

    // Frame throttle
    this._frameCounter = 0;

    // Zoom state
    this._zoomMode = 'close'; // 'close' or 'far'
    this._range = RADAR.RANGE_CLOSE;

    // Boss warning state
    this._bossWarning = false;

    // Zoom toggle: double-tap detection on radar area
    this._lastTapTime = 0;
    scene.input.on('pointerdown', (pointer) => {
      const dx = pointer.x - this._cx;
      const dy = pointer.y - this._cy;
      if (dx * dx + dy * dy < this._radius * this._radius) {
        const now = scene.time.now;
        if (now - this._lastTapTime < 400) {
          this._toggleZoom();
        }
        this._lastTapTime = now;
      }
    });

  }

  // ── Static background (drawn once) ──────────────────────────────────────

  _drawStaticBackground() {
    const g = this._bgGfx;
    const cx = this._cx, cy = this._cy, r = this._radius;

    // Dark filled circle
    g.fillStyle(RADAR.BG_COLOR, RADAR.BG_ALPHA);
    g.fillCircle(cx, cy, r);

    // Range rings at 33% and 66%
    g.lineStyle(0.5, RADAR.BORDER_COLOR, 0.12);
    g.strokeCircle(cx, cy, r * 0.33);
    g.strokeCircle(cx, cy, r * 0.66);

    // Crosshair lines
    g.lineStyle(0.5, RADAR.BORDER_COLOR, 0.08);
    g.lineBetween(cx - r, cy, cx + r, cy);
    g.lineBetween(cx, cy - r, cx, cy + r);

    // Outer border ring
    g.lineStyle(RADAR.BORDER_WIDTH, RADAR.BORDER_COLOR, 0.8);
    g.strokeCircle(cx, cy, r);

    // Cardinal direction ticks
    g.lineStyle(1, RADAR.BORDER_COLOR, 0.4);
    const tickLen = 5;
    g.lineBetween(cx, cy - r, cx, cy - r + tickLen);        // N
    g.lineBetween(cx, cy + r, cx, cy + r - tickLen);        // S
    g.lineBetween(cx - r, cy, cx - r + tickLen, cy);        // W
    g.lineBetween(cx + r, cy, cx + r - tickLen, cy);        // E
  }

  // ── Zoom toggle ────────────────────────────────────────────────────────────

  _toggleZoom() {
    this._zoomMode = this._zoomMode === 'close' ? 'far' : 'close';
    this._range = this._zoomMode === 'close' ? RADAR.RANGE_CLOSE : RADAR.RANGE_FAR;
  }

  // ── Per-frame update ───────────────────────────────────────────────────────

  update(time, _delta) {
    // Exploration tracking (every frame — lightweight grid updates)
    this._revealAroundPlayer();

    // Throttle: only redraw radar every N frames
    this._frameCounter++;
    if (this._frameCounter < RADAR.UPDATE_INTERVAL) return;
    this._frameCounter = 0;

    // Check exploration rewards (~every 60 updates)
    this._checkExplorationRewards();

    // Redraw dynamic content
    this.gfx.clear();

    // Boss warning: redraw background border in red
    this._bossWarning = !!(this.scene.boss?.active);
    if (this._bossWarning) {
      this.gfx.lineStyle(RADAR.BORDER_WIDTH + 1, 0xff2244, 0.7);
      this.gfx.strokeCircle(this._cx, this._cy, this._radius);
    }

    // Draw layers in order
    this._drawStructures();
    this._drawGravityWells();
    this._drawBeacons();
    this._drawLandmarks(time);
    if (this._zoomMode === 'close') {
      this._drawEnemies();
    }
    this._drawDensityGlow();
    this._drawCompanions();
    this._drawBoss(time);
    this._drawHazardIndicators(time);
    this._drawPlayer();
  }

  // ── Coordinate conversion ──────────────────────────────────────────────────

  /**
   * Convert world position to radar screen position.
   * Returns { x, y, inRange } — inRange is false if beyond current radar range.
   */
  _worldToRadar(wx, wy) {
    const player = this.scene.player;
    if (!player?.active) return { x: this._cx, y: this._cy, inRange: false };

    if (this._zoomMode === 'far') {
      // Full map mode: world coordinates mapped to circle
      const nx = (wx / WORLD.WIDTH - 0.5) * 2; // -1 to 1
      const ny = (wy / WORLD.HEIGHT - 0.5) * 2;
      const dist = Math.sqrt(nx * nx + ny * ny);
      const scale = Math.min(1, 1 / Math.max(dist, 0.001)); // clamp to circle
      return {
        x: this._cx + nx * scale * this._radius * 0.9,
        y: this._cy + ny * scale * this._radius * 0.9,
        inRange: true,
      };
    }

    // Close mode: relative to player
    const dx = wx - player.x;
    const dy = wy - player.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const inRange = dist <= this._range;

    // Map to radar circle
    const normDist = Math.min(dist / this._range, 1.0);
    const angle = Math.atan2(dy, dx);
    return {
      x: this._cx + Math.cos(angle) * normDist * this._radius * 0.9,
      y: this._cy + Math.sin(angle) * normDist * this._radius * 0.9,
      inRange,
    };
  }

  /**
   * Clamp a world position to the radar edge if beyond range.
   * Used for landmarks that should always show.
   */
  _worldToRadarClamped(wx, wy) {
    const result = this._worldToRadar(wx, wy);
    if (!result.inRange) {
      const player = this.scene.player;
      if (!player?.active) return result;
      const dx = wx - player.x;
      const dy = wy - player.y;
      const angle = Math.atan2(dy, dx);
      result.x = this._cx + Math.cos(angle) * this._radius * 0.85;
      result.y = this._cy + Math.sin(angle) * this._radius * 0.85;
    }
    return result;
  }

  /** Check if a radar-space point is within the circle. */
  _inCircle(rx, ry) {
    const dx = rx - this._cx;
    const dy = ry - this._cy;
    return dx * dx + dy * dy < this._radius * this._radius;
  }

  // ── Draw layers ────────────────────────────────────────────────────────────

  _drawPlayer() {
    // White dot at center — always visible
    this.gfx.fillStyle(RADAR.PLAYER_COLOR, 1.0);
    this.gfx.fillCircle(this._cx, this._cy, RADAR.PLAYER_RADIUS);
    // Subtle glow ring
    this.gfx.fillStyle(RADAR.PLAYER_COLOR, 0.2);
    this.gfx.fillCircle(this._cx, this._cy, RADAR.PLAYER_RADIUS + 3);
  }

  _drawEnemies() {
    const enemies = this.scene.enemies?.getChildren();
    if (!enemies) return;

    const player = this.scene.player;
    if (!player?.active) return;

    // Sort by distance from player (need nearest 30)
    const visible = [];
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e?.active) continue;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist <= this._range) {
        visible.push({ x: e.x, y: e.y, dist });
      }
    }

    // Partial sort: only need the nearest ENEMY_MAX_DOTS
    visible.sort((a, b) => a.dist - b.dist);
    const count = Math.min(visible.length, RADAR.ENEMY_MAX_DOTS);

    this.gfx.fillStyle(RADAR.ENEMY_COLOR, 1.0);
    for (let i = 0; i < count; i++) {
      const e = visible[i];
      const pos = this._worldToRadar(e.x, e.y);
      if (!this._inCircle(pos.x, pos.y)) continue;

      // Fade alpha based on distance (closer = brighter)
      const normDist = e.dist / this._range;
      const alpha = 1.0 - normDist * 0.6; // 1.0 at center, 0.4 at edge
      this.gfx.fillStyle(RADAR.ENEMY_COLOR, alpha);
      this.gfx.fillCircle(pos.x, pos.y, RADAR.ENEMY_DOT_RADIUS);
    }
  }

  _drawDensityGlow() {
    const enemies = this.scene.enemies?.getChildren();
    if (!enemies) return;

    const player = this.scene.player;
    if (!player?.active) return;

    // Bucket enemies into 8 directional segments (count enemies BEYOND radar range)
    const segments = new Float32Array(RADAR.DENSITY_SEGMENTS);
    let totalBeyond = 0;

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e?.active) continue;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // In close mode: count enemies beyond range. In far mode: count all for density.
      if (this._zoomMode === 'close' && dist <= this._range) continue;

      const angle = Math.atan2(dy, dx) + Math.PI; // 0 to 2PI
      const segIdx = Math.floor(angle / SEG_ANGLE) % RADAR.DENSITY_SEGMENTS;
      segments[segIdx]++;
      totalBeyond++;
    }

    if (totalBeyond === 0) return;

    // Draw filled arc wedges at radar outer edge
    for (let s = 0; s < RADAR.DENSITY_SEGMENTS; s++) {
      if (segments[s] === 0) continue;

      const alpha = Math.min(segments[s] / 20, RADAR.DENSITY_ALPHA_MAX);
      const startAngle = s * SEG_ANGLE - Math.PI;
      const endAngle = startAngle + SEG_ANGLE;

      this.gfx.fillStyle(RADAR.DENSITY_COLOR, alpha);
      this.gfx.beginPath();
      this.gfx.moveTo(this._cx, this._cy);
      this.gfx.arc(this._cx, this._cy, this._radius, startAngle, endAngle, false);
      this.gfx.closePath();
      this.gfx.fillPath();

      // Only show the outer ring portion (not the full pie)
      // Overdraw a dark circle to mask the inner portion
    }

    // Mask: fill inner area to hide density below 75% radius
    this.gfx.fillStyle(RADAR.BG_COLOR, RADAR.BG_ALPHA);
    this.gfx.fillCircle(this._cx, this._cy, this._radius * 0.75);
  }

  _drawLandmarks(time) {
    this._drawTotems(time);
    this._drawScanStations();
    this._drawShrines();
    this._drawWarpRifts(time);
    this._drawDistress(time);
    this._drawBlackboxes(time);
  }

  _drawTotems(time) {
    const totems = this.scene.totemManager?.totems;
    if (!totems) return;

    for (const totem of totems) {
      const pos = this._worldToRadarClamped(totem.x, totem.y);

      let color;
      switch (totem.state) {
        case TotemState.READY:      color = RADAR.TOTEM_READY_COLOR; break;
        case TotemState.ACTIVATING: color = RADAR.TOTEM_ACTIVE_COLOR; break;
        case TotemState.DORMANT:    color = RADAR.TOTEM_DORMANT_COLOR; break;
        default:                    color = RADAR.TOTEM_READY_COLOR;
      }

      // Diamond shape (rotated square)
      const size = 4;
      const pulse = totem.state === TotemState.READY ? 0.7 + 0.3 * Math.sin(time * 0.004) : 0.8;
      this.gfx.fillStyle(color, pulse);
      this.gfx.fillTriangle(
        pos.x, pos.y - size,
        pos.x + size, pos.y,
        pos.x, pos.y + size,
      );
      this.gfx.fillTriangle(
        pos.x, pos.y - size,
        pos.x - size, pos.y,
        pos.x, pos.y + size,
      );
    }
  }

  _drawScanStations() {
    const stations = this.scene.blackboxManager?.getScanStations?.();
    if (!stations) return;

    for (const st of stations) {
      const pos = this._worldToRadarClamped(st.x, st.y);
      // Cross/plus — scanner/data station icon
      this.gfx.fillStyle(RADAR.STATION_COLOR, 0.9);
      this.gfx.fillRect(pos.x - 4, pos.y - 1.5, 8, 3);  // horizontal bar
      this.gfx.fillRect(pos.x - 1.5, pos.y - 4, 3, 8);  // vertical bar
    }
  }

  _drawShrines() {
    const shrines = this.scene.shrineManager?.shrines;
    if (!shrines) return;

    for (const s of shrines) {
      if (s.activated) continue; // skip used shrines
      const color = this.scene.shrineManager.getShrineColor?.(s) || 0x44ff44;
      const pos = this._worldToRadarClamped(s.x, s.y);
      // Diamond (rotated square) — shrine/power-up icon
      const size = RADAR.SHRINE_RADIUS + 1;
      this.gfx.fillStyle(color, 0.85);
      this.gfx.fillTriangle(pos.x, pos.y - size, pos.x + size, pos.y, pos.x, pos.y + size);
      this.gfx.fillTriangle(pos.x, pos.y - size, pos.x - size, pos.y, pos.x, pos.y + size);
    }
  }

  _drawWarpRifts(time) {
    const rifts = this.scene.warpRiftManager?.getRifts();
    if (!rifts) return;

    for (const r of rifts) {
      if (!r.isActive) continue;
      const pos = this._worldToRadarClamped(r.x, r.y);
      const pulse = 0.5 + 0.5 * Math.sin(time * 0.006);
      // 4-pointed star burst — warp/portal symbol
      const size = 5;
      const d = size * 0.6;
      this.gfx.lineStyle(1.5, RADAR.WARP_COLOR, pulse);
      this.gfx.lineBetween(pos.x, pos.y - size, pos.x, pos.y + size);       // vertical
      this.gfx.lineBetween(pos.x - size, pos.y, pos.x + size, pos.y);       // horizontal
      this.gfx.lineStyle(1, RADAR.WARP_COLOR, pulse * 0.6);
      this.gfx.lineBetween(pos.x - d, pos.y - d, pos.x + d, pos.y + d);    // diagonal \
      this.gfx.lineBetween(pos.x + d, pos.y - d, pos.x - d, pos.y + d);    // diagonal /
    }
  }

  _drawDistress(time) {
    const evt = this.scene.distressManager?._activeEvent;
    if (!evt?.npcSprite?.active) return;

    const pos = this._worldToRadarClamped(evt.x, evt.y);
    const pulse = 0.5 + 0.5 * Math.sin(time * 0.008);
    // Triangle pointing up — alert/distress symbol
    const size = 5;
    this.gfx.fillStyle(RADAR.DISTRESS_COLOR, pulse);
    this.gfx.fillTriangle(pos.x, pos.y - size, pos.x - size, pos.y + size * 0.7, pos.x + size, pos.y + size * 0.7);
  }

  _drawBlackboxes(time) {
    // Show carried blackbox as pulsing gold dot on player
    if (this.scene.blackboxesCarried > 0) {
      const pulse = 0.6 + 0.4 * Math.sin(time * 0.005);
      this.gfx.fillStyle(RADAR.BLACKBOX_COLOR, pulse);
      this.gfx.fillCircle(this._cx + 6, this._cy - 6, 3);
    }
  }

  _drawGravityWells() {
    const wells = this.scene.gravityWellManager?.wells;
    if (!wells) return;

    for (const w of wells) {
      const pos = this._worldToRadar(w.x, w.y);
      if (!this._inCircle(pos.x, pos.y)) continue;

      // Ring — orbital/gravitational body icon (outer ring + small centre dot)
      const pullRadiusOnRadar = (GRAVITY_WELL.DETECTION_RADIUS / this._range) * this._radius * 0.9;
      this.gfx.lineStyle(1.5, RADAR.GRAVITY_COLOR, 0.5);
      this.gfx.strokeCircle(pos.x, pos.y, Math.max(4, pullRadiusOnRadar));
      this.gfx.fillStyle(RADAR.GRAVITY_COLOR, 0.4);
      this.gfx.fillCircle(pos.x, pos.y, 1.5);
    }
  }

  _drawBeacons() {
    const beacons = this.scene.beaconManager?._beacons;
    if (!beacons || beacons.length === 0) return;

    // Territory lines first
    const territories = this.scene.beaconManager?.getTerritories?.() || [];
    for (const t of territories) {
      const [b1, b2, b3] = t.beacons;
      const p1 = this._worldToRadar(b1.x, b1.y);
      const p2 = this._worldToRadar(b2.x, b2.y);
      const p3 = this._worldToRadar(b3.x, b3.y);
      this.gfx.lineStyle(0.5, RADAR.BEACON_COLOR, 0.3);
      this.gfx.beginPath();
      this.gfx.moveTo(p1.x, p1.y);
      this.gfx.lineTo(p2.x, p2.y);
      this.gfx.lineTo(p3.x, p3.y);
      this.gfx.closePath();
      this.gfx.strokePath();
    }

    // Beacon dots
    this.gfx.fillStyle(RADAR.BEACON_COLOR, 0.9);
    for (const b of beacons) {
      if (b.isDestroyed) continue;
      const pos = this._worldToRadarClamped(b.x, b.y);
      this.gfx.fillCircle(pos.x, pos.y, 2);
    }
  }

  _drawStructures() {
    const structures = this.scene.spaceStructureManager?.getStructures();
    if (!structures) return;

    for (const s of structures) {
      const pos = this._worldToRadar(s.x, s.y);
      if (!this._inCircle(pos.x, pos.y)) continue;

      // Proportional rectangle outline
      const rw = Math.max(3, (s.width / this._range) * this._radius * 0.3);
      const rh = Math.max(2, (s.height / this._range) * this._radius * 0.3);

      // Colour by faction
      let color = SPACE_STRUCTURE.RADAR_COLOR;
      let alpha = SPACE_STRUCTURE.RADAR_ALPHA;
      if (s.faction === 'friendly') { color = 0x44ff66; alpha = 0.5; }
      else if (s.faction === 'hostile') { color = 0xff4444; alpha = 0.5; }
      else if (s.faction === 'derelict') { color = 0x666688; alpha = 0.4; }

      // Station under reinforcement attack: flash red-green
      if (s.captured && s._reinforceTimer > 0) {
        const flash = Math.sin(this.scene.time.now * 0.01) > 0;
        color = flash ? 0xff4444 : 0x44ff66;
      }

      this.gfx.lineStyle(1, color, alpha);
      this.gfx.strokeRect(pos.x - rw / 2, pos.y - rh / 2, rw, rh);

      // Draw turret dots inside hostile stations
      if (s.faction === 'hostile' && s.turrets) {
        for (const t of s.turrets) {
          if (t.state === 'DESTROYED') continue;
          const tp = this._worldToRadar(t.x, t.y);
          if (!this._inCircle(tp.x, tp.y)) continue;
          this.gfx.fillStyle(0xff4444, 0.7);
          this.gfx.fillCircle(tp.x, tp.y, 1.5);
        }
      }
    }
  }

  _drawBoss(time) {
    const boss = this.scene.boss;
    if (!boss?.active) return;

    const sprite = boss.sprite ?? boss._activeAreaBoss?.sprite;
    if (!sprite?.active) return;

    const pos = this._worldToRadarClamped(sprite.x, sprite.y);
    const pulse = 0.6 + 0.4 * Math.sin(time * 0.005);
    const size = RADAR.BOSS_RADIUS;

    // Large triangle — unmissable
    this.gfx.fillStyle(RADAR.BOSS_COLOR, pulse);
    this.gfx.fillTriangle(
      pos.x, pos.y - size - 2,
      pos.x - size, pos.y + size,
      pos.x + size, pos.y + size,
    );

    // Boss approach pulsing ring
    if (this._bossWarning) {
      const ringPulse = (time * 0.002) % 1.0;
      const ringRadius = this._radius * 0.3 + ringPulse * this._radius * 0.6;
      this.gfx.lineStyle(1, 0xff2244, 0.3 * (1 - ringPulse));
      this.gfx.strokeCircle(pos.x, pos.y, ringRadius);
    }
  }

  _drawCompanions() {
    const companions = this.scene.companionManager?.companions;
    if (!companions) return;

    this.gfx.fillStyle(RADAR.COMPANION_COLOR, 0.8);
    for (const c of companions) {
      if (!c.sprite?.active) continue;
      const pos = this._worldToRadar(c.sprite.x, c.sprite.y);
      if (!this._inCircle(pos.x, pos.y)) continue;
      this.gfx.fillCircle(pos.x, pos.y, 2);
    }
  }

  _drawHazardIndicators(time) {
    const hazards = this.scene.hazardManager?._activeHazards;
    if (!hazards || hazards.length === 0) return;

    for (const hazard of hazards) {
      if (hazard.type === 'solar_flare' && hazard._flareWall?.active) {
        const fw = hazard._flareWall;
        const player = this.scene.player;
        if (player?.active) {
          const angle = Math.atan2(fw.y - player.y, fw.x - player.x);
          const edgeX = this._cx + Math.cos(angle) * this._radius * 0.9;
          const edgeY = this._cy + Math.sin(angle) * this._radius * 0.9;
          this.gfx.lineStyle(3, 0xff6600, 0.7);
          this.gfx.lineBetween(
            this._cx + Math.cos(angle) * this._radius * 0.7,
            this._cy + Math.sin(angle) * this._radius * 0.7,
            edgeX, edgeY,
          );
        }
      }

      if (hazard.type === 'emp_pulse') {
        const pulse = (time * 0.003) % 1.0;
        this.gfx.lineStyle(2, 0x4488ff, 0.5 * (1 - pulse));
        this.gfx.strokeCircle(this._cx, this._cy, this._radius * pulse);
      }
    }
  }

  // ── Exploration tracking (preserved from MinimapManager) ──────────────────

  _revealAroundPlayer() {
    const player = this.scene.player;
    if (!player?.active) return;

    const cellSize = RADAR.FOG_CELL_SIZE;
    const col = Math.floor(player.x / cellSize);
    const row = Math.floor(player.y / cellSize);
    const cellRadius = Math.ceil(RADAR.DISCOVERY_RANGE / cellSize);

    const minCol = Math.max(0, col - cellRadius);
    const maxCol = Math.min(this._fogCols - 1, col + cellRadius);
    const minRow = Math.max(0, row - cellRadius);
    const maxRow = Math.min(this._fogRows - 1, row + cellRadius);

    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        this._exploredGrid[r * this._fogCols + c] = 1;
      }
    }
  }

  _checkExplorationRewards() {
    this._exploreCheckCounter++;
    if (this._exploreCheckCounter < 20) return; // every ~60 frames (20 updates * 3 frame interval)
    this._exploreCheckCounter = 0;

    let explored = 0;
    for (let i = 0; i < this._exploredGrid.length; i++) {
      if (this._exploredGrid[i] === 1) explored++;
    }

    const pct = explored / this._totalCells;
    const px = this.scene.player?.x ?? 0;
    const py = this.scene.player?.y ?? 0;

    if (pct >= 0.25 && !this._explored25) {
      this._explored25 = true;
      this.scene.playerStats?.addPercent('playerDamage', 0.05);
      this.scene.showFloatingText?.(px, py - 100, '25% EXPLORED - +5% Damage!', '#44ccff');
    }
    if (pct >= 0.50 && !this._explored50) {
      this._explored50 = true;
      this.scene._explorationXPBonus = (this.scene._explorationXPBonus || 0) + 0.10;
      this.scene.showFloatingText?.(px, py - 100, '50% EXPLORED - +10% XP Gain!', '#44ffcc');
    }
    if (pct >= 0.75 && !this._explored75) {
      this._explored75 = true;
      this.scene.playerStats?.addPercent('playerSpeed', 0.15);
      this.scene.showFloatingText?.(px, py - 100, '75% EXPLORED - +15% Speed!', '#ffdd44');
    }
    if (pct >= 1.0 && !this._explored100) {
      this._explored100 = true;
      this.scene.playerStats?.addPercent('playerDamage', 0.20);
      this.scene.playerStats?.addPercent('playerSpeed', 0.20);
      this.scene.playerStats?.addPercent('playerFireRate', 0.20);
      this.scene.showFloatingText?.(px, py - 100, 'CARTOGRAPHER! +20% ALL STATS!', '#ff8800');
    }
  }

  // ── Cleanup ────────────────────────────────────────────────────────────────

  setVisible(v) {
    this.gfx?.setVisible(v);
    this._bgGfx?.setVisible(v);
  }

  destroy() {
    if (this.gfx) { this.gfx.destroy(); this.gfx = null; }
    if (this._bgGfx) { this._bgGfx.destroy(); this._bgGfx = null; }
  }
}
