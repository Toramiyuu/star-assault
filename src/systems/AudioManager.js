/**
 * AudioManager.js — Phase 5 audio manager
 *
 * Replaces all Web Audio oscillator synthesis and ProceduralMusic with
 * Phaser file-based audio. Handles:
 *  - Polyphony-limited SFX via this.sound.play()
 *  - Looping music with 3s crossfade (tween proxy pattern — avoids Pitfall 7)
 *  - Three volume channels: SFX, Music, Voice (for PauseMenu wiring in Plan 04)
 *  - Backward-compat shims for existing call sites (playShoot, playEnemyExplosion, etc.)
 */

// Zone-to-music track mapping (6 background zones → 3 intensity tiers)
const ZONE_MUSIC = {
  0: 'music_early_zone',
  1: 'music_early_zone',
  2: 'music_mid_zone',
  3: 'music_mid_zone',
  4: 'music_intense_zone',
  5: 'music_intense_zone',
};

// Per-key polyphony limits — prevents audio blur at high fire rates
const MAX_SIMULTANEOUS = {
  weapon_main_gun: 3,
  weapon_twin_laser: 1,
  weapon_pulse_ring: 2,
  weapon_tracker_bolts: 2,
  weapon_railgun: 2,
  weapon_plasma_whip: 2,
  weapon_ricochet: 3,
  weapon_arc_discharge: 2,
  weapon_orbital_drone: 3,
  weapon_frost_cross: 2,
  weapon_inferno_trail: 2,
  hit_energy: 4,
  hit_electric: 3,
  hit_ice: 3,
  hit_fire: 3,
  hit_melee: 3,
  boss_hit: 3,
  xp_collect: 4,
  hit_impact: 5,
  enemy_bullet_fire: 3,
};

export class AudioManager {
  constructor() {
    // Volume channels (0–1) — used by PauseMenu sliders (Plan 04)
    this._sfxVolume = 1.0;
    this._musicVolume = 1.0;
    this._voiceVolume = 1.0;

    // Internal state
    this._scene = null;
    this._currentTrack = null;
    this._currentMusicKey = null;
    this._twinLaserHum = null; // single persistent looping instance
    this._engineHum = null;
    this._musicTweens = new Set();
    this._outgoingTracks = new Set();
    this._musicGeneration = 0;
  }

  /**
   * Call from GameScene.create() — pass `this` (the scene).
   * Loads stored volume prefs and binds scene shutdown cleanup.
   */
  init(scene) {
    this._scene = scene;

    // Load localStorage volume preferences
    try {
      const sfxV = parseFloat(localStorage.getItem('sa_sfx_vol'));
      const musV = parseFloat(localStorage.getItem('sa_music_vol'));
      const voiV = parseFloat(localStorage.getItem('sa_voice_vol'));
      if (!isNaN(sfxV)) this._sfxVolume = sfxV;
      if (!isNaN(musV)) this._musicVolume = musV;
      if (!isNaN(voiV)) this._voiceVolume = voiV;
    } catch {
      // localStorage unavailable — use defaults
    }

    // Clean up when scene shuts down
    scene.events.once('shutdown', () => {
      this.stopAllMusic();
      this.stopTwinLaserHum();
      this.stopEngineHum();
      if (this._scene === scene) this._scene = null;
    });

  }

  /**
   * Web Audio autoplay gate shim — kept for compatibility.
   * Since we no longer use a raw AudioContext, attempt to resume
   * the Phaser sound manager's underlying context if available.
   */
  resume() {
    try {
      const ctx = this._scene?.sound?.context;
      if (ctx && ctx.state === 'suspended') ctx.resume();
    } catch {
      // no-op
    }
  }

  // ── Core SFX engine ──────────────────────────────────────────────────────────

