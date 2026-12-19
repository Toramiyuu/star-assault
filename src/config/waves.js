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
    hp: 15,
    fireRate: 3000,
    tint: null,
  },
  zigzagger: {
    faction: 'pirate',
    sprites: ['cp_pir_ship_01', 'cp_pir_ship_02'],
    speed: 160,           // ~67% of player — faster flanker, can cut off escape routes
    hp: 25,
    fireRate: 5000,
    tint: 0x00ffff,
  },
  diver: {
    faction: 'pirate',
    sprites: ['cp_pir_ship_03', 'cp_pir_ship_04'],
    speed: 210,           // ~88% of player — fast and scary but outrunnable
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

// ── Kill-count wave configs ────────────────────────────────────────────────
// Each normal wave defines an exact enemy roster (enemies: [{type, count}]).
// The WaveManager builds a shuffled pool from these counts and spawns them
// at spawnInterval intervals. The wave ends when the pool is exhausted AND
// getAliveCount() === 0 (all enemies killed).
//
// Credit totals (base only, not counting elite bonus 60 CR):
//   W1=400, W2=600, W3=800, W4(boss)=200, W5=990, W6=950, W7=1320,
//   W8(boss)=400, W9=1544, W10=1620, W11=1896
//
// Boss waves: enemies: [], bossCredit awarded on boss defeat.
export const WAVE_CONFIGS = [
  // ── Wave 1: 40 grunts — easy intro (400 CR) ──────────────────────────────
  {
    waveNum: 1,
    spawnInterval: 800,
    hpMultiplier: 1.0,
    contactRusherRatio: 0.0,
    enemies: [
      { type: 'grunt', count: 40 },
    ],
  },
  // ── Wave 2: + Zigzaggers (600 CR) ────────────────────────────────────────
  {
    waveNum: 2,
    spawnInterval: 650,
    hpMultiplier: 1.1,
    contactRusherRatio: 0.0,
    enemies: [
      { type: 'grunt',     count: 30 },  // 300 CR
      { type: 'zigzagger', count: 15 },  // 300 CR
    ],
  },
  // ── Wave 3: + Divers — density ramp (800 CR) ─────────────────────────────
  {
    waveNum: 3,
    spawnInterval: 600,
    hpMultiplier: 1.3,
    contactRusherRatio: 0.05,
    enemies: [
      { type: 'grunt',     count: 30 },  // 300 CR
      { type: 'zigzagger', count: 10 },  // 200 CR
      { type: 'diver',     count: 12 },  // 300 CR
    ],
  },
  // ── Wave 4: BOSS 1 (200 CR on defeat) ────────────────────────────────────
  {
    waveNum: 4,
    boss: 'boss_01',
    bossHP: 1400, // matches FiggyKunBoss.maxHP — entity value is authoritative; this field is informational
    bossCredit: 500, // boss rewards should exceed horde-wave credits (balance audit §7)

    enemies: [],
  },
  // ── Wave 5: + Formation Leaders — post-boss ramp (990 CR) ────────────────
  {
    waveNum: 5,
    spawnInterval: 550,
    hpMultiplier: 1.3,
    contactRusherRatio: 0.05,
    enemies: [
      { type: 'grunt',            count: 20 },  // 200 CR
      { type: 'zigzagger',        count: 15 },  // 300 CR
      { type: 'diver',            count: 10 },  // 250 CR
      { type: 'formation_leader', count:  6 },  // 240 CR
    ],
  },
  // ── Wave 6: + Crimson faction (950 CR) ───────────────────────────────────
  {
    waveNum: 6,
    spawnInterval: 500,
    hpMultiplier: 1.6,
    contactRusherRatio: 0.1,
    enemies: [
      { type: 'grunt',            count: 20 },  // 200 CR
      { type: 'zigzagger',        count: 10 },  // 200 CR
      { type: 'diver',            count:  8 },  // 200 CR
      { type: 'formation_leader', count:  5 },  // 200 CR
      { type: 'crimson',          count: 10 },  // 150 CR
    ],
  },
  // ── Wave 7: + Bombers — all core types (1320 CR) ─────────────────────────
  {
    waveNum: 7,
    spawnInterval: 400,
    hpMultiplier: 2.2,
    contactRusherRatio: 0.2,
    enemies: [
      { type: 'grunt',            count: 20 },  // 200 CR
      { type: 'zigzagger',        count: 14 },  // 280 CR
      { type: 'diver',            count: 10 },  // 250 CR
      { type: 'formation_leader', count:  5 },  // 200 CR
      { type: 'bomber',           count:  3 },  // 240 CR
      { type: 'crimson',          count: 10 },  // 150 CR
    ],
  },
  // ── Wave 8: BOSS 2 (400 CR on defeat) ────────────────────────────────────
  {
    waveNum: 8,
    boss: 'boss_02',
    bossHP: 8500, // was 1500 → TTK 10.8s; 8500 targets ~60s at ship lvl 4 avg 139 DPS
    bossCredit: 800, // boss > horde credits
    enemies: [],
  },
  // ── Wave 9: + Sentinels — full roster (1544 CR) ──────────────────────────
  {
    waveNum: 9,
    spawnInterval: 300,
    hpMultiplier: 2.8,
    contactRusherRatio: 0.25,
    enemies: [
      { type: 'grunt',            count: 25 },  // 250 CR
      { type: 'zigzagger',        count: 15 },  // 300 CR
      { type: 'diver',            count: 10 },  // 250 CR
      { type: 'formation_leader', count:  6 },  // 240 CR
      { type: 'bomber',           count:  3 },  // 240 CR
      { type: 'crimson',          count:  8 },  // 120 CR
      { type: 'sentinel',         count: 12 },  // 144 CR
    ],
  },
  // ── Wave 10: Peak horde (1620 CR) ────────────────────────────────────────
  {
    waveNum: 10,
    spawnInterval: 250,
    hpMultiplier: 3.2,
    contactRusherRatio: 0.25,
    enemies: [
      { type: 'grunt',            count: 25 },  // 250 CR
      { type: 'zigzagger',        count: 14 },  // 280 CR
      { type: 'diver',            count: 10 },  // 250 CR
      { type: 'formation_leader', count:  6 },  // 240 CR
      { type: 'bomber',           count:  3 },  // 240 CR
      { type: 'crimson',          count: 12 },  // 180 CR
      { type: 'sentinel',         count: 15 },  // 180 CR
    ],
  },
  // ── Wave 11: Max density — sea of enemies (1896 CR) ──────────────────────
  {
    waveNum: 11,
    spawnInterval: 200,
    hpMultiplier: 3.8,
    contactRusherRatio: 0.3,
    enemies: [
      { type: 'grunt',            count: 30 },  // 300 CR
      { type: 'zigzagger',        count: 15 },  // 300 CR
      { type: 'diver',            count: 10 },  // 250 CR
      { type: 'formation_leader', count:  8 },  // 320 CR
      { type: 'bomber',           count:  3 },  // 240 CR
      { type: 'crimson',          count: 14 },  // 210 CR
      { type: 'sentinel',         count: 23 },  // 276 CR
    ],
  },
  // ── Wave 12: FINAL BOSS ───────────────────────────────────────────────────
  {
    waveNum: 12,
    // Canonical story finale: Alex/AAX. Void Walker remains available through
    // the warp-rift encounter and dev tools, but is not the campaign ending.
    boss: 'boss_aax',
    bossHP: 25000, // was 2200 → TTK 9.1s; 25000 targets ~105s at ship lvl 6 avg 242 DPS (mid of 90-180s band)
    bossCredit: 1500, // final-boss economic peak
    enemies: [],
  },
];
