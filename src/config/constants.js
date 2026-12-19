export const GAME = {
    WIDTH: 1920,
    HEIGHT: 1080,
    BACKGROUND_SCROLL_SPEED: 1,
};

export const APP_VERSION = '1.1.0-dev-figgygate';

// Open world dimensions — Phase 15 WORLD-01
// 10x viewport in each axis; player spawns at center
export const WORLD = {
    WIDTH: 19200,
    HEIGHT: 10800,
    CENTER_X: 9600,   // 19200 / 2
    CENTER_Y: 5400,   // 10800 / 2
};

export const PLAYER = {
    SPEED: 8,
    MAX_HP: 5,
    INVULNERABILITY_DURATION: 400,
    FIRE_RATE: 200,
    BULLET_SPEED: -800,
    // DAMAGE_CAP and DMG_MULT_CAP removed in Phase 10 (10-02).
    // Balance is now achieved through enemy HP scaling, not player stat clamping.
    // Enemy hpMultiplier curve (waves 9-11: 3.0x-4.0x) provides the challenge ceiling.
};

export const ENEMIES = {
    BASIC_SPEED: 150,
    BASIC_HP: 10,
    BASIC_FIRE_RATE: 2000,
    ELITE_SPEED: 200,
    ELITE_HP: 20,
    ELITE_FIRE_RATE: 1500,
    BULLET_SPEED: 280,
};

export const BOSSES = {
    HP_MULTIPLIER: 100,
    PHASE_THRESHOLDS: [0.66, 0.33],
};

export const SCORING = {
    BASIC_KILL: 100,
    ELITE_KILL: 250,
    BOSS_KILL_BASE: 1000,
    BOSS_KILL_WAVE_BONUS: 200,
    PERFECT_WAVE: 500,
    POWERUP_COLLECT: 50,
    MINE_DESTROY: 150,
    SURVIVAL_PER_SECOND: 10,
    ACCURACY_MIN_MULTIPLIER: 0.5,
    ACCURACY_MAX_MULTIPLIER: 1.5,
};

export const POWERUPS = {
    DROP_CHANCE: 0.15,
    RAPID_FIRE_DURATION: 8000,
    SPREAD_SHOT_DURATION: 8000,
    MISSILE_DURATION: 6000,
    SCORE_MULTI_DURATION: 10000,
};

// Totem system — risk/reward world-space interactive objects (Phase 20)
export const TOTEM = {
    COUNT_MIN: 8,
    COUNT_MAX: 12,
    ACTIVATION_RANGE: 200,       // px — player must be within this distance
    ACTIVATION_TIME_MS: 9000,    // 9 seconds to fully activate
    SPAWN_SURGE_MULTIPLIER: 3.0, // 3x enemy spawn rate during activation
    MIN_SPACING: 1500,           // minimum distance between totems
    MARGIN: 500,                 // distance from world edges
    PLACEMENT_ATTEMPTS: 50,      // rejection sampling limit per totem
    // Decay — gradual progress loss when player leaves range (~3s full drain)
    DECAY_DURATION_MS: 3000,         // full progress bar decays to zero in 3000ms
    // Visual
    OUTER_GLOW_RADIUS: 60,
    MID_GLOW_RADIUS: 35,
    CORE_RADIUS: 16,
    CENTER_RADIUS: 6,
    PROGRESS_BAR_WIDTH: 60,
    PROGRESS_BAR_HEIGHT: 6,
    PROGRESS_BAR_OFFSET_Y: -55,  // above totem center (raised for radius circle clearance)
    // Radius circle — semi-transparent ground indicator for activation range
    RADIUS_CIRCLE_ALPHA: 0.12,       // fill alpha for the activation radius circle
    RADIUS_CIRCLE_STROKE_ALPHA: 0.25,// stroke ring alpha at circle edge
    RADIUS_CIRCLE_STROKE_WIDTH: 2,   // stroke width in px
    // Sprite rendering (Phase 28-02)
    SPRITE_SCALE: 0.12,      // 768px * 0.12 ≈ 92px effective — reasonable world-space size
    SPRITE_DEPTH: 10,        // above radius circle (5), below progress bar (15)
    // Colors
    READY_COLOR: 0x00ffcc,
    ACTIVATING_COLOR: 0xffaa00,
    DECAY_COLOR: 0xff4444,           // red-orange "losing progress" indicator
    DORMANT_COLOR: 0x444444,
};

