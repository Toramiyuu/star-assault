/**
 * SandboxPanel.js — HTML DOM sidebar for the Sandbox dev testing studio.
 *
 * Injects an absolute-positioned <div> overlay anchored to the left side of the
 * Phaser canvas. Repositions on window resize using the same pattern as fitHudBars().
 *
 * Sections:
 *  • Weapons    — Kill (K01-K08) + Control (C01-C08) toggle buttons with level ±
 *  • Upgrades   — Stat upgrade checkboxes (passive, defense, utility)
 *  • Enemies    — Spawn type × count, freeze, clear
 *  • Controls   — God mode, slow-mo, reset, upgrade cards, back to menu
 *  • Look For   — Auto-updates when a weapon or enemy type is focused
 *  • Live Stats — Polls PlayerStats every 500ms
 */

import { WEAPON_DESCRIPTIONS, UPGRADE_DESCRIPTIONS, ENEMY_DESCRIPTIONS } from '../config/sandboxContent.js';

const PANEL_WIDTH = 210; // px

// Kill weapons (K01-K08)
const KILL_WEAPONS = [
  { id: 'K01', label: 'Debt Collector' },
  { id: 'K02', label: 'Sym.Detonator' },
  { id: 'K03', label: 'Appetite' },
  { id: 'K04', label: 'Turncoat Beam' },
  { id: 'K05', label: 'Ripcord' },
  { id: 'K06', label: 'Molt' },
  { id: 'K07', label: 'Afterimage' },
  { id: 'K08', label: 'Counterbattery' },
];

// Control weapons (C01-C08)
const CONTROL_WEAPONS = [
  { id: 'C01', label: 'Tidal Lock' },
  { id: 'C02', label: 'Parallax Drift' },
  { id: 'C03', label: 'Echo Chamber' },
  { id: 'C04', label: 'Undertow' },
  { id: 'C05', label: 'Gravity Stitch' },
  { id: 'C06', label: 'Signal Scramble' },
  { id: 'C07', label: 'Behav.Override' },
  { id: 'C08', label: 'Quarantine Buoy' },
];

// Stat/utility upgrades to show in panel (curated for testing)
const STAT_UPGRADES = [
  // GREY passives
  { id: 'G01', label: '+Speed' },
  { id: 'G02', label: '+DMG' },
  { id: 'G03', label: '+Cooldown' },
  { id: 'G04', label: '+Magnet' },
  { id: 'G05', label: 'Hull Patch' },
  { id: 'G06', label: '+Luck' },
  // GREEN passives
  { id: 'Gn01', label: '+Spread' },
  { id: 'Gn02', label: '+DMG(lg)' },
  { id: 'Gn03', label: '+FireRate' },
  { id: 'Gn04', label: '+Shield' },
  { id: 'Gn05', label: '+Crit' },
  { id: 'Gn06', label: '+Pierce' },
];

// Enemy types for spawner
const ENEMY_TYPES_LIST = [
  { type: 'grunt', label: 'Grunt' },
  { type: 'zigzagger', label: 'Zigzag' },
  { type: 'diver', label: 'Diver' },
  { type: 'formation_leader', label: 'Leader' },
  { type: 'bomber', label: 'Bomber' },
];

const SPAWN_COUNTS = [1, 3, 5, 10];

export class SandboxPanel {
  constructor(scene) {
    this.scene = scene;
    this._activeWeapons = new Set();  // currently equipped weapon IDs
    this._activeUpgrades = new Set(); // currently applied upgrade IDs
    this._selectedCount = 1;          // spawn count selection
    this._frozen = false;
    this._slowMo = false;

    this._el = null;
    this._statsEl = null;
    this._lookForEl = null;
    this._resizeFn = null;
    this._statsInterval = null;

    this._build();
    this._startStatsPolling();
  }

  // ── Build HTML ─────────────────────────────────────────────────────────────

  _build() {
    const el = document.createElement('div');
    el.id = 'sandbox-panel';
    el.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: ${PANEL_WIDTH}px;
      height: 100vh;
      overflow-y: scroll;
      background: rgba(0,0,0,0.85);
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

    el.innerHTML = this._generateHTML();
    this._attachEvents();
    this._updatePosition();

    this._resizeFn = () => this._updatePosition();
    window.addEventListener('resize', this._resizeFn);
  }

