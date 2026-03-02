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
  xp_collect: 4,
  hit_impact: 5,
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
  }

  /**
   * Call from GameScene.create() — pass `this` (the scene).
   * Loads stored volume prefs and starts music immediately.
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
      if (this._twinLaserHum?.isPlaying) this._twinLaserHum.stop();
    });

    // Start music immediately — playMusic() guards against missing cache keys
    this.startMusic();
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
    if (this._twinLaserHum?.isPlaying) return;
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
    if (this._twinLaserHum?.isPlaying) this._twinLaserHum.stop();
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
      elite_shard: 'pickup_elite_shard',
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
    this.playSFX('boss_phase_transition', 0.95, 'high');
  }

  playXPCollect() {
    this.playSFX('xp_collect', 0.3);
  }

  playZoneStinger() {
    this.playSFX('zone_stinger', 0.7);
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

    // Fade out old track
    if (this._currentTrack) {
      const old = this._currentTrack;
      const outProxy = { vol: old.volume };
      this._scene.tweens.add({
        targets: outProxy,
        vol: 0,
        duration: fadeMs,
        onUpdate: () => old.setVolume(outProxy.vol),
        onComplete: () => { old.stop(); old.destroy(); },
      });
    }

    // Start new track at volume 0, fade in
    const track = this._scene.sound.add(key, { loop: true, volume: 0 });
    track.play();
    const inProxy = { vol: 0 };
    this._scene.tweens.add({
      targets: inProxy,
      vol: this._musicVolume,
      duration: fadeMs,
      onUpdate: () => track.setVolume(inProxy.vol),
    });

    this._currentTrack = track;
    this._currentMusicKey = key;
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
    this._scene.tweens.add({
      targets: proxy,
      vol: duckTo * this._musicVolume,
      duration: durationMs,
      onUpdate: () => track.setVolume(proxy.vol),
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
    this._scene.tweens.add({
      targets: proxy,
      vol: this._musicVolume,
      duration: durationMs,
      onUpdate: () => track.setVolume(proxy.vol),
    });
  }

  /**
   * Stop and destroy the current music track.
   */
  stopAllMusic() {
    if (this._currentTrack) {
      this._currentTrack.stop();
      this._currentTrack.destroy();
      this._currentTrack = null;
      this._currentMusicKey = null;
    }
  }

  // ── Volume setters (called by PauseMenu — Plan 04) ───────────────────────────

  setSFXVolume(v) {
    this._sfxVolume = v;
  }

  setMusicVolume(v) {
    this._musicVolume = v;
    if (this._currentTrack) this._currentTrack.setVolume(v);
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
