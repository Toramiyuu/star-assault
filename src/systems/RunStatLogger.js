/**
 * RunStatLogger — Lightweight per-run stat tracker for balance analysis.
 *
 * Tracks: DPS dealt, damage taken, healing, boss phase durations, kills per wave,
 * weapon damage breakdown. Dumps a summary to console on game end.
 *
 * Usage: scene.statLogger = new RunStatLogger(scene);
 *        scene.statLogger.dump();  // on game over
 *
 * Dev key: L = dump stats to console mid-run
 */

export class RunStatLogger {
  constructor(scene) {
    this.scene = scene;
    this.startTime = Date.now();

    // Damage
    this.totalDamageDealt = 0;
    this.totalDamageTaken = 0;
    this.damageByWeapon = {};    // { weaponId: totalDmg }
    this.damageBySource = {};    // { 'bullet'|'contact'|'boss': totalDmg }

    // Healing
    this.totalHealing = 0;
    this.healingBySource = {};   // { 'lifeSteal'|'regen'|'shieldRegen'|'drop': amount }

    // Kills
    this.totalKills = 0;
    this.killsByWave = {};       // { waveNum: count }
    this.eliteKills = 0;

    // Boss
    this.bossPhases = [];        // [{ boss, phase, startTime, endTime }]
    this._activeBossPhase = null;

    // DPS buckets (5-second windows)
    this._dpsBuckets = [];
    this._currentBucketDmg = 0;
    this._bucketTimer = 0;

    // HP/Shield snapshots every 5s
    this._snapshots = [];
    this._snapshotTimer = 0;

    // Wire event listeners
    this._wireEvents();
  }

  _wireEvents() {
    const scene = this.scene;

    // Damage dealt — listen to weaponHit event
    scene.events.on('weaponHit', ({ enemy, damage, weaponId }) => {
      this.totalDamageDealt += damage;
      this._currentBucketDmg += damage;
      if (weaponId) this.logWeaponDamage(weaponId, damage);
    });
  }

  // Call from damagePlayer() — tracks damage taken by source
  logDamageTaken(amount, source = 'unknown') {
    this.totalDamageTaken += amount;
    this.damageBySource[source] = (this.damageBySource[source] || 0) + amount;
  }

  // Call from healing code — tracks healing by source
  logHealing(amount, source = 'unknown') {
    this.totalHealing += amount;
    this.healingBySource[source] = (this.healingBySource[source] || 0) + amount;
  }

  // Call from kill code
  logKill(waveNum, isElite = false) {
    this.totalKills++;
    this.killsByWave[waveNum] = (this.killsByWave[waveNum] || 0) + 1;
    if (isElite) this.eliteKills++;
  }

  // Call from weapon fire — tracks per-weapon damage
  logWeaponDamage(weaponId, damage) {
    this.damageByWeapon[weaponId] = (this.damageByWeapon[weaponId] || 0) + damage;
  }

  // Call on boss phase change
  logBossPhase(bossType, phase) {
    const now = Date.now();
    if (this._activeBossPhase) {
      this._activeBossPhase.endTime = now;
      this._activeBossPhase.durationSec = ((now - this._activeBossPhase.startTime) / 1000).toFixed(1);
      this.bossPhases.push(this._activeBossPhase);
    }
    this._activeBossPhase = { boss: bossType, phase, startTime: now, endTime: null };
  }