  _generateHTML() {
    return `
      <div style="font-size:13px;font-weight:bold;color:#ff8800;border-bottom:1px solid #555;padding-bottom:4px;margin-bottom:6px;">
        🛠 SANDBOX
      </div>

      ${this._sectionHTML('Kill Weapons', this._weaponButtonsHTML(KILL_WEAPONS, 'k'))}
      ${this._sectionHTML('Control Weapons', this._weaponButtonsHTML(CONTROL_WEAPONS, 'c'))}
      ${this._sectionHTML('Upgrades', this._upgradesHTML())}
      ${this._sectionHTML('Quick Builds', this._quickBuildsHTML())}
      ${this._sectionHTML('Enemies', this._enemiesHTML())}
      ${this._sectionHTML('Controls', this._controlsHTML())}
      ${this._sectionHTML('What to Look For', this._lookForHTML())}
      ${this._sectionHTML('Live Stats', this._statsHTML())}
    `;
  }

  _sectionHTML(title, content) {
    return `
      <div style="margin-bottom:8px;">
        <div style="font-size:10px;font-weight:bold;color:#aaa;text-transform:uppercase;margin-bottom:4px;letter-spacing:1px;">${title}</div>
        ${content}
      </div>
    `;
  }

  _weaponButtonsHTML(weapons, prefix) {
    let html = '<div style="display:flex;flex-wrap:wrap;gap:3px;">';
    for (const w of weapons) {
      html += `<button
        class="sandbox-weapon-btn"
        data-id="${w.id}"
        data-level="1"
        title="${w.label}"
        style="${this._btnStyle(false)};font-size:9px;padding:2px 4px;"
      >${w.id}</button>`;
    }
    html += '</div>';
    return html;
  }

  _upgradesHTML() {
    let html = '<div>';
    for (const u of STAT_UPGRADES) {
      html += `
        <label style="display:flex;align-items:center;gap:4px;margin-bottom:2px;cursor:pointer;">
          <input type="checkbox" class="sandbox-upg-cb" data-id="${u.id}" style="margin:0;cursor:pointer;">
          <span class="sandbox-upg-label" data-id="${u.id}">${u.label}</span>
        </label>
      `;
    }
    html += '</div>';
    return html;
  }

  _quickBuildsHTML() {
    return `
      <div style="display:flex;gap:4px;flex-wrap:wrap;">
        <button id="sb-build-dmg" style="${this._btnStyle(false)};font-size:10px;">⚔ Max DMG</button>
        <button id="sb-build-def" style="${this._btnStyle(false)};font-size:10px;">🛡 Max DEF</button>
        <button id="sb-build-clear" style="${this._btnStyle(false)};font-size:10px;">✕ Clear</button>
      </div>
    `;
  }

  _enemiesHTML() {
    let typeHtml = '<div style="display:flex;flex-wrap:wrap;gap:3px;margin-bottom:4px;">';
    for (const e of ENEMY_TYPES_LIST) {
      typeHtml += `<button
        class="sandbox-enemy-btn"
        data-type="${e.type}"
        title="${e.label}"
        style="${this._btnStyle(false)};font-size:9px;padding:2px 4px;"
      >${e.label}</button>`;
    }
    typeHtml += '</div>';

    let countHtml = '<div style="display:flex;gap:3px;margin-bottom:4px;align-items:center;">';
    countHtml += '<span style="color:#aaa;font-size:10px;">×</span>';
    for (const c of SPAWN_COUNTS) {
      countHtml += `<button
        class="sandbox-count-btn"
        data-count="${c}"
        style="${this._btnStyle(c === 1)};font-size:10px;min-width:24px;"
      >${c}</button>`;
    }
    countHtml += '</div>';

    const actionHtml = `
      <div style="display:flex;gap:4px;">
        <button id="sb-clear-enemies" style="${this._btnStyle(false)};font-size:10px;">✕ Clear All</button>
        <button id="sb-freeze" style="${this._btnStyle(false)};font-size:10px;" id="sb-freeze">❄ Freeze</button>
      </div>
    `;

    return typeHtml + countHtml + actionHtml;
  }

  _controlsHTML() {
    return `
      <div style="display:flex;flex-direction:column;gap:4px;">
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
          <input type="checkbox" id="sb-godmode" checked style="cursor:pointer;">
          <span style="font-size:11px;">God Mode</span>
        </label>
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
          <input type="checkbox" id="sb-slowmo" style="cursor:pointer;">
          <span style="font-size:11px;">Slow Motion (0.25×)</span>
        </label>
        <button id="sb-reset" style="${this._btnStyle(false)};font-size:10px;width:100%;">↺ Reset Player</button>
        <button id="sb-cards" style="${this._btnStyle(false)};font-size:10px;width:100%;">🃏 Open Upgrade Cards</button>
        <button id="sb-back" style="${this._btnStyle(false)};font-size:10px;width:100%;border-color:#ff4444;color:#ff8888;">← Back to Menu</button>
      </div>
    `;
  }

