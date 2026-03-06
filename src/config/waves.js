// Enemy type base stats for horde-survival mode.
// HP tuned for 3-shot-spread base gun at 10 damage/bullet:
//   grunt: 20HP — dies to 1 direct salvo (all 3 bullets hit) or 2 single bullets
//   zigzagger: 30HP — 2 salvos or ~3 bullets
//   diver: 40HP — 2-3 salvos
//   formation_leader: 80HP — shield absorbs first hit, then ~3-4 salvos
//   bomber: 100HP — tanky, meant to reach player if not focused
export const ENEMY_TYPES = {
  grunt: {
    faction: 'ufo',
    sprites: ['cp_ufo_ship_01', 'cp_ufo_ship_02'],
    speed: 90,
    hp: 20,
    fireRate: 3000,
    tint: null,
  },
  zigzagger: {
    faction: 'pirate',
    sprites: ['cp_pir_ship_01', 'cp_pir_ship_02'],
    speed: 110,
    hp: 30,
    fireRate: 5000,
    tint: 0x00ffff,
  },
  diver: {
    faction: 'pirate',
    sprites: ['cp_pir_ship_03', 'cp_pir_ship_04'],
    speed: 200,
    hp: 40,
    fireRate: 9999,
    tint: 0xff4444,
  },
  formation_leader: {
    faction: 'enemy',
    sprites: ['cp_enem_ship_01', 'cp_enem_ship_02'],
    speed: 70,
    hp: 80,
    fireRate: 4500,
    tint: 0xffff00,
    shield: 2,
  },
  bomber: {
    faction: 'enemy',
    sprites: ['cp_enem_ship_03', 'cp_enem_ship_04'],
    speed: 60,
    hp: 100,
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
    speed: 75,
    hp: 60,
    fireRate: 3500,
    tint: 0xff4444,
    shield: 1,
  },
  // Sentinel faction (yellow ships) — fast evasive, appears wave 9+
  sentinel: {
    faction: 'gold',
    sprites: ['cp_gold_ship_lv1', 'cp_gold_ship_lv2', 'cp_gold_ship_lv3'],
    speed: 150,
    hp: 35,
    fireRate: 2500,
    tint: 0xffdd00,
  },
};

// ── Phase 7 wave structure constants ─────────────────────────────────────────
export const WAVE_COUNT = 12;
export const BOSS_WAVES = [4, 8, 12];
export const SWARM_TRIGGER_MS = 30000;          // 30s into wave — SWARM INCOMING burst
export const CRESCENDO_START_MS = 50000;       // 50s into 75s wave
export const CRESCENDO_SPAWN_MULTIPLIER = 0.5; // halve the spawnInterval at crescendo
export const CLEAR_PAUSE_MS = 2500;            // between-wave pause duration
export const ANNOUNCE_DURATION_MS = 2000;      // Wave X text display time

// ── 12-wave arc config ────────────────────────────────────────────────────────
// Normal wave shape:
//   waveNum, duration (always 75000), spawnInterval, minAlive,
//   enemies (weighted pool), hpMultiplier, contactRusherRatio
//
// Boss wave shape:
//   waveNum, boss (key string), duration: 0, enemies: []

