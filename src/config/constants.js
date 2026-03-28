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
    // Visual
    OUTER_GLOW_RADIUS: 60,
    MID_GLOW_RADIUS: 35,
    CORE_RADIUS: 16,
    CENTER_RADIUS: 6,
    PROGRESS_BAR_WIDTH: 60,
    PROGRESS_BAR_HEIGHT: 6,
    PROGRESS_BAR_OFFSET_Y: -45,  // above totem center
    // Colors
    READY_COLOR: 0x00ffcc,
    ACTIVATING_COLOR: 0xffaa00,
    DORMANT_COLOR: 0x444444,
};

// Minimap HUD overlay — Phase 21 MAP-01 through MAP-05
// 16:9 aspect ratio (160x90) matches WORLD (19200x10800) — no distortion
export const MINIMAP = {
    WIDTH: 160,            // px -- minimap width on screen
    HEIGHT: 90,            // px -- 16:9 to match WORLD aspect ratio
    MARGIN: 16,            // px from bottom-right corner
    BG_COLOR: 0x000000,
    BG_ALPHA: 0.4,         // semi-transparent dark background
    BORDER_COLOR: 0x4488aa,
    BORDER_ALPHA: 0.6,
    PLAYER_RADIUS: 3,
    PLAYER_COLOR: 0x44ff44,
    TOTEM_RADIUS: 2.5,
    BOSS_RADIUS: 3.5,
    BOSS_COLOR: 0xff4444,
    BOSS_PULSE_SPEED: 0.005,
    DEPTH: 95,             // above game objects (0-22), below HUD text (100+)
};