  /**
   * Play a named SFX with polyphony limiting and optional priority.
   * Gracefully skips if key not in cache (files not yet generated).
   *
   * @param {string} key
   * @param {number} volume - base volume (0-1), scaled by sfxVolume channel
   * @param {'high'|'normal'|'low'} [priority='normal'] - 'low' ducks at high concurrency (8+ sounds)
   */
  playSFX(key, volume = 0.7, priority = 'normal') {
    if (!this._scene) return;
    if (!this._scene.cache.audio.exists(key)) return;
    const max = MAX_SIMULTANEOUS[key] ?? 5;
    const active = this._scene.sound.getAll(key).filter(s => s.isPlaying).length;
    if (active >= max) return;

    // Priority ducking: low-priority sounds reduce to 30% volume during heavy combat
    let effectiveVolume = volume * this._sfxVolume;
    if (priority === 'low') {
      const totalActive = this._scene.sound.sounds?.filter(s => s.isPlaying).length ?? 0;
      if (totalActive >= 8) {
        effectiveVolume *= 0.3;
      }
    }

    this._scene.sound.play(key, { volume: effectiveVolume });
  }

  // ── Weapon SFX methods ───────────────────────────────────────────────────────

  playWeaponMainGun() {
    this.playSFX('weapon_main_gun', 0.3);   // fires constantly — keep low to avoid fatigue
  }

  playWeaponOrbitalCannon() {
    this.playSFX('weapon_orbital_cannon', 0.55);
  }

  playWeaponRearGuard() {
    this.playSFX('weapon_rear_guard', 0.28); // fires constantly — keep low
  }

  playWeaponHoming() {
    this.playSFX('weapon_homing', 0.5);
  }

  /**
   * Start TwinLaser hum loop — single persistent instance, no duplicates.
   */
  startTwinLaserHum() {
    if (!this._scene) return;
    if (this._twinLaserHum) {
      if (this._isSoundUsable(this._twinLaserHum) && this._twinLaserHum.isPlaying) return;
      this._disposeSound(this._twinLaserHum);
      this._twinLaserHum = null;
    }
    if (!this._scene.cache.audio.exists('weapon_twin_laser')) return;
    this._twinLaserHum = this._scene.sound.add('weapon_twin_laser', {
      loop: true,
      volume: 0.35 * this._sfxVolume,
    });
    this._twinLaserHum.play();
  }

  /**
   * Stop TwinLaser hum loop.
   */
  stopTwinLaserHum() {
    this._disposeSound(this._twinLaserHum);
    this._twinLaserHum = null;
  }

  // ── Phase 14 Weapon SFX ──────────────────────────────────────────────────────

  playWeaponPulseRing() {
    this.playSFX('weapon_pulse_ring', 0.35);
  }

  playWeaponTrackerBolts() {
    this.playSFX('weapon_tracker_bolts', 0.4);
  }

  playWeaponRailgun() {
    this.playSFX('weapon_railgun', 0.55);
  }

  playWeaponPlasmaWhip() {
    this.playSFX('weapon_plasma_whip', 0.5);
  }

  playWeaponRicochet() {
    this.playSFX('weapon_ricochet', 0.4);   // normalized — was 0.9, capped to 0.4 max
  }

  playWeaponArcDischarge() {
    this.playSFX('weapon_arc_discharge', 0.5);
  }

  playWeaponOrbitalDrone() {
    this.playSFX('weapon_orbital_drone', 0.3);
  }

  playWeaponNovaBomb() {
    this.playSFX('weapon_nova_bomb', 0.6);
  }

  playWeaponFrostCross() {
    this.playSFX('weapon_frost_cross', 0.4);
  }

  playWeaponInfernoTrail() {
    this.playSFX('weapon_inferno_trail', 0.45);
  }

  // ── Weapon Hit Variants ────────────────────────────────────────────────────

  playHitEnergy() {
    this.playSFX('hit_energy', 0.35, 'low');
  }

  playHitElectric() {
    this.playSFX('hit_electric', 0.35, 'low');
  }

