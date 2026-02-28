# Phase 5: Sound Overhaul - Context

**Gathered:** 2026-02-28
**Status:** Ready for planning

<domain>
## Phase Boundary

Add a complete audio layer to the game: weapon fire sounds, hit impact sounds, enemy death sounds, pickup sounds, XP orb collection sounds, voice lines (enemy chatter + ship computer), and looping music with crossfade between zones/states. Also includes a basic pause menu (with audio controls) and audio settings persisted to localStorage.

New capabilities (intro sequence, menu redesign, portal system) are explicitly out of scope — deferred.

</domain>

<decisions>
## Implementation Decisions

### Sound sourcing
- SFX: AI-generated via **ElevenLabs Sound Effects API** (pre-baked, not runtime). Files saved to `/public/audio/sfx/`.
- Voice lines: Pre-generated via **ElevenLabs TTS API** (multiple voice IDs). Files saved to `/public/audio/voice/`.
- Radio crackle effect: Applied to all voice lines via **ffmpeg post-processing** after ElevenLabs generation (bandpass + noise + distortion). Not applied at runtime.
- Music: User provides Suno-generated tracks (user generates externally, drops files into `/public/audio/music/`). Plan creates placeholder slots and wires up the music system.
- Do NOT use Suno API — user supplies music files manually.

### Voice line system
- **Two distinct voice layers:**
  1. **Enemy radio chatter** — militaristic, gritty, with humor. Multiple ElevenLabs voice IDs (15–20 voices: mix of male, female, different accents/styles). All processed with radio crackle via ffmpeg. Sounds like overhearing enemy comms.
  2. **Ship computer voice** — calm, neutral AI voice (single ElevenLabs voice ID). Announces upgrade names on level-up card display.
- **~50+ pre-generated enemy chatter lines** organized by context:
  - Wave start: "I can see him, let's get him!", "Target confirmed, move in" etc.
  - Bomber spawns: "Bombers en route, full steam ahead!" etc.
  - Boss entry: menacing boss voice — distinct, threatening
  - Player takes HP damage: "We got him!", "He's taking hits!" etc.
  - Individual enemy death (occasional, cooldown): dying/funny last words — "Tell my wife I love her", etc.
  - Wave clear (last enemy dies): defeated/dying chatter — always plays
  - Player killed (not by boss): enemy victory glee — "Got that fool!", "Smoked him!", "He's never coming back, good riddance!" etc.
- **Mix of humor and drama** — ~30% darkly humorous lines, ~70% military-serious. Enemies have personality.
- **Chatter firing rules:**
  - Wave start: always fires one line
  - Events (bomber, player hit, individual death): occasional, with cooldown (~20s between event lines to avoid spam)
  - Wave clear: always fires one line
  - Player killed: fires one victory glee line
- **Ship computer** announces the exact upgrade name when each card appears (every level-up, all 3 cards shown)
- **Voice line audio ducks music** to ~40% volume during playback, then restores

### SFX design
- Overall aesthetic: **gritty / realistic military** — heavy, impactful sounds
- **Weapon fire sounds**: each weapon distinct (main gun, twin laser, orbital cannon, rear guard, homing missiles). Deduplicate overlapping instances (max ~3 simultaneous of same fire sound to avoid audio blur).
- **Hit impact sounds**: short metallic thud/spark when bullet connects with enemy (separate from death sound)
- **Enemy death sounds**: distinct per enemy type (grunt = small pop/explosion, zigzagger = crash, diver = crash, formation leader = bigger explosion, bomber = massive boom if detonated)
- **Enemy bullet fire sound**: enemy weapons sound distinct and heavier/more threatening than player weapons — helps player distinguish incoming from outgoing fire
- **Pickup sounds** — unique per type:
  - Heart: warm chime
  - Shield: metallic ping
  - Bomb: low thud/click (pickup), then dramatic moment on detonation (see below)
  - Magnet: suction whoosh
  - Boost: engine rev
  - EliteShard: crystalline chime