// Boss encounter system -- Phase 22 world-space spawning + camera zoom
export const BOSS_ENCOUNTER = {
    SPAWN_OFFSET: 400,          // px beyond camera viewport edge for boss spawn
    ZOOM_LEVEL: 0.85,           // camera zoom during boss fight
    ZOOM_IN_DURATION: 1000,     // ms to zoom out on boss spawn
    ZOOM_OUT_DURATION: 500,     // ms to zoom back on boss death
    ZOOM_EASE_IN: 'Sine.easeInOut',
    ZOOM_EASE_OUT: 'Sine.easeOut',
    WARNING_DURATION: 1500,     // ms -- matches the existing _spawnBossSequence delay
    WARNING_FLASH_COUNT: 3,     // number of pulse flashes
    WARNING_FLASH_DURATION: 200,// ms per flash half-cycle
    WARNING_ARROW_SIZE: 20,     // px -- triangle arrow dimensions
    WARNING_COLOR: 0xff4444,
    WARNING_TEXT_SIZE: '36px',
    WARNING_DEPTH: 200,         // above everything, below upgrade cards
    BULLET_CLEANUP_PAD: 300,    // px padding beyond camera.worldView for boss bullet cleanup
    DEBUG_CATEGORY: 'GAME',     // DebugLogger category for boss events
};

// Boss containment arena — Phase 29 ARENA-01 through ARENA-05
// Survivor.io-style ring that traps the player during boss encounters.
// At 0.85x zoom the viewport is ~2260x1270 world px;
// 900px radius = 1800px diameter fits comfortably with ring edges near viewport edges.
export const BOSS_ARENA = {
    RADIUS: 900,                // world px — large enough to fight in, small enough to feel contained
    WALL_THICKNESS: 8,          // px visual thickness of inner energy ring
    WALL_COLOR: 0xff4444,       // red energy wall
    WALL_ALPHA: 0.6,            // semi-transparent energy feel
    WALL_PULSE_SPEED: 0.003,    // sine wave speed for alpha pulsing
    WALL_GLOW_COLOR: 0xff2200,  // outer glow ring color
    WALL_GLOW_ALPHA: 0.25,
    WALL_GLOW_THICKNESS: 16,    // wider outer glow ring (px)
    DAMAGE_PER_SECOND: 15,      // damage rate when touching boundary — punishing but survivable
    DAMAGE_COOLDOWN: 500,       // ms between damage ticks to prevent instant death
    FORM_DURATION: 800,         // ms for ring to expand from 0 to full radius
    DISSOLVE_DURATION: 600,     // ms for ring to fade and shrink on boss death
    DEPTH: 8,                   // below player/enemies (10-12), above background (0-5)
    MINE_COUNT: 24,             // number of small "mine" dots around the ring perimeter
    MINE_RADIUS: 4,             // visual size of mine dots (px)
    MINE_COLOR: 0xff6600,       // orange mine dots
};

