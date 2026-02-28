# Phase 5: Sound Overhaul — Research

**Researched:** 2026-02-28
**Domain:** Phaser 4 Audio API, ElevenLabs SFX + TTS APIs, ffmpeg post-processing, music crossfade architecture, pause menu
**Confidence:** HIGH (Phaser audio, ElevenLabs API confirmed with official docs), MEDIUM (ffmpeg filter chain, voice IDs)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- SFX: AI-generated via **ElevenLabs Sound Effects API** (pre-baked, not runtime). Files saved to `/public/audio/sfx/`.
- Voice lines: Pre-generated via **ElevenLabs TTS API** (multiple voice IDs). Files saved to `/public/audio/voice/`.
- Radio crackle effect: Applied to all voice lines via **ffmpeg post-processing** after ElevenLabs generation (bandpass + noise + distortion). Not applied at runtime.
- Music: User provides Suno-generated tracks (user generates externally, drops files into `/public/audio/music/`). Plan creates placeholder slots and wires up the music system.
- Do NOT use Suno API — user supplies music files manually.
- **Two distinct voice layers:** Enemy radio chatter (militaristic, gritty, humor, 15–20 voice IDs, radio crackle) + Ship computer voice (calm, neutral, single voice ID, announces upgrade names).
- ~50+ pre-generated enemy chatter lines organized by context (wave start, bomber spawn, boss entry, player HP damage, individual death, wave clear, player killed).
- Chatter firing rules: wave start always, events with ~20s cooldown, wave clear always, player killed always.
- Ship computer announces exact upgrade name when each card appears (all 3 cards shown per level-up).
- Voice line audio ducks music to ~40% volume during playback, then restores.
- SFX aesthetic: gritty / realistic military — heavy, impactful.
- 6 weapon fire sounds: main gun, twin laser, orbital cannon, rear guard, homing missiles — each distinct. Max ~3 simultaneous of same fire sound.
- Hit impact sounds (metallic thud/spark) on bullet-enemy contact.
- Enemy death sounds: distinct per type.
- Enemy bullet fire sound.
- Pickup sounds per type: heart (warm chime), shield (metallic ping), bomb (low thud/click), magnet (suction whoosh), boost (engine rev), EliteShard (crystalline chime).
- Bomb detonation: audio duck + massive boom + shockwave.
- XP orb collection: small chime/tick per orb.
- Magnet activation: distinct whoosh over pull sequence.
- Shield sounds regenerated with ElevenLabs SFX.
- 6 music tracks: menu, early zone, mid zone, intense zone, boss battle, victory.
- Zone-triggered music switching mapped to 3 in-game tiers (early/mid/intense). Boss and victory tracks are separate triggers.
- Crossfade duration: 3–5 seconds.
- Seamless looping. Music never stops between waves.
- Zone change stinger SFX on zone announcement.
- Boss music triggers on boss spawn. Victory SFX stinger then crossfade to victory music on boss defeated.
- 3 independent volume sliders: SFX, Music, Voice.
- Pause menu triggered by ⏸ button in HUD. Full freeze using Phaser scene pause.
- Volume preferences persisted to localStorage.
- ElevenLabs assets called via Node.js script in `/scripts/`. Music dropped into `/public/audio/music/` by user.
- All assets pre-baked. No runtime API calls during gameplay.
- Asset output paths: `/public/audio/sfx/`, `/public/audio/voice/`, `/public/audio/music/`.

### Claude's Discretion

- Exact ElevenLabs voice IDs from their voice library.
- Specific Phaser audio channel/group architecture.
- Exact cooldown values for chatter (~20s guideline).
- ffmpeg filter parameters for radio effect.
- Polyphony limits per sound channel.
- Exact filenames and folder structure for audio assets.

### Deferred Ideas (OUT OF SCOPE)

- Narrative intro / backstory sequence.
- Main menu redesign.
- Portal system between areas.
- Suno API integration.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| SND-01 | Each weapon type plays a distinct sound effect — main gun, twin laser, orbital cannon, rear guard, and homing missiles all sound different | Phaser `scene.sound.play(key)` with polyphony limiting; weapon fire() hooks already exist in MainGun/SpreadCannon; other weapons need analogous calls in AudioManager |
| SND-02 | Contextual SFX play for pickups and hazards — magnet pull suction sound, heart/shield/bomb/boost pickup sounds, bomb detonation, shield break/recharge | GroundDropManager collectDrop() hook; existing audio.playShieldHit/Break/Recharge already structured; AudioManager needs ~12 new named methods |
| SND-03 | ElevenLabs-generated voice lines for key moments — boss taunts (entry, 50% HP, death), level-up upgrade callouts, kill streak milestones | VoiceManager class (new); UpgradeCardUI.show() hook for ship computer; WaveManager/BossManager hooks for chatter triggers; chatter cooldown state |
| SND-04 | Music has meaningful variation — at minimum 2 distinct in-game tracks plus boss battle track, with smooth crossfade transitions at zone/wave changes | ProceduralMusic must be replaced with Phaser-based music player; ScrollingBackground.setTheme() hook already exists; WaveManager.startNextWave() already calls setMusicPhase() |
</phase_requirements>

---

## Summary

The project already has a functioning `AudioManager` + `ProceduralMusic` system using Web Audio API oscillator synthesis. For Phase 5, the entire music system must be replaced with Phaser-based file playback from user-supplied `.mp3` tracks, while the SFX system is upgraded from the existing skeleton (10 audio keys already loaded) to a full suite of ~30+ named sound events. A brand-new `VoiceManager` handles the two-layer voice system (enemy chatter + ship computer) including context tracking, cooldowns, and music ducking.

