import { GAME, WORLD, MINIMAP, GRAVITY_WELL, BEACON, BLACKBOX, TIME_DILATION } from '../config/constants.js';
import { TotemState } from './TotemManager.js';

// Totem dot colors matching TotemManager's visual scheme
const TOTEM_MAP_COLORS = {
  [TotemState.READY]: 0x00ffcc,
  [TotemState.ACTIVATING]: 0xffaa00,
  [TotemState.GRANTING]: 0xffffff,
  [TotemState.DORMANT]: 0x444444,
};

// Fog grid dimensions — computed once from WORLD and FOG_CELL_SIZE
const FOG_COLS = Math.ceil(WORLD.WIDTH / MINIMAP.FOG_CELL_SIZE);
const FOG_ROWS = Math.ceil(WORLD.HEIGHT / MINIMAP.FOG_CELL_SIZE);

/**
 * Renders a minimap HUD overlay in the bottom-right corner showing:
 * - Fog of war (unexplored cells dark, explored cells visible) — MAP-10
 * - Totem discovery markers ("?" until player approaches within range) — MAP-11
 * - XP orb and ground drop loot indicators — MAP-12
 * - Boss position (pulsing red dot when active)
 * - Player position (green dot)
 * - World boundary (border rectangle)
 *
 * Uses a single Graphics object cleared and redrawn every frame,
 * pinned to viewport via setScrollFactor(0).
 */
export class MinimapManager {
  constructor(scene) {
    this.scene = scene;

    // Computed anchor position (top-left of minimap rect)
    this._mapX = GAME.WIDTH - MINIMAP.WIDTH - MINIMAP.MARGIN;
    this._mapY = GAME.HEIGHT - MINIMAP.HEIGHT - MINIMAP.MARGIN;

    // Single Graphics object -- cleared and redrawn every frame
    this.gfx = scene.add.graphics();
    this.gfx.setDepth(MINIMAP.DEPTH);
    this.gfx.setScrollFactor(0); // CRITICAL -- pins minimap to viewport

    // Fog of war grid — Uint8Array for O(1) lookups, 0 = unexplored, 1 = explored
    this._fogCols = FOG_COLS;
    this._fogRows = FOG_ROWS;
    this._exploredGrid = new Uint8Array(FOG_COLS * FOG_ROWS);

    // Totem discovery state — tracks which totems the player has approached (MAP-11)
    this._discoveredTotems = new Set();

    // "?" text objects pool for undiscovered-but-explored totems (MAP-11)
    this._questionMarks = [];

    // Pre-compute minimap cell dimensions for fog rendering
    this._fogCellW = MINIMAP.WIDTH / FOG_COLS;
    this._fogCellH = MINIMAP.HEIGHT / FOG_ROWS;

    // Exploration rewards — percentage-based milestones (Feature 7)
    this._totalCells = FOG_COLS * FOG_ROWS;
    this._explored25 = false;
    this._explored50 = false;
    this._explored75 = false;
    this._explored100 = false;

    // Sci-fi frame overlay — positioned to EXACTLY overlay the minimap border
    // with slight decorative overhang so the frame extends beyond the minimap rect.
    this._frameOverlay = null;
    if (scene.textures.exists('ludo_minimap_frame')) {
      const frameOverhang = 8; // px beyond minimap edges on each side
      this._frameOverlay = scene.add.image(
        this._mapX + MINIMAP.WIDTH / 2,   // center X of minimap rect
        this._mapY + MINIMAP.HEIGHT / 2,  // center Y of minimap rect
        'ludo_minimap_frame',
      )
        .setOrigin(0.5)  // explicit center origin — frame aligns to minimap center
        .setDisplaySize(MINIMAP.WIDTH + frameOverhang * 2, MINIMAP.HEIGHT + frameOverhang * 2)
        .setDepth(MINIMAP.DEPTH + 1) // render ON TOP of minimap graphics
        .setScrollFactor(0);
    }
  }

