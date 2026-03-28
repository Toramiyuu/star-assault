// Enemy HP tuned so L1 weapons can 1-2 shot grunts (Survivor.io early-game feel).
// hpMultiplier on waves scales these up for late-game (×4.0 at wave 11).
//   grunt: 10HP — 1-shot fodder from most L1 weapons
//   zigzagger: 18HP — 1-2 hits
//   diver: 22HP — 2 hits
//   formation_leader: 35HP — tanky mini-elite, 3-4 hits
//   bomber: 45HP — must be focused
//   crimson: 25HP — 2-3 hits
//   sentinel: 15HP — fast, fragile
export const ENEMY_TYPES = {
  // Vampire Survivors / Survivor.io pacing:
  // - Player is ~20% faster than basic enemies (can kite, weave through gaps)
  // - Threat comes from VOLUME and SURROUNDING, not individual speed
  // - A few elite types match or exceed player speed (rare, scary)
  // - Player speed: 240px/s base
  grunt: {
    faction: 'ufo',
    sprites: ['cp_ufo_ship_01', 'cp_ufo_ship_02'],
    speed: 130,           // ~54% of player — slow horde fodder, threat is numbers
    hp: 10,
    fireRate: 3000,
    tint: null,
  },
  zigzagger: {
    faction: 'pirate',
    sprites: ['cp_pir_ship_01', 'cp_pir_ship_02'],
    speed: 160,           // ~67% of player — faster flanker, can cut off escape routes
    hp: 18,
    fireRate: 5000,
    tint: 0x00ffff,
  },
  diver: {
    faction: 'pirate',
    sprites: ['cp_pir_ship_03', 'cp_pir_ship_04'],
    speed: 280,           // faster than player — short lunge attack, real danger moments
    hp: 22,
    fireRate: 9999,
    tint: 0xff4444,
  },
  formation_leader: {
    faction: 'enemy',
    sprites: ['cp_enem_ship_01', 'cp_enem_ship_02', 'cp_enem_ship_05'],
    speed: 100,           // slow tank wall — you run around them, not from them
    hp: 35,
    fireRate: 4500,
    tint: 0xffff00,
    shield: 2,
  },
  bomber: {
    faction: 'enemy',
    sprites: ['cp_enem_ship_03', 'cp_enem_ship_04', 'cp_enem_ship_06'],
    speed: 90,            // slowest — threat is the explosion, not the chase
    hp: 45,
    fireRate: 9999,
    tint: 0xff6600,
    shield: 2,
    detonateRadius: 220,
    telegraphTime: 1200,
    aoeRadius: 180,
  },
  // Crimson faction (red ships) — tanky aggressive, appears wave 6+
  crimson: {
    faction: 'red',
    sprites: ['cp_red_ship_lv1', 'cp_red_ship_lv2', 'cp_red_ship_lv3'],
    speed: 150,           // ~63% of player — mid-speed, relentless, tanky
    hp: 25,
    fireRate: 3500,
    tint: 0xff4444,
    shield: 1,
  },
  // Sentinel faction (yellow ships) — fast evasive, appears wave 9+
  sentinel: {
    faction: 'gold',
    sprites: ['cp_gold_ship_lv1', 'cp_gold_ship_lv2', 'cp_gold_ship_lv3'],
    speed: 220,           // ~92% of player — barely outrunnable, forces engagement
    hp: 15,
    fireRate: 2500,
    tint: 0xffdd00,
  },
};

// ── Phase 7 wave structure constants ─────────────────────────────────────────
export const WAVE_COUNT = 12;
export const BOSS_WAVES = [4, 8, 12];
export const SWARM_TRIGGER_MS = 20000;          // 20s into wave — SWARM INCOMING burst (earlier = more horde feel)
export const CRESCENDO_START_MS = 50000;       // 50s into 75s wave
export const CRESCENDO_SPAWN_MULTIPLIER = 0.5; // halve the spawnInterval at crescendo
export const CLEAR_PAUSE_MS = 0;               // Survivor.io: seamless, no pause
export const ANNOUNCE_DURATION_MS = 0;         // Survivor.io: no wave announcements

// ── 12-wave arc config ────────────────────────────────────────────────────────
// Normal wave shape:
//   waveNum, duration (always 75000), spawnInterval, minAlive,
//   enemies (weighted pool), hpMultiplier, contactRusherRatio
//
// Boss wave shape:
//   waveNum, boss (key string), duration: 0, enemies: []