The asset pipeline is split: a new `scripts/generate-sfx-phase5.js` handles ElevenLabs SFX + TTS generation, and a `scripts/apply-radio-filter.js` applies ffmpeg post-processing to all voice files. Music files are placed manually by the user. The Vite static copy plugin already handles copying `assets/` to `dist/`, so the new `/public/audio/` folder structure will need to align with the project's existing asset convention (`assets/` not `public/audio/` — see Vite config).

The pause menu is a new overlay (no scene switch needed; Phaser `scene.pause()` + `scene.resume()` suffice) with 3 sliders and a resume button. Volume state is persisted to localStorage. The `pause_btn.png` asset is already loaded in PreloadScene but wired nowhere.

**Primary recommendation:** Build in this order — (1) asset pipeline scripts to generate files, (2) replace ProceduralMusic with Phaser music player + crossfade, (3) expand AudioManager SFX methods + wire all call sites, (4) build VoiceManager + pre-bake scripts, (5) pause menu + settings persistence.

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Phaser 4 `this.sound` | `^4.0.0-rc.6` (already installed) | Load and play audio files, control volume, loop music | Already in-project; Web Audio backend automatic on supporting browsers |
| Node.js fetch | Built-in (Node 18+) | Call ElevenLabs APIs in generation scripts | Already used in `scripts/generate-sfx.js`; no install needed |
| ffmpeg CLI | System install | Apply radio crackle post-processing to voice files | Standard audio processing tool; called via `child_process.exec` in Node script |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `@ffmpeg/ffmpeg` (wasm) | n/a | Browser-side ffmpeg (NOT needed) | Do NOT use — all ffmpeg processing is pre-baked offline |
| Phaser `this.tweens` | (built-in) | Animate volume for music ducking + crossfade | Already used for all other animations in the project |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Phaser `this.sound` for music | Web Audio API + ProceduralMusic | ProceduralMusic is already built but only generates oscillator sounds — it cannot play .mp3 files. Phaser `this.sound.add(key, {loop:true})` is the correct approach for user-supplied tracks. |
| Pre-baked ElevenLabs voice | Runtime ElevenLabs calls | Runtime adds API key exposure, latency, cost per play; pre-baked is locked in by user decision. |
| Separate PauseScene | Overlay on GameScene | Scene switch would require careful state preservation; overlay is simpler and consistent with the upgrade card pattern already in use. |

**Installation:** No new npm packages required. ffmpeg must be available in the system PATH for the generation scripts. Verify with `ffmpeg -version`.

---

## Architecture Patterns

### Recommended Project Structure

```
assets/
├── sfx/                    # EXISTING — legacy SFX (keep for now, migrate later)
│   └── shoot.mp3, etc.
├── audio/
│   ├── sfx/                # NEW — Phase 5 SFX (ElevenLabs generated)
│   │   ├── weapon_main_gun.mp3
│   │   ├── weapon_twin_laser.mp3
│   │   ├── weapon_orbital_cannon.mp3
│   │   ├── weapon_rear_guard.mp3
│   │   ├── weapon_homing.mp3
│   │   ├── hit_impact.mp3
│   │   ├── death_grunt.mp3
│   │   ├── death_zigzagger.mp3
│   │   ├── death_diver.mp3
│   │   ├── death_leader.mp3
│   │   ├── death_bomber.mp3
│   │   ├── enemy_bullet_fire.mp3
│   │   ├── pickup_heart.mp3
│   │   ├── pickup_shield.mp3
│   │   ├── pickup_bomb.mp3
│   │   ├── pickup_magnet.mp3
│   │   ├── pickup_boost.mp3
│   │   ├── pickup_elite_shard.mp3
│   │   ├── bomb_detonate.mp3
│   │   ├── xp_collect.mp3
│   │   ├── magnet_activate.mp3
│   │   ├── shield_hit.mp3
│   │   ├── shield_break.mp3
│   │   ├── shield_recharge.mp3
│   │   └── zone_stinger.mp3
│   ├── voice/              # NEW — ElevenLabs TTS, ffmpeg processed
│   │   ├── chatter_wave_start_01.mp3 ... chatter_wave_start_06.mp3
│   │   ├── chatter_bomber_01.mp3 ... _03.mp3
│   │   ├── chatter_boss_entry_01.mp3
│   │   ├── chatter_player_hit_01.mp3 ... _06.mp3
│   │   ├── chatter_death_01.mp3 ... _08.mp3
│   │   ├── chatter_wave_clear_01.mp3 ... _05.mp3
│   │   ├── chatter_player_killed_01.mp3 ... _05.mp3
│   │   └── computer_[upgrade_id].mp3  (one per upgrade name)
│   └── music/              # NEW — user-supplied Suno files
│       ├── menu.mp3
│       ├── early_zone.mp3
│       ├── mid_zone.mp3
│       ├── intense_zone.mp3
│       ├── boss_battle.mp3
│       └── victory.mp3

src/
├── systems/
│   ├── AudioManager.js     # REWRITE — expanded SFX methods, Phaser music player, polyphony limiting, volume channels
│   ├── VoiceManager.js     # NEW — chatter context tracking, cooldowns, music ducking, ship computer queue
│   └── ProceduralMusic.js  # RETIRE — keep file but stop using once new music system is active
├── ui/
│   └── PauseMenu.js        # NEW — overlay, 3 sliders, resume button, localStorage persistence

scripts/
├── generate-sfx-phase5.js  # NEW — replaces/extends generate-sfx.js; all ElevenLabs SFX + TTS; writes voice script to console for review
├── apply-radio-filter.js   # NEW — calls ffmpeg on all assets/audio/voice/*.mp3
└── generate-sfx.js         # EXISTING — leave unchanged
```