- **Bomb detonation**: brief audio duck (music + SFX lower) → massive boom + shockwave rumble (matches existing visual slowmo + white flash drama)
- **XP orb collection**: small chime/tick per orb collected
- **Magnet activation**: distinct suction/whoosh sound plays over the pull sequence (in addition to per-orb sounds)
- **Shield sounds** (existing): regenerate all three (shield hit, shield break, shield recharge chime) with ElevenLabs SFX to match new audio quality
- **Enemy bullet fire** plays when enemies shoot (distinct from player fire)

### Music architecture
- **6 music tracks total** (user provides Suno-generated .mp3 files):
  1. Main menu track (atmospheric/moody)
  2. Early zone track (lower intensity — waves 1-2 area)
  3. Mid zone track (building intensity)
  4. Intense zone track (high energy — later zones)
  5. Boss battle track (dedicated boss music)
  6. Victory track (plays on boss defeated → results screen)
- **Music track switching**: triggered by **zone changes** (existing `ScrollingBackground.setTheme()` system). Map 6 background zones to 3 in-game intensity tiers (early/mid/intense).
- **Crossfade duration**: 3–5 seconds between tracks (smooth, no hard cuts)
- **Loop behavior**: seamless looping (Phaser loop flag). Tracks play continuously.
- **Boss music**: triggers on boss spawn, crossfades from current zone track
- **Boss defeated**: victory SFX stinger → crossfade to victory music → leads into results screen
- **Continuous music**: no silence between waves. Zone change triggers crossfade but music never stops.
- **Zone change stinger**: short whoosh/impact SFX plays on zone announcement (separate from crossfade)
- **Music ducks** to ~40% during voice lines (music resumes full volume after voice ends)
- Music starts immediately when GameScene loads

### Audio settings (Pause Menu)
- **Three independent volume sliders**: SFX, Music, Voice — separate controls
- **Pause menu implementation**: basic pause overlay triggered by tapping a ⏸ button in the HUD (top corner)
- **Full freeze on pause**: all game logic pauses (enemies stop, bullets freeze, timers halt) using Phaser's scene pause mechanism
- **Settings location**: in-game pause menu only (accessible mid-game)
- **Persistence**: volume preferences saved to **localStorage**, loaded on game start
- Pause menu is minimal — audio sliders + resume button. Not a full settings system.

### Asset generation pipeline (locked decisions)
- ElevenLabs SFX and TTS: called via Node.js script (in `/scripts/` or `tools/`), outputs to `/public/audio/`
- ffmpeg post-processing: separate script applies radio filter to all voice files
- Music files: dropped into `/public/audio/music/` by user — system expects specific filenames (defined in plan)
- All assets pre-baked. No runtime API calls during gameplay.

### Claude's Discretion
- Exact ElevenLabs voice IDs to use from their voice library (Claude selects from available voices)
- Specific Phaser audio channel/group architecture
- Exact cooldown values for chatter (guideline: ~20s between non-wave-start chatter events)
- ffmpeg filter parameters for radio effect
- Polyphony limits per sound channel
- Exact filenames and folder structure for audio assets

</decisions>

<specifics>
## Specific Ideas

- Enemy chatter should feel like "overhearing a military radio channel" — the radio effect is the unifying aesthetic even across 15–20 different voice personalities
- Humorous lines should reference real-life dying soldier tropes ("tell my wife I love her", "I never finished my tax return") — personality through absurdist military humor
- Player-killed lines should mock the player specifically: "That fool never stood a chance", "He's never coming back, good riddance"
- Bomber chatter: something like "Bombers en route, full steam ahead — someone get out of the way!" — urgency + slight chaos
- Boss voice: menacing, distinct from the grunt chatter, probably a different, deeper voice
- The plan should include the **complete voice line script** (~50+ lines, organized by context category, with suggested ElevenLabs voice assignments) — user will review before generation runs
- Music system has placeholder slot architecture — user drops their Suno tracks into named file slots

</specifics>

<deferred>
## Deferred Ideas

- **Narrative intro / backstory sequence** — "who you are, why you're on this mission" intro scene before gameplay. Own phase.
- **Main menu redesign** — improved start page. Own phase.
- **Portal system between areas** — entering a portal to transition to the next zone/stage instead of wave numbers. Own phase or milestone feature.
- **Suno API integration** — user prefers to generate music manually for now. API automation could be a tooling improvement later.

</deferred>

---

*Phase: 05-sound-overhaul*
*Context gathered: 2026-02-28*
