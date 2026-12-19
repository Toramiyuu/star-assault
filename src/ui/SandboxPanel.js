/**
 * SandboxPanel.js — Dev testing panel for Phase 13 weapon testing.
 *
 * Focused on single-weapon testing workflow:
 *   1. Browse the ten catalogue-backed weapons with prev/next
 *   2. Set weapon level (L1-L4)
 *   3. Equip weapon
 *   4. Spawn 10 or 50 enemies
 *   5. Observe behavior, clear, move on
 */

import { WEAPON_CATALOGUE, WEAPON_IDS } from '../config/weaponCatalogue.js';

const PANEL_WIDTH = 220;

const CATALOGUE_WEAPONS = WEAPON_IDS.map((id) => ({ id, label: WEAPON_CATALOGUE[id].name }));
const CATALOGUE_DESCRIPTIONS = Object.fromEntries(WEAPON_IDS.map((id) => [id, WEAPON_CATALOGUE[id].description]));

export class SandboxPanel {
  constructor(scene) {
    this.scene = scene;
    this._currentIdx   = 0;   // index into CATALOGUE_WEAPONS
    this._currentLevel = 1;
    this._equippedId   = null; // currently equipped weapon ID
    this._frozen  = false;
    this._slowMo  = false;
    this._el      = null;
    this._statsInterval = null;
    this._resizeFn = null;

    this._build();
    this._startStatsPolling();
  }

  // ── Build ──────────────────────────────────────────────────────────────────

  _build() {
    const el = document.createElement('div');
    el.id = 'sandbox-panel';
    el.style.cssText = `
      position: fixed;
      top: 0; left: 0;
      width: ${PANEL_WIDTH}px;
      height: 100vh;
      overflow-y: scroll;
      background: rgba(0,0,0,0.88);
      color: #eee;
      font-family: Arial, sans-serif;
      font-size: 11px;
      z-index: 9999;
      padding: 6px;
      box-sizing: border-box;
      border-right: 1px solid #444;
    `;
    this._el = el;
    document.body.appendChild(el);

    el.innerHTML = this._html();
    this._wire();
    this._updatePosition();
    this._refreshWeaponView();

    this._resizeFn = () => this._updatePosition();
    window.addEventListener('resize', this._resizeFn);
  }

  _s(title, content) {
    return `<div style="margin-bottom:8px;">
      <div style="font-size:9px;font-weight:bold;color:#888;text-transform:uppercase;letter-spacing:1px;margin-bottom:4px;">${title}</div>
      ${content}
    </div>`;
  }

  _btn(id, label, style = '') {
    return `<button id="${id}" style="background:#222;color:#ccc;border:1px solid #555;border-radius:3px;cursor:pointer;padding:3px 6px;font-family:Arial;font-size:10px;${style}">${label}</button>`;
  }