### Pattern 1: Phaser Music Player with Crossfade

**What:** Two Phaser sound instances (`this.sound.add`) for current and next track. Crossfade by tweening `setVolume` on both simultaneously.
**When to use:** All music track transitions.

```javascript
// Source: Phaser 4 docs — https://docs.phaser.io/phaser/concepts/audio
// In AudioManager (new music system replacing ProceduralMusic):

initMusic(scene) {
  this._scene = scene;
  this._musicVolume = 1.0; // user-controlled (0–1)
  this._currentTrack = null;
  this._fadingOut = null;
}

playMusic(key, fadeIn = 3000) {
  // Fade out old track
  if (this._currentTrack) {
    const old = this._currentTrack;
    this._scene.tweens.add({
      targets: { vol: old.volume },
      vol: 0,
      duration: fadeIn,
      onUpdate: (tween, target) => old.setVolume(target.vol),
      onComplete: () => { old.stop(); old.destroy(); },
    });
  }

  // Create + fade in new track
  const track = this._scene.sound.add(key, { loop: true, volume: 0 });
  track.play();
  this._scene.tweens.add({
    targets: { vol: 0 },
    vol: this._musicVolume,
    duration: fadeIn,
    onUpdate: (tween, target) => track.setVolume(target.vol),
  });
  this._currentTrack = track;
}

duckMusic(duckTo = 0.4, durationMs = 200) {
  if (!this._currentTrack) return;
  this._scene.tweens.add({
    targets: { vol: this._currentTrack.volume },
    vol: duckTo * this._musicVolume,
    duration: durationMs,
    onUpdate: (tween, target) => this._currentTrack?.setVolume(target.vol),
  });
}

restoreMusic(durationMs = 500) {
  if (!this._currentTrack) return;
  this._scene.tweens.add({
    targets: { vol: this._currentTrack.volume },
    vol: this._musicVolume,
    duration: durationMs,
    onUpdate: (tween, target) => this._currentTrack?.setVolume(target.vol),
  });
}
```

**Critical caveat:** Phaser's `this.sound` is global (belongs to `game` instance, not scene). If you call `this.sound.add` from within a scene, the sound continues playing after scene switches. Must call `track.stop()` and `track.destroy()` explicitly on scene shutdown, or use a `shutdown` event listener.

### Pattern 2: Polyphony Limiting for High-Frequency SFX

**What:** Track last-played time per SFX key; skip if too many instances are already playing.
**When to use:** Weapon fire sounds (main gun can fire 10+/s), XP collection ticks.

```javascript
// In AudioManager:
_sfxCooldowns = new Map(); // key -> last play timestamp
_sfxMaxSimultaneous = { weapon_main_gun: 3, weapon_twin_laser: 1, xp_collect: 4 };

playSFX(key, volume = 0.5) {
  if (!this._scene) return;
  const max = this._sfxMaxSimultaneous[key] ?? 5;
  // Count active instances (Phaser 4: scene.sound.getAll(key).length)
  const active = this._scene.sound.getAll(key).filter(s => s.isPlaying).length;
  if (active >= max) return;
  this._scene.sound.play(key, { volume: volume * this._sfxVolume });
}
```

### Pattern 3: VoiceManager Context + Cooldown

**What:** Named event triggers with cooldown guard. Music ducks during playback. Ship computer queues upgrade announcements.
**When to use:** All voice line playback.

```javascript
// VoiceManager.js (new):
const CHATTER_COOLDOWN = 20000; // 20s between non-mandatory events
const ALWAYS_FIRE = new Set(['wave_start', 'wave_clear', 'player_killed', 'boss_entry']);

export class VoiceManager {
  constructor(scene, audioManager) {
    this.scene = scene;
    this.audio = audioManager;
    this._lastChatterTime = 0;
    this._computerQueue = [];
    this._playing = false;
  }

  fireChatter(context) {
    const now = this.scene.time.now;
    if (!ALWAYS_FIRE.has(context)) {
      if (now - this._lastChatterTime < CHATTER_COOLDOWN) return;
    }
    this._lastChatterTime = now;
    const key = this._pickLine(context);
    if (!key) return;
    this._playVoice(key, 'voice');
  }

  announceUpgrade(upgradeName) {
    // Ship computer: queue so 3 cards don't overlap
    this._computerQueue.push(upgradeName);
    if (!this._playing) this._drainComputerQueue();
  }

  _drainComputerQueue() {
    if (this._computerQueue.length === 0) { this._playing = false; return; }
    this._playing = true;
    const name = this._computerQueue.shift();
    const key = `computer_${name.toLowerCase().replace(/\s+/g, '_')}`;
    this._playVoice(key, 'computer', () => this._drainComputerQueue());
  }

  _playVoice(key, channel, onEnd) {
    if (!this.scene.cache.audio.exists(key)) { onEnd?.(); return; }
    this.audio.duckMusic(0.4, 200);
    const snd = this.scene.sound.add(key, { volume: this._voiceVolume() });
    snd.once('complete', () => {
      snd.destroy();
      this.audio.restoreMusic(500);
      onEnd?.();
    });
    snd.play();
  }

  _pickLine(context) {
    // Lines stored as arrays keyed by context; pick random
    const pool = VOICE_LINES[context];
    if (!pool?.length) return null;
    const idx = Math.floor(Math.random() * pool.length);
    return pool[idx];
  }

  _voiceVolume() {
    return (this.audio._voiceVolume ?? 1.0);
  }
}
```

