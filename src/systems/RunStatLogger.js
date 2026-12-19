/**
 * RunStatLogger -- per-run stat tracker for balance analysis.
 *
 * Tracks:
 * - DPS dealt, damage taken, healing
 * - kills by wave and elite count
 * - XP and credits by source
 * - level-up timing and wave timing
 * - upgrade offers and picks
 * - boss phase durations
 * - rift outcomes
 */

import { BoundedIdSet } from '../utils/BoundedIdSet.js';

export class RunStatLogger {
  constructor(scene) {
    this.scene = scene;
    this.startTime = Date.now();

    // Damage
    this.totalDamageDealt = 0;
    this.totalDamageTaken = 0;
    this.damageByWeapon = {};
    this.damageBySource = {};
    this.attacksByWeapon = {};
    this.hitsByWeapon = {};
    this._attackIds = new BoundedIdSet(4096);
    this._hitAttackIds = new BoundedIdSet(4096);

    // Healing
    this.totalHealing = 0;
    this.healingBySource = {};

    // Kills
    this.totalKills = 0;
    this.killsByWave = {};
    this.eliteKills = 0;
    this.bossKills = {};

    // Progression / economy
    this.totalXPEarned = 0;
    this.xpBySource = {};
    this.levelUps = [];
    this.waveTimeline = [];
    this.upgradeOffers = [];
    this.upgradePicks = [];
    this.creditsBySource = {};
    this.creditsSpent = 0;
    this.riftEvents = [];

    // Boss
    this.bossPhases = [];
    this._activeBossPhase = null;

    // DPS buckets (5-second windows)
    this._dpsBuckets = [];
    this._currentBucketDmg = 0;
    this._bucketTimer = 0;

    // HP/Shield snapshots every 5s
    this._snapshots = [];
    this._snapshotTimer = 0;

    this._wireEvents();
  }

  _wireEvents() {
    const scene = this.scene;

    this._onWeaponHit = ({ damage, weaponId }) => {
      this.totalDamageDealt += damage;
      this._currentBucketDmg += damage;
      if (weaponId) this.logWeaponDamage(weaponId, damage);
    };
    scene.events.on('weaponHit', this._onWeaponHit);
    this._onCombatHit = ({ attribution }) => {
      const id = attribution?.attackId;
      const weaponId = attribution?.weaponId || 'unknown';
      if (id && this._hitAttackIds.add(id)) {
        this.hitsByWeapon[weaponId] = (this.hitsByWeapon[weaponId] || 0) + 1;
      }
    };
    scene.events.on('combatHit', this._onCombatHit);
  }

  logAttack(attackId, weaponId = 'unknown') {
    if (!attackId || !this._attackIds.add(attackId)) return;
    this.attacksByWeapon[weaponId] = (this.attacksByWeapon[weaponId] || 0) + 1;
  }

  _elapsedSec() {
    return ((Date.now() - this.startTime) / 1000).toFixed(1);
  }

  logDamageTaken(amount, source = 'unknown') {
    this.totalDamageTaken += amount;
    this.damageBySource[source] = (this.damageBySource[source] || 0) + amount;
  }

  logHealing(amount, source = 'unknown') {
    this.totalHealing += amount;
    this.healingBySource[source] = (this.healingBySource[source] || 0) + amount;
  }

  logKill(waveNum, isElite = false) {
    this.totalKills++;
    this.killsByWave[waveNum] = (this.killsByWave[waveNum] || 0) + 1;
    if (isElite) this.eliteKills++;
  }

  logBossKill(bossId, points, wave) {
    if (this.bossKills[bossId]) return;
    this.bossKills[bossId] = { points, wave, t: this._elapsedSec() };
  }

  logXP(amount, source = 'unknown') {
    this.totalXPEarned += amount;
    this.xpBySource[source] = (this.xpBySource[source] || 0) + amount;
  }

  logLevelUp(level) {
    this.levelUps.push({
      level,
      t: this._elapsedSec(),
      wave: this.scene.waveManager?.currentWave ?? 0,
    });
  }

