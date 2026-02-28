#!/usr/bin/env node
/**
 * generate-sfx-phase5.js
 *
 * Generates ALL Phase 5 audio assets via ElevenLabs APIs:
 *   - 24 SFX files  → assets/audio/sfx/
 *   - 103 chatter voice lines → assets/audio/voice/
 *   - ~40 ship computer lines → assets/audio/voice/
 *
 * Usage:
 *   node scripts/generate-sfx-phase5.js           # full run (requires ELEVENLABS_API_KEY)
 *   node scripts/generate-sfx-phase5.js --dry-run # print voice script, no API calls
 *   node scripts/generate-sfx-phase5.js --yes     # skip interactive voice-script prompt
 *
 * NOTE: Verify ElevenLabs voice IDs are still valid before running:
 *   curl -H "xi-api-key: $ELEVENLABS_API_KEY" https://api.elevenlabs.io/v1/voices | jq '.voices[] | {name, voice_id}'
 *
 * Music files — place these in assets/audio/music/ (user supplies Suno-generated .mp3 files):
 *   menu.mp3          — Main menu track (atmospheric/moody)
 *   early_zone.mp3    — Early waves 1-3 (lower intensity)
 *   mid_zone.mp3      — Mid waves 4-7 (building intensity)
 *   intense_zone.mp3  — Late waves 8+ (high energy)
 *   boss_battle.mp3   — Boss encounter (dedicated boss music)
 *   victory.mp3       — Boss defeated / results screen
 */

import { writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const SFX_DIR = resolve(ROOT, 'assets/audio/sfx');
const VOICE_DIR = resolve(ROOT, 'assets/audio/voice');

// ── CLI flags ───────────────────────────────────────────────────────────────
const DRY_RUN = process.argv.includes('--dry-run');
const AUTO_YES = process.argv.includes('--yes');

// ── API key check (skip in dry-run) ─────────────────────────────────────────
const API_KEY = process.env.ELEVENLABS_API_KEY;
if (!API_KEY && !DRY_RUN) {
  console.error('ERROR: ELEVENLABS_API_KEY environment variable is not set.');
  console.error('  export ELEVENLABS_API_KEY=your_key_here');
  process.exit(1);
}

// ── Rate-limit helper ────────────────────────────────────────────────────────
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ── SFX Definitions (24 files) ──────────────────────────────────────────────
const SFX_DEFINITIONS = [
  { file: 'weapon_main_gun.mp3',       prompt: 'Short punchy laser blaster single shot, sci-fi, military, crisp', duration: 0.5 },
  { file: 'weapon_twin_laser.mp3',     prompt: 'High-pitched continuous electric laser beam hum, sci-fi energy weapon sustained', duration: 1.5 },
  { file: 'weapon_orbital_cannon.mp3', prompt: 'Heavy orbital cannon charge and fire, deep resonant blast, sci-fi', duration: 0.8 },
  { file: 'weapon_rear_guard.mp3',     prompt: 'Rapid-fire burst blaster, rear-mounted automated turret, quick mechanical', duration: 0.5 },
  { file: 'weapon_homing.mp3',         prompt: 'Homing missile launch, rocket ignition whoosh, sci-fi', duration: 0.6 },
  { file: 'hit_impact.mp3',            prompt: 'Metallic bullet impact spark, sci-fi shield contact, short thud', duration: 0.5 },
  { file: 'death_grunt.mp3',           prompt: 'Small spacecraft explosion, popping debris, compact blast', duration: 0.8 },
  { file: 'death_zigzagger.mp3',       prompt: 'Fast spacecraft crash explosion, skittering debris, chaotic impact', duration: 1.0 },
  { file: 'death_diver.mp3',           prompt: 'Diving aircraft crash explosion, descending impact boom, sci-fi', duration: 1.0 },
  { file: 'death_leader.mp3',          prompt: 'Large spacecraft destruction, commanding explosion, multiple debris impacts', duration: 1.5 },
  { file: 'death_bomber.mp3',          prompt: 'Massive bomber detonation, colossal explosion with shockwave rumble, deep', duration: 2.0 },
  { file: 'enemy_bullet_fire.mp3',     prompt: 'Enemy alien weapon fire, threatening heavy blaster shot, ominous', duration: 0.5 },
  { file: 'pickup_heart.mp3',          prompt: 'Health pickup collected, warm ascending chime, positive healing sound', duration: 0.8 },
  { file: 'pickup_shield.mp3',         prompt: 'Shield pickup collected, metallic resonant ping, protective force field', duration: 0.6 },
  { file: 'pickup_bomb.mp3',           prompt: 'Bomb item pickup, low heavy mechanical click thud, ominous weight', duration: 0.5 },
  { file: 'pickup_magnet.mp3',         prompt: 'Magnet pickup collected, suction whoosh pull, magnetic activation', duration: 0.7 },
  { file: 'pickup_boost.mp3',          prompt: 'Speed boost pickup, engine rev acceleration burst, mechanical power up', duration: 0.6 },
  { file: 'pickup_elite_shard.mp3',    prompt: 'Elite crystal shard collected, crystalline chime sparkle, magical resonant', duration: 0.8 },
  { file: 'bomb_detonate.mp3',         prompt: 'Massive bomb detonation explosion, shockwave bass rumble, area devastation', duration: 2.5 },
  { file: 'xp_collect.mp3',            prompt: 'XP orb collected, tiny bright tick chime, short positive feedback', duration: 0.5 },
  { file: 'magnet_activate.mp3',       prompt: 'Magnet field activation whoosh, suction pull force, sustained vacuum', duration: 1.0 },
  { file: 'shield_hit.mp3',            prompt: 'Shield absorbs hit, metallic resonant ping, protective barrier impact', duration: 0.5 },
  { file: 'shield_break.mp3',          prompt: 'Shield shattered, glass break descending crash, barrier destroyed', duration: 0.8 },
  { file: 'shield_recharge.mp3',       prompt: 'Shield recharging, rising ascending electronic chime, power restoration', duration: 0.9 },
  { file: 'zone_stinger.mp3',          prompt: 'Zone transition whoosh impact stinger, dramatic atmospheric shift', duration: 0.8 },
];

// ── Voice Script (103 chatter lines) ────────────────────────────────────────
//
// Voice IDs (MEDIUM confidence — verify with GET /v1/voices before running):
//   Dedicated roles:
//     Rachel (ship computer only): 21m00Tcm4TlvDq8ikWAM
//     Clyde  (boss lines only):    2EiwWnXFnvU5JabPnv8n
//   Chatter pool (16 voices):
//     Adam: pNInz6obpgDQGcFmaJgB  | Bill: pqHfZKP75CvOlQylNhV4
//     Josh: TxGEqnHWrfWFTfGW9XjX  | Harry: SOYHLrjzK2X1ezoPC6cr
//     Charlotte: XB0fDUnXU5powFXDhCwa | Domi: AZnzlk1XvdvUeBnXmlld
//     Callum: N2lVS1w4EtoT3dr4eOWO | Patrick: ODq5zmih8GrVes37Dx0d
//     Thomas: GBv7mTt0atIp3Br8iCZy | Sam: yoZ06aMxZJJ28mfd3POQ
//     Drew: 29vD33N1ynSGLIVLuDzT  | Antoni: ErXwobaYiN019PkySvjV
//     Arnold: VR6AewLTigWG4xSOukaG | Daniel: onwK4e9ZLuTAKqWW03F9
//     Elli: MF3mGyEYCl7XYWbV9V6O  | Glinda: z9fAnlkpzviPz146aGWa

const VOICE_SCRIPT = [

  // ── WAVE START (8 lines) — fires every wave, enemies engaging ──────────────
  { category: 'wave_start', file: 'chatter_wave_start_01.mp3', voiceId: 'pNInz6obpgDQGcFmaJgB', text: "I can see him, let's get him!", model: 'eleven_multilingual_v2' },
  { category: 'wave_start', file: 'chatter_wave_start_02.mp3', voiceId: 'pqHfZKP75CvOlQylNhV4', text: "Move out! Take him down!", model: 'eleven_multilingual_v2' },
  { category: 'wave_start', file: 'chatter_wave_start_03.mp3', voiceId: 'TxGEqnHWrfWFTfGW9XjX', text: "Weapons hot! Do not let him through!", model: 'eleven_multilingual_v2' },
  { category: 'wave_start', file: 'chatter_wave_start_04.mp3', voiceId: 'SOYHLrjzK2X1ezoPC6cr', text: "All units engage. Fire at will.", model: 'eleven_multilingual_v2' },
  { category: 'wave_start', file: 'chatter_wave_start_05.mp3', voiceId: 'XB0fDUnXU5powFXDhCwa', text: "Command said this would be easy. Command lied.", model: 'eleven_multilingual_v2' },
  { category: 'wave_start', file: 'chatter_wave_start_06.mp3', voiceId: 'AZnzlk1XvdvUeBnXmlld', text: "Target spotted. Try to look confident.", model: 'eleven_multilingual_v2' },
  { category: 'wave_start', file: 'chatter_wave_start_07.mp3', voiceId: 'ErXwobaYiN019PkySvjV', text: "On me! And this time, actually shoot at him!", model: 'eleven_multilingual_v2' },
  { category: 'wave_start', file: 'chatter_wave_start_08.mp3', voiceId: 'VR6AewLTigWG4xSOukaG', text: "Contact. Everyone just... do something.", model: 'eleven_multilingual_v2' },

  // ── BOMBER SPAWN (5 lines) — when a bomber enters the field ───────────────
  { category: 'bomber_spawn', file: 'chatter_bomber_01.mp3', voiceId: 'ErXwobaYiN019PkySvjV', text: "Bombers on approach! Clear the path!", model: 'eleven_multilingual_v2' },
  { category: 'bomber_spawn', file: 'chatter_bomber_02.mp3', voiceId: 'yoZ06aMxZJJ28mfd3POQ', text: "Bomb run incoming! All units hold position!", model: 'eleven_multilingual_v2' },
  { category: 'bomber_spawn', file: 'chatter_bomber_03.mp3', voiceId: 'onwK4e9ZLuTAKqWW03F9', text: "Bomber squadron, you're clear to engage.", model: 'eleven_multilingual_v2' },
  { category: 'bomber_spawn', file: 'chatter_bomber_04.mp3', voiceId: 'onwK4e9ZLuTAKqWW03F9', text: "Target in range. Release on my mark.", model: 'eleven_multilingual_v2' },
  { category: 'bomber_spawn', file: 'chatter_bomber_05.mp3', voiceId: 'MF3mGyEYCl7XYWbV9V6O', text: "Payload armed. Everybody pray.", model: 'eleven_multilingual_v2' },

  // ── PLAYER HIT (6 lines) — enemy reacts when they land a hit ─────────────
  { category: 'player_hit', file: 'chatter_player_hit_01.mp3', voiceId: 'pNInz6obpgDQGcFmaJgB', text: "Direct hit! Keep up the pressure!", model: 'eleven_multilingual_v2' },
  { category: 'player_hit', file: 'chatter_player_hit_02.mp3', voiceId: 'pqHfZKP75CvOlQylNhV4', text: "We got him! See?! I told you we could do this!", model: 'eleven_multilingual_v2' },
  { category: 'player_hit', file: 'chatter_player_hit_03.mp3', voiceId: 'TxGEqnHWrfWFTfGW9XjX', text: "Hit confirmed! Someone tell my mum!", model: 'eleven_multilingual_v2' },
  { category: 'player_hit', file: 'chatter_player_hit_04.mp3', voiceId: 'SOYHLrjzK2X1ezoPC6cr', text: "He's taking damage! Don't stop now, don't blow it!", model: 'eleven_multilingual_v2' },
  { category: 'player_hit', file: 'chatter_player_hit_05.mp3', voiceId: 'XB0fDUnXU5powFXDhCwa', text: "He's bleeding out. Maintain fire.", model: 'eleven_multilingual_v2' },
  { category: 'player_hit', file: 'chatter_player_hit_06.mp3', voiceId: 'AZnzlk1XvdvUeBnXmlld', text: "Got him! Okay everyone stay calm, we're winning!", model: 'eleven_multilingual_v2' },

  // ── ENEMY DEATH (8 lines) — surviving enemies react to a teammate going down
  { category: 'enemy_death', file: 'chatter_death_01.mp3', voiceId: 'N2lVS1w4EtoT3dr4eOWO', text: "Unit down. ...He owed me twenty credits.", model: 'eleven_multilingual_v2' },
  { category: 'enemy_death', file: 'chatter_death_02.mp3', voiceId: 'VR6AewLTigWG4xSOukaG', text: "Tell my wife I love her! ...Wait, wrong radio channel.", model: 'eleven_multilingual_v2' },
  { category: 'enemy_death', file: 'chatter_death_03.mp3', voiceId: 'ErXwobaYiN019PkySvjV', text: "Johnson's gone. Nobody panic. I'm panicking, but nobody else.", model: 'eleven_multilingual_v2' },
  { category: 'enemy_death', file: 'chatter_death_04.mp3', voiceId: 'yoZ06aMxZJJ28mfd3POQ', text: "Man down! ...He always said this would happen.", model: 'eleven_multilingual_v2' },
  { category: 'enemy_death', file: 'chatter_death_05.mp3', voiceId: 'onwK4e9ZLuTAKqWW03F9', text: "We lost Henderson. Henderson, if you can hear this, you're fired.", model: 'eleven_multilingual_v2' },
  { category: 'enemy_death', file: 'chatter_death_06.mp3', voiceId: 'ErXwobaYiN019PkySvjV', text: "Another one down. This is NOT what the recruitment poster showed.", model: 'eleven_multilingual_v2' },
  { category: 'enemy_death', file: 'chatter_death_07.mp3', voiceId: 'VR6AewLTigWG4xSOukaG', text: "Soldier eliminated. He died doing what he loved: screaming.", model: 'eleven_multilingual_v2' },
  { category: 'enemy_death', file: 'chatter_death_08.mp3', voiceId: 'onwK4e9ZLuTAKqWW03F9', text: "Unit lost. Moment of silence... okay that's enough, keep shooting.", model: 'eleven_multilingual_v2' },

  // ── WAVE CLEAR (7 lines) — player survives wave, survivors react ──────────
  { category: 'wave_clear', file: 'chatter_wave_clear_01.mp3', voiceId: 'MF3mGyEYCl7XYWbV9V6O', text: "Impossible... fall back!", model: 'eleven_multilingual_v2' },
  { category: 'wave_clear', file: 'chatter_wave_clear_02.mp3', voiceId: 'z9fAnlkpzviPz146aGWa', text: "Squad's gone. I'm calling it in.", model: 'eleven_multilingual_v2' },
  { category: 'wave_clear', file: 'chatter_wave_clear_03.mp3', voiceId: 'pNInz6obpgDQGcFmaJgB', text: "He got all of them. ALL of them. I'm going home.", model: 'eleven_multilingual_v2' },
  { category: 'wave_clear', file: 'chatter_wave_clear_04.mp3', voiceId: 'pqHfZKP75CvOlQylNhV4', text: "Abort! Abort! I have a family! A pet! A sourdough starter!", model: 'eleven_multilingual_v2' },
  { category: 'wave_clear', file: 'chatter_wave_clear_05.mp3', voiceId: 'TxGEqnHWrfWFTfGW9XjX', text: "Command, we have a situation. The situation is him.", model: 'eleven_multilingual_v2' },
  { category: 'wave_clear', file: 'chatter_wave_clear_06.mp3', voiceId: 'SOYHLrjzK2X1ezoPC6cr', text: "Full retreat! And I mean FULL. I'm halfway to the ship already.", model: 'eleven_multilingual_v2' },
  { category: 'wave_clear', file: 'chatter_wave_clear_07.mp3', voiceId: 'XB0fDUnXU5powFXDhCwa', text: "Everyone's dead. I'm not dying here. I don't even like this planet.", model: 'eleven_multilingual_v2' },

  // ── PLAYER KILLED (7 lines) — player dies, enemies react ──────────────────
  { category: 'player_killed', file: 'chatter_player_killed_01.mp3', voiceId: 'AZnzlk1XvdvUeBnXmlld', text: "Target down. See? Told you he was mortal.", model: 'eleven_multilingual_v2' },
  { category: 'player_killed', file: 'chatter_player_killed_02.mp3', voiceId: 'N2lVS1w4EtoT3dr4eOWO', text: "He's gone. Hm. Easier than expected. Don't tell command I said that.", model: 'eleven_multilingual_v2' },
  { category: 'player_killed', file: 'chatter_player_killed_03.mp3', voiceId: 'VR6AewLTigWG4xSOukaG', text: "Got him! And it only took... let's not count.", model: 'eleven_multilingual_v2' },
  { category: 'player_killed', file: 'chatter_player_killed_04.mp3', voiceId: 'ErXwobaYiN019PkySvjV', text: "Hostile eliminated. Someone update the scoreboard. And the tombstone.", model: 'eleven_multilingual_v2' },
  { category: 'player_killed', file: 'chatter_player_killed_05.mp3', voiceId: 'yoZ06aMxZJJ28mfd3POQ', text: "He's down! I can't believe that worked!", model: 'eleven_multilingual_v2' },
  { category: 'player_killed', file: 'chatter_player_killed_06.mp3', voiceId: 'onwK4e9ZLuTAKqWW03F9', text: "Ha! Saw that coming from a mile away!", model: 'eleven_multilingual_v2' },
  { category: 'player_killed', file: 'chatter_player_killed_07.mp3', voiceId: 'ErXwobaYiN019PkySvjV', text: "All clear. Everyone act like we had it under control the whole time.", model: 'eleven_multilingual_v2' },

  // ── KILL STREAK (20 lines) — player on a rampage, fires every 5 kills ─────
  { category: 'kill_streak', file: 'chatter_streak_01.mp3',  voiceId: 'N2lVS1w4EtoT3dr4eOWO', text: "Bruh.", model: 'eleven_multilingual_v2' },
  { category: 'kill_streak', file: 'chatter_streak_02.mp3',  voiceId: 'VR6AewLTigWG4xSOukaG', text: "Dude is rampaging!", model: 'eleven_multilingual_v2' },
  { category: 'kill_streak', file: 'chatter_streak_03.mp3',  voiceId: 'ErXwobaYiN019PkySvjV', text: "Wait — he's on a killing spree!", model: 'eleven_multilingual_v2' },
  { category: 'kill_streak', file: 'chatter_streak_04.mp3',  voiceId: 'yoZ06aMxZJJ28mfd3POQ', text: "He's cracked, bro. Absolutely cracked.", model: 'eleven_multilingual_v2' },
  { category: 'kill_streak', file: 'chatter_streak_05.mp3',  voiceId: 'onwK4e9ZLuTAKqWW03F9', text: "Somebody PLEASE stop this man.", model: 'eleven_multilingual_v2' },
  { category: 'kill_streak', file: 'chatter_streak_06.mp3',  voiceId: 'ErXwobaYiN019PkySvjV', text: "He's not even trying!", model: 'eleven_multilingual_v2' },
  { category: 'kill_streak', file: 'chatter_streak_07.mp3',  voiceId: 'VR6AewLTigWG4xSOukaG', text: "This is embarrassing. This is genuinely embarrassing.", model: 'eleven_multilingual_v2' },
  { category: 'kill_streak', file: 'chatter_streak_08.mp3',  voiceId: 'onwK4e9ZLuTAKqWW03F9', text: "Nope. I'm done. I quit.", model: 'eleven_multilingual_v2' },
  { category: 'kill_streak', file: 'chatter_streak_09.mp3',  voiceId: 'MF3mGyEYCl7XYWbV9V6O', text: "Command, are you SEEING this?!", model: 'eleven_multilingual_v2' },
  { category: 'kill_streak', file: 'chatter_streak_10.mp3',  voiceId: 'z9fAnlkpzviPz146aGWa', text: "He just walked through the entire squad. The ENTIRE squad.", model: 'eleven_multilingual_v2' },
  { category: 'kill_streak', file: 'chatter_streak_11.mp3',  voiceId: 'pNInz6obpgDQGcFmaJgB', text: "How is he even— what is— HOW?!", model: 'eleven_multilingual_v2' },
  { category: 'kill_streak', file: 'chatter_streak_12.mp3',  voiceId: 'pqHfZKP75CvOlQylNhV4', text: "I went to the academy for THIS?", model: 'eleven_multilingual_v2' },
  { category: 'kill_streak', file: 'chatter_streak_13.mp3',  voiceId: 'TxGEqnHWrfWFTfGW9XjX', text: "He's built different and I hate it.", model: 'eleven_multilingual_v2' },
  { category: 'kill_streak', file: 'chatter_streak_14.mp3',  voiceId: 'SOYHLrjzK2X1ezoPC6cr', text: "Someone tell him to CHILL.", model: 'eleven_multilingual_v2' },
  { category: 'kill_streak', file: 'chatter_streak_15.mp3',  voiceId: 'XB0fDUnXU5powFXDhCwa', text: "I have never in my life— okay I'm leaving.", model: 'eleven_multilingual_v2' },
  { category: 'kill_streak', file: 'chatter_streak_16.mp3',  voiceId: 'AZnzlk1XvdvUeBnXmlld', text: "He's doing the thing again. The THING.", model: 'eleven_multilingual_v2' },
  { category: 'kill_streak', file: 'chatter_streak_17.mp3',  voiceId: 'N2lVS1w4EtoT3dr4eOWO', text: "This guy does NOT stop.", model: 'eleven_multilingual_v2' },
  { category: 'kill_streak', file: 'chatter_streak_18.mp3',  voiceId: 'VR6AewLTigWG4xSOukaG', text: "My whole unit gone in like... twelve seconds? Fifteen tops.", model: 'eleven_multilingual_v2' },
  { category: 'kill_streak', file: 'chatter_streak_19.mp3',  voiceId: 'ErXwobaYiN019PkySvjV', text: "Is he laughing?! Is he LAUGHING at us?!", model: 'eleven_multilingual_v2' },
  { category: 'kill_streak', file: 'chatter_streak_20.mp3',  voiceId: 'yoZ06aMxZJJ28mfd3POQ', text: "Command said send one squad. Command was WRONG.", model: 'eleven_multilingual_v2' },

  // ── BOSS ENTRY (7 lines) — boss mocks the player on spawn ─────────────────
  // All boss lines use Clyde voice (2EiwWnXFnvU5JabPnv8n) — single dedicated voice
  { category: 'boss_entry', file: 'chatter_boss_entry_01.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "Oh. It's you. I was expecting... more.", model: 'eleven_multilingual_v2' },
  { category: 'boss_entry', file: 'chatter_boss_entry_02.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "Really? They sent YOU? One ship?", model: 'eleven_multilingual_v2' },
  { category: 'boss_entry', file: 'chatter_boss_entry_03.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "I've been waiting here for a worthy opponent. Still waiting.", model: 'eleven_multilingual_v2' },
  { category: 'boss_entry', file: 'chatter_boss_entry_04.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "Look at that little ship. Look at it.", model: 'eleven_multilingual_v2' },
  { category: 'boss_entry', file: 'chatter_boss_entry_05.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "I almost feel bad. Almost.", model: 'eleven_multilingual_v2' },
  { category: 'boss_entry', file: 'chatter_boss_entry_06.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "You came all this way for THIS? Brave. Stupid, but brave.", model: 'eleven_multilingual_v2' },
  { category: 'boss_entry', file: 'chatter_boss_entry_07.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "I've destroyed fleets, child. What exactly is your plan here?", model: 'eleven_multilingual_v2' },

  // ── BOSS 75% HP (6 lines) — still contemptuous, barely paying attention ───
  { category: 'boss_75', file: 'chatter_boss_75_01.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "Still alive. Hm. Points for persistence, I suppose.", model: 'eleven_multilingual_v2' },
  { category: 'boss_75', file: 'chatter_boss_75_02.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "You're tickling me. Is that intentional?", model: 'eleven_multilingual_v2' },
  { category: 'boss_75', file: 'chatter_boss_75_03.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "I've had worse from training simulations.", model: 'eleven_multilingual_v2' },
  { category: 'boss_75', file: 'chatter_boss_75_04.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "Keep shooting. I could use the practice.", model: 'eleven_multilingual_v2' },
  { category: 'boss_75', file: 'chatter_boss_75_05.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "Oh you're actually trying. That's... adorable.", model: 'eleven_multilingual_v2' },
  { category: 'boss_75', file: 'chatter_boss_75_06.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "My grandmother fires faster than that. She's been dead thirty years.", model: 'eleven_multilingual_v2' },

  // ── BOSS 50% HP (5 lines) — first real acknowledgement ────────────────────
  { category: 'boss_50', file: 'chatter_boss_50_01.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "Alright. You have my attention. Briefly.", model: 'eleven_multilingual_v2' },
  { category: 'boss_50', file: 'chatter_boss_50_02.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "I'll admit — I didn't expect you to still be here.", model: 'eleven_multilingual_v2' },
  { category: 'boss_50', file: 'chatter_boss_50_03.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "You're annoying. I don't often get annoyed. Congratulations.", model: 'eleven_multilingual_v2' },
  { category: 'boss_50', file: 'chatter_boss_50_04.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "That one I felt. Don't let it go to your head.", model: 'eleven_multilingual_v2' },
  { category: 'boss_50', file: 'chatter_boss_50_05.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "Fine. I'll stop holding back. A little.", model: 'eleven_multilingual_v2' },

  // ── BOSS PHASE 1 REGEN / 25% HP (5 lines) — boss LOVES this, been waiting ─
  { category: 'boss_phase1_regen', file: 'chatter_boss_regen_01.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "Oh... oh yes. There it is. You have NO idea what you just did.", model: 'eleven_multilingual_v2' },
  { category: 'boss_phase1_regen', file: 'chatter_boss_regen_02.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "Yes. YES. Keep hitting me. You're doing me a favour.", model: 'eleven_multilingual_v2' },
  { category: 'boss_phase1_regen', file: 'chatter_boss_regen_03.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "You think you're winning. I love that. I genuinely love that.", model: 'eleven_multilingual_v2' },
  { category: 'boss_phase1_regen', file: 'chatter_boss_regen_04.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "This is the part where most pilots stop shooting. Keep going. Please.", model: 'eleven_multilingual_v2' },
  { category: 'boss_phase1_regen', file: 'chatter_boss_regen_05.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "You feel that? That pressure building? That's not fear. That's anticipation.", model: 'eleven_multilingual_v2' },

  // ── BOSS PHASE 2 ENTRY (8 lines) — transformed: horns, flame eyes ─────────
  { category: 'boss_phase2_entry', file: 'chatter_boss_p2_01.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "There it is. Do you see the flames? That's not a trick.", model: 'eleven_multilingual_v2' },
  { category: 'boss_phase2_entry', file: 'chatter_boss_p2_02.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "Feel the heat yet? Good. That means you're close enough.", model: 'eleven_multilingual_v2' },
  { category: 'boss_phase2_entry', file: 'chatter_boss_p2_03.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "You wanted a real fight. I hope you mean that.", model: 'eleven_multilingual_v2' },
  { category: 'boss_phase2_entry', file: 'chatter_boss_p2_04.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "Look at me. LOOK at me. THIS is what you woke up.", model: 'eleven_multilingual_v2' },
  { category: 'boss_phase2_entry', file: 'chatter_boss_p2_05.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "I've been waiting for someone worth doing this for. Thank you.", model: 'eleven_multilingual_v2' },
  { category: 'boss_phase2_entry', file: 'chatter_boss_p2_06.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "The horns aren't decorative, by the way.", model: 'eleven_multilingual_v2' },
  { category: 'boss_phase2_entry', file: 'chatter_boss_p2_07.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "Every commander I've faced turned back at this moment. Wise men.", model: 'eleven_multilingual_v2' },
  { category: 'boss_phase2_entry', file: 'chatter_boss_p2_08.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "You're scared. That's correct. That's the right response.", model: 'eleven_multilingual_v2' },

  // ── BOSS PHASE 2 at 25% HP (7 lines) — disbelief, even THIS isn't enough ──
  { category: 'boss_phase2_25', file: 'chatter_boss_p2_25_01.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "No. No no no. Even NOW?", model: 'eleven_multilingual_v2' },
  { category: 'boss_phase2_25', file: 'chatter_boss_p2_25_02.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "I have horns. I have FIRE. What does it take?!", model: 'eleven_multilingual_v2' },
  { category: 'boss_phase2_25', file: 'chatter_boss_p2_25_03.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "You can see the flames, right? On my face? Still not enough for you?", model: 'eleven_multilingual_v2' },
  { category: 'boss_phase2_25', file: 'chatter_boss_p2_25_04.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "In thirty years nobody has pushed me this far. Nobody.", model: 'eleven_multilingual_v2' },
  { category: 'boss_phase2_25', file: 'chatter_boss_p2_25_05.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "I respect this. I hate that I respect this, but I do.", model: 'eleven_multilingual_v2' },
  { category: 'boss_phase2_25', file: 'chatter_boss_p2_25_06.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "Command is never going to believe this report.", model: 'eleven_multilingual_v2' },
  { category: 'boss_phase2_25', file: 'chatter_boss_p2_25_07.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "I transformed for you. Do you understand how rarely I do that?", model: 'eleven_multilingual_v2' },

  // ── BOSS DEATH (4 lines) ────────────────────────────────────────────────────
  { category: 'boss_death', file: 'chatter_boss_death_01.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "Tell them... tell them I fought with honour. ...And that I want a statue.", model: 'eleven_multilingual_v2' },
  { category: 'boss_death', file: 'chatter_boss_death_02.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "This is not— I had HORNS. I had FIRE. How did you—", model: 'eleven_multilingual_v2' },
  { category: 'boss_death', file: 'chatter_boss_death_03.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "Well played. I mean that. Genuinely. ...I still want that statue.", model: 'eleven_multilingual_v2' },
  { category: 'boss_death', file: 'chatter_boss_death_04.mp3', voiceId: '2EiwWnXFnvU5JabPnv8n', text: "Thirty years. Thirty years and it ends like this. To ONE ship.", model: 'eleven_multilingual_v2' },

];

// ── Ship Computer Lines (Rachel voice — one per unique upgrade name) ─────────
// Rachel voice ID: 21m00Tcm4TlvDq8ikWAM
// Generated from UPGRADES array in src/config/upgrades.js (deduplicated by name)
const RACHEL_VOICE_ID = '21m00Tcm4TlvDq8ikWAM';

const UPGRADE_NAMES = [
  'Thruster Tweak', 'Targeting Lens', 'Reactor Tick', 'Gravity Coil',
  'Hull Patch', 'Lucky Charm', 'Dual Burner', 'Overcharged Cell',
  'Combat Stims', 'Micro Shield', 'Lucky Stars', 'Ion Refractor',
  'Warp Boosters', 'Max HP Upgrade', 'Spread Cannon', 'Rear Guard',
  'Plasma Burst', 'Seeker Drone', 'Chrono Capacitor', 'Void Shield',
  'Nebula Rounds', 'Targeting AI', 'Twin Laser Array', 'Orbital Cannon',
  'Black Hole Grenade', 'Quantum Phase', 'Crit Cascade', 'Dark Matter Core',
  'Pulsar Shield', 'Warp Strike', 'Event Horizon', 'Photon Devastator',
  'Undying Protocol', 'Bullet Storm', 'Singularity Engine', 'Death Nova',
  'COSMIC REBIRTH', 'SUPERNOVA FORM', 'GOD MODE CORE', 'GALACTIC ARSENAL',
];

const COMPUTER_LINES = UPGRADE_NAMES.map((name) => {
  const sanitized = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/, '');
  return {
    category: 'ship_computer',
    file: `computer_${sanitized}.mp3`,
    voiceId: RACHEL_VOICE_ID,
    text: `${name} active.`,
    model: 'eleven_multilingual_v2',
  };
});

// ── Voice settings ───────────────────────────────────────────────────────────
const CHATTER_SETTINGS = { stability: 0.2, similarity_boost: 0.8, style: 0.65, use_speaker_boost: true };
const COMPUTER_SETTINGS = { stability: 0.8, similarity_boost: 0.85, style: 0.0, speed: 0.9 };

// ── API helpers ──────────────────────────────────────────────────────────────
async function generateSFX({ file, prompt, duration }) {
  const outPath = resolve(SFX_DIR, file);
  if (existsSync(outPath)) {
    console.log(`  (skipped — already exists) ${file}`);
    return { ok: true, skipped: true };
  }
  try {
    const url = 'https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128';
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'xi-api-key': API_KEY },
      body: JSON.stringify({ text: prompt, duration_seconds: duration, prompt_influence: 0.5 }),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`HTTP ${res.status}: ${body}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    await writeFile(outPath, buf);
    console.log(`  ✓ ${file} (${(buf.length / 1024).toFixed(1)} KB)`);
    return { ok: true };
  } catch (err) {
    console.error(`  ✗ ${file}: ${err.message}`);
    return { ok: false };
  }
}

async function generateTTS({ file, voiceId, text, model, category }) {
  const outPath = resolve(VOICE_DIR, file);
  if (existsSync(outPath)) {
    console.log(`  (skipped — already exists) ${file}`);
    return { ok: true, skipped: true };
  }
  try {
    const isComputer = category === 'ship_computer';
    const settings = isComputer ? COMPUTER_SETTINGS : CHATTER_SETTINGS;
    const url = `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`;
    const body = {
      text,
      model_id: model,
      voice_settings: settings,
    };
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'xi-api-key': API_KEY },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const responseBody = await res.text();
      throw new Error(`HTTP ${res.status}: ${responseBody}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    await writeFile(outPath, buf);
    console.log(`  ✓ ${file} (${(buf.length / 1024).toFixed(1)} KB)`);
    return { ok: true };
  } catch (err) {
    console.error(`  ✗ ${file}: ${err.message}`);
    return { ok: false };
  }
}

// ── Dry-run: print voice script ──────────────────────────────────────────────
function printVoiceScript() {
  console.log('\n========== VOICE SCRIPT ==========\n');

  // Group chatter by category
  const categories = {};
  for (const line of VOICE_SCRIPT) {
    if (!categories[line.category]) categories[line.category] = [];
    categories[line.category].push(line);
  }

  for (const [cat, lines] of Object.entries(categories)) {
    console.log(`\n-- ${cat.toUpperCase()} (${lines.length} lines) --`);
    for (const line of lines) {
      console.log(`  [${line.file}] "${line.text}"`);
    }
  }

  console.log(`\n-- SHIP_COMPUTER (${COMPUTER_LINES.length} lines) --`);
  for (const line of COMPUTER_LINES) {
    console.log(`  [${line.file}] "${line.text}"`);
  }

  console.log('\n========== SFX FILES ==========\n');
  for (const sfx of SFX_DEFINITIONS) {
    console.log(`  assets/audio/sfx/${sfx.file}`);
    console.log(`    prompt: "${sfx.prompt}" (${sfx.duration}s)`);
  }

  const totalVoice = VOICE_SCRIPT.length + COMPUTER_LINES.length;
  console.log(`\nTotals:`);
  console.log(`  SFX:          ${SFX_DEFINITIONS.length} files -> assets/audio/sfx/`);
  console.log(`  Chatter:      ${VOICE_SCRIPT.length} lines -> assets/audio/voice/`);
  console.log(`  Ship computer: ${COMPUTER_LINES.length} lines -> assets/audio/voice/`);
  console.log(`  Voice total:  ${totalVoice} files`);
  console.log(`  Grand total:  ${SFX_DEFINITIONS.length + totalVoice} files\n`);
}

// ── Interactive prompt ───────────────────────────────────────────────────────
function askToContinue() {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    rl.question('\nProceed with voice generation? [y/N] ', (answer) => {
      rl.close();
      resolve(answer.trim().toLowerCase() === 'y');
    });
  });
}

// ── Music slot documentation ─────────────────────────────────────────────────
function printMusicSlots() {
  console.log('\n========== MUSIC SLOTS ==========');
  console.log('Place these in assets/audio/music/ (user supplies Suno-generated .mp3 files):');
  console.log('  menu.mp3          — Main menu track (atmospheric/moody)');
  console.log('  early_zone.mp3    — Early waves 1-3 (lower intensity)');
  console.log('  mid_zone.mp3      — Mid waves 4-7 (building intensity)');
  console.log('  intense_zone.mp3  — Late waves 8+ (high energy)');
  console.log('  boss_battle.mp3   — Boss encounter (dedicated boss music)');
  console.log('  victory.mp3       — Boss defeated / results screen');
  console.log('');
}

// ── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  console.log('Star Assault — Phase 5 Audio Generator');
  console.log('=======================================');

  if (DRY_RUN) {
    console.log('DRY RUN — no API calls will be made.\n');
    printVoiceScript();
    printMusicSlots();
    return;
  }

  // Create output directories
  await mkdir(SFX_DIR, { recursive: true });
  await mkdir(VOICE_DIR, { recursive: true });

  // ── Step 1: Generate SFX ──────────────────────────────────────────────────
  console.log(`\nGenerating ${SFX_DEFINITIONS.length} SFX files -> assets/audio/sfx/\n`);
  let sfxOk = 0;
  for (const sfx of SFX_DEFINITIONS) {
    const result = await generateSFX(sfx);
    if (result.ok) sfxOk++;
    await sleep(200);
  }
  console.log(`\nSFX complete: ${sfxOk}/${SFX_DEFINITIONS.length} files generated.`);

  // ── Step 2: Print voice script for review ─────────────────────────────────
  printVoiceScript();

  const proceed = AUTO_YES ? true : await askToContinue();
  if (!proceed) {
    console.log('Aborted. Run with --yes to skip this prompt.');
    process.exit(0);
  }

  // ── Step 3: Generate chatter voice lines ──────────────────────────────────
  console.log(`\nGenerating ${VOICE_SCRIPT.length} chatter voice lines -> assets/audio/voice/\n`);
  let chatterOk = 0;
  for (const line of VOICE_SCRIPT) {
    const result = await generateTTS(line);
    if (result.ok) chatterOk++;
    await sleep(200);
  }
  console.log(`\nChatter complete: ${chatterOk}/${VOICE_SCRIPT.length} lines generated.`);

  // ── Step 4: Generate ship computer lines ──────────────────────────────────
  console.log(`\nGenerating ${COMPUTER_LINES.length} ship computer lines -> assets/audio/voice/\n`);
  let computerOk = 0;
  for (const line of COMPUTER_LINES) {
    const result = await generateTTS(line);
    if (result.ok) computerOk++;
    await sleep(200);
  }
  console.log(`\nShip computer complete: ${computerOk}/${COMPUTER_LINES.length} lines generated.`);

  // ── Step 5: Print music slots ─────────────────────────────────────────────
  printMusicSlots();

  // ── Summary ───────────────────────────────────────────────────────────────
  const totalOk = sfxOk + chatterOk + computerOk;
  const totalFiles = SFX_DEFINITIONS.length + VOICE_SCRIPT.length + COMPUTER_LINES.length;
  console.log(`\n========== DONE ==========`);
  console.log(`Generated: ${totalOk}/${totalFiles} files`);
  console.log(`  SFX:          ${sfxOk}/${SFX_DEFINITIONS.length}`);
  console.log(`  Chatter:      ${chatterOk}/${VOICE_SCRIPT.length}`);
  console.log(`  Ship computer: ${computerOk}/${COMPUTER_LINES.length}`);
  if (totalOk < totalFiles) {
    console.log(`\n  ${totalFiles - totalOk} files failed — check errors above and rerun (skips existing files).`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