  _html() {
    // ── Weapon browser ────────────────────────────────────────────────────
    const browser = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
        ${this._btn('sb-prev', '◀', 'width:28px;')}
        <div id="sb-wid" style="font-size:10px;color:#888;font-weight:bold;">W01</div>
        ${this._btn('sb-next', '▶', 'width:28px;')}
      </div>
      <div id="sb-wname" style="font-size:13px;font-weight:bold;color:#ff8800;margin-bottom:4px;text-align:center;">—</div>
      <div style="display:flex;justify-content:center;margin-bottom:4px;">
        <img id="sb-wicon" src="" alt="" style="width:80px;height:80px;object-fit:contain;border-radius:6px;border:1px solid #333;background:#0a0a0a;" />
      </div>
      <div id="sb-wdesc" style="font-size:10px;color:#aaa;line-height:1.4;min-height:32px;margin-bottom:6px;">—</div>
      <div style="display:flex;gap:3px;margin-bottom:6px;">
        ${[1,2,3,4].map(l => `<button class="sb-lvl" data-l="${l}" style="flex:1;background:#222;color:#ccc;border:1px solid #555;border-radius:3px;cursor:pointer;padding:3px 0;font-size:10px;">L${l}</button>`).join('')}
      </div>
      <button id="sb-equip" style="width:100%;background:#224422;color:#88ff88;border:1px solid #44aa44;border-radius:4px;cursor:pointer;padding:5px;font-size:11px;font-weight:bold;">EQUIP L1</button>
    `;

    // ── Spawn presets ─────────────────────────────────────────────────────
    const spawn = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-bottom:4px;">
        ${this._btn('sb-sp-10g', '10 Grunts')}
        ${this._btn('sb-sp-50g', '50 Grunts')}
        ${this._btn('sb-sp-10m', '10 Mix')}
        ${this._btn('sb-sp-50m', '50 Mix')}
      </div>
      <div style="display:flex;gap:4px;">
        ${this._btn('sb-clear-en', '✕ Clear All', 'flex:1;')}
        <button id="sb-freeze" style="flex:1;background:#222;color:#ccc;border:1px solid #555;border-radius:3px;cursor:pointer;padding:3px 6px;font-size:10px;">❄ Freeze</button>
      </div>
    `;

    // ── All weapons quick grid ─────────────────────────────────────────────
    let grid = '<div style="display:flex;flex-wrap:wrap;gap:2px;">';
    CATALOGUE_WEAPONS.forEach(w => {
      grid += `<button class="sb-wgrid" data-id="${w.id}" title="${w.label}"
        style="background:#1a1a1a;color:#888;border:1px solid #333;border-radius:2px;cursor:pointer;padding:2px 3px;font-size:8px;"
      >${w.id.slice(1)}</button>`;
    });
    grid += '</div>';

    // ── Controls ──────────────────────────────────────────────────────────
    const controls = `
      <div style="display:flex;flex-direction:column;gap:4px;">
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
          <input type="checkbox" id="sb-godmode" checked style="cursor:pointer;">
          <span>God Mode</span>
        </label>
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
          <input type="checkbox" id="sb-slowmo" style="cursor:pointer;">
          <span>Slow-Mo (0.25×)</span>
        </label>
        ${this._btn('sb-reset', '↺ Reset Player', 'width:100%;')}
        ${this._btn('sb-back', '← Menu', 'width:100%;border-color:#ff4444;color:#ff8888;')}
      </div>
    `;

    // ── Live stats ────────────────────────────────────────────────────────
    const stats = `
      <table id="sb-stats" style="width:100%;border-collapse:collapse;font-size:10px;">
        <tr><td style="color:#aaa;">DMG</td>   <td id="ss-dmg"    style="text-align:right;">—</td></tr>
        <tr><td style="color:#aaa;">FR</td>    <td id="ss-fr"     style="text-align:right;">—</td></tr>
        <tr><td style="color:#aaa;">SPD</td>   <td id="ss-spd"    style="text-align:right;">—</td></tr>
        <tr><td style="color:#aaa;">HP</td>    <td id="ss-hp"     style="text-align:right;">—</td></tr>
        <tr><td style="color:#aaa;">SHIELD</td><td id="ss-sh"     style="text-align:right;">—</td></tr>
        <tr><td style="color:#aaa;">Enemies</td><td id="ss-en"   style="text-align:right;">—</td></tr>
        <tr><td style="color:#aaa;">God</td>   <td id="ss-god"    style="text-align:right;color:#ff8800;">ON</td></tr>
      </table>
    `;

    return `
      <div style="font-size:13px;font-weight:bold;color:#ff8800;border-bottom:1px solid #555;padding-bottom:4px;margin-bottom:8px;">🛠 SANDBOX</div>
      ${this._s('Weapon', browser)}
      ${this._s('Spawn Enemies', spawn)}
      ${this._s('Quick Select (click to jump)', grid)}
      ${this._s('Controls', controls)}
      ${this._s('Live Stats', stats)}
    `;
  }

  // ── Event wiring ──────────────────────────────────────────────────────────