### Pattern 4: ElevenLabs Generation Script Structure

**What:** Single Node.js script generating all SFX + TTS in one run. Outputs voice script for user review before TTS run.
**When to use:** Pre-generation asset pipeline.

```javascript
// scripts/generate-sfx-phase5.js
const SFX_ENDPOINT = 'https://api.elevenlabs.io/v1/sound-generation';
const TTS_ENDPOINT = (voiceId) => `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`;

// SFX params: { file, prompt, duration, promptInfluence }
const SFX_DEFINITIONS = [
  { file: 'weapon_main_gun.mp3',    prompt: 'Short punchy laser blaster shot, sci-fi, single burst', duration: 0.4 },
  { file: 'weapon_twin_laser.mp3',  prompt: 'High-pitched continuous laser beam hum, sci-fi energy weapon', duration: 0.8 },
  // ...etc
];

async function generateSFX({ file, prompt, duration, promptInfluence = 0.5 }) {
  const res = await fetch(`${SFX_ENDPOINT}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'xi-api-key': API_KEY },
    body: JSON.stringify({ text: prompt, duration_seconds: duration, prompt_influence: promptInfluence }),
  });
  // write buffer to assets/audio/sfx/
}

// TTS params: { file, voiceId, text, stability, similarityBoost }
const VOICE_SCRIPT = [
  { category: 'wave_start', file: 'chatter_wave_start_01.mp3', voiceId: 'pNInz6obpgDQGcFmaJgB', text: "I can see him, let's get him!" },
  // ...50+ entries
];
```

### Pattern 5: ffmpeg Radio Crackle Filter

**What:** Bandpass (300–3400Hz), subtle harmonic distortion via `aexciter`, white noise overlay, slight saturation.
**Command:**

```bash
ffmpeg -y -i input.mp3 \
  -af "highpass=f=300,lowpass=f=3400,aexciter=level_in=1:level_out=1:amount=3:drive=8.5:blend=0:freq=7500:ceil=20000,volume=2.5dB" \
  output.mp3
```

**Node.js wrapper:**

```javascript
// scripts/apply-radio-filter.js
import { exec } from 'child_process';
import { promisify } from 'util';
const execAsync = promisify(exec);

async function applyRadioFilter(inputPath, outputPath) {
  const filter = [
    'highpass=f=300',
    'lowpass=f=3400',
    'aexciter=level_in=1:level_out=1:amount=3:drive=8.5:blend=0:freq=7500:ceil=20000',
    'volume=2.5dB'
  ].join(',');
  await execAsync(`ffmpeg -y -i "${inputPath}" -af "${filter}" "${outputPath}"`);
}
```

**Confidence:** MEDIUM — exact `aexciter` parameters need tuning; the filter chain is correct in structure but drive/amount values affect harshness. Start with these values and adjust by ear.

### Pattern 6: Pause Menu Overlay

**What:** Semi-transparent overlay added to existing GameScene. Uses Phaser's scene pause (not a new scene).
**When to use:** Pause button tap.

```javascript
// PauseMenu.js (new):
export class PauseMenu {
  constructor(scene, audioManager) {
    this.scene = scene;
    this.audio = audioManager;
    this.overlay = null;
    this.active = false;
  }

  show() {
    if (this.active) return;
    this.active = true;
    // Pause physics + time (same pattern as upgrade cards)
    this.scene.physics.pause();
    this.scene.time.paused = true;
    // Music keeps playing (intentional — scene.time.paused doesn't affect audio)
    this._buildUI();
  }

  hide() {
    this.active = false;
    this.scene.physics.resume();
    this.scene.time.paused = false;
    this.overlay?.destroy();
    this.overlay = null;
  }

  _buildUI() {
    // Dark overlay + 3 sliders (SFX / Music / Voice) + Resume button
    // sliders via Phaser graphics + draggable zone
    this._saveToLocalStorage();
  }

  _saveToLocalStorage() {
    localStorage.setItem('sa_sfx_vol',   String(this.audio._sfxVolume));
    localStorage.setItem('sa_music_vol', String(this.audio._musicVolume));
    localStorage.setItem('sa_voice_vol', String(this.audio._voiceVolume));
  }