  update(time, _delta) {
    this._revealAroundPlayer();
    this._checkExplorationRewards();
    this.gfx.clear();
    this._drawBackground();
    this._drawWorldBounds();
    this._drawFog();
    this._drawLoot();
    this._drawTotems();
    this._drawGravityWells();
    this._drawDrones();
    this._drawBeacons();
    this._drawScanStations();
    this._drawBlackboxes();
    this._drawDistress(time);
    this._drawCompanions();
    this._drawWarpRifts(time);
    this._drawShrines();
    this._drawChests();
    this._drawBoss(time);
    this._drawPlayer(); // drawn last so it renders on top of overlapping dots
  }

  /** Mark grid cells around the player's position as explored each frame. */
  _revealAroundPlayer() {
    const player = this.scene.player;
    if (!player?.active) return;

    const cellSize = MINIMAP.FOG_CELL_SIZE;
    const col = Math.floor(player.x / cellSize);
    const row = Math.floor(player.y / cellSize);
    const cellRadius = Math.ceil(MINIMAP.DISCOVERY_RANGE / cellSize);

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

  // ── Feature 7: Exploration Rewards ────────────────────────────────────

  /**
   * Track explored percentage and grant permanent buffs at milestones.
   * Throttled: only recalculates every ~60 frames (approx 1s) to avoid
   * counting every frame for a large grid.
   */
  _checkExplorationRewards() {
    this._exploreCheckCounter = (this._exploreCheckCounter || 0) + 1;
    if (this._exploreCheckCounter < 60) return;
    this._exploreCheckCounter = 0;

    // Count explored cells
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
      window.debugLog?.log('GAME', 'EXPLORATION_REWARD', { pct: 25, buff: '+5% Damage' });
    }

    if (pct >= 0.50 && !this._explored50) {
      this._explored50 = true;
      // +10% XP gain via a multiplier flag on the scene (read by XPManager.addXP)
      this.scene._explorationXPBonus = (this.scene._explorationXPBonus || 0) + 0.10;
      this.scene.showFloatingText?.(px, py - 100, '50% EXPLORED - +10% XP Gain!', '#44ffcc');
      window.debugLog?.log('GAME', 'EXPLORATION_REWARD', { pct: 50, buff: '+10% XP' });
    }

    if (pct >= 0.75 && !this._explored75) {
      this._explored75 = true;
      this.scene.playerStats?.addPercent('playerSpeed', 0.15);
      this.scene.showFloatingText?.(px, py - 100, '75% EXPLORED - +15% Speed!', '#ffdd44');
      window.debugLog?.log('GAME', 'EXPLORATION_REWARD', { pct: 75, buff: '+15% Speed' });
    }

    if (pct >= 1.0 && !this._explored100) {
      this._explored100 = true;
      // CARTOGRAPHER! +20% to damage, speed, and fire rate
      this.scene.playerStats?.addPercent('playerDamage', 0.20);
      this.scene.playerStats?.addPercent('playerSpeed', 0.20);
      this.scene.playerStats?.addPercent('playerFireRate', 0.20);
      this.scene.showFloatingText?.(px, py - 100, 'CARTOGRAPHER! +20% ALL STATS!', '#ff8800');
      window.debugLog?.log('GAME', 'EXPLORATION_REWARD', { pct: 100, buff: '+20% ALL' });
    }
  }

  /** Draw minimap base: fog-covered background with explored cells revealed. */
  _drawBackground() {
    // Full background — dark fog color (everything starts as unexplored)
    this.gfx.fillStyle(MINIMAP.FOG_COLOR, MINIMAP.FOG_ALPHA);
    this.gfx.fillRect(this._mapX, this._mapY, MINIMAP.WIDTH, MINIMAP.HEIGHT);

    // Draw explored cells as brighter navy — contrast against the black fog
    const cw = this._fogCellW;
    const ch = this._fogCellH;
    this.gfx.fillStyle(MINIMAP.EXPLORED_COLOR || 0x1a3050, MINIMAP.EXPLORED_ALPHA || 0.9);
    for (let r = 0; r < this._fogRows; r++) {
      for (let c = 0; c < this._fogCols; c++) {
        if (this._exploredGrid[r * this._fogCols + c] === 1) {
          this.gfx.fillRect(this._mapX + c * cw, this._mapY + r * ch, cw, ch);
        }
      }
    }
  }