  logWaveEvent(wave, event, extra = {}) {
    this.waveTimeline.push({
      wave,
      event,
      t: this._elapsedSec(),
      ...extra,
    });
  }

  logUpgradeOffer(mode, cards) {
    this.upgradeOffers.push({
      t: this._elapsedSec(),
      wave: this.scene.waveManager?.currentWave ?? 0,
      mode,
      cards,
    });
  }

  logUpgradePick(id, level, type) {
    this.upgradePicks.push({
      t: this._elapsedSec(),
      wave: this.scene.waveManager?.currentWave ?? 0,
      id,
      level,
      type,
    });
  }

  logCredits(amount, source = 'unknown') {
    this.creditsBySource[source] = (this.creditsBySource[source] || 0) + amount;
  }

  logCreditsSpent(amount, source = 'unknown') {
    this.creditsSpent += amount;
    const key = `spent:${source}`;
    this.creditsBySource[key] = (this.creditsBySource[key] || 0) - amount;
  }

  logWeaponDamage(weaponId, damage) {
    this.damageByWeapon[weaponId] = (this.damageByWeapon[weaponId] || 0) + damage;
  }

  logBossPhase(bossType, phase) {
    const now = Date.now();
    if (this._activeBossPhase) {
      this._activeBossPhase.endTime = now;
      this._activeBossPhase.durationSec = ((now - this._activeBossPhase.startTime) / 1000).toFixed(1);
      this.bossPhases.push(this._activeBossPhase);
    }
    this._activeBossPhase = { boss: bossType, phase, startTime: now, endTime: null };
  }

  logRiftEvent(event, extra = {}) {
    this.riftEvents.push({
      event,
      t: this._elapsedSec(),
      wave: this.scene.waveManager?.currentWave ?? 0,
      ...extra,
    });
  }

  update(delta) {
    this._bucketTimer += delta;
    if (this._bucketTimer >= 5000) {
      this._dpsBuckets.push(Math.round(this._currentBucketDmg / 5));
      this._currentBucketDmg = 0;
      this._bucketTimer -= 5000;
    }

    this._snapshotTimer += delta;
    if (this._snapshotTimer >= 5000) {
      this._snapshotTimer -= 5000;
      const s = this.scene;
      this._snapshots.push({
        t: ((Date.now() - this.startTime) / 1000).toFixed(0),
        hp: Math.round(s.hp ?? 0),
        shield: Math.round(s.playerShieldCurrent ?? 0),
        wave: s.waveManager?.currentWave ?? 0,
      });
    }
  }