  static loadFromLocalStorage(audioManager) {
    audioManager._sfxVolume   = parseFloat(localStorage.getItem('sa_sfx_vol')   ?? '1.0');
    audioManager._musicVolume = parseFloat(localStorage.getItem('sa_music_vol') ?? '1.0');
    audioManager._voiceVolume = parseFloat(localStorage.getItem('sa_voice_vol') ?? '1.0');
  }
}
```

### Anti-Patterns to Avoid

- **Using `scene.sound.play(key)` for music loops:** `scene.sound.play()` creates a fire-and-forget sound that destroys itself when done. Use `scene.sound.add(key, { loop: true })` + `.play()` to get a controllable persistent handle.
- **Creating new sound instances in tight loops:** Phaser sound objects have overhead. For high-frequency SFX (XP ticks, TwinLaser hum), create a single instance and call `.play()` on it or use the polyphony limit pattern above.
- **Calling `this.sound` API before first user gesture:** Browsers block Web Audio autoplay. The existing `audio.resume()` call on `pointerdown` handles this — must not remove that guard.
- **Tweening volume on the sound object directly with `targets: sound`:** Phaser tweens only animate plain object properties. Pass `targets: { vol: current }` and update volume in `onUpdate`, as shown in Pattern 1.
- **ffmpeg in-place file processing:** Never overwrite input files. Always write to a separate output path.
- **Voice computer queue + 3 simultaneous cards:** Without the queue pattern (Pattern 3), all 3 upgrade names would play simultaneously when cards appear.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Audio file loading + decoding | Custom fetch + Web Audio decodeAudioData | `this.load.audio` + `this.sound.add` | Phaser handles format detection, fallback to HTML5Audio, cache management |
| Volume crossfade timing | setTimeout-based fade | `this.tweens.add` with `onUpdate` | Tweens are frame-rate-aware, paused correctly with scene, and cancellable |
| Loopable seamless music | Manually splice audio | Phaser `{ loop: true }` flag | Built-in, no gaps |
| Radio distortion at runtime | Web Audio filter nodes | Pre-baked ffmpeg processing | Zero runtime cost, consistent output, simpler code |
| Voice line file lookup | Dynamic API calls | Pre-built lookup table (VOICE_LINES constant) | No latency, no API exposure, deterministic |
| Slider UI from scratch | HTML elements overlaid | Phaser graphics + input zones | Consistent with existing UI patterns in the project |

**Key insight:** The heavy lifting in this phase is the pre-baked asset generation pipeline and AudioManager method coverage — the in-game runtime code is straightforward Phaser API calls.

---

## Common Pitfalls

### Pitfall 1: Phaser Sound is Global, Not Scene-Scoped

**What goes wrong:** Music started in GameScene continues playing after navigating to ResultsScene. Two tracks overlap.
**Why it happens:** `this.sound` belongs to `game`, not the scene. Sounds don't auto-stop on scene shutdown.
**How to avoid:** Add a `shutdown` event listener in GameScene's `create()`:
```javascript
this.events.once('shutdown', () => {
  this.audio.stopAllMusic();
  this.audio.stopAllVoice();
});
```
**Warning signs:** Hearing music overlap or continued music on results screen during testing.

### Pitfall 2: Web Audio Autoplay Gate

**What goes wrong:** No sound plays until first user interaction on mobile/iOS.
**Why it happens:** Browsers require a user gesture before creating/resuming AudioContext.
**How to avoid:** The existing `audio.resume()` call on `pointerdown` in `setupInput()` already handles this for Web Audio. Phaser's `this.sound` (WebAudioSoundManager) also requires the same. Ensure `audio.resume()` is called before any `this.sound.play()`.
**Warning signs:** Silence on first load with no console errors.

### Pitfall 3: Asset Path Mismatch

**What goes wrong:** Audio files not found at runtime (404 errors).
**Why it happens:** Vite static copy plugin copies `assets/` to `dist/assets/`. The new audio folder must be `assets/audio/`, NOT `public/audio/` — the project does not use Vite's `public/` convention (the Vite config uses `viteStaticCopy` from `assets/` instead).
**How to avoid:** Place all new audio files under `assets/audio/` (matching the existing `assets/sfx/` pattern). Load them with `this.load.audio('key', 'assets/audio/sfx/weapon_main_gun.mp3')` in PreloadScene.
**Warning signs:** HTTP 404 errors in browser console for audio files.

### Pitfall 4: Vite Config Does Not Serve `public/`

**What goes wrong:** Files placed in `public/audio/` are not served by the dev server and not copied to dist.
**Why it happens:** The project's `vite.config.js` uses `viteStaticCopy({ targets: [{ src: 'assets', dest: '.' }] })` — only the `assets/` directory is copied. The standard Vite `public/` folder behaviour is not the project's convention.
**How to avoid:** All audio assets go in `assets/audio/` not `public/audio/`. Generation scripts must output to `assets/audio/`.
**Warning signs:** Files exist on disk but return 404 at `http://localhost:5173/audio/...`.

### Pitfall 5: TwinLaser Polyphony Explosion

**What goes wrong:** TwinLaser fires a damage tick every 100ms, calling `playShoot()` 10 times/second → dozens of overlapping identical sounds → audio blur.
**Why it happens:** Current `MainGun.fire()` calls `this.scene.audio.playShoot()` on every fire. TwinLaser doesn't call any audio but if naively wired would be catastrophic.
**How to avoid:** TwinLaser should use a sustained looping hum (start on beam activate, stop on beam deactivate) rather than per-tick sounds. Use polyphony limit of 1 for the TwinLaser channel. The `fire()` callback pattern does not map well to a beam weapon; prefer a loop start/stop pattern tied to `active` state.
**Warning signs:** CPU spike and audio distortion when TwinLaser is active.

### Pitfall 6: Voice Queue Overflow on Rapid Level-Ups

**What goes wrong:** Player levels up 3 times quickly; 9 upgrade name announcements queue up and play sequentially for 30+ seconds.
**Why it happens:** Ship computer queue has no max length.
**How to avoid:** Cap computer queue at 3 entries. If queue is already full when a new level-up occurs, discard oldest pending entries (the current level-up is more relevant).

### Pitfall 7: Music Tween Targeting Phaser Sound Object Directly

**What goes wrong:** `this.tweens.add({ targets: musicTrack, volume: 1 })` does not animate volume.
**Why it happens:** Phaser tween system uses `GetProps` which skips properties starting with `_`; also `volume` on a sound is a getter/setter, not a plain property. The tween won't animate it reliably.
**How to avoid:** Use the proxy object pattern:
```javascript
const proxy = { vol: track.volume };
this.tweens.add({
  targets: proxy, vol: targetVol, duration: ms,
  onUpdate: () => track.setVolume(proxy.vol),
});
```
This is the same issue documented in STATE.md for [Phase 01-03].