  // Fog is now handled IN _drawBackground — explored cells are bright, rest is dark fog
  _drawFog() { /* no-op — fog is the background itself */ }

  /** Bright border — makes the minimap unmissable. */
  _drawWorldBounds() {
    this.gfx.lineStyle(MINIMAP.BORDER_WIDTH || 2, MINIMAP.BORDER_COLOR, MINIMAP.BORDER_ALPHA);
    this.gfx.strokeRect(this._mapX, this._mapY, MINIMAP.WIDTH, MINIMAP.HEIGHT);
  }

  // ── Icon helpers — distinct shapes per object type ────────────────────────

  /** Triangle pointing up — used for distress/alert markers. */
  _iconTriangle(cx, cy, size, color, alpha) {
    this.gfx.fillStyle(color, alpha);
    this.gfx.fillTriangle(cx, cy - size, cx - size, cy + size * 0.7, cx + size, cy + size * 0.7);
  }

  /** Diamond (rotated square) — used for shrines and loot. */
  _iconDiamond(cx, cy, size, color, alpha) {
    this.gfx.fillStyle(color, alpha);
    this.gfx.fillTriangle(cx, cy - size, cx - size, cy, cx + size, cy);
    this.gfx.fillTriangle(cx - size, cy, cx + size, cy, cx, cy + size);
  }

  /** Plus/cross shape — used for beacons and scan stations. */
  _iconCross(cx, cy, size, color, alpha) {
    this.gfx.fillStyle(color, alpha);
    this.gfx.fillRect(cx - size, cy - 1.5, size * 2, 3);   // horizontal bar
    this.gfx.fillRect(cx - 1.5, cy - size, 3, size * 2);   // vertical bar
  }

  /** X shape — used for boss marker. */
  _iconX(cx, cy, size, color, alpha) {
    this.gfx.lineStyle(2.5, color, alpha);
    this.gfx.lineBetween(cx - size, cy - size, cx + size, cy + size);
    this.gfx.lineBetween(cx + size, cy - size, cx - size, cy + size);
  }

  /** Small square — used for chests and blackboxes. */
  _iconSquare(cx, cy, size, color, alpha) {
    this.gfx.fillStyle(color, alpha);
    this.gfx.fillRect(cx - size, cy - size, size * 2, size * 2);
  }

  /** Star burst (4-pointed) — used for warp rifts and special events. */
  _iconStar(cx, cy, size, color, alpha) {
    this.gfx.lineStyle(1.5, color, alpha);
    this.gfx.lineBetween(cx, cy - size, cx, cy + size);
    this.gfx.lineBetween(cx - size, cy, cx + size, cy);
    const d = size * 0.65;
    this.gfx.lineBetween(cx - d, cy - d, cx + d, cy + d);
    this.gfx.lineBetween(cx + d, cy - d, cx - d, cy + d);
  }

  /** Circle outline — used for totems and companions. */
  _iconRing(cx, cy, size, color, alpha) {
    this.gfx.lineStyle(1.5, color, alpha);
    this.gfx.strokeCircle(cx, cy, size);
    this.gfx.fillStyle(color, alpha * 0.6);
    this.gfx.fillCircle(cx, cy, size * 0.4);
  }

  /** Bright green dot with glow at player's mapped position. */
  _drawPlayer() {
    const player = this.scene.player;
    if (!player?.active) return;
    const pos = this._worldToMinimap(player.x, player.y);
    // Outer glow ring
    this.gfx.fillStyle(MINIMAP.PLAYER_COLOR, MINIMAP.PLAYER_GLOW_ALPHA || 0.3);
    this.gfx.fillCircle(pos.x, pos.y, MINIMAP.PLAYER_GLOW_RADIUS || 10);
    // Core dot
    this.gfx.fillStyle(MINIMAP.PLAYER_COLOR, 1);
    this.gfx.fillCircle(pos.x, pos.y, MINIMAP.PLAYER_RADIUS);
  }