// Minimap HUD overlay — Phase 21 MAP-01 through MAP-05
// 16:9 aspect ratio (160x90) matches WORLD (19200x10800) — no distortion
export const MINIMAP = {
    WIDTH: 420,            // 50% larger for better navigation
    HEIGHT: 237,           // 16:9 ratio
    MARGIN: 12,            // snug to corner
    BG_COLOR: 0x0c1a2e,    // deep navy — explored areas are this color (visible against space)
    BG_ALPHA: 0.85,        // opaque enough to read clearly
    EXPLORED_COLOR: 0x1a3050, // slightly brighter than BG for revealed cells
    EXPLORED_ALPHA: 0.9,
    BORDER_COLOR: 0x44ddff,
    BORDER_ALPHA: 1.0,     // full brightness border — unmissable
    BORDER_WIDTH: 2,       // thicker border
    PLAYER_RADIUS: 6,      // big bright player dot
    PLAYER_COLOR: 0x00ff66, // vivid green
    PLAYER_GLOW_RADIUS: 10, // outer glow around player dot
    PLAYER_GLOW_ALPHA: 0.3,
    TOTEM_RADIUS: 5,
    BOSS_RADIUS: 6,
    BOSS_COLOR: 0xff4444,
    BOSS_PULSE_SPEED: 0.005,
    DEPTH: 95,

    // Fog of war
    FOG_CELL_SIZE: 400,
    FOG_COLOR: 0x000000,       // pure black fog
    FOG_ALPHA: 0.92,           // nearly opaque — unexplored is DARK, explored pops
    DISCOVERY_RANGE: 600,      // wider reveal radius
    LOOT_XP_COLOR: 0x44ffcc,
    LOOT_DROP_COLOR: 0xffaa00,
    LOOT_DOT_RADIUS: 2,
};

// Radar-style minimap — replaces rectangular minimap with circular radar display
export const RADAR = {
    DIAMETER: 180,
    MARGIN: 16,
    BG_ALPHA: 0.6,
    BG_COLOR: 0x0a1420,
    BORDER_COLOR: 0x44ddff,
    BORDER_WIDTH: 2,
    DEPTH: 95,

    // Range
    RANGE_CLOSE: 3000,        // zoomed-in radius from player (px)
    RANGE_FAR: Math.max(WORLD.WIDTH, WORLD.HEIGHT) / 2, // full map

    // Player
    PLAYER_RADIUS: 4,
    PLAYER_COLOR: 0xffffff,

    // Enemies
    ENEMY_COLOR: 0xff4444,
    ENEMY_DOT_RADIUS: 2,
    ENEMY_MAX_DOTS: 30,

    // Density glow
    DENSITY_SEGMENTS: 8,
    DENSITY_COLOR: 0xff2222,
    DENSITY_ALPHA_MAX: 0.5,

    // Landmarks
    TOTEM_READY_COLOR: 0x00ffcc,
    TOTEM_ACTIVE_COLOR: 0xffaa00,
    TOTEM_DORMANT_COLOR: 0x444444,
    STATION_COLOR: 0x4488ff,
    BOSS_COLOR: 0xff44aa,
    BOSS_RADIUS: 5,
    COMPANION_COLOR: 0x44ff44,
    BLACKBOX_COLOR: 0xffcc00,
    WARP_COLOR: 0x8844ff,
    GRAVITY_COLOR: 0x666688,
    BEACON_COLOR: 0x00ccff,
    DISTRESS_COLOR: 0xffcc00,
    SHRINE_RADIUS: 3,
    STRUCTURE_COLOR: 0x334455,

    // Performance
    UPDATE_INTERVAL: 3,       // update every N frames
    FOG_CELL_SIZE: 400,       // kept for exploration reward tracking
    DISCOVERY_RANGE: 600,
};