// Spawn density targets (Survivor.io parity):
//   Minute 0-1: 3-5 enemies, very gentle, grunts only
//   Minute 1-2: 8-15, zigzaggers trickle in
//   Minute 2-3: 15-25, divers appear, density building
//   Minute 3-4: 25-40, first elite types, horde feel
//   Minute 5: boss + enemies keep spawning (no clear-all)
//   Late game: 80-150+ enemies, screen is a sea of ships
//
//   minAliveStart → minAlive interpolates over wave duration.
//   spawnInterval also tightens over the wave (×1.5 at start → ×1.0 at end).
//
//   Boss waves are 1v1: duration 0, no enemy spawns. Clear all mobs first.
export const WAVE_CONFIGS = [
  // ── Wave 1: Grunts only — easy intro that ramps (0:00–0:45) ──────────────
  // VS/Survivor.io pacing: starts comfortable, builds to mild pressure by wave end
  {
    waveNum: 1,
    duration: 45000,
    spawnInterval: 800,       // moderate spawn rate — feels busy, not overwhelming
    minAliveStart: 5,         // 5 enemies on screen at start — gentle
    minAlive: 15,             // ramps to 15 by wave end — pressure building
    hpMultiplier: 1.0,
    contactRusherRatio: 0.0,
    enemies: [
      { type: 'grunt', weight: 1 },
    ],
  },
  // ── Wave 2: + Zigzaggers (0:45–1:30) ────────────────────────────────────
  // Dogs equivalent — faster enemy type, moderate density
  {
    waveNum: 2,
    duration: 45000,
    spawnInterval: 650,
    minAliveStart: 10,
    minAlive: 22,
    hpMultiplier: 1.1,
    contactRusherRatio: 0.0,
    enemies: [
      { type: 'grunt', weight: 4 },
      { type: 'zigzagger', weight: 1 },
    ],
  },
  // ── Wave 3: + Divers — density ramp (2:30–3:45) ──────────────────────────
  // First real pressure wave — screen starts feeling busy
  {
    waveNum: 3,
    duration: 75000,
    spawnInterval: 650,
    minAliveStart: 15,
    minAlive: 35,
    hpMultiplier: 1.3,
    contactRusherRatio: 0.05,
    enemies: [
      { type: 'grunt', weight: 4 },
      { type: 'zigzagger', weight: 2 },
      { type: 'diver', weight: 1 },
    ],
  },
  // ── Wave 4: BOSS 1 — 1v1 (clear all enemies first) ────────────────────────
  {
    waveNum: 4,
    boss: 'boss_01',
    bossHP: 800,
    duration: 0,
    enemies: [],
  },
  // ── Wave 5: + Formation Leaders — gentler post-boss ramp ─────────────────
  // Eased: slower spawn, fewer minAlive, lower HP mult, divers/leaders less common
  {
    waveNum: 5,
    duration: 75000,
    spawnInterval: 750,
    minAliveStart: 12,
    minAlive: 30,
    hpMultiplier: 1.3,
    contactRusherRatio: 0.05,
    enemies: [
      { type: 'grunt', weight: 5 },
      { type: 'zigzagger', weight: 2 },
      { type: 'diver', weight: 1 },
      { type: 'formation_leader', weight: 1 },
    ],
  },
  // ── Wave 6: + Crimson faction — horde density (eased slightly) ───────────
  {
    waveNum: 6,
    duration: 75000,
    spawnInterval: 550,
    minAliveStart: 20,
    minAlive: 45,
    hpMultiplier: 1.6,
    contactRusherRatio: 0.1,
    enemies: [
      { type: 'grunt', weight: 3 },
      { type: 'zigzagger', weight: 2 },
      { type: 'diver', weight: 2 },
      { type: 'formation_leader', weight: 1 },
      { type: 'crimson', weight: 2 },
    ],
  },
  // ── Wave 7: + Bombers — all core types, true horde ───────────────────────
  {
    waveNum: 7,
    duration: 75000,
    spawnInterval: 300,
    minAliveStart: 40,
    minAlive: 80,
    hpMultiplier: 2.2,
    contactRusherRatio: 0.2,
    enemies: [
      { type: 'grunt', weight: 2 },
      { type: 'zigzagger', weight: 2 },
      { type: 'diver', weight: 2 },
      { type: 'formation_leader', weight: 2 },
      { type: 'bomber', weight: 1 },
      { type: 'crimson', weight: 2 },
    ],
  },
  // ── Wave 8: BOSS 2 — 1v1 (clear all enemies first) ───────────────────────
  {
    waveNum: 8,
    boss: 'boss_02',
    bossHP: 1500,
    duration: 0,
    enemies: [],
  },
  // ── Wave 9: + Sentinels — full roster, density ramp ──────────────────────
  {
    waveNum: 9,
    duration: 75000,
    spawnInterval: 250,
    minAliveStart: 50,
    minAlive: 100,
    hpMultiplier: 2.8,
    contactRusherRatio: 0.25,
    enemies: [
      { type: 'grunt', weight: 2 },
      { type: 'zigzagger', weight: 2 },
      { type: 'diver', weight: 2 },
      { type: 'formation_leader', weight: 2 },
      { type: 'bomber', weight: 2 },
      { type: 'crimson', weight: 2 },
      { type: 'sentinel', weight: 2 },
    ],
  },
  // ── Wave 10: Peak horde ───────────────────────────────────────────────────
  {
    waveNum: 10,
    duration: 75000,
    spawnInterval: 200,
    minAliveStart: 60,
    minAlive: 120,
    hpMultiplier: 3.2,
    contactRusherRatio: 0.25,
    enemies: [
      { type: 'grunt', weight: 2 },
      { type: 'zigzagger', weight: 2 },
      { type: 'diver', weight: 2 },
      { type: 'formation_leader', weight: 3 },
      { type: 'bomber', weight: 2 },
      { type: 'crimson', weight: 2 },
      { type: 'sentinel', weight: 2 },
    ],
  },
  // ── Wave 11: Max density — sea of enemies ─────────────────────────────────
  {
    waveNum: 11,
    duration: 75000,
    spawnInterval: 180,
    minAliveStart: 80,
    minAlive: 150,
    hpMultiplier: 3.8,
    contactRusherRatio: 0.3,
    enemies: [
      { type: 'grunt', weight: 2 },
      { type: 'zigzagger', weight: 2 },
      { type: 'diver', weight: 2 },
      { type: 'formation_leader', weight: 3 },
      { type: 'bomber', weight: 3 },
      { type: 'crimson', weight: 3 },
      { type: 'sentinel', weight: 3 },
    ],
  },
  // ── Wave 12: FINAL BOSS — 1v1 (clear all enemies first) ────────────────
  {
    waveNum: 12,
    boss: 'boss_aax',
    bossHP: 3000,
    duration: 0,
    enemies: [],
  },
];