### Pitfall 8: ffmpeg Not in PATH on Windows

**What goes wrong:** Generation script fails with `Error: spawn ffmpeg ENOENT`.
**Why it happens:** ffmpeg is not installed or not in PATH on Windows.
**How to avoid:** Script should check for ffmpeg presence at startup with a try/catch `execAsync('ffmpeg -version')` and print a clear error message with install instructions.

---

## Code Examples

### Loading Audio in PreloadScene

```javascript
// PreloadScene.preload() — add all new audio keys
// SFX
const AUDIO_SFX = [
  'weapon_main_gun', 'weapon_twin_laser', 'weapon_orbital_cannon',
  'weapon_rear_guard', 'weapon_homing', 'hit_impact',
  'death_grunt', 'death_zigzagger', 'death_diver', 'death_leader', 'death_bomber',
  'enemy_bullet_fire',
  'pickup_heart', 'pickup_shield', 'pickup_bomb', 'pickup_magnet', 'pickup_boost', 'pickup_elite_shard',
  'bomb_detonate', 'xp_collect', 'magnet_activate',
  'shield_hit', 'shield_break', 'shield_recharge', 'zone_stinger',
];
for (const key of AUDIO_SFX) {
  this.load.audio(key, `assets/audio/sfx/${key}.mp3`);
}

// Music — load all 6 tracks; missing files are gracefully skipped at play-time
const MUSIC_TRACKS = ['menu', 'early_zone', 'mid_zone', 'intense_zone', 'boss_battle', 'victory'];
for (const key of MUSIC_TRACKS) {
  this.load.audio(`music_${key}`, `assets/audio/music/${key}.mp3`);
}

// Voice — load all pre-baked lines
// (Generated list from voice script; ~50+ entries)
// this.load.audio('chatter_wave_start_01', 'assets/audio/voice/chatter_wave_start_01.mp3');
// ... etc
```

### Zone-to-Music-Tier Mapping

```javascript
// In AudioManager.setMusicZone(waveNum):
const ZONE_MUSIC = {
  0: 'music_early_zone',    // waves 1-3 (Deep Space)
  1: 'music_early_zone',    // waves 1-3
  2: 'music_mid_zone',      // waves 4-7 (Nebula, Asteroid Belt)
  3: 'music_mid_zone',
  4: 'music_intense_zone',  // waves 8+ (Blood Sector, Meteor Storm, Void Rift)
  5: 'music_intense_zone',
};

// ScrollingBackground zone index 0–5 -> music tier
setMusicZone(zoneIndex) {
  const key = ZONE_MUSIC[zoneIndex] ?? 'music_intense_zone';
  if (this._currentMusicKey !== key) {
    this._currentMusicKey = key;
    this.playMusic(key, 3000); // 3s crossfade
  }
}
```

### Wiring Weapon Audio

Current state: `MainGun.fire()` and `SpreadCannon.fire()` call `this.scene.audio.playShoot()`. No other weapons have audio.

Required wiring (one call per weapon `fire()` method):

```javascript
// WeaponSubsystem base or each weapon's fire():
// MainGun/SpreadCannon:   this.scene.audio.playSFX('weapon_main_gun')
// TwinLaser:              this.scene.audio.startTwinLaserHum()  / stopTwinLaserHum()
// OrbitalCannon.fire():   this.scene.audio.playSFX('weapon_orbital_cannon')
// RearGuard.fire():       this.scene.audio.playSFX('weapon_rear_guard')
// SeekerDrone.fire():     this.scene.audio.playSFX('weapon_homing')
```

### Wiring Drop Audio

GroundDropManager has no audio calls currently. Need to add to `collectDrop()`:

```javascript
// In GroundDropManager._collectDrop(drop):
const PICKUP_SOUNDS = {
  heart: 'pickup_heart', shield: 'pickup_shield', bomb: 'pickup_bomb',
  magnet: 'pickup_magnet', boost: 'pickup_boost', elite_shard: 'pickup_elite_shard',
};
this.scene.audio.playSFX(PICKUP_SOUNDS[drop.type] ?? 'pickup_boost');
// Magnet also plays activation whoosh:
if (drop.type === 'magnet') this.scene.audio.playSFX('magnet_activate');
```

Bomb detonation plays in the existing bomb drama sequence in GroundDropManager.

### Wiring Voice Triggers