  /** Totem markers with discovery logic (MAP-11): fog=hidden, explored=?, discovered=dot. */
  _drawTotems() {
    const totems = this.scene.totemManager?.totems;
    if (!totems) return;

    const player = this.scene.player;
    const discoveryRange2 = MINIMAP.DISCOVERY_RANGE * MINIMAP.DISCOVERY_RANGE;
    let qIdx = 0; // index into question mark text pool

    for (let i = 0; i < totems.length; i++) {
      const t = totems[i];
      const col = Math.floor(t.x / MINIMAP.FOG_CELL_SIZE);
      const row = Math.floor(t.y / MINIMAP.FOG_CELL_SIZE);
      const explored = this._exploredGrid[row * this._fogCols + col] === 1;

      // Hidden in fog — draw nothing
      if (!explored) continue;

      // Check proximity for discovery (once discovered, stays discovered permanently)
      if (player?.active && !this._discoveredTotems.has(i)) {
        const dx = player.x - t.x;
        const dy = player.y - t.y;
        if (dx * dx + dy * dy <= discoveryRange2) {
          this._discoveredTotems.add(i);
        }
      }

      const pos = this._worldToMinimap(t.x, t.y);

      if (this._discoveredTotems.has(i)) {
        // Discovered — ring icon with fill, colored by totem state
        const color = t._isTimeDilation
          ? (t.state === TotemState.DORMANT ? 0x444444 : TIME_DILATION.DOME_COLOR)
          : (TOTEM_MAP_COLORS[t.state] ?? 0x444444);
        this._iconRing(pos.x, pos.y, MINIMAP.TOTEM_RADIUS + 1, color, 0.95);
      } else {
        // Explored but undiscovered — draw grey diamond + "?" label
        this._drawUndiscoveredMarker(pos.x, pos.y);
        const qm = this._getQuestionMark(qIdx++);
        qm.setPosition(pos.x, pos.y - 6).setVisible(true);
      }
    }

    // Hide unused question marks from the pool
    for (let j = qIdx; j < this._questionMarks.length; j++) {
      this._questionMarks[j].setVisible(false);
    }
  }

  /** Grey diamond shape for undiscovered-but-explored totem markers. */
  _drawUndiscoveredMarker(cx, cy) {
    this.gfx.fillStyle(0xaaaaaa, 0.8);
    this.gfx.fillPoint(cx, cy - 2, 2);
    this.gfx.fillPoint(cx - 2, cy, 2);
    this.gfx.fillPoint(cx + 2, cy, 2);
    this.gfx.fillPoint(cx, cy + 2, 2);
  }

  /** Get or create a pooled "?" text for undiscovered totem labels (lazy allocation). */
  _getQuestionMark(index) {
    if (index < this._questionMarks.length) return this._questionMarks[index];

    const txt = this.scene.add.text(0, 0, '?', {
      fontSize: '8px',
      fontFamily: 'monospace',
      color: '#cccccc',
      align: 'center',
    })
      .setOrigin(0.5)
      .setDepth(MINIMAP.DEPTH + 1)
      .setScrollFactor(0)
      .setVisible(false);

    this._questionMarks.push(txt);
    return txt;
  }

  /** Loot indicators (MAP-12): XP orbs (cyan-green) and ground drops (amber) in explored areas. */
  _drawLoot() {
    // XP orbs — small cyan-green dots
    const orbs = this.scene.xpManager?.orbs;
    if (orbs) {
      this.gfx.fillStyle(MINIMAP.LOOT_XP_COLOR, 0.6);
      for (let i = 0; i < orbs.length; i++) {
        const orb = orbs[i];
        if (orb.collected) continue;
        const col = Math.floor(orb.x / MINIMAP.FOG_CELL_SIZE);
        const row = Math.floor(orb.y / MINIMAP.FOG_CELL_SIZE);
        if (col < 0 || col >= this._fogCols || row < 0 || row >= this._fogRows) continue;
        if (this._exploredGrid[row * this._fogCols + col] === 0) continue;
        const pos = this._worldToMinimap(orb.x, orb.y);
        this.gfx.fillCircle(pos.x, pos.y, MINIMAP.LOOT_DOT_RADIUS);
      }
    }

    // Ground drops — small amber dots
    const drops = this.scene.groundDrops?.drops;
    if (drops) {
      this.gfx.fillStyle(MINIMAP.LOOT_DROP_COLOR, 0.7);
      for (let i = 0; i < drops.length; i++) {
        const drop = drops[i];
        if (drop.collected) continue;
        const col = Math.floor(drop.x / MINIMAP.FOG_CELL_SIZE);
        const row = Math.floor(drop.y / MINIMAP.FOG_CELL_SIZE);
        if (col < 0 || col >= this._fogCols || row < 0 || row >= this._fogRows) continue;
        if (this._exploredGrid[row * this._fogCols + col] === 0) continue;
        const pos = this._worldToMinimap(drop.x, drop.y);
        this.gfx.fillCircle(pos.x, pos.y, MINIMAP.LOOT_DOT_RADIUS);
      }
    }
  }