// Spawn density targets (Phase 14 density pass):
//   Wave 1 goal: 4-5 enemies — player has 1 weapon at L1, needs some breathing room
//   Wave 11 goal: ~50+ enemies, screen constantly full (player has 4-5 weapons by now)
export const WAVE_CONFIGS = [
  // ── Wave 1: Grunts only — gentle start ─────────────────────────────────────
  {
    waveNum: 1,
    duration: 75000,
    spawnInterval: 2500,
    minAlive: 4,
    hpMultiplier: 1.0,
    contactRusherRatio: 0.0,
    enemies: [
      { type: 'grunt', weight: 1 },
    ],
  },
  // ── Wave 2: Grunts — more pressure ────────────────────────────────────────
  {
    waveNum: 2,
    duration: 75000,
    spawnInterval: 2000,
    minAlive: 7,
    hpMultiplier: 1.1,
    contactRusherRatio: 0.0,
    enemies: [
      { type: 'grunt', weight: 1 },
    ],
  },
  // ── Wave 3: + Zigzaggers ──────────────────────────────────────────────────
  {
    waveNum: 3,
    duration: 75000,
    spawnInterval: 1600,
    minAlive: 12,
    hpMultiplier: 1.2,
    contactRusherRatio: 0.1,
    enemies: [
      { type: 'grunt', weight: 3 },
      { type: 'zigzagger', weight: 2 },
    ],
  },
  // ── Wave 4: boss_01 (Area Boss 1) ─────────────────────────────────────────
  {
    waveNum: 4,
    boss: 'boss_01',
    bossHP: 800,   // Matches AreaBoss._getConfig() maxHP for boss_01
    duration: 0,
    enemies: [],
  },
  // ── Wave 5: + Divers ──────────────────────────────────────────────────────
  {
    waveNum: 5,
    duration: 75000,
    spawnInterval: 1400,
    minAlive: 18,
    hpMultiplier: 1.5,
    contactRusherRatio: 0.15,
    enemies: [
      { type: 'grunt', weight: 3 },
      { type: 'zigzagger', weight: 2 },
      { type: 'diver', weight: 2 },
    ],
  },
  // ── Wave 6: + Formation Leaders ───────────────────────────────────────────
  {
    waveNum: 6,
    duration: 75000,
    spawnInterval: 1100,
    minAlive: 24,
    hpMultiplier: 2.0,
    contactRusherRatio: 0.2,
    enemies: [
      { type: 'grunt', weight: 3 },
      { type: 'zigzagger', weight: 2 },
      { type: 'diver', weight: 2 },
      { type: 'formation_leader', weight: 2 },
      { type: 'crimson', weight: 2 },
    ],
  },
  // ── Wave 7: + Bombers — all 5 types ──────────────────────────────────────
  {
    waveNum: 7,
    duration: 75000,
    spawnInterval: 900,
    minAlive: 30,
    hpMultiplier: 2.5,
    contactRusherRatio: 0.2,
    enemies: [
      { type: 'grunt', weight: 2 },
      { type: 'zigzagger', weight: 2 },
      { type: 'diver', weight: 2 },
      { type: 'formation_leader', weight: 2 },
      { type: 'bomber', weight: 2 },
      { type: 'crimson', weight: 2 },
    ],
  },
  // ── Wave 8: boss_02 (Area Boss 2) ─────────────────────────────────────────
  {
    waveNum: 8,
    boss: 'boss_02',
    bossHP: 1500,  // Matches AreaBoss._getConfig() maxHP for boss_02
    duration: 0,
    enemies: [],
  },
  // ── Wave 9: Leader + Bomber heavy ─────────────────────────────────────────
  {
    waveNum: 9,
    duration: 75000,
    spawnInterval: 650,
    minAlive: 35,
    hpMultiplier: 3.0,
    contactRusherRatio: 0.25,
    enemies: [
      { type: 'grunt', weight: 2 },
      { type: 'zigzagger', weight: 2 },
      { type: 'diver', weight: 2 },
      { type: 'formation_leader', weight: 3 },
      { type: 'bomber', weight: 3 },
      { type: 'crimson', weight: 2 },
      { type: 'sentinel', weight: 2 },
    ],
  },
  // ── Wave 10 ────────────────────────────────────────────────────────────────
  {
    waveNum: 10,
    duration: 75000,
    spawnInterval: 500,
    minAlive: 40,
    hpMultiplier: 3.5,
    contactRusherRatio: 0.25,
    enemies: [
      { type: 'grunt', weight: 2 },
      { type: 'zigzagger', weight: 2 },
      { type: 'diver', weight: 2 },
      { type: 'formation_leader', weight: 3 },
      { type: 'bomber', weight: 3 },
      { type: 'crimson', weight: 2 },
      { type: 'sentinel', weight: 2 },
    ],
  },
  // ── Wave 11: Max density ──────────────────────────────────────────────────
  {
    waveNum: 11,
    duration: 75000,
    spawnInterval: 400,
    minAlive: 50,
    hpMultiplier: 4.0,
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
  // ── Wave 12: boss_aax (Final Boss Alex) ───────────────────────────────────
  {
    waveNum: 12,
    boss: 'boss_aax',
    bossHP: 3000,  // Fix: AAXBoss was spawning with 0 HP (config.bossHP || 0 in WaveManager)
    duration: 0,
    enemies: [],
  },
];