```javascript
// GameScene: after wave start -> scene.voice.fireChatter('wave_start')
// GameScene.takeDamage(): hp damage path -> scene.voice.fireChatter('player_hit')
// GameScenePlayer.playerDeath(): -> scene.voice.fireChatter('player_killed')
// WaveManager: wave clear path -> scene.voice.fireChatter('wave_clear')
// WaveManager: bomber spawned -> scene.voice.fireChatter('bomber_spawn')
// BossManager.spawn(): -> scene.voice.fireChatter('boss_entry')
// CombatUtils.killEnemy(): occasional death quip (checked against cooldown) -> scene.voice.fireChatter('enemy_death')
// UpgradeCardUI.show(): for each card -> scene.voice.announceUpgrade(card.name)
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Web Audio oscillator synthesis (ProceduralMusic.js) | Phaser `this.sound` + .mp3 files | Phase 5 | Real music instead of bleeps; proper crossfade with Phaser tween |
| Single generic `playShoot()` for all weapons | Per-weapon distinct audio keys | Phase 5 | SND-01 compliance |
| No pickup audio | Per-type pickup sounds | Phase 5 | SND-02 compliance |
| No voice system | Two-layer VoiceManager | Phase 5 | SND-03 compliance |
| Single music loop | 6-track zone-mapped system | Phase 5 | SND-04 compliance |

**Deprecated in Phase 5:**
- `ProceduralMusic.js`: Web Audio step sequencer replaced by Phaser music player. File kept but no longer instantiated.
- `playShoot()`: Renamed and replaced by `playSFX('weapon_main_gun')`. Old method stub can remain for backward compat until confirmed all call sites updated.

---

## ElevenLabs API Summary

### SFX API
- **Endpoint:** `POST https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128`
- **Auth header:** `xi-api-key: {API_KEY}`
- **Body params:** `{ text, duration_seconds (0.5–30), prompt_influence (0–1, default 0.3), model_id, loop }`
- **Response:** Binary mp3 (application/octet-stream)
- **Existing usage:** `scripts/generate-sfx.js` already implements this pattern — Phase 5 script extends it.

### TTS API
- **Endpoint:** `POST https://api.elevenlabs.io/v1/text-to-speech/{voice_id}?output_format=mp3_44100_128`
- **Auth header:** `xi-api-key: {API_KEY}`
- **Body params:** `{ text, model_id ("eleven_multilingual_v2"), voice_settings: { stability, similarity_boost, style, speed } }`
- **Response:** Binary mp3

### Recommended Voice IDs (MEDIUM confidence — verify with `/v1/voices`)

| Role | Voice Name | Voice ID | Notes |
|------|-----------|---------|-------|
| Ship computer (neutral AI) | Rachel | `21m00Tcm4TlvDq8ikWAM` | Default female, calm — good fit for computer voice |
| Boss voice (menacing, deep) | Clyde | `2EiwWnXFnvU5JabPnv8n` | "War veteran" label in ElevenLabs voice library |
| Military male A | Adam | `pNInz6obpgDQGcFmaJgB` | Deep, narration |
| Military male B | Bill | `pqHfZKP75CvOlQylNhV4` | Strong, documentary |
| Military male C | Josh | `TxGEqnHWrfWFTfGW9XjX` | Young male |
| Military male D | Harry | `SOYHLrjzK2X1ezoPC6cr` | Gruff |
| Military female A | Charlotte | `XB0fDUnXU5powFXDhCwa` | Authoritative |
| Military female B | Domi | `AZnzlk1XvdvUeBnXmlld` | Strong |

**Action required:** Script should call `GET /v1/voices` to confirm IDs are valid before generating. Voice IDs change and new voices are added regularly.

### Voice Model Recommendation

Use `eleven_turbo_v2_5` (faster generation, lower cost) for chatter lines. Use `eleven_multilingual_v2` for ship computer (higher quality for single-voice consistency).

---

## Voice Line Script (Complete — for user review before generation)

### Wave Start (always fires, 1 random from pool)
1. "I can see him, let's get him!" — Adam
2. "Target confirmed, move in!" — Bill
3. "All units, engage!" — Harry
4. "He's not gonna make it through this one." — Josh
5. "Contact. Open fire!" — Charlotte
6. "Formation ready, attack!" — Domi

### Bomber Spawn (occasional, 20s cooldown)
1. "Bombers en route, full steam ahead!" — Harry
2. "Bomber squadron, go go go!" — Adam
3. "Fire bombers! Take him out!" — Bill

### Boss Entry (always fires)
1. "So you made it this far... impressive. It won't save you." — Clyde

### Player Takes HP Damage (occasional, 20s cooldown)
1. "We got him!" — Josh
2. "He's taking hits, keep it up!" — Charlotte
3. "Direct hit! Don't let up!" — Adam
4. "He's bleeding! Finish him!" — Harry
5. "He felt that one!" — Bill
6. "Good shot! He's weakening!" — Domi

### Individual Enemy Death (occasional, 20s cooldown)
1. "Tell my wife I love her..." — Harry
2. "I never finished my tax return..." — Josh
3. "This wasn't in the recruitment brochure!" — Bill
4. "I should've stayed in accounting!" — Adam
5. "Worth it... totally worth it..." — Charlotte
6. "My... lunch is still in the break room..." — Domi
7. "Tell Jenkins he owes me twenty credits!" — Harry
8. "I regret nothing! Actually... everything!" — Josh

### Wave Clear (always fires, 1 random from pool)
1. "All units down. He's good..." — Charlotte
2. "Wave... neutralized. Calling retreat." — Adam
3. "We've lost the formation. Pull back." — Harry
4. "He's cleared the sector. How?" — Bill
5. "Command, this is bravo. We've been wiped out." — Domi

### Player Killed (always fires)
1. "Got that fool! Ha!" — Adam
2. "He's never coming back. Good riddance!" — Josh
3. "That fool never stood a chance!" — Charlotte
4. "Smoked him! Mission accomplished!" — Harry
5. "He's down! Victory is ours!" — Bill

### Ship Computer (one per upgrade name)
Generate one line per upgrade in `upgrades.js` config. Template: `"[Upgrade Name] online."` or `"Installing [Upgrade Name]."` or simply state the upgrade name clearly. Use Rachel voice. No radio filter.

---

## Open Questions

1. **Ship computer lines for all 40 upgrades**
   - What we know: ~40 upgrade IDs exist in `src/config/upgrades.js`; each needs a TTS line.
   - What's unclear: Whether one line per unique upgrade name is sufficient or if level 2/3 should say "Upgrade: [Name] level 2."
   - Recommendation: Generate one file per unique upgrade with the template "[Name] active." The `announceUpgrade()` call passes the card's display name; file key derived by sanitizing name.

