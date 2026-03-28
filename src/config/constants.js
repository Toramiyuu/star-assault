export const GAME = {
    WIDTH: 1920,
    HEIGHT: 1080,
    BACKGROUND_SCROLL_SPEED: 1,
};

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
    SPRITE_SCALE: 1.5,       // 64px * 1.5 = 96px effective — larger than old 16px core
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
    WIDTH: 240,            // px -- enlarged for visibility
    HEIGHT: 135,           // px -- 16:9 to match WORLD aspect ratio
    MARGIN: 16,            // px from bottom-right corner
    BG_COLOR: 0x0a0a1a,
    BG_ALPHA: 0.6,         // more opaque for readability
    BORDER_COLOR: 0x4488aa,
    BORDER_ALPHA: 0.8,
    PLAYER_RADIUS: 4,
    PLAYER_COLOR: 0x44ff44,
    TOTEM_RADIUS: 3,
    BOSS_RADIUS: 4.5,
    BOSS_COLOR: 0xff4444,
    BOSS_PULSE_SPEED: 0.005,
    DEPTH: 95,             // above game objects (0-22), below HUD text (100+)

    // Fog of war — Phase 29 MAP-10/MAP-11/MAP-12
    FOG_CELL_SIZE: 400,        // world px per grid cell (48 cols x 27 rows = 1296 cells)
    FOG_COLOR: 0x000000,       // black fog overlay
    FOG_ALPHA: 0.85,           // nearly opaque for unexplored areas
    DISCOVERY_RANGE: 500,      // world px — reveal radius around player
    LOOT_XP_COLOR: 0x44ffcc,   // cyan-green for XP orbs on minimap
    LOOT_DROP_COLOR: 0xffaa00, // amber for ground drops on minimap
    LOOT_DOT_RADIUS: 1.5,     // tiny dots to avoid clutter
};