  _wire() {
    const el = this._el;
    const q = id => el.querySelector('#' + id);
    const qa = sel => el.querySelectorAll(sel);

    // Prev / next weapon navigation
    q('sb-prev').addEventListener('click', () => {
      this._currentIdx = (this._currentIdx - 1 + CATALOGUE_WEAPONS.length) % CATALOGUE_WEAPONS.length;
      this._refreshWeaponView();
    });
    q('sb-next').addEventListener('click', () => {
      this._currentIdx = (this._currentIdx + 1) % CATALOGUE_WEAPONS.length;
      this._refreshWeaponView();
    });

    // Level selector
    qa('.sb-lvl').forEach(btn => {
      btn.addEventListener('click', () => {
        this._currentLevel = parseInt(btn.dataset.l, 10);
        this._refreshLevelButtons();
        this._refreshEquipButton();
        // If currently equipped, re-equip at new level immediately
        const w = CATALOGUE_WEAPONS[this._currentIdx];
        if (this._equippedId === w.id) {
          this.scene.equipWeapon(w.id, this._currentLevel);
        }
      });
    });

    // Equip / unequip
    q('sb-equip').addEventListener('click', () => {
      const w = CATALOGUE_WEAPONS[this._currentIdx];
      if (this._equippedId === w.id) {
        // Unequip
        this.scene.removeWeapon(w.id);
        this._equippedId = null;
      } else {
        // Unequip any existing weapon, then equip this one
        if (this._equippedId) {
          this.scene.removeWeapon(this._equippedId);
        }
        this.scene.equipWeapon(w.id, this._currentLevel);
        this._equippedId = w.id;
      }
      this._refreshEquipButton();
      this._refreshGrid();
    });

    // Quick-select grid
    qa('.sb-wgrid').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = CATALOGUE_WEAPONS.findIndex(w => w.id === btn.dataset.id);
        if (idx >= 0) {
          this._currentIdx = idx;
          this._refreshWeaponView();
          // Scroll the panel to the top so the user sees the weapon info
          el.scrollTop = 0;
        }
      });
    });

    // Spawn presets
    const ENEMY_MIX = ['grunt','grunt','grunt','zigzagger','diver'];
    q('sb-sp-10g').addEventListener('click', () => this.scene.spawnEnemy('grunt', 10));
    q('sb-sp-50g').addEventListener('click', () => this.scene.spawnEnemy('grunt', 50));
    q('sb-sp-10m').addEventListener('click', () => {
      for (let i = 0; i < 10; i++) {
        const type = ENEMY_MIX[i % ENEMY_MIX.length];
        this.scene.spawnEnemy(type, 1);
      }
    });
    q('sb-sp-50m').addEventListener('click', () => {
      for (let i = 0; i < 50; i++) {
        const type = ENEMY_MIX[i % ENEMY_MIX.length];
        this.scene.spawnEnemy(type, 1);
      }
    });
    q('sb-clear-en').addEventListener('click', () => this.scene.clearEnemies());

    // Freeze
    q('sb-freeze').addEventListener('click', (e) => {
      this._frozen = !this._frozen;
      this.scene.setFreezeEnemies(this._frozen);
      const btn = e.target;
      btn.textContent = this._frozen ? '▶ Unfreeze' : '❄ Freeze';
      btn.style.background = this._frozen ? '#223322' : '#222';
      btn.style.color = this._frozen ? '#88ff88' : '#ccc';
    });

    // God mode
    q('sb-godmode').addEventListener('change', (e) => {
      this.scene.setGodMode(e.target.checked);
      const el2 = document.getElementById('ss-god');
      if (el2) { el2.textContent = e.target.checked ? 'ON' : 'OFF'; el2.style.color = e.target.checked ? '#ff8800' : '#888'; }
    });

    // Slow-mo
    q('sb-slowmo').addEventListener('change', (e) => {
      this._slowMo = e.target.checked;
      this.scene.setSlowMo(this._slowMo);
    });

    // Reset
    q('sb-reset').addEventListener('click', () => {
      this.scene.resetPlayer();
    });

    // Back
    q('sb-back').addEventListener('click', () => {
      this.scene._cleanupAndReturn();
    });
  }

  // ── View refresh ──────────────────────────────────────────────────────────

  _refreshWeaponView() {
    const w = CATALOGUE_WEAPONS[this._currentIdx];
    const q = id => document.getElementById(id);
    if (q('sb-wid'))   q('sb-wid').textContent   = w.id;
    if (q('sb-wname')) q('sb-wname').textContent = w.label;
    if (q('sb-wdesc')) q('sb-wdesc').textContent = CATALOGUE_DESCRIPTIONS[w.id] || '—';
    const icon = q('sb-wicon');
    if (icon) {
      icon.src = WEAPON_CATALOGUE[w.id].iconPath;
      icon.alt = w.label;
    }
    this._refreshLevelButtons();
    this._refreshEquipButton();
    this._refreshGrid();
  }

  _refreshLevelButtons() {
    this._el?.querySelectorAll('.sb-lvl').forEach(btn => {
      const l = parseInt(btn.dataset.l, 10);
      const active = l === this._currentLevel;
      btn.style.background    = active ? '#224422' : '#222';
      btn.style.color         = active ? '#88ff88' : '#ccc';
      btn.style.borderColor   = active ? '#44aa44' : '#555';
    });
  }

  _refreshEquipButton() {
    const w = CATALOGUE_WEAPONS[this._currentIdx];
    const btn = document.getElementById('sb-equip');
    if (!btn) return;
    const isEquipped = this._equippedId === w.id;
    btn.textContent   = isEquipped ? `UNEQUIP ${w.id}` : `EQUIP L${this._currentLevel}`;
    btn.style.background    = isEquipped ? '#442222' : '#224422';
    btn.style.color         = isEquipped ? '#ff8888' : '#88ff88';
    btn.style.borderColor   = isEquipped ? '#aa4444' : '#44aa44';
  }

  _refreshGrid() {
    this._el?.querySelectorAll('.sb-wgrid').forEach(btn => {
      const isEquipped = btn.dataset.id === this._equippedId;
      const isCurrent  = btn.dataset.id === CATALOGUE_WEAPONS[this._currentIdx].id;
      btn.style.background  = isEquipped ? '#223322' : (isCurrent ? '#221a00' : '#1a1a1a');
      btn.style.color       = isEquipped ? '#88ff88' : (isCurrent ? '#ff8800' : '#888');
      btn.style.borderColor = isEquipped ? '#44aa44' : (isCurrent ? '#664400' : '#333');
    });
  }

  // ── Stats polling ─────────────────────────────────────────────────────────

  _startStatsPolling() {
    this._statsInterval = this.scene.resources?.interval?.(() => this._updateStats(), 500, 'ui')
      ?? setInterval(() => this._updateStats(), 500);
  }

  _updateStats() {
    const s = this.scene;
    if (!s?.playerStats) return;
    const set = (id, val) => { const e = document.getElementById(id); if (e) e.textContent = val; };
    set('ss-dmg', s.playerDamage?.toFixed(1) ?? '—');
    set('ss-fr',  s.playerFireRate?.toFixed(2) ?? '—');
    set('ss-spd', s.playerSpeed ? Math.round(s.playerSpeed) : '—');
    set('ss-hp',  `${s.hp ?? '—'} / ${s.playerMaxHP ?? '—'}`);
    set('ss-sh',  `${s.playerShieldCurrent ?? '—'} / ${s.playerShield ?? '—'}`);
    set('ss-en',  s.enemies?.getLength?.() ?? '—');
    const godEl = document.getElementById('ss-god');
    if (godEl) { godEl.textContent = s.godMode ? 'ON' : 'OFF'; godEl.style.color = s.godMode ? '#ff8800' : '#888'; }
  }

  // ── Positioning ───────────────────────────────────────────────────────────

  _updatePosition() {
    const canvas = document.querySelector('canvas');
    if (!canvas || canvas.offsetHeight === 0) return;
    const rect = canvas.getBoundingClientRect();
    const el = this._el;
    el.style.top    = Math.round(rect.top) + 'px';
    el.style.height = Math.round(rect.height) + 'px';
    const availLeft = Math.round(rect.left);
    if (availLeft >= PANEL_WIDTH) {
      el.style.left  = (availLeft - PANEL_WIDTH) + 'px';
      el.style.width = PANEL_WIDTH + 'px';
    } else {
      el.style.left  = '0';
      el.style.width = Math.max(140, availLeft) + 'px';
    }
  }

  // ── Public callbacks ──────────────────────────────────────────────────────

  onReset() {
    this._equippedId = null;
    this._refreshEquipButton();
    this._refreshGrid();
    if (this._el) {
      const godCb = this._el.querySelector('#sb-godmode');
      if (godCb) { godCb.checked = true; this.scene.setGodMode(true); }
    }
  }

  // ── Cleanup ───────────────────────────────────────────────────────────────

  destroy() {
    if (!this.scene?.resources?.cancel?.(this._statsInterval)) clearInterval(this._statsInterval);
    if (this._resizeFn) window.removeEventListener('resize', this._resizeFn);
    if (this._el) { this._el.remove(); this._el = null; }
  }
}