  // Call from update loop
  update(delta) {
    // DPS buckets (5s windows)
    this._bucketTimer += delta;
    if (this._bucketTimer >= 5000) {
      this._dpsBuckets.push(Math.round(this._currentBucketDmg / 5));
      this._currentBucketDmg = 0;
      this._bucketTimer -= 5000;
    }

    // HP/Shield snapshots every 5s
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

  // Dump full stats to console
  dump() {
    // Close active boss phase
    if (this._activeBossPhase) {
      this._activeBossPhase.endTime = Date.now();
      this._activeBossPhase.durationSec = ((this._activeBossPhase.endTime - this._activeBossPhase.startTime) / 1000).toFixed(1);
      this.bossPhases.push(this._activeBossPhase);
      this._activeBossPhase = null;
    }

    // Push final DPS bucket
    if (this._currentBucketDmg > 0) {
      const secs = Math.max(1, this._bucketTimer / 1000);
      this._dpsBuckets.push(Math.round(this._currentBucketDmg / secs));
    }

    const elapsed = ((Date.now() - this.startTime) / 1000).toFixed(1);
    const avgDPS = elapsed > 0 ? Math.round(this.totalDamageDealt / elapsed) : 0;
    const peakDPS = this._dpsBuckets.length ? Math.max(...this._dpsBuckets) : 0;

    const report = {
      '⏱ Run Duration': `${elapsed}s`,
      '🎯 Wave Reached': this.scene.waveManager?.currentWave ?? '?',
      '⚔ Total Damage Dealt': this.totalDamageDealt,
      '📊 Avg DPS': avgDPS,
      '📈 Peak DPS (5s window)': peakDPS,
      '🛡 Total Damage Taken': this.totalDamageTaken,
      '💚 Total Healing': this.totalHealing,
      '💀 Net Damage': this.totalDamageTaken - this.totalHealing,
      '🔪 Total Kills': this.totalKills,
      '⭐ Elite Kills': this.eliteKills,
    };

    console.log('\n%c═══ RUN STATS ═══', 'color: #ffcc00; font-size: 16px; font-weight: bold');
    console.table(report);

    if (Object.keys(this.damageByWeapon).length) {
      console.log('%c── Damage by Weapon ──', 'color: #4488ff; font-weight: bold');
      // Sort by damage descending
      const sorted = Object.entries(this.damageByWeapon).sort((a, b) => b[1] - a[1]);
      console.table(Object.fromEntries(sorted));
    }

    if (Object.keys(this.damageBySource).length) {
      console.log('%c── Damage Taken by Source ──', 'color: #ff4444; font-weight: bold');
      console.table(this.damageBySource);
    }

    if (Object.keys(this.healingBySource).length) {
      console.log('%c── Healing by Source ──', 'color: #00ff88; font-weight: bold');
      console.table(this.healingBySource);
    }

    if (Object.keys(this.killsByWave).length) {
      console.log('%c── Kills by Wave ──', 'color: #ffaa00; font-weight: bold');
      console.table(this.killsByWave);
    }

    if (this.bossPhases.length) {
      console.log('%c── Boss Phase Durations ──', 'color: #ff00ff; font-weight: bold');
      console.table(this.bossPhases.map(p => ({
        Boss: p.boss, Phase: p.phase, Duration: `${p.durationSec}s`
      })));
    }

    if (this._dpsBuckets.length) {
      console.log('%c── DPS Over Time (5s buckets) ──', 'color: #00ccff; font-weight: bold');
      console.log(this._dpsBuckets.map((d, i) => `${i * 5}-${(i + 1) * 5}s: ${d} DPS`).join(' | '));
    }

    if (this._snapshots.length) {
      console.log('%c── HP/Shield Timeline ──', 'color: #88ff88; font-weight: bold');
      console.table(this._snapshots);
    }

    // Phase 39: Fusion log from WeaponFusionManager
    const fusionLog = this.scene.weaponFusionManager?.getFusionLog() || [];
    if (fusionLog.length) {
      console.log('%c── Weapon Fusions ──', 'color: #FFD700; font-weight: bold');
      console.table(fusionLog.map(f => ({
        '#': f.fusionNumber,
        Parents: `${f.parentA.name} + ${f.parentB.name}`,
        Fused: f.fusedName,
        Strength: f.strengthAssessment,
        'DPS Ratio': `${f.dpsRatio.toFixed(2)}x`,
        Pattern: f.fusedStats.pattern,
        Effect: f.fusedStats.specialEffect,
      })));
    }

    // Also store on window for easy Chrome DevTools access
    window.__runStats = this;
    console.log('%cFull stats object available at window.__runStats', 'color: #888');
  }
}