// Gravitational slingshot wells — Phase 32 System 1 (phase-c-prompt.md)
// Permanent world landmarks that curve player trajectory via gravity pull
export const GRAVITY_WELL = {
  COUNT_MIN: 8,
  COUNT_MAX: 12,
  MIN_SPACING: 2000,           // minimum distance between wells
  MIN_TOTEM_SPACING: 1200,     // minimum distance from any totem
  MARGIN: 800,                 // distance from world edges
  PLACEMENT_ATTEMPTS: 50,      // rejection sampling limit per well

  // Detection radii (GRAV-02)
  DETECTION_RADIUS: 400,       // gravity starts pulling
  SWEET_SPOT_MIN: 150,         // inner edge of slingshot zone
  SWEET_SPOT_MAX: 250,         // outer edge of slingshot zone
  COLLISION_RADIUS: 80,        // too close = damage

  // Physics
  PULL_STRENGTH: 120,          // base gravitational pull (px/s added per frame)
  PULL_STRENGTH_MAX: 250,      // max pull near collision zone
  COLLISION_DAMAGE: 2,         // damage dealt on collision (same as asteroid hit)

  // Visuals
  RING_COUNT: 3,               // number of concentric distortion rings
  RING_MAX_RADIUS: 350,        // outermost ring radius
  RING_MIN_RADIUS: 100,        // innermost ring radius
  RING_SPEED: 0.0008,          // ring pulse speed (radians/ms)
  GLOW_RADIUS: 60,             // central glow radius
  GLOW_COLOR: 0x4488ff,        // blue-ish glow
  RING_COLOR: 0x2266cc,        // ring tint
  PARTICLE_COUNT: 6,           // ambient particles being pulled inward per well
  PARTICLE_SPEED: 40,          // px/s inward pull speed for ambient particles

  // Sprite
  SPRITE_SCALE: 1.2,
  DEPTH: 5,                    // below player (10+), above background

  // Slingshot mechanic (GRAV-03, GRAV-04) — Plan 02
  SLINGSHOT: {
    SPEED_THRESHOLD_PCT: 0.5,    // 50% of base speed to activate slingshot
    DAMAGE_MULTIPLIER: 3.0,      // 3x weapon damage during slingshot
    EXIT_SPEED_MULTIPLIER: 2.0,  // 2x normal speed tangent launch
    EXIT_BOOST_DURATION: 2000,   // ms — speed boost decay time
    INVULN_GRACE_MS: 200,        // brief invulnerability after exiting sweet spot
  },
};

// Space structure flyover layer — large non-collidable world features
export const SPACE_STRUCTURE = {
  COUNT_MIN: 15,
  COUNT_MAX: 20,
  MARGIN: 600,
  PLACEMENT_ATTEMPTS: 30,
  MIN_SPACING: 800,
  GRAVITY_WELL_CLEARANCE: 500,
  TOTEM_CLEARANCE: 300,
  DEPTH: -1,       // below enemies (0) and player (10) — stations are ground-level
  SHADOW_DEPTH: -1.5,

  // Shadow caster
  SHADOW_OFFSET_X: 15,
  SHADOW_OFFSET_Y: 20,
  SHADOW_SCALE_PLAYER: 1.2,
  SHADOW_SCALE_BOSS: 1.5,
  SHADOW_SCALE_ENEMY: 0.8,
  SHADOW_ALPHA_PLAYER: 0.35,
  SHADOW_ALPHA_ENEMY: 0.25,
  SHADOW_POOL_MAX: 50,
  SHADOW_VIEWPORT_PAD: 200,

  // Radar minimap
  RADAR_COLOR: 0x334455,
  RADAR_ALPHA: 0.4,
};

// Ship debris crafting — Phase 33 System 2 (phase-c-prompt.md)
// Debris fragments from enemy kills and asteroid storms feed into drone assembly
export const DEBRIS = {
  SPAWN_CHANCE: 0.30,           // 30% chance per enemy kill
  MAGNET_RADIUS: 100,           // px — auto-collection distance
  PERSIST_TIME: 60000,          // ms — 60s before fade + despawn
  WORLD_CAP: 200,               // max fragments in world simultaneously
  DRONE_THRESHOLD: 15,          // same-type fragments to build a drone
  DRONE_MAX: 3,                 // max active drones
  DRONE_DURATION: 60000,        // ms — drone lifespan
  DRONE_ORBIT_RADIUS: 150,      // px — orbit distance from player
  DRONE_FIRE_INTERVAL_MIN: 1000,// ms — fastest fire rate
  DRONE_FIRE_INTERVAL_MAX: 2000,// ms — slowest fire rate
  FADE_DURATION: 1000,          // ms — fade-out animation before despawn
  SPRITE_SIZE: 12,              // px — debris fragment visual size
  ROTATION_SPEED: 0.5,          // radians/sec — gentle tumble rotation
};