  playHitIce() {
    this.playSFX('hit_ice', 0.35, 'low');
  }

  playHitFire() {
    this.playSFX('hit_fire', 0.35, 'low');
  }

  playHitMelee() {
    this.playSFX('hit_melee', 0.4, 'low');
  }

  // ── Boss Attack SFX ────────────────────────────────────────────────────────

  playBossJawCannon() {
    this.playSFX('boss_jaw_cannon', 0.65, 'high');
  }

  playBossStrafe() {
    this.playSFX('boss_strafe', 0.6, 'high');
  }

  playBossLaser() {
    this.playSFX('boss_laser', 0.65, 'high');
  }

  playBossMissileSalvo() {
    this.playSFX('boss_missile_salvo', 0.65, 'high');
  }

  playBossBombardment() {
    this.playSFX('boss_bombardment', 0.7, 'high');
  }

  playBossScream() {
    this.playSFX('boss_scream', 0.75, 'high');
  }

  playBossHornBeam() {
    this.playSFX('boss_horn_beam', 0.6, 'high');
  }

  playBossHit() {
    this.playSFX('boss_hit', 0.4);
  }

  playBossDeathExplosion() {
    this.playSFX('boss_death', 0.85, 'high');
  }

  playScrapyardPurchase() {
    this.playSFX('scrapyard_purchase', 0.6);
  }

  // ── Pickup SFX ───────────────────────────────────────────────────────────────

  /**
   * Play pickup SFX for the given drop type.
   * Magnet additionally plays the activate sound.
   */
  playPickup(type) {
    const MAP = {
      heart: 'pickup_heart',
      shield: 'pickup_shield',
      bomb: 'pickup_bomb',
      magnet: 'pickup_magnet',
      boost: 'pickup_boost',
    };
    this.playSFX(MAP[type] ?? 'pickup_boost', 0.5);  // pickups are frequent — moderate level
    if (type === 'magnet') this.playSFX('magnet_activate', 0.45);
  }

  // ── Hit + death SFX ──────────────────────────────────────────────────────────

  playHitImpact() {
    this.playSFX('hit_impact', 0.45, 'high');  // player hit — always audible
  }

  /**
   * Play the correct death SFX for the given enemy type string.
   * Grunt and zigzagger are low-priority — they duck at high concurrency in dense waves.
   * Bomber death is high-priority — always heard clearly.
   */
  playEnemyDeath(type) {
    const MAP = {
      grunt:            { key: 'death_grunt',     vol: 0.6, priority: 'low'    },
      zigzagger:        { key: 'death_zigzagger', vol: 0.6, priority: 'low'    },
      diver:            { key: 'death_diver',     vol: 0.6, priority: 'normal' },
      formation_leader: { key: 'death_leader',    vol: 0.7, priority: 'normal' },
      bomber:           { key: 'death_bomber',    vol: 0.8, priority: 'high'   },
    };
    const cfg = MAP[type] ?? { key: 'death_grunt', vol: 0.5, priority: 'low' };
    this.playSFX(cfg.key, cfg.vol, cfg.priority);
  }

  playEnemyBulletFire() {
    this.playSFX('enemy_bullet_fire', 0.3);
  }

  /**
   * Bomb detonation — massive boom SFX.
   * High priority — always plays at full volume regardless of concurrency.
   */
  playBombDetonate() {
    this.playSFX('bomb_detonate', 0.8, 'high');
  }

  /**
   * Duck all audio (music + SFX channel) for a dramatic pause.
   * Used by bomb detonation: massive boom, then brief silence, then restore.
   * @param {number} durationMs - total duck window in milliseconds
   */
  duckAllAudio(durationMs = 1000) {
    if (!this._scene) return;

    // Duck music volume to 15%
    this.duckMusic(0.15, 200);

    // Duck SFX channel temporarily
    const preSFX = this._sfxVolume;
    this._sfxVolume = preSFX * 0.2;

    // Restore after duck window — fast restore so audio snaps back
    this._scene.time.delayedCall(durationMs - 300, () => {
      this._sfxVolume = preSFX;
      this.restoreMusic(120);
    });
  }