  _lookForHTML() {
    return `
      <div id="sb-lookfor" style="font-size:10px;color:#ccc;min-height:60px;line-height:1.5;">
        <em style="color:#666;">Hover a weapon or enemy to see what to test.</em>
      </div>
    `;
  }

  _statsHTML() {
    return `
      <table id="sb-stats" style="width:100%;border-collapse:collapse;font-size:10px;">
        <tr><td style="color:#aaa;">DMG</td><td id="sb-stat-dmg" style="text-align:right;color:#fff;">—</td></tr>
        <tr><td style="color:#aaa;">FR</td><td id="sb-stat-fr" style="text-align:right;color:#fff;">—</td></tr>
        <tr><td style="color:#aaa;">SPD</td><td id="sb-stat-spd" style="text-align:right;color:#fff;">—</td></tr>
        <tr><td style="color:#aaa;">HP</td><td id="sb-stat-hp" style="text-align:right;color:#fff;">—</td></tr>
        <tr><td style="color:#aaa;">SHIELD</td><td id="sb-stat-sh" style="text-align:right;color:#fff;">—</td></tr>
        <tr><td style="color:#aaa;">CRIT</td><td id="sb-stat-crit" style="text-align:right;color:#fff;">—</td></tr>
        <tr><td style="color:#aaa;">PIERCE</td><td id="sb-stat-pierce" style="text-align:right;color:#fff;">—</td></tr>
        <tr><td style="color:#aaa;">God</td><td id="sb-stat-god" style="text-align:right;color:#ff8800;">ON</td></tr>
      </table>
    `;
  }

  _btnStyle(active) {
    return [
      'background:' + (active ? '#336633' : '#222'),
      'color:' + (active ? '#88ff88' : '#ccc'),
      'border:1px solid ' + (active ? '#44aa44' : '#555'),
      'border-radius:3px',
      'cursor:pointer',
      'padding:3px 6px',
      'font-family:Arial,sans-serif',
    ].join(';');
  }

  // ── Event wiring ────────────────────────────────────────────────────────────