  dump() {
    if (this._activeBossPhase) {
      this._activeBossPhase.endTime = Date.now();
      this._activeBossPhase.durationSec = ((this._activeBossPhase.endTime - this._activeBossPhase.startTime) / 1000).toFixed(1);
      this.bossPhases.push(this._activeBossPhase);
      this._activeBossPhase = null;
    }

    if (this._currentBucketDmg > 0) {
      const secs = Math.max(1, this._bucketTimer / 1000);
      this._dpsBuckets.push(Math.round(this._currentBucketDmg / secs));
    }

    const elapsed = this._elapsedSec();
    const avgDPS = elapsed > 0 ? Math.round(this.totalDamageDealt / elapsed) : 0;
    const peakDPS = this._dpsBuckets.length ? Math.max(...this._dpsBuckets) : 0;

    const report = {
      'Run Duration': `${elapsed}s`,
      'Wave Reached': this.scene.waveManager?.currentWave ?? '?',
      'Total Damage Dealt': this.totalDamageDealt,
      'Avg DPS': avgDPS,
      'Peak DPS (5s window)': peakDPS,
      'Total Damage Taken': this.totalDamageTaken,
      'Total Healing': this.totalHealing,
      'Net Damage': this.totalDamageTaken - this.totalHealing,
      'Total Kills': this.totalKills,
      'Elite Kills': this.eliteKills,
      'Total XP Earned': this.totalXPEarned,
      'Credits On Hand': this.scene.credits ?? 0,
      'Credits Spent': this.creditsSpent,
    };

    console.log('\n%c=== RUN STATS ===', 'color: #ffcc00; font-size: 16px; font-weight: bold');
    console.table(report);

    if (Object.keys(this.damageByWeapon).length) {
      console.log('%c-- Damage by Weapon --', 'color: #4488ff; font-weight: bold');
      const sorted = Object.entries(this.damageByWeapon).sort((a, b) => b[1] - a[1]);
      console.table(Object.fromEntries(sorted));
    }

    if (Object.keys(this.damageBySource).length) {
      console.log('%c-- Damage Taken by Source --', 'color: #ff4444; font-weight: bold');
      console.table(this.damageBySource);
    }

    if (Object.keys(this.healingBySource).length) {
      console.log('%c-- Healing by Source --', 'color: #00ff88; font-weight: bold');
      console.table(this.healingBySource);
    }

    if (Object.keys(this.xpBySource).length) {
      console.log('%c-- XP by Source --', 'color: #66ffcc; font-weight: bold');
      console.table(this.xpBySource);
    }

    if (Object.keys(this.creditsBySource).length) {
      console.log('%c-- Credits by Source --', 'color: #ffd700; font-weight: bold');
      console.table(this.creditsBySource);
    }

    if (Object.keys(this.killsByWave).length) {
      console.log('%c-- Kills by Wave --', 'color: #ffaa00; font-weight: bold');
      console.table(this.killsByWave);
    }

    if (this.bossPhases.length) {
      console.log('%c-- Boss Phase Durations --', 'color: #ff00ff; font-weight: bold');
      console.table(this.bossPhases.map((p) => ({
        Boss: p.boss, Phase: p.phase, Duration: `${p.durationSec}s`,
      })));
    }

    if (this._dpsBuckets.length) {
      console.log('%c-- DPS Over Time (5s buckets) --', 'color: #00ccff; font-weight: bold');
      console.log(this._dpsBuckets.map((d, i) => `${i * 5}-${(i + 1) * 5}s: ${d} DPS`).join(' | '));
    }

    if (this._snapshots.length) {
      console.log('%c-- HP/Shield Timeline --', 'color: #88ff88; font-weight: bold');
      console.table(this._snapshots);
    }

    if (this.levelUps.length) {
      console.log('%c-- Level Ups --', 'color: #44ccff; font-weight: bold');
      console.table(this.levelUps);
    }

    if (this.waveTimeline.length) {
      console.log('%c-- Wave Timeline --', 'color: #ffaa00; font-weight: bold');
      console.table(this.waveTimeline);
    }

    if (this.upgradeOffers.length) {
      console.log('%c-- Upgrade Offers --', 'color: #cc88ff; font-weight: bold');
      console.table(this.upgradeOffers);
    }

    if (this.upgradePicks.length) {
      console.log('%c-- Upgrade Picks --', 'color: #ff88cc; font-weight: bold');
      console.table(this.upgradePicks);
    }

    if (this.riftEvents.length) {
      console.log('%c-- Rift Events --', 'color: #8844ff; font-weight: bold');
      console.table(this.riftEvents);
    }

    const fusionLog = this.scene.weaponFusionManager?.getFusionLog() || [];
    if (fusionLog.length) {
      console.log('%c-- Weapon Fusions --', 'color: #FFD700; font-weight: bold');
      console.table(fusionLog.map((f) => ({
        '#': f.fusionNumber,
        Parents: `${f.parentA.name} + ${f.parentB.name}`,
        Fused: f.fusedName,
        Strength: f.strengthAssessment,
        'DPS Ratio': `${f.dpsRatio.toFixed(2)}x`,
        Pattern: f.fusedStats.pattern,
        Effect: f.fusedStats.specialEffect,
      })));
    }

    window.__runStats = this;
    console.log('%cFull stats object available at window.__runStats', 'color: #888');
    return report;
  }

  destroy() {
    this.scene?.events?.off?.('weaponHit', this._onWeaponHit);
    this.scene?.events?.off?.('combatHit', this._onCombatHit);
    if (typeof window !== 'undefined' && window.__runStats === this) {
      window.__runStats = null;
    }
    this._onWeaponHit = null;
    this.scene = null;
  }
}