2. **TwinLaser audio architecture (beam vs shot)**
   - What we know: TwinLaser fires every 100ms, making shot-per-tick audio impractical.
   - What's unclear: Whether a looping hum is better than a single long-play triggered on laser acquire.
   - Recommendation: Start hum loop when TwinLaser first gets a target, stop when target lost. Use a dedicated `_twinLaserHum` sound instance on AudioManager. This requires detecting the "beam active/inactive" state transitions — TwinLaser already tracks `_lingerTarget`.

3. **Number of voice files vs load time**
   - What we know: ~50 chatter lines + ~40 computer lines = ~90+ audio files.
   - What's unclear: Total file size impact on initial load time (targeting mobile).
   - Recommendation: Keep each voice file under 5 seconds. At ~40KB per file for mp3_44100_128, 90 files ≈ 3.6MB total — acceptable for mobile over WiFi. Consider lazy-loading voice files after game starts if needed.

4. **Music files not yet available**
   - What we know: User will supply 6 Suno `.mp3` files manually.
   - What's unclear: File delivery timing relative to plan execution.
   - Recommendation: The plan should create placeholder silence files (or use existing `music_loop.mp3`) so the system works before real music arrives. Define exact expected filenames in the plan so user knows exactly what to drop in.

---

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Puppeteer (already installed, `devDependencies`) |
| Config file | None — plain ES module scripts |
| Quick run command | `node tests/smoke/game-loads.test.js` (requires `npm run dev` running) |
| Full suite command | `node tests/smoke/game-loads.test.js` |
| Estimated runtime | ~10 seconds |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| SND-01 | Weapon fire sounds play (no JS errors when weapons fire) | smoke | `node tests/smoke/game-loads.test.js` | ✅ yes (extend) |
| SND-02 | Pickup sounds play (no JS errors on pickup collect) | smoke | `node tests/smoke/audio-sfx.test.js` | ❌ Wave 0 gap |
| SND-03 | Voice lines load + play without errors; VoiceManager init succeeds | smoke | `node tests/smoke/audio-sfx.test.js` | ❌ Wave 0 gap |
| SND-04 | Music starts on game load, crossfade triggered by zone change | smoke | `node tests/smoke/audio-sfx.test.js` | ❌ Wave 0 gap |

**Note on SND requirements:** These are fundamentally audio quality requirements (does it *sound* right) that cannot be automated. The smoke tests validate absence of JS errors and that the system initialises without crashes. Manual listening verification is required for all 4 requirements to confirm they actually *sound* correct.

### Nyquist Sampling Rate
- **Minimum sample interval:** After every committed task → run `node tests/smoke/game-loads.test.js`
- **Full suite trigger:** Before merging final task of any plan wave
- **Phase-complete gate:** Full suite green + manual audio QA before `/gsd:verify-work`
- **Estimated feedback latency per task:** ~10 seconds

### Wave 0 Gaps (must be created before implementation)
- [ ] `tests/smoke/audio-sfx.test.js` — Puppeteer test that: starts game in dev mode, waits for GameScene to load, uses `page.evaluate` to trigger `scene.audio.playSFX('weapon_main_gun')` and verify no console errors, trigger zone change and verify music crossfade method called without errors, trigger voice `fireChatter('wave_start')` and verify no errors. Check that `AudioManager` has expected methods present.

---

## Sources

### Primary (HIGH confidence)
- Phaser 4 official docs — https://docs.phaser.io/phaser/concepts/audio — audio loading, play/loop/volume API
- ElevenLabs SFX API official docs — https://elevenlabs.io/docs/api-reference/text-to-sound-effects/convert — endpoint, params, output formats
- ElevenLabs TTS API official docs — https://elevenlabs.io/docs/api-reference/text-to-speech/convert — endpoint, voice_id, model_id, voice_settings
- Existing codebase `AudioManager.js`, `ProceduralMusic.js`, `scripts/generate-sfx.js` — established patterns to extend

### Secondary (MEDIUM confidence)
- ElevenLabs premade voices list — https://elevenlabs-sdk.mintlify.app/voices/premade-voices — voice names and IDs (IDs may change; verify with `/v1/voices` endpoint)
- STATE.md [Phase 01-03] decision — Phaser tween proxy pattern for getter/setter properties (confirmed working in this project)
- ffmpeg filter chain for radio effect — https://ffmpeg.org/ffmpeg-filters.html + community sources — filter names verified but exact parameter values need tuning

### Tertiary (LOW confidence)
- ffmpeg `aexciter` parameter values (drive=8.5, amount=3) — from community sources, needs tuning by ear
- Voice line script content — original, no authoritative source; user review required

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — Phaser 4 audio confirmed via official docs; ElevenLabs API structure confirmed; Node.js scripting pattern already proven in `scripts/generate-sfx.js`
- Architecture: HIGH — VoiceManager, PauseMenu, and music crossfade patterns are conventional; all integrate into existing AudioManager + scene structure
- Pitfalls: HIGH — asset path (Vite config verified), tween proxy (STATE.md documented), Web Audio gate (existing code), polyphony (TwinLaser 100ms tick rate calculated from source)
- ffmpeg filter params: MEDIUM — filter chain is correct; specific values need empirical tuning
- Voice IDs: MEDIUM — verified from premade voice list but IDs must be confirmed via API

**Research date:** 2026-02-28
**Valid until:** 2026-03-28 (ElevenLabs voice IDs section: re-verify before running generation scripts)