  _attachEvents() {
    const el = this._el;

    // Weapon buttons — toggle on/off
    el.querySelectorAll('.sandbox-weapon-btn').forEach(btn => {
      btn.addEventListener('click', () => this._onWeaponClick(btn));
      btn.addEventListener('mouseenter', () => this._showWeaponInfo(btn.dataset.id));
    });

    // Upgrade checkboxes
    el.querySelectorAll('.sandbox-upg-cb').forEach(cb => {
      cb.addEventListener('change', () => {
        const id = cb.dataset.id;
        if (cb.checked) {
          this.scene.applyUpgrade(id, 1);
          this._activeUpgrades.add(id);
        } else {
          this.scene.removeUpgrade(id);
          this._activeUpgrades.delete(id);
        }
      });
      cb.addEventListener('mouseenter', () => this._showUpgradeInfo(cb.dataset.id));
    });

    // Quick builds
    el.querySelector('#sb-build-dmg')?.addEventListener('click', () => this._applyMaxDmgBuild());
    el.querySelector('#sb-build-def')?.addEventListener('click', () => this._applyMaxDefBuild());
    el.querySelector('#sb-build-clear')?.addEventListener('click', () => this._clearAllUpgrades());

    // Enemy type buttons
    el.querySelectorAll('.sandbox-enemy-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const type = btn.dataset.type;
        this.scene.spawnEnemy(type, this._selectedCount);
      });
      btn.addEventListener('mouseenter', () => this._showEnemyInfo(btn.dataset.type));
    });

    // Count selector
    el.querySelectorAll('.sandbox-count-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this._selectedCount = parseInt(btn.dataset.count, 10);
        el.querySelectorAll('.sandbox-count-btn').forEach(b => {
          b.style.cssText = this._btnStyle(b === btn) + ';font-size:10px;min-width:24px;';
        });
      });
    });

    // Freeze / clear enemies
    el.querySelector('#sb-clear-enemies')?.addEventListener('click', () => {
      this.scene.clearEnemies();
    });
    el.querySelector('#sb-freeze')?.addEventListener('click', (e) => {
      this._frozen = !this._frozen;
      this.scene.setFreezeEnemies(this._frozen);
      e.target.textContent = this._frozen ? '▶ Unfreeze' : '❄ Freeze';
      e.target.style.cssText = this._btnStyle(this._frozen) + ';font-size:10px;';
    });

    // God mode
    el.querySelector('#sb-godmode')?.addEventListener('change', (e) => {
      this.scene.setGodMode(e.target.checked);
      const godEl = document.getElementById('sb-stat-god');
      if (godEl) {
        godEl.textContent = e.target.checked ? 'ON' : 'OFF';
        godEl.style.color = e.target.checked ? '#ff8800' : '#888';
      }
    });

    // Slow mo
    el.querySelector('#sb-slowmo')?.addEventListener('change', (e) => {
      this._slowMo = e.target.checked;
      this.scene.setSlowMo(this._slowMo);
    });

    // Reset
    el.querySelector('#sb-reset')?.addEventListener('click', () => {
      this.scene.resetPlayer();
    });

    // Upgrade cards
    el.querySelector('#sb-cards')?.addEventListener('click', () => {
      this.scene.openUpgradeCards();
    });

    // Back to menu
    el.querySelector('#sb-back')?.addEventListener('click', () => {
      this.scene._cleanupAndReturn();
    });
  }

  // ── Weapon button toggle ────────────────────────────────────────────────────

  _onWeaponClick(btn) {
    const id = btn.dataset.id;
    const level = parseInt(btn.dataset.level, 10) || 1;

    if (this._activeWeapons.has(id)) {
      // Deactivate
      this.scene.removeWeapon(id);
      this._activeWeapons.delete(id);
      btn.dataset.level = '1';
      btn.style.cssText = this._btnStyle(false) + ';font-size:9px;padding:2px 4px;';
      btn.textContent = id;
    } else {
      // Activate at level 1
      this.scene.equipWeapon(id, 1);
      this._activeWeapons.add(id);
      btn.dataset.level = '1';
      btn.style.cssText = this._btnStyle(true) + ';font-size:9px;padding:2px 4px;';
      btn.textContent = `${id} L1`;
    }
    this._showWeaponInfo(id);
  }

  // ── Quick builds ────────────────────────────────────────────────────────────

  _applyMaxDmgBuild() {
    // Reset first, then apply max damage upgrades
    this._clearAllUpgrades();
    const dmgUpgrades = ['G02', 'Gn02', 'Gn03', 'Gn05'];
    dmgUpgrades.forEach(id => {
      this.scene.applyUpgrade(id, 3);
      this._activeUpgrades.add(id);
    });
    this._syncCheckboxes();
  }

  _applyMaxDefBuild() {
    this._clearAllUpgrades();
    const defUpgrades = ['Gn04', 'G04', 'G01'];
    defUpgrades.forEach(id => {
      this.scene.applyUpgrade(id, 3);
      this._activeUpgrades.add(id);
    });
    this._syncCheckboxes();
  }

  _clearAllUpgrades() {
    // Uncheck all checkboxes
    this._el.querySelectorAll('.sandbox-upg-cb').forEach(cb => {
      cb.checked = false;
    });
    // Remove each active upgrade
    for (const id of [...this._activeUpgrades]) {
      this.scene.removeUpgrade(id);
    }
    this._activeUpgrades.clear();
  }

  _syncCheckboxes() {
    this._el.querySelectorAll('.sandbox-upg-cb').forEach(cb => {
      cb.checked = this._activeUpgrades.has(cb.dataset.id);
    });
  }

  // ── "What to Look For" display ──────────────────────────────────────────────

  _showWeaponInfo(id) {
    const desc = WEAPON_DESCRIPTIONS[id];
    if (!desc) return;
    const el = document.getElementById('sb-lookfor');
    if (!el) return;

    let html = `<strong style="color:#ff8800;">${desc.name}</strong><br>`;
    html += `<em style="color:#999;">${desc.desc}</em><br><br>`;
    html += '<strong style="color:#88ff88;">Look for:</strong><ul style="margin:4px 0;padding-left:16px;">';
    desc.lookFor.forEach(line => {
      html += `<li>${line}</li>`;
    });
    html += '</ul>';
    if (desc.watchOut) {
      html += `<span style="color:#ff6666;">⚠ ${desc.watchOut}</span>`;
    }
    el.innerHTML = html;
  }

  _showUpgradeInfo(id) {
    const desc = UPGRADE_DESCRIPTIONS[id];
    if (!desc) return;
    const el = document.getElementById('sb-lookfor');
    if (!el) return;

    let html = `<strong style="color:#88aaff;">${desc.name}</strong><br><br>`;
    html += '<strong style="color:#88ff88;">Look for:</strong><ul style="margin:4px 0;padding-left:16px;">';
    desc.lookFor.forEach(line => {
      html += `<li>${line}</li>`;
    });
    html += '</ul>';
    el.innerHTML = html;
  }

  _showEnemyInfo(type) {
    const desc = ENEMY_DESCRIPTIONS[type];
    if (!desc) return;
    const el = document.getElementById('sb-lookfor');
    if (!el) return;

    let html = `<strong style="color:#ffcc44;">${desc.name}</strong><br>`;
    html += `<em style="color:#999;">${desc.desc}</em><br><br>`;
    html += '<strong style="color:#88ff88;">Look for:</strong><ul style="margin:4px 0;padding-left:16px;">';
    desc.lookFor.forEach(line => {
      html += `<li>${line}</li>`;
    });
    html += '</ul>';
    if (desc.watchOut) {
      html += `<span style="color:#ff6666;">⚠ ${desc.watchOut}</span>`;
    }
    el.innerHTML = html;
  }

  // ── Live stats polling ──────────────────────────────────────────────────────

  _startStatsPolling() {
    this._statsInterval = setInterval(() => this._updateStats(), 500);
  }

  _updateStats() {
    const scene = this.scene;
    if (!scene?.playerStats) return;

    const safe = (val) => (val !== undefined && val !== null) ? val : '—';
    const pct = (val) => val !== undefined ? `${Math.round(val * 100)}%` : '—';

    const el = (id) => document.getElementById(id);
    const dmgEl = el('sb-stat-dmg');
    const frEl = el('sb-stat-fr');
    const spdEl = el('sb-stat-spd');
    const hpEl = el('sb-stat-hp');
    const shEl = el('sb-stat-sh');
    const critEl = el('sb-stat-crit');
    const pierceEl = el('sb-stat-pierce');
    const godEl = el('sb-stat-god');

    if (dmgEl) dmgEl.textContent = safe(scene.playerDamage?.toFixed?.(1));
    if (frEl) frEl.textContent = safe(scene.playerFireRate?.toFixed?.(2));
    if (spdEl) spdEl.textContent = safe(Math.round(scene.playerSpeed));
    if (hpEl) hpEl.textContent = `${safe(scene.hp)} / ${safe(scene.playerMaxHP)}`;
    if (shEl) shEl.textContent = `${safe(scene.playerShieldCurrent)} / ${safe(scene.playerShield)}`;
    if (critEl) critEl.textContent = pct(scene.playerCrit);
    if (pierceEl) pierceEl.textContent = safe(scene.playerPierce);
    if (godEl) {
      godEl.textContent = scene.godMode ? 'ON' : 'OFF';
      godEl.style.color = scene.godMode ? '#ff8800' : '#888';
    }
  }

  // ── Positioning (left of canvas, like fitHudBars) ───────────────────────────

  _updatePosition() {
    const canvas = document.querySelector('canvas');
    if (!canvas || canvas.offsetHeight === 0) return;
    const rect = canvas.getBoundingClientRect();
    const el = this._el;

    // Anchor top to canvas top, height to canvas height
    el.style.top = Math.round(rect.top) + 'px';
    el.style.height = Math.round(rect.height) + 'px';

    // If there's room left of canvas, use that space; otherwise overlay left edge of canvas
    const availLeft = Math.round(rect.left);
    if (availLeft >= PANEL_WIDTH) {
      el.style.left = (availLeft - PANEL_WIDTH) + 'px';
      el.style.width = PANEL_WIDTH + 'px';
    } else {
      // Overlay on canvas — reduce width to available space, min 140px
      const w = Math.max(140, availLeft);
      el.style.left = '0';
      el.style.width = w + 'px';
    }
  }

  // ── Public callbacks ────────────────────────────────────────────────────────

  /**
   * Called by SandboxScene.resetPlayer() to sync panel UI after a full reset.
   */
  onReset() {
    // Uncheck all upgrade checkboxes
    this._activeUpgrades.clear();
    if (this._el) {
      this._el.querySelectorAll('.sandbox-upg-cb').forEach(cb => { cb.checked = false; });

      // Deactivate all weapon buttons
      this._el.querySelectorAll('.sandbox-weapon-btn').forEach(btn => {
        btn.style.cssText = this._btnStyle(false) + ';font-size:9px;padding:2px 4px;';
        btn.textContent = btn.dataset.id;
        btn.dataset.level = '1';
      });
    }
    this._activeWeapons.clear();
  }

  // ── Cleanup ──────────────────────────────────────────────────────────────────

  destroy() {
    clearInterval(this._statsInterval);
    if (this._resizeFn) {
      window.removeEventListener('resize', this._resizeFn);
    }
    if (this._el) {
      this._el.remove();
      this._el = null;
    }
  }
}