// Environmental hazards — Phase 31 System 7 (phase-c-prompt.md)
// Damage values, durations, and entity caps for all hazard types
export const HAZARDS = {
  SOLAR_FLARE: {
    PLAYER_DAMAGE_PCT: 0.70,   // 70% of player max HP
    NORMAL_ENEMY_KILL: true,   // instant-kill normal enemies
    BOSS_DAMAGE_PCT: 0.30,     // 30% of boss max HP
    WARNING_DURATION: 5000,    // 5s countdown before sweep
    SWEEP_DURATION: 4000,      // 4s to cross full map
  },
  ASTEROID: {
    DAMAGE: 3,                 // per-hit damage to player (noticeable but not lethal)
    MAX_COUNT: 25,             // max simultaneous asteroids (entity budget)
    STORM_DURATION: 12000,     // 12s storm phase (longer for more density)
    SPAWN_COUNT: [18, 30],     // random range of total asteroids per storm (was 8-15, way too few)
  },
  EMP: {
    DISABLE_DURATION: 3000,    // 3s weapon disable
    WARNING_DURATION: 2000,    // 2s countdown
  },
  BLACK_HOLE: {
    RADIUS: 2000,              // px pull range
    DURATION: 12000,           // 12s active
    WARNING_DURATION: 5000,    // 5s countdown
    PULL_STRENGTH_BASE: 50,    // min pull force
    PULL_STRENGTH_MAX: 300,    // max pull force at center
  },
};

// Distress signal / escort events — Phase 35 System 6 (phase-c-prompt.md)
// NPC ships send distress signals; player protects during repair for companion reward
export const DISTRESS = {
  FIRST_EVENT_TIME: 90000,      // ~90s first distress signal
  INTERVAL_MIN: 180000,         // 3 min minimum between events
  INTERVAL_MAX: 240000,         // 4 min maximum between events
  MAX_EVENTS_PER_RUN: 6,        // max 5-6 events total
  NPC_DISTANCE_MIN: 2000,       // min spawn distance from player
  NPC_DISTANCE_MAX: 4000,       // max spawn distance from player
  ARRIVAL_WINDOW: 45000,        // 45s to reach NPC
  PROTECTION_DURATION: 30000,   // 30s protection phase
  PROTECTION_RADIUS: 500,       // px — must stay within
  ARRIVAL_RADIUS: 300,          // px — triggers protection phase
  NPC_MAX_HP: 200,              // NPC ship health
  SPAWN_MULTIPLIER: 3.0,        // 3x enemy spawn during protection
  HEALTH_BAR_WIDTH: 50,         // px
  HEALTH_BAR_HEIGHT: 5,         // px
  HEALTH_BAR_OFFSET_Y: -35,     // above NPC sprite
  NPC_SPRITE_SIZE: 32,          // procedural NPC ship size
  COMPANION_MAX: 3,             // max companions at once (shared with Plan 02)
};

// Beacon network / territory control — Phase 36 System 8 (phase-c-prompt.md)
// Players place beacons to create safe zones; 3 beacons form territory (Plan 02)
export const BEACON = {
  UNLOCK_LEVEL: 5,            // beacon placement unlocks at level 5
  EARN_INTERVAL: 3,           // earn 1 beacon every 3 levels
  MAX_BEACONS: 9,             // maximum 9 beacons per run
  ZONE_RADIUS: 200,           // individual beacon effect radius (px)
  SPAWN_REDUCTION: 0.30,      // 30% spawn rate reduction in zone
  DAMAGE_BOOST: 0.15,         // 15% weapon damage increase in zone
  BEACON_HP: 500,             // beacon health (used by Plan 02)
  TERRITORY_DISTANCE: 3000,   // max distance for territory connection (Plan 02)
  TERRITORY_XP_RATE: 1,       // XP per second in territory (Plan 02)
  TERRITORY_HP_REGEN: 0.333,  // HP per second in territory (1 HP / 3s, Plan 02)
  TURRET_FIRE_RATE: 1500,     // turret fire interval ms (Plan 02)
  TURRET_DAMAGE: 25,          // turret bullet damage (Plan 02)
  TURRET_RANGE: 300,          // turret targeting range px (Plan 02)
  REPAIR_DURATION: 5000,      // 5s to repair beacon (Plan 02)
  REPAIR_RADIUS: 100,         // must stand within 100px to repair (Plan 02)
  ENEMY_TARGET_WAVE: 10,      // enemies target beacons from wave 10+ (Plan 02)
  ENEMY_TARGET_CHANCE: 0.20,  // 20% of enemies target nearest beacon (Plan 02)
  SPRITE_SIZE: 24,            // procedural beacon sprite size
  PULSE_SPEED: 0.003,         // radius pulse animation speed
  LIGHT_BEAM_HEIGHT: 60,      // upward light beam height
  MIN_SPACING: 150,           // minimum distance between beacons (anti-stack)
};