  /**
   * Play boss phase transition audio cue (Boss 01 Phase 2, Boss 02 Phase 3 entry).
   * High priority — always audible over combat SFX.
   * Falls back silently if boss_phase_transition.mp3 not in cache.
   * Expected file: assets/audio/sfx/boss_phase_transition.mp3
   */
  playBossPhaseTransition() {
    this.playSFX('boss_phase_transition', 0.85, 'high');
  }

  /**
   * Play AAXBoss fury mode audio (Horn Mode 50% HP entry).
   * High priority — unmistakable signal for FURY state.
   */
  playBossFury() {
    this.playSFX('boss_fury', 0.95, 'high');
  }

  playXPCollect() {
    this.playSFX('xp_collect', 0.3);
  }

  playLevelUp() {
    this.playSFX('level_up', 0.75, 'high');
  }

  playCardAppear() {
    this.playSFX('card_appear', 0.6);
  }

  playShipEvolve() {
    // Short reveal sound when evolution overlay appears
    try {
      const ctx = this._scene?.sound?.context;
      if (!ctx) { this.playSFX('ship_evolve', 0.7, 'high'); return; }
      if (ctx.state === 'suspended') ctx.resume();

      const now = ctx.currentTime;
      const vol = this._sfxVolume * 0.45;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0, now);
      master.gain.linearRampToValueAtTime(vol, now + 0.15);
      master.gain.setValueAtTime(vol, now + 1.0);
      master.gain.linearRampToValueAtTime(0, now + 1.5);
      master.connect(ctx.destination);

      // Reveal shimmer — rising harmonic sweep
      [400, 600, 900].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * 0.5, now + i * 0.06);
        osc.frequency.exponentialRampToValueAtTime(freq, now + i * 0.06 + 0.4);
        g.gain.setValueAtTime(0.25, now + i * 0.06);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.8);
        osc.connect(g).connect(master);
        osc.start(now + i * 0.06);
        osc.stop(now + 1.5);
      });
    } catch {
      this.playSFX('ship_evolve', 0.7, 'high');
    }
  }

  playShipTransform() {
    // 5-second whirring transformation sound — plays for full duration of evolution animation
    try {
      const ctx = this._scene?.sound?.context;
      if (!ctx) { this.playSFX('ship_evolve', 0.7, 'high'); return; }
      if (ctx.state === 'suspended') ctx.resume();

      const now = ctx.currentTime;
      const dur = 5.5; // slightly longer than 5s animation for tail-off
      const vol = this._sfxVolume * 0.45;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0, now);
      master.gain.linearRampToValueAtTime(vol, now + 0.3);
      master.gain.setValueAtTime(vol, now + dur - 1.0);
      master.gain.linearRampToValueAtTime(0, now + dur);
      master.connect(ctx.destination);

      // Layer 1: Core mechanical whirring — detuned sawtooth cluster, rising pitch
      for (let i = 0; i < 4; i++) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        const baseFreq = 50 + i * 12;
        osc.frequency.setValueAtTime(baseFreq, now);
        osc.frequency.linearRampToValueAtTime(baseFreq * 1.5, now + 1.5);
        osc.frequency.linearRampToValueAtTime(baseFreq * 2.5, now + 3.5);
        osc.frequency.linearRampToValueAtTime(baseFreq * 3.0, now + dur - 0.5);
        g.gain.setValueAtTime(0.1, now);
        g.gain.linearRampToValueAtTime(0.14, now + 2.5);
        g.gain.linearRampToValueAtTime(0.06, now + dur);
        osc.connect(g).connect(master);
        osc.start(now);
        osc.stop(now + dur);
      }

      // Layer 2: Turbine whine — triangle wave with slow LFO wobble
      const turbine = ctx.createOscillator();
      const turbGain = ctx.createGain();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      turbine.type = 'triangle';
      turbine.frequency.setValueAtTime(120, now);
      turbine.frequency.exponentialRampToValueAtTime(400, now + 2.0);
      turbine.frequency.exponentialRampToValueAtTime(800, now + 4.0);
      turbine.frequency.exponentialRampToValueAtTime(600, now + dur);
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(4, now);
      lfo.frequency.linearRampToValueAtTime(12, now + 3.5);
      lfo.frequency.linearRampToValueAtTime(6, now + dur);
      lfoGain.gain.setValueAtTime(20, now);
      lfoGain.gain.linearRampToValueAtTime(60, now + 3.0);
      lfo.connect(lfoGain).connect(turbine.frequency);
      turbGain.gain.setValueAtTime(0.12, now);
      turbGain.gain.linearRampToValueAtTime(0.2, now + 3.0);
      turbGain.gain.linearRampToValueAtTime(0.05, now + dur);
      turbine.connect(turbGain).connect(master);
      lfo.start(now);
      lfo.stop(now + dur);
      turbine.start(now);
      turbine.stop(now + dur);

      // Layer 3: Energy surge — rising sine sweep with growing intensity
      const surge = ctx.createOscillator();
      const surgeGain = ctx.createGain();
      surge.type = 'sine';
      surge.frequency.setValueAtTime(150, now + 0.5);
      surge.frequency.exponentialRampToValueAtTime(500, now + 2.5);
      surge.frequency.exponentialRampToValueAtTime(1400, now + 4.2);
      surge.frequency.exponentialRampToValueAtTime(1000, now + dur);
      surgeGain.gain.setValueAtTime(0, now);
      surgeGain.gain.linearRampToValueAtTime(0.08, now + 1.0);
      surgeGain.gain.linearRampToValueAtTime(0.25, now + 3.5);
      surgeGain.gain.linearRampToValueAtTime(0.3, now + 4.2);
      surgeGain.gain.linearRampToValueAtTime(0, now + dur);
      surge.connect(surgeGain).connect(master);
      surge.start(now + 0.5);
      surge.stop(now + dur);

      // Layer 4: Mechanical ratcheting — accelerating metallic clicks
      const clickCount = 20;
      for (let c = 0; c < clickCount; c++) {
        // Accelerating timing: clicks get closer together
        const progress = c / clickCount;
        const t = now + 0.3 + progress * progress * 4.0;
        const clickOsc = ctx.createOscillator();
        const clickGain = ctx.createGain();
        clickOsc.type = 'square';
        clickOsc.frequency.setValueAtTime(600 + c * 60, t);
        clickOsc.frequency.exponentialRampToValueAtTime(150, t + 0.035);
        clickGain.gain.setValueAtTime(0.15 + progress * 0.1, t);
        clickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
        clickOsc.connect(clickGain).connect(master);
        clickOsc.start(t);
        clickOsc.stop(t + 0.06);
      }

      // Layer 5: Completion burst — harmonic chime cascade at the end
      const chimeStart = dur - 1.2;
      [600, 900, 1200, 1500, 1800].forEach((freq, i) => {
        const chime = ctx.createOscillator();
        const cg = ctx.createGain();
        chime.type = 'sine';
        const t = now + chimeStart + i * 0.1;
        chime.frequency.setValueAtTime(freq, t);
        cg.gain.setValueAtTime(0.25, t);
        cg.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
        chime.connect(cg).connect(master);
        chime.start(t);
        chime.stop(t + 0.7);
      });
    } catch {
      this.playSFX('ship_evolve', 0.7, 'high');
    }
  }

  playZoneStinger() {
    this.playSFX('zone_stinger', 0.7);
  }

  playWaveCompleteSFX() {
    this.playSFX('wave_complete', 0.65, 'high');
  }

  playPlayerDeath() {
    this.playSFX('player_death', 0.8, 'high');
  }

  playVictoryStinger() {
    this.playSFX('victory_stinger', 0.75, 'high');
  }

  playEliteSpawn() {
    this.playSFX('elite_spawn', 0.55);
  }

  playCardSelect() {
    this.playSFX('card_select', 0.6);
  }

  playUIClick() {
    this.playSFX('ui_click', 0.5);
  }

  // ── Environment & interaction SFX (orphaned files now wired) ──────────────

  playEngineHum() {
    // Continuous ambient loop — call once, manages itself
    if (this._engineHum) {
      if (this._isSoundUsable(this._engineHum) && this._engineHum.isPlaying) return;
      this._disposeSound(this._engineHum);
      this._engineHum = null;
    }
    const s = this._scene;
    if (!s?.cache?.audio?.exists('engine_hum')) return;
    this._engineHum = s.sound.add('engine_hum', { loop: true, volume: 0.15 * this._sfxVolume });
    this._engineHum.play();
  }

  stopEngineHum() {
    this._disposeSound(this._engineHum);
    this._engineHum = null;
  }

  playTotemActivation() {
    this.playSFX('shield_charge', 0.45); // rising charge sound — fits totem activation
  }

  playShrineActivation() {
    this.playSFX('pickup_shield', 0.6); // bright chime for shrine pickup
  }

  playDistressSignal() {
    this.playSFX('distress_signal', 0.6);
  }

  playNPCRescued() {
    this.playSFX('npc_rescued', 0.65, 'high');
  }

  playSolarFlareWarning() {
    this.playSFX('solar_flare_warning', 0.7, 'high');
  }

  playSolarFlareSweep() {
    this.playSFX('solar_flare_sweep', 0.6);
  }

  playEMPPulse() {
    this.playSFX('emp_pulse', 0.65, 'high');
  }

  playAsteroidImpact() {
    this.playSFX('asteroid_impact', 0.7, 'high');
  }

  playShieldRamHit() {
    this.playSFX('shield_ram_hit', 0.5);
  }

  playShieldCharge() {
    this.playSFX('shield_charge', 0.4);
  }

  playSwarmApproach() {
    this.playSFX('enemy_swarm_approach', 0.55);
  }

  playDroneAssemble() {
    this.playSFX('drone_assemble', 0.55);
  }

  playTurretFire() {
    this.playSFX('enemy_bullet_fire', 0.25); // reuse enemy fire SFX for turrets
  }

  playTurretDestroyed() {
    this.playSFX('enemy_explode_heavy', 0.5);
  }

  playWarpEnter() {
    this.playSFX('warp_exit', 0.7, 'high'); // reuse warp_exit for entry (loaded but uncalled)
  }

  playFusionMerge() {
    this.playSFX('fusion_merge', 0.65, 'high');
  }

  playFusionReady() {
    this.playSFX('fusion_ready', 0.6);
  }

  playStationRegen() {
    this.playSFX('pickup_heart', 0.25); // subtle healing tick
  }

  // ── Music system ─────────────────────────────────────────────────────────────

  /**
   * Start early-zone music with fade-in. Called automatically from init().
   * Skips gracefully if file not yet in cache.
   */
  startMusic() {
    this.playMusic('music_early_zone', 2000);
  }

  /**
   * Trigger music zone change — looks up zone index in ZONE_MUSIC map.
   * No-op if already playing the correct tier.
   */
  setMusicZone(zoneIndex) {
    const key = ZONE_MUSIC[zoneIndex] ?? 'music_early_zone';
    if (key !== this._currentMusicKey) {
      this.playMusic(key, 3000);
    }
  }

  playBossMusic() {
    this.playMusic('music_boss_battle', 2000);
  }

  playVictoryMusic() {
    this.playMusic('music_victory', 2000);
  }

  /**
   * Backward-compat shim — maps old music phase strings to the new system.
   * Keeps WaveManager's existing setMusicPhase() calls working.
   */
  setMusicPhase(phase) {
    if (phase === 'boss') {
      this.playBossMusic();
    } else if (phase === 'combat') {
      // Switch to mid-zone unless already at mid or intense tier.
      // Importantly, this also resets from boss music back to normal music.
      if (this._currentMusicKey !== 'music_mid_zone' && this._currentMusicKey !== 'music_intense_zone') {
        this.setMusicZone(2);
      }
    }
    // 'cruise' → no-op (early_zone is already playing)
  }

  /**
   * Core crossfade engine — fades old track out and new track in.
   * Uses tween proxy pattern to avoid Pitfall 7 (Phaser tween target property restrictions).
   *
   * @param {string} key     - Phaser audio cache key
   * @param {number} fadeMs  - crossfade duration in milliseconds
   */
  playMusic(key, fadeMs = 3000) {
    if (!this._scene) return;
    if (!this._scene.cache.audio.exists(key)) {
      console.warn(`AudioManager: music key "${key}" not in cache — drop ${key.replace('music_', '')}.mp3 into assets/audio/music/`);
      return;
    }

    // Already playing this track — don't restart it mid-song
    if (this._currentMusicKey === key) return;

    // A new crossfade supersedes every earlier fade/duck callback.
    this._musicGeneration++;
    const generation = this._musicGeneration;
    this._stopMusicTweens();

    // Fade out old track
    if (this._currentTrack) {
      const old = this._currentTrack;
      this._outgoingTracks.add(old);
      const outProxy = { vol: old.volume };
      this._trackMusicTween({
        targets: outProxy,
        vol: 0,
        duration: fadeMs,
        onUpdate: () => {
          if (generation !== this._musicGeneration) return;
          if (!this._outgoingTracks.has(old) || !this._isSoundUsable(old)) return;
          old.setVolume(outProxy.vol);
        },
        onComplete: () => {
          if (!this._outgoingTracks.delete(old)) return;
          this._disposeSound(old);
        },
      });
    }

    // Start new track at volume 0, fade in
    const track = this._scene.sound.add(key, { loop: true, volume: 0 });
    track.play();
    const inProxy = { vol: 0 };
    this._currentTrack = track;
    this._currentMusicKey = key;
    this._trackMusicTween({
      targets: inProxy,
      vol: this._musicVolume,
      duration: fadeMs,
      onUpdate: () => {
        if (generation !== this._musicGeneration || this._currentTrack !== track) return;
        if (!this._isSoundUsable(track)) return;
        track.setVolume(inProxy.vol);
      },
    });
  }

  /**
   * Temporarily duck music volume (e.g. during bomb detonation or voice lines).
   * @param {number} duckTo    - target volume (0–1)
   * @param {number} durationMs
   */
  duckMusic(duckTo = 0.4, durationMs = 200) {
    if (!this._currentTrack) return;
    const track = this._currentTrack;
    const proxy = { vol: track.volume };
    const generation = this._musicGeneration;
    this._trackMusicTween({
      targets: proxy,
      vol: duckTo * this._musicVolume,
      duration: durationMs,
      onUpdate: () => {
        if (generation !== this._musicGeneration || this._currentTrack !== track) return;
        if (this._isSoundUsable(track)) track.setVolume(proxy.vol);
      },
    });
  }

  /**
   * Restore music volume after a duck.
   * @param {number} durationMs
   */
  restoreMusic(durationMs = 500) {
    if (!this._currentTrack) return;
    const track = this._currentTrack;
    const proxy = { vol: track.volume };
    const generation = this._musicGeneration;
    this._trackMusicTween({
      targets: proxy,
      vol: this._musicVolume,
      duration: durationMs,
      onUpdate: () => {
        if (generation !== this._musicGeneration || this._currentTrack !== track) return;
        if (this._isSoundUsable(track)) track.setVolume(proxy.vol);
      },
    });
  }

  /**
   * Stop and destroy the current music track.
   */
  stopAllMusic() {
    this._musicGeneration++;
    this._stopMusicTweens();
    if (this._currentTrack) {
      this._disposeSound(this._currentTrack);
      this._currentTrack = null;
      this._currentMusicKey = null;
    }
  }

  _isSoundUsable(sound) {
    if (!sound || typeof sound.setVolume !== 'function') return false;
    if (sound.pendingRemove || sound.destroyed || sound._destroyed) return false;
    if ('manager' in sound && sound.manager == null) return false;
    return true;
  }

  _disposeSound(sound) {
    if (!sound) return;
    if (this._isSoundUsable(sound)) {
      sound.stop?.();
      sound.destroy?.();
    }
  }

  _trackMusicTween(config) {
    if (!this._scene?.tweens) return null;
    const onComplete = config.onComplete;
    let tween = null;
    tween = this._scene.tweens.add({
      ...config,
      onComplete: () => {
        this._musicTweens.delete(tween);
        onComplete?.();
      },
    });
    if (tween) this._musicTweens.add(tween);
    return tween;
  }

  _stopMusicTweens() {
    for (const tween of this._musicTweens) {
      tween?.stop?.();
      tween?.remove?.();
    }
    this._musicTweens.clear();
    for (const sound of this._outgoingTracks) this._disposeSound(sound);
    this._outgoingTracks.clear();
  }

  // ── Volume setters (called by PauseMenu — Plan 04) ───────────────────────────

  setSFXVolume(v) {
    this._sfxVolume = v;
  }

  setMusicVolume(v) {
    this._musicVolume = v;
    if (this._isSoundUsable(this._currentTrack)) this._currentTrack.setVolume(v);
  }

  setVoiceVolume(v) {
    this._voiceVolume = v;
  }

  // ── Backward-compat shims ────────────────────────────────────────────────────
  // Keep existing call sites working until Plan 04 cleanup.

  /** @deprecated Use playWeaponMainGun() */
  playShoot() {
    this.playWeaponMainGun();
  }

  /** @deprecated Use playSFX('shield_hit') directly */
  playShieldHit() {
    this.playSFX('shield_hit', 0.55);
  }

  /** @deprecated Use playSFX('shield_break') directly */
  playShieldBreak() {
    this.playSFX('shield_break', 0.7);
  }

  /** @deprecated Use playSFX('shield_recharge') directly */
  playShieldRecharge() {
    this.playSFX('shield_recharge', 0.5);
  }

  /** @deprecated Use playEnemyDeath(type) for type-specific death SFX */
  playEnemyExplosion() {
    this.playSFX('death_grunt', 0.5);
  }

  /** @deprecated Use playSFX('hit_impact') directly */
  playPlayerHit() {
    this.playSFX('hit_impact', 0.6);
  }

  /** @deprecated Use playEnemyDeath('bomber') directly */
  playBossExplosion() {
    this.playSFX('death_bomber', 0.8);
  }

  /** @deprecated Use playPickup(type) for type-specific pickup SFX */
  playPowerUp() {
    this.playSFX('pickup_boost', 0.6);
  }

  /** @deprecated Handled by VoiceManager wave_clear trigger */
  playWaveComplete() {
    // no-op — VoiceManager handles wave clear chatter
  }

  /** @deprecated Replaced by VoiceManager */
  playBossLaughEntry() {
    // no-op — VoiceManager handles boss entry voice
  }

  /** @deprecated Replaced by VoiceManager */
  playBossLaughAngry() {
    // no-op — VoiceManager handles boss angry voice
  }

  /** @deprecated Replaced by VoiceManager */
  playBossDeathScream() {
    // no-op — VoiceManager handles boss death voice
  }

  // Legacy music stopMusic alias
  stopMusic() {
    this.stopAllMusic();
  }
}