  /** Phase 32: Gravity well markers — ring icon (orbital/gravity symbol) for permanent world landmarks. */
  _drawGravityWells() {
    const wells = this.scene.gravityWellManager?.wells;
    if (!wells) return;

    for (let i = 0; i < wells.length; i++) {
      const w = wells[i];
      // Only show if the cell is explored (respects fog of war)
      const col = Math.floor(w.x / MINIMAP.FOG_CELL_SIZE);
      const row = Math.floor(w.y / MINIMAP.FOG_CELL_SIZE);
      if (col < 0 || col >= this._fogCols || row < 0 || row >= this._fogRows) continue;
      if (this._exploredGrid[row * this._fogCols + col] === 0) continue;

      const pos = this._worldToMinimap(w.x, w.y);
      // Ring — orbital/gravitational body icon, cyan
      this._iconRing(pos.x, pos.y, 3.5, GRAVITY_WELL.GLOW_COLOR, 0.8);
    }
  }

  /** Phase 33 Plan 02: Drone companion markers — colored circles matching drone type. */
  _drawDrones() {
    const droneManager = this.scene.droneManager;
    if (!droneManager) return;

    const drones = droneManager.getActiveDrones();
    for (let i = 0; i < drones.length; i++) {
      const d = drones[i];
      if (!d.sprite?.active) continue;

      const pos = this._worldToMinimap(d.sprite.x, d.sprite.y);
      // Use the drone's tint color for the minimap dot (read from sprite)
      const tint = d.sprite.tintTopLeft || 0xcccccc;
      this.gfx.fillStyle(tint, 0.9);
      this.gfx.fillCircle(pos.x, pos.y, 3); // slightly larger than debris (2px)
    }
  }

  /** Phase 36: Cyan dots for placed beacons + territory beam lines — respects fog of war. */
  _drawBeacons() {
    // Access raw _beacons array (includes destroyed) for destroyed-beacon grey dots
    const beacons = this.scene.beaconManager?._beacons;
    if (!beacons || beacons.length === 0) return;

    // Draw territory connections first (behind beacon dots)
    const territories = this.scene.beaconManager?.getTerritories?.() || [];
    for (let t = 0; t < territories.length; t++) {
      const [b1, b2, b3] = territories[t].beacons;
      const p1 = this._worldToMinimap(b1.x, b1.y);
      const p2 = this._worldToMinimap(b2.x, b2.y);
      const p3 = this._worldToMinimap(b3.x, b3.y);

      // Filled triangle with very low alpha for territory visualization
      this.gfx.fillStyle(0x00ccff, 0.1);
      this.gfx.fillTriangle(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y);

      // Energy beam lines connecting territory beacons
      this.gfx.lineStyle(1, 0x00ccff, 0.5);
      this.gfx.beginPath();
      this.gfx.moveTo(p1.x, p1.y);
      this.gfx.lineTo(p2.x, p2.y);
      this.gfx.lineTo(p3.x, p3.y);
      this.gfx.closePath();
      this.gfx.strokePath();
    }

    // Draw beacon dots
    for (let i = 0; i < beacons.length; i++) {
      const b = beacons[i];

      // Respect fog of war: only draw if beacon cell is explored
      const col = Math.floor(b.x / MINIMAP.FOG_CELL_SIZE);
      const row = Math.floor(b.y / MINIMAP.FOG_CELL_SIZE);
      if (col < 0 || col >= this._fogCols || row < 0 || row >= this._fogRows) continue;
      if (this._exploredGrid[row * this._fogCols + col] === 0) continue;

      const pos = this._worldToMinimap(b.x, b.y);

      if (b.isDestroyed) {
        this._iconSquare(pos.x, pos.y, 2, 0x444444, 0.5);
      } else {
        // Active beacon: cyan cross — distinct landmark icon
        this._iconCross(pos.x, pos.y, 4, 0x00ccff, 0.95);
      }
    }
  }