// Shield surfing / ramming — Phase 34 System 5 (phase-c-prompt.md)
// Turns the ship's shield into an offensive weapon with a 5-level upgrade path.
// L1 passive block, L2 contact damage, L3 size+knockback, L4+ ram (Plan 02).
export const SHIELD_SURF = {
  LEVELS: 5,                           // max upgrade level
  BASE_RADIUS: 40,                     // L1 shield arc radius in pixels
  L3_RADIUS_MULT: 1.5,                // 50% larger at L3+
  CONTACT_DAMAGE_MULT: 0.5,           // L2: 50% of base weapon damage
  KNOCKBACK_FORCE: 300,               // L3: knockback velocity on contact (px/s)
  CONTACT_COOLDOWN: 500,              // ms between contact damage ticks per enemy
  RAM_SPEED_THRESHOLD: 0.8,           // 80% of max speed to trigger ram
  RAM_DAMAGE_MULT: 3.0,               // 3x damage during ram
  RAM_CHAIN_MAX: 20,                  // enemies per charge before cooldown
  RAM_COOLDOWN: 3000,                 // ms cooldown after 20-chain
  L5_SHOCKWAVE_RADIUS: 200,           // AoE radius on ram impact at L5
  SHIELD_ARC_ANGLE: Math.PI * 0.6,    // front-facing arc, ~108 degrees
  GLOW_COLORS: [
    0x44ccff,  // L1 — cool cyan
    0x44ffcc,  // L2 — green-cyan
    0x88ffaa,  // L3 — bright green
    0xffaa44,  // L4 — amber
    0xff6644,  // L5 — hot orange-red
  ],
  DEPTH: 155,                          // above player, below HUD
  STALE_CLEANUP_INTERVAL: 2000,       // ms between contact cooldown map cleanup passes
};

// Pocket dimension (warp rift interior) — Phase 37 Plan 02 (phase-c-prompt.md System 3)
// 15-second survival arena with elite enemies, rapid spawn waves, and massive rewards
export const POCKET_DIMENSION = {
  WIDTH: 1920,
  HEIGHT: 1080,
  SURVIVAL_TIME: 30000,        // 30 seconds to survive
  ELITE_HP_MULT: 2.0,          // 2x HP on all pocket dimension enemies
  ELITE_SPEED_MULT: 1.5,       // 1.5x speed on all pocket dimension enemies
  SPAWN_INTERVAL: 800,         // ms between spawn pulses (rapid)
  ENEMIES_PER_WAVE: 3,         // enemies spawned per pulse
  MAX_ENEMIES: 25,             // cap active enemies in pocket dimension
  REWARD_XP_MULT: 5,           // 5x XP value for rift rewards
  MINIBOSS_RUN_TIME: 900000,   // 15 minutes in ms — pocket dimensions get mini-boss
  MINIBOSS_HP: 800,            // mini-boss health pool
  MINIBOSS_SPEED: 100,         // mini-boss movement speed (px/s)
  MINIBOSS_FIRE_INTERVAL: 1500,// ms between mini-boss projectile shots
  MINIBOSS_BULLET_CAP: 5,     // max mini-boss bullets on screen
  PLAYER_CONTACT_COOLDOWN: 500,// ms invulnerability between contact damage ticks
  WEAPON_FIRE_RATE: 300,       // ms auto-fire interval (simplified weapon)
  WEAPON_DAMAGE: 15,           // default bullet damage
  BULLET_SPEED: 600,           // px/s bullet velocity
  RETURN_INVULN_DURATION: 10000, // 10s invulnerability on return to GameScene
};

// Time dilation field — Phase 40 System 10 (phase-c-prompt.md)
// Totem subtype that creates a localised slow-motion farming bubble.
// Enemies slow to 50%, player unaffected, 2x XP, enemies attracted from 3000px.
export const TIME_DILATION = {
  FIELD_RADIUS: 600,          // px — dome radius
  DURATION_MS: 20000,         // 20 seconds active
  ENEMY_SPEED_FACTOR: 0.5,    // 50% speed inside field
  ENEMY_FIRE_FACTOR: 2.0,     // double the fire interval = 50% fire rate
  XP_MULTIPLIER: 2.0,         // 2x XP for kills inside
  ATTRACT_RADIUS: 3000,       // px — enemy attraction range
  ATTRACT_FORCE: 80,          // px/s additional velocity toward field center
  MAX_AFFECTED_ENEMIES: 100,  // PERF-03 cap
  WARNING_TIME_MS: 3000,      // 3s flicker warning before expiry
  SPEED_BOOST_DURATION: 2000, // 2s player speed boost on expiry
  SPEED_BOOST_AMOUNT: 0.6,    // +60% speed boost on expiry
  TOTEM_COUNT: 2,             // How many of the total totems are time dilation type
  // Visual
  DOME_COLOR: 0x6644ff,       // purple/blue dome
  DOME_ALPHA: 0.12,           // subtle fill
  DOME_STROKE_COLOR: 0x8866ff,
  DOME_STROKE_ALPHA: 0.6,
  DOME_STROKE_WIDTH: 3,
  TINT_COLOR: 0x6644ff,       // blue/purple tint inside
  TINT_ALPHA: 0.06,           // very subtle interior tint
  ATTRACT_CHECK_INTERVAL: 500,// ms — throttle attraction checks
};

// Blackbox bounty system — Phase 38 System 9 (phase-c-prompt.md)
// Boss kills and rare elites drop data cores; deliver to scan stations for rewards.
// Carrying blackboxes paints a target: doubled aggro, +50% spawn rate, -10% speed per box.
export const BLACKBOX = {
  DROP_CHANCE_ELITE: 0.10,          // 10% chance from elite kills
  DROP_CHANCE_BOSS: 1.0,            // 100% from boss kills
  MAX_CARRIED: 3,                   // max blackboxes player can carry
  AGGRO_MULTIPLIER: 2.0,            // doubled enemy aggro radius per box
  SPAWN_RATE_BONUS: 0.50,           // +50% spawn rate per box carried
  SPEED_PENALTY: 0.10,              // -10% speed per box carried
  PICKUP_RADIUS: 60,                // px — fly over to collect
  WORLD_PERSIST_TIME: 0,            // indefinite — world blackboxes don't despawn
  DEATH_DROP_RECOLLECT: 30000,      // 30s to recollect after death
  DEATH_DROP_BLINK_START: 10000,    // start blinking at 10s remaining
  SCAN_STATION_COUNT: 4,            // 4 fixed stations on map
  DECODE_TIME: 3000,                // 3s decode timer per blackbox
  DECODE_RADIUS: 80,                // px — must be within to decode
  SPRITE_SIZE: 20,                  // procedural blackbox cube size
  GLOW_COLOR: 0x44ccff,             // cyan glow for blackbox
  STATION_COLOR: 0x4488ff,          // blue color for scan stations
  STATION_SIZE: 28,                 // procedural station sprite size
  STATION_MINIMAP_COLOR: 0x4488ff,  // blue dots on minimap
  DEPTH: 145,                       // above debris, below player
  STATION_DEPTH: 140,               // below blackboxes
  UI_DEPTH: 900,                    // HUD layer for carried count
};