  /** Phase 38: Blue cross for scan stations — ALWAYS visible (no fog check — player must see them from start). */
  _drawScanStations() {
    const stations = this.scene.blackboxManager?.getScanStations();
    if (!stations || stations.length === 0) return;

    for (let i = 0; i < stations.length; i++) {
      const pos = this._worldToMinimap(stations[i].x, stations[i].y);
      // Cross/plus shape — scanner/data station icon, blue
      this._iconCross(pos.x, pos.y, 4, BLACKBOX.STATION_MINIMAP_COLOR, 0.9);
    }
  }

  /** Phase 38: Cyan squares for world blackboxes — respects fog of war. */
  _drawBlackboxes() {
    const boxes = this.scene.blackboxManager?.getWorldBlackboxes();
    if (!boxes || boxes.length === 0) return;

    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      // Respect fog of war
      const col = Math.floor(b.x / MINIMAP.FOG_CELL_SIZE);
      const row = Math.floor(b.y / MINIMAP.FOG_CELL_SIZE);
      if (col < 0 || col >= this._fogCols || row < 0 || row >= this._fogRows) continue;
      if (this._exploredGrid[row * this._fogCols + col] === 0) continue;

      const pos = this._worldToMinimap(b.x, b.y);
      // Small square — data container/box icon, cyan
      this._iconSquare(pos.x, pos.y, 2.5, BLACKBOX.GLOW_COLOR, 0.85);
    }
  }

  /** Phase 35: Pulsing yellow triangle for active distress NPC — respects fog of war. */
  _drawDistress(time) {
    const evt = this.scene.distressManager?._activeEvent;
    if (!evt?.npcSprite?.active) return;

    // Respect fog of war: only draw if NPC cell is explored
    const col = Math.floor(evt.x / MINIMAP.FOG_CELL_SIZE);
    const row = Math.floor(evt.y / MINIMAP.FOG_CELL_SIZE);
    if (col < 0 || col >= this._fogCols || row < 0 || row >= this._fogRows) return;
    if (this._exploredGrid[row * this._fogCols + col] === 0) return;

    const pos = this._worldToMinimap(evt.x, evt.y);

    // Pulsing triangle — alert/distress symbol, yellow-orange
    const pulse = 0.5 + 0.5 * Math.sin(time * 0.005);
    this._iconTriangle(pos.x, pos.y, 4, 0xffcc00, 0.5 + 0.5 * pulse);
  }

  /** Phase 35 Plan 02: Companion ship markers — colored circles matching weapon type tint. */
  _drawCompanions() {
    const companions = this.scene.companionManager?.companions;
    if (!companions) return;

    for (let i = 0; i < companions.length; i++) {
      const c = companions[i];
      if (!c.sprite?.active) continue;

      const pos = this._worldToMinimap(c.sprite.x, c.sprite.y);
      // Use companion tint color for minimap dot
      this.gfx.fillStyle(c.tint || 0xcccccc, 0.85);
      this.gfx.fillCircle(pos.x, pos.y, 3);
    }
  }

  /** Phase 37: Purple pulsing star for active warp rifts — always visible regardless of fog. */
  _drawWarpRifts(time) {
    const rifts = this.scene.warpRiftManager?.getRifts();
    if (!rifts || rifts.length === 0) return;

    for (let i = 0; i < rifts.length; i++) {
      const r = rifts[i];
      if (!r.isActive) continue;

      const pos = this._worldToMinimap(r.x, r.y);

      // Pulsing 4-pointed star — warp/portal symbol, purple
      const pulse = 0.5 + 0.5 * Math.sin(time * 0.006);
      this._iconStar(pos.x, pos.y, 5, 0x8844ff, 0.5 + 0.5 * pulse);
    }
  }

  /** Shrine diamonds — colored by type, only in explored fog cells. Activated shrines are small dim diamonds. */
  _drawShrines() {
    const shrines = this.scene.shrineManager?.shrines;
    if (!shrines) return;

    for (let i = 0; i < shrines.length; i++) {
      const s = shrines[i];

      // Respect fog of war: only draw if shrine cell is explored
      const col = Math.floor(s.x / MINIMAP.FOG_CELL_SIZE);
      const row = Math.floor(s.y / MINIMAP.FOG_CELL_SIZE);
      if (col < 0 || col >= this._fogCols || row < 0 || row >= this._fogRows) continue;
      if (this._exploredGrid[row * this._fogCols + col] === 0) continue;

      const pos = this._worldToMinimap(s.x, s.y);
      const color = this.scene.shrineManager.getShrineColor(s);

      if (s.activated) {
        // Activated shrine: small dim diamond
        this._iconDiamond(pos.x, pos.y, 2, color, 0.35);
      } else {
        // Active shrine: colored diamond matching shrine type
        this._iconDiamond(pos.x, pos.y, 4, color, 0.9);
      }
    }
  }

  /** Gold squares for treasure chests — only in explored fog cells. */
  _drawChests() {
    const chests = this.scene.waveManager?._chests;
    if (!chests) return;

    for (let i = 0; i < chests.length; i++) {
      const ch = chests[i];
      if (ch.collected) continue;

      // Respect fog of war
      const col = Math.floor(ch.x / MINIMAP.FOG_CELL_SIZE);
      const row = Math.floor(ch.y / MINIMAP.FOG_CELL_SIZE);
      if (col < 0 || col >= this._fogCols || row < 0 || row >= this._fogRows) continue;
      if (this._exploredGrid[row * this._fogCols + col] === 0) continue;

      const pos = this._worldToMinimap(ch.x, ch.y);
      // Gold square — treasure/loot container icon
      this._iconSquare(pos.x, pos.y, 3, 0xffcc00, 0.9);
    }
  }

  /** Pulsing red X for the boss when active — always visible (critical threat). */
  _drawBoss(time) {
    const boss = this.scene.boss;
    if (!boss?.active) return;

    // Handle both direct sprite and AreaBoss patterns
    const sprite = boss.sprite ?? boss._activeAreaBoss?.sprite;
    if (!sprite?.active) return;

    const pos = this._worldToMinimap(sprite.x, sprite.y);

    // Pulsing X icon — danger/enemy boss marker; outer glow ring + X cross
    const pulse = 0.5 + 0.5 * Math.sin(time * MINIMAP.BOSS_PULSE_SPEED);
    const alpha = 0.6 + 0.4 * pulse;

    // Outer glow ring that pulses for emphasis
    this.gfx.lineStyle(2, MINIMAP.BOSS_COLOR, alpha * 0.4);
    this.gfx.strokeCircle(pos.x, pos.y, MINIMAP.BOSS_RADIUS + pulse * 2);

    // X cross — clear threat icon
    this._iconX(pos.x, pos.y, MINIMAP.BOSS_RADIUS - 1, MINIMAP.BOSS_COLOR, alpha);
  }

  /** Convert world coordinates to minimap screen coordinates. */
  _worldToMinimap(worldX, worldY) {
    return {
      x: this._mapX + (worldX / WORLD.WIDTH) * MINIMAP.WIDTH,
      y: this._mapY + (worldY / WORLD.HEIGHT) * MINIMAP.HEIGHT,
    };
  }

  /**
   * Show or hide the entire minimap (used by rift encounter).
   * @param {boolean} visible
   */
  setVisible(visible) {
    this.gfx?.setVisible(visible);
    this._frameOverlay?.setVisible(visible);
  }

  destroy() {
    // Clean up question mark text objects from totem discovery pool
    for (let i = 0; i < this._questionMarks.length; i++) {
      this._questionMarks[i].destroy();
    }
    this._questionMarks = [];

    if (this._frameOverlay) {
      this._frameOverlay.destroy();
      this._frameOverlay = null;
    }

    if (this.gfx) {
      this.gfx.destroy();
      this.gfx = null;
    }
  }
}
