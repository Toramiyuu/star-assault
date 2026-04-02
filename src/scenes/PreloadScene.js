import { Scene } from "phaser";
import { GAME } from "../config/constants.js";
import { UPGRADES } from "../config/upgrades.js";

export class PreloadScene extends Scene {
  constructor() {
    super("Preload");
  }

  preload() {
    this.load.maxParallelDownloads = 12;

    const barW = 600;
    const barH = 40;
    const barX = GAME.WIDTH / 2 - barW / 2;
    const barY = GAME.HEIGHT / 2;

    const progressBox = this.add.graphics();
    progressBox.fillStyle(0x222222, 0.8);
    progressBox.fillRoundedRect(barX, barY, barW, barH, 12);

    const progressBar = this.add.graphics();

    const loadingText = this.add
      .text(GAME.WIDTH / 2, barY - 60, "LOADING...", {
        fontFamily: "Arial",
        fontSize: "36px",
        color: "#ffffff",
      })
      .setOrigin(0.5);

    this.load.on("progress", (value) => {
      progressBar.clear();
      progressBar.fillStyle(0x3399ff, 1);
      progressBar.fillRoundedRect(barX + 4, barY + 4, (barW - 8) * value, barH - 8, 10);
    });

    this.load.on("complete", () => {
      progressBar.destroy();
      progressBox.destroy();
      loadingText.destroy();
      window.__PRELOAD_COMPLETE__ = true;
    });

    this.load.audio('boost_sound', 'assets/audio/boost.mp3');
    this.load.audio('drift_sound', 'assets/audio/drift.mp3');

    const NEW_SFX = [
      "enemy_hit_generic", "enemy_shield_hit", "enemy_freeze", "enemy_slow",
      "ui_pause_in", "ui_pause_out", "ui_button_hover",
      "powerup_heart", "powerup_shield", "powerup_bomb", "powerup_magnet",
      "weapon_switch", "enemy_contact_damage"
    ];
    for (const key of NEW_SFX) {
      this.load.audio(key, `assets/audio/sfx/${key}.mp3`);
    }

    // === LUDO-GENERATED ART (replaces procedural canvas textures) ===
    // Totems
    this.load.image('ludo_totem_ready', 'assets/ludo/totem_ready.webp');
    this.load.image('ludo_totem_activating', 'assets/ludo/totem_activating.webp');
    this.load.image('ludo_totem_dormant', 'assets/ludo/totem_dormant.webp');
    // Particles
    this.load.image('ludo_particle_explosion', 'assets/ludo/particle_explosion.webp');
    this.load.image('ludo_particle_spark', 'assets/ludo/particle_spark.webp');
    this.load.image('ludo_particle_glow', 'assets/ludo/particle_glow.webp');
    // Hazards
    this.load.image('ludo_solar_flare', 'assets/ludo/solar_flare.webp');
    this.load.image('ludo_asteroid_1', 'assets/ludo/asteroid_1.webp');
    this.load.image('ludo_asteroid_2', 'assets/ludo/asteroid_2.webp');
    this.load.image('ludo_emp_overlay', 'assets/ludo/emp_overlay.webp');
    this.load.image('ludo_black_hole', 'assets/ludo/black_hole.webp');
    // Gravity wells
    this.load.image('ludo_gravity_planet_1', 'assets/ludo/gravity_planet_1.webp');
    this.load.image('ludo_gravity_planet_2', 'assets/ludo/gravity_planet_2.webp');
    // Debris + Drones
    this.load.image('ludo_debris_fragment', 'assets/ludo/debris_fragment.webp');
    this.load.image('ludo_drone', 'assets/ludo/drone_companion.webp');
    // Warp
    this.load.image('ludo_warp_portal', 'assets/ludo/warp_portal.webp');
    // NPC ships
    this.load.image('ludo_npc_cargo', 'assets/ludo/npc_cargo.webp');
    this.load.image('ludo_npc_fighter', 'assets/ludo/npc_fighter.webp');
    this.load.image('ludo_npc_science', 'assets/ludo/npc_science.webp');
    this.load.image('ludo_companion', 'assets/ludo/companion_ship.webp');
    // Shrines (5 types — replaces procedural Graphics circles + letter icons)
    this.load.image('ludo_shrine_heal', 'assets/ludo/shrine_heal.webp');
    this.load.image('ludo_shrine_damage', 'assets/ludo/shrine_damage.webp');
    this.load.image('ludo_shrine_speed', 'assets/ludo/shrine_speed.webp');
    this.load.image('ludo_shrine_mystery', 'assets/ludo/shrine_mystery.webp');
    this.load.image('ludo_shrine_cursed', 'assets/ludo/shrine_cursed.webp');
    // Beacons + Blackbox
    this.load.image('ludo_beacon', 'assets/ludo/beacon_pylon.webp');
    this.load.image('ludo_beacon_turret', 'assets/ludo/beacon_turret.webp');
    this.load.image('ludo_blackbox', 'assets/ludo/blackbox_cube.webp');
    this.load.image('ludo_scan_station', 'assets/ludo/scan_station.webp');
    // Companions
    this.load.image('ludo_companion_turret', 'assets/ludo/companion_turret.webp');
    // Hazard overlays (replaces procedural Graphics walls/overlays)
    this.load.image('ludo_solar_flare_wall', 'assets/ludo/solar_flare_wall.webp');
    this.load.image('ludo_emp_static', 'assets/ludo/emp_static.webp');
    this.load.image('ludo_arena_wall', 'assets/ludo/arena_wall.webp');
    // Time dilation
    this.load.image('ludo_time_dome', 'assets/ludo/time_dome.webp');
    // Ambient
    this.load.image('ludo_nebula', 'assets/ludo/nebula_cloud.webp');
    // Parallax backgrounds (tileable layers + large placed nebulae)
    // Seamless tileable backgrounds (CC0 — Screaming Brain Studios + SpaceSphermaps)
    this.load.image('ludo_bg_far', 'assets/backgrounds/starfield_far.png');
    this.load.image('ludo_bg_mid', 'assets/backgrounds/bg_mid_seamless.png');
    this.load.image('ludo_bg_near', 'assets/backgrounds/bg_near_seamless.png');
    this.load.image('ludo_bg_nebula_1', 'assets/ludo/bg_nebula_large_1.webp');
    this.load.image('ludo_bg_nebula_2', 'assets/ludo/bg_nebula_large_2.webp');
    this.load.image('ludo_bg_nebula_3', 'assets/ludo/bg_nebula_large_3.webp');

    // Ludo animated spritesheets (4x4 grids = 16 frames each)
    // Frame dimensions derived from actual image sizes (image_px / 4 = frame_px)
    this.load.spritesheet('ludo_totem_ready_anim', 'assets/ludo/totem_ready_spritesheet.webp', { frameWidth: 128, frameHeight: 128 });       // 512/4=128
    this.load.spritesheet('ludo_totem_activating_anim', 'assets/ludo/totem_activating_spritesheet.webp', { frameWidth: 128, frameHeight: 128 }); // 512/4=128
    this.load.spritesheet('ludo_warp_portal_anim', 'assets/ludo/warp_portal_spritesheet.webp', { frameWidth: 256, frameHeight: 256 });       // 1024/4=256
    this.load.spritesheet('ludo_black_hole_anim', 'assets/ludo/black_hole_spritesheet.webp', { frameWidth: 256, frameHeight: 256 });         // 1024/4=256
    // Shrine animated spritesheets (4x4 grids = 16 frames each)
    this.load.spritesheet('ludo_shrine_heal_anim', 'assets/ludo/shrine_heal_anim.webp', { frameWidth: 128, frameHeight: 128 });              // 512/4=128
    this.load.spritesheet('ludo_shrine_speed_anim', 'assets/ludo/shrine_speed_anim.webp', { frameWidth: 128, frameHeight: 128 });            // 512/4=128
    this.load.spritesheet('ludo_shrine_mystery_anim', 'assets/ludo/shrine_mystery_anim.webp', { frameWidth: 128, frameHeight: 128 });        // 512/4=128
    this.load.spritesheet('ludo_shrine_cursed_anim', 'assets/ludo/shrine_cursed_anim.webp', { frameWidth: 128, frameHeight: 128 });          // 512/4=128
    // World object animated spritesheets (4x4 grids = 16 frames each)
    this.load.spritesheet('ludo_gravity_planet_anim', 'assets/ludo/gravity_planet_anim.webp', { frameWidth: 192, frameHeight: 192 });        // 768/4=192
    this.load.spritesheet('ludo_drone_anim', 'assets/ludo/drone_anim.webp', { frameWidth: 128, frameHeight: 128 });                          // 512/4=128
    this.load.spritesheet('ludo_beacon_anim', 'assets/ludo/beacon_anim.webp', { frameWidth: 128, frameHeight: 128 });                        // 512/4=128
    this.load.spritesheet('ludo_blackbox_anim', 'assets/ludo/blackbox_anim.webp', { frameWidth: 128, frameHeight: 128 });                    // 512/4=128
    this.load.spritesheet('ludo_scan_station_anim', 'assets/ludo/scan_station_anim.webp', { frameWidth: 128, frameHeight: 128 });            // 512/4=128
    this.load.spritesheet('ludo_npc_ship_anim', 'assets/ludo/npc_ship_anim.webp', { frameWidth: 128, frameHeight: 128 });                    // 512/4=128
    this.load.spritesheet('ludo_companion_anim', 'assets/ludo/companion_anim.webp', { frameWidth: 128, frameHeight: 128 });                  // 512/4=128
    // Void Walker boss — 36-frame spritesheets (3840×3840, 6×6 grid → 640×640 per frame)
    this.load.spritesheet('vw_idle',    'assets/bosses/void_walker_spritesheet.webp',        { frameWidth: 640, frameHeight: 640 });
    this.load.spritesheet('vw_attack1', 'assets/bosses/void_walker_attack1_spritesheet.webp', { frameWidth: 640, frameHeight: 640 });
    this.load.spritesheet('vw_attack2', 'assets/bosses/void_walker_attack2_spritesheet.webp', { frameWidth: 640, frameHeight: 640 });
    this.load.spritesheet('vw_attack3', 'assets/bosses/void_walker_attack3_spritesheet.webp', { frameWidth: 640, frameHeight: 640 });
    this.load.spritesheet('vw_death',   'assets/bosses/void_walker_death_spritesheet.webp',   { frameWidth: 640, frameHeight: 640 });

    // Merchant ship (Arden) — 36-frame spritesheets (3840×3840, 6×6 grid → 640×640 per frame)
    this.load.spritesheet('merchant_enter_ss', 'assets/ludo/merchant_enter_spritesheet.webp', { frameWidth: 640, frameHeight: 640 });
    this.load.spritesheet('merchant_idle_ss',  'assets/ludo/merchant_idle_spritesheet.webp',  { frameWidth: 640, frameHeight: 640 });

    // Phase 43 — Atmosphere Pass: comet, aurora ribbon, ion lightning
    this.load.image('ludo_comet',         'assets/ludo/comet_1.webp');
    this.load.image('ludo_aurora',        'assets/ludo/aurora_1.webp');
    this.load.image('ludo_ion_lightning', 'assets/ludo/ion_lightning_4.webp');

    // Additional static Ludo assets (non-spritesheet)
    this.load.image('ludo_minimap_frame', 'assets/ludo/minimap_frame.webp');

    this.load.image("player", "assets/ships/player.png");
    for (let i = 1; i <= 7; i++) {
      this.load.image(
        `player_explosion_${i}`,
        `assets/ships/explosion_${i}.png`,
      );
    }
    for (let i = 1; i <= 6; i++) {
      this.load.image(`player_bullet_${i}`, `assets/ships/bullet_${i}.png`);
    }

    for (let i = 1; i <= 4; i++) {
      this.load.image(`enemy_bullet_${i}`, `assets/enemies/bullet_${i}.png`);
    }
    for (let i = 0; i <= 8; i++) {
      this.load.image(
        `enemy_explosion_${i}`,
        `assets/enemies/explosion_${i}.png`,
      );
    }

    // === CRAFTPIX FACTION ASSETS (Phase 03.1) ===
    const CP  = 'assets/craftpix-981156-space-shooter-game-kit/';
    const UFO = CP + 'Ufo-spaceship-game-sprites/PNG/';
    const PIR = CP + 'Pirate-spaceship-game-sprites/PNG/';
    const ENM = CP + 'Enemy-spaceship-game-sprites/PNG/';
    const SPC = CP + 'Spaceship-2d-game-sprites/PNG/';

    // Player ship levels 1-5 (evolution on XP level-up)
    for (let lv = 1; lv <= 5; lv++) {
      this.load.image(`cp_player_lv${lv}`, SPC + `Ship_01/Ship_LVL_${lv}.png`);
    }
    this.load.image('cp_player_lv6', SPC + 'Ship_01/Ship_LVL_Final.png');
    this.load.image('cp_player', SPC + 'Ship_01/Ship_LVL_1.png'); // legacy alias
    for (let i = 0; i < 10; i++) {
      const n = String(i).padStart(3, '0');
      this.load.image(`cp_player_exh_${i}`, SPC + 'Ship_Effects/Exhaust/Exhaust_1_' + n + '.png');
    }

    // Ship evolution transition spritesheets (6-col grids)
    const SHIP_SHEET = CP + 'Spaceship-2d-game-sprites/';
    this.load.image('ship_trans_1_2', SHIP_SHEET + 'shiplv1-2.png');
    this.load.image('ship_trans_2_3', SHIP_SHEET + 'shiplv2-3.png');
    this.load.image('ship_trans_3_4', SHIP_SHEET + 'shiplv3-4.png');
    this.load.image('ship_trans_4_5', SHIP_SHEET + 'shiplv4-5.png');
    this.load.image('ship_trans_5_6', SHIP_SHEET + 'shiplv5-6.png');

    // Red faction ships (Ship_02) — 5 levels
    for (let lv = 1; lv <= 5; lv++) {
      this.load.image(`cp_red_ship_lv${lv}`, SPC + `Ship_02/Ship_LVL_${lv}.png`);
    }
    // Yellow faction ships (Ship_03) — 5 levels
    for (let lv = 1; lv <= 5; lv++) {
      this.load.image(`cp_gold_ship_lv${lv}`, SPC + `Ship_03/Ship_LVL_${lv}.png`);
    }

    // UFO faction — grunt tier (2 ship variants, 7-frame exhaust 1-indexed, 8-frame explosion, 4 fragments)
    for (let i = 1; i <= 2; i++) {
      const id = String(i).padStart(2, '0');
      this.load.image(`cp_ufo_ship_0${i}`,     UFO + `Ships/Ship_${id}.png`);
      this.load.image(`cp_ufo_ship_0${i}_dmg`, UFO + `Ships/Damaged_Ship_${id}.png`);
    }
    for (let i = 0; i < 7; i++) {
      const n = String(i + 1).padStart(3, '0');
      this.load.image(`cp_ufo_exh_${i}`, UFO + `Ship_Effects_Sprites/Exhaust_1_${n}.png`);
    }
    for (let i = 0; i < 8; i++) {
      const n = String(i + 1).padStart(3, '0');
      this.load.image(`cp_ufo_expl_${i}`, UFO + `Ship_Effects_Sprites/Explosion_${n}.png`);
    }
    for (let i = 1; i <= 4; i++) {
      this.load.image(`cp_ufo_frag_${i}`, UFO + `Ship_Effects/Ship_Fragment_${i}.png`);
    }

    // Pirate faction — zigzagger + diver tier (4 ship variants, 10-frame exhaust 0-indexed, 7-frame explosion, 4 fragments)
    for (let i = 1; i <= 4; i++) {
      const id = String(i).padStart(2, '0');
      this.load.image(`cp_pir_ship_0${i}`,     PIR + `Ships/Ship_${id}.png`);
      this.load.image(`cp_pir_ship_0${i}_dmg`, PIR + `Ships/Damaged_Ship_${id}.png`);
    }
    for (let i = 0; i < 10; i++) {
      const n = String(i).padStart(3, '0');
      this.load.image(`cp_pir_exh_${i}`, PIR + `Ship_Effects_Sprites/Exhaust_1_${n}.png`);
    }
    for (let i = 0; i < 7; i++) {
      const n = String(i + 1).padStart(3, '0');
      this.load.image(`cp_pir_expl_${i}`, PIR + `Ship_Effects_Sprites/Explosion_${n}.png`);
    }
    for (let i = 1; i <= 4; i++) {
      this.load.image(`cp_pir_frag_${i}`, PIR + `Ship_Effects/Ship_Fragment_${i}.png`);
    }

    // Enemy military faction — formation_leader + bomber tier (6 ship variants, 10-frame exhaust 0-indexed, 8-frame explosion, 4 fragments)
    for (let i = 1; i <= 6; i++) {
      const id = String(i).padStart(2, '0');
      this.load.image(`cp_enem_ship_0${i}`,     ENM + `Ships/Ship_${id}.png`);
      this.load.image(`cp_enem_ship_0${i}_dmg`, ENM + `Ships/Damaged_Ship_${id}.png`);
    }
    for (let i = 0; i < 10; i++) {
      const n = String(i).padStart(3, '0');
      this.load.image(`cp_enem_exh_${i}`, ENM + `Ship_Effects_Sprites/Exhaust_1_${n}.png`);
    }
    for (let i = 0; i < 8; i++) {
      const n = String(i + 1).padStart(3, '0');
      this.load.image(`cp_enem_expl_${i}`, ENM + `Ship_Effects_Sprites/Explosion_${n}.png`);
    }
    for (let i = 1; i <= 4; i++) {
      this.load.image(`cp_enem_frag_${i}`, ENM + `Ship_Effects/Ship_Fragment_${i}.png`);
    }
    // === FACTION BULLET SPRITES ===
    // Full 5-frame animated sequences per faction
    const ENEM_SHT = ENM + 'Ship_Effects_Sprites/';
    const PIR_SHT  = PIR + 'Ship_Effects_Sprites/';
    const UFO_SHT  = UFO + 'Ship_Effects_Sprites/';
    for (let i = 1; i <= 5; i++) {
      const n = String(i).padStart(3, '0');
      this.load.image(`cp_enemy_shot_${i}`,  ENEM_SHT + `Shot_${n}.png`);
      this.load.image(`cp_ufo_shot_${i}`,    UFO_SHT  + `Shot_${n}.png`);
      this.load.image(`cp_pirate_shot_${i}`, PIR_SHT  + `Fire_Shot_${n}.png`);
    }
    // === END FACTION BULLET SPRITES ===

    // === LUDO-GENERATED WEAPON SPRITESHEETS ===
    this.load.spritesheet('w01_pulse_ring', 'assets/weapons/W01_PulseRing_spritesheet.png', {
      frameWidth: 128, frameHeight: 128, // 6x6 grid, 36 frames
    });
    this.load.spritesheet('w23_orbital_drone', 'assets/weapons/W23_OrbitalDrones_spritesheet.png', {
      frameWidth: 256, frameHeight: 256, // 6x6 grid, 36 frames (Ludo 2x rule)
    });
    this.load.spritesheet('w32_frost_cross', 'assets/weapons/W32_FrostCross_spritesheet.png', {
      frameWidth: 256, frameHeight: 256, // 6x6 grid, 36 frames
    });
    this.load.spritesheet('w20_arc_node', 'assets/weapons/W20_ArcDischarge_spritesheet.png', {
      frameWidth: 128, frameHeight: 128, // 5x5 grid, 25 frames
    });
    this.load.spritesheet('w14_plasma_whip', 'assets/weapons/W14_PlasmaWhip_spritesheet.png', {
      frameWidth: 256, frameHeight: 256, // 5x5 grid, 25 frames
    });
    this.load.spritesheet('w06_tracker_bolt', 'assets/weapons/W06_TrackerBolts_spritesheet.png', {
      frameWidth: 256, frameHeight: 256, // 4x4 grid, 16 frames (1024/4=256)
    });
    this.load.spritesheet('w10_railgun', 'assets/weapons/W10_Railgun_spritesheet.png', {
      frameWidth: 256, frameHeight: 256, // 4x4 grid, 16 frames (1024/4=256)
    });
    this.load.spritesheet('w18_ricochet', 'assets/weapons/W18_RicochetRound_spritesheet.png', {
      frameWidth: 256, frameHeight: 256, // 4x4 grid, 16 frames (1024/4=256)
    });
    this.load.spritesheet('w28_nova_bomb', 'assets/weapons/W28_NovaBomb_spritesheet.png', {
      frameWidth: 256, frameHeight: 256, // 4x4 grid, 16 frames (1024/4=256)
    });
    this.load.spritesheet('w34_inferno', 'assets/weapons/W34_InfernoTrail_spritesheet.png', {
      frameWidth: 256, frameHeight: 256, // 4x4 grid, 16 frames (1024/4=256)
    });

    // === LUDO-GENERATED VFX SPRITESHEETS ===
    this.load.spritesheet('vfx_muzzle_flash', 'assets/vfx/muzzle_flash_spritesheet.png', {
      frameWidth: 256, frameHeight: 256, // 3x3 grid, 9 frames (768/3=256)
    });
    this.load.spritesheet('vfx_bomb_shockwave', 'assets/vfx/bomb_shockwave_spritesheet.png', {
      frameWidth: 512, frameHeight: 512, // 4x4 grid, 16 frames (2048/4=512)
    });
    this.load.spritesheet('vfx_magnet_pulse', 'assets/vfx/magnet_pulse_spritesheet.png', {
      frameWidth: 256, frameHeight: 256, // 3x3 grid, 9 frames (768/3=256)
    });
    this.load.spritesheet('vfx_elite_ring', 'assets/vfx/elite_ring_spritesheet.png', {
      frameWidth: 256, frameHeight: 256, // 3x3 grid, 9 frames (768/3=256)
    });
    this.load.spritesheet('vfx_fire_zone', 'assets/vfx/fire_zone_spritesheet.png', {
      frameWidth: 256, frameHeight: 256, // 4x4 grid, 16 frames (1024/4=256)
    });
    this.load.spritesheet('vfx_xp_orb', 'assets/vfx/xp_orb_spritesheet.png', {
      frameWidth: 128, frameHeight: 128, // 4x4 grid, 16 frames (512/4=128)
    });

    // === LUDO VFX — COMBAT & ENEMY BEHAVIOR SPRITESHEETS ===
    this.load.spritesheet('vfx_hit_spark', 'assets/vfx/vfx_hit_spark.png', {
      frameWidth: 246, frameHeight: 246, // 3x3 grid, 9 frames (738/3=246)
    });
    this.load.spritesheet('vfx_shield_break', 'assets/vfx/vfx_shield_break.png', {
      frameWidth: 242, frameHeight: 242, // 3x3 grid, 9 frames (726/3=242)
    });
    this.load.spritesheet('vfx_death_particles', 'assets/vfx/vfx_death_particles.png', {
      frameWidth: 249, frameHeight: 249, // 3x3 grid, 9 frames (747/3=249)
    });
    this.load.spritesheet('vfx_crit_impact', 'assets/vfx/vfx_crit_impact.png', {
      frameWidth: 202, frameHeight: 218, // 3x3 grid, 9 frames (606/3=202, 654/3=218)
    });
    this.load.spritesheet('vfx_cloak_shimmer', 'assets/vfx/vfx_cloak_shimmer.png', {
      frameWidth: 346, frameHeight: 342, // 3x3 grid, 9 frames (1038/3=346, 1026/3=342)
    });
    this.load.spritesheet('vfx_phase_shift', 'assets/vfx/vfx_phase_shift.png', {
      frameWidth: 244, frameHeight: 244, // 3x3 grid, 9 frames (732/3=244)
    });
    this.load.spritesheet('vfx_warning_pulse', 'assets/vfx/vfx_warning_pulse.png', {
      frameWidth: 174, frameHeight: 184, // 3x3 grid, 9 frames (522/3=174, 552/3=184)
    });
    this.load.spritesheet('vfx_lightning_bolt', 'assets/vfx/vfx_lightning_bolt.png', {
      frameWidth: 184, frameHeight: 142, // 3x3 grid, 9 frames (552/3=184, 426/3=142)
    });
    this.load.spritesheet('vfx_energy_trail', 'assets/vfx/vfx_energy_trail.png', {
      frameWidth: 194, frameHeight: 178, // 3x3 grid, 9 frames (582/3=194, 534/3=178)
    });

    // === LUDO BULLET VFX SPRITESHEETS (6x6 grids, 36 frames, 640px per frame) ===
    this.load.spritesheet('vfx_enemy_bullet', 'assets/vfx/enemy_bullet_spritesheet.png', {
      frameWidth: 640, frameHeight: 640,
    });
    this.load.spritesheet('vfx_boss_missile', 'assets/vfx/boss_missile_spritesheet.png', {
      frameWidth: 640, frameHeight: 640,
    });
    this.load.spritesheet('vfx_boss_laser', 'assets/vfx/boss_laser_spritesheet.png', {
      frameWidth: 640, frameHeight: 640,
    });

    // === CRAFTPIX PLAYER SHIP EXPLOSION (Ship_01) ===
    // 9-frame explosion used when player is destroyed
    for (let i = 0; i <= 8; i++) {
      const n = String(i).padStart(3, '0');
      this.load.image(`cp_player_expl_${i}`, SPC + `Ship_01/Explosion/Explosion_1_${n}.png`);
    }
    // === END PLAYER EXPLOSION ===

    // === CRAFTPIX GAME OBJECTS ===
    const OBJ_BASE  = CP + 'Space-shooter-game-objects/PNG/';

    // CP Meteors (10 variants — replaces/supplements the legacy meteor_01-06)
    for (let i = 1; i <= 10; i++) {
      const n = String(i).padStart(2, '0');
      this.load.image(`cp_meteor_${i}`, OBJ_BASE + `Meteors/Meteor_${n}.png`);
    }

    // Animated bomb types (3 types × idle 10fr + explosion 9fr)
    for (let t = 1; t <= 3; t++) {
      for (let i = 0; i <= 9; i++) {
        const n = String(i).padStart(3, '0');
        this.load.image(`cp_bomb${t}_idle_${i}`, OBJ_BASE + `Sprites/Bombs/Bomb_${t}_Idle_${n}.png`);
      }
      for (let i = 0; i <= 8; i++) {
        const n = String(i).padStart(3, '0');
        this.load.image(`cp_bomb${t}_expl_${i}`, OBJ_BASE + `Sprites/Bombs/Bomb_${t}_Explosion_${n}.png`);
      }
    }

    // Animated missile types (3 types × flying 10fr + explosion 9fr)
    for (let t = 1; t <= 3; t++) {
      for (let i = 0; i <= 9; i++) {
        const n = String(i).padStart(3, '0');
        this.load.image(`cp_missile${t}_fly_${i}`, OBJ_BASE + `Sprites/Missile/Missile_${t}_Flying_${n}.png`);
      }
      for (let i = 0; i <= 8; i++) {
        const n = String(i).padStart(3, '0');
        this.load.image(`cp_missile${t}_expl_${i}`, OBJ_BASE + `Sprites/Missile/Missile_${t}_Explosion_${n}.png`);
      }
    }

    // Bonus item drop sprites (10 types — used as collectible ground drops)
    const BONUS = OBJ_BASE + 'Bonus_Items/';
    this.load.image('cp_bonus_hp',          BONUS + 'HP_Bonus.png');
    this.load.image('cp_bonus_armor',       BONUS + 'Armor_Bonus.png');
    this.load.image('cp_bonus_barrier',     BONUS + 'Barrier_Bonus.png');
    this.load.image('cp_bonus_damage',      BONUS + 'Damage_Bonus.png');
    this.load.image('cp_bonus_magnet',      BONUS + 'Magnet_Bonus.png');
    this.load.image('cp_bonus_rockets',     BONUS + 'Rockets_Bonus.png');
    this.load.image('cp_bonus_destroy',     BONUS + 'Enemy_Destroy_Bonus.png');
    this.load.image('cp_bonus_espeed',      BONUS + 'Enemy_Speed_Debuff.png');
    this.load.image('cp_bonus_hmove',       BONUS + 'Hero_Movement_Debuff.png');
    this.load.image('cp_bonus_hspeed',      BONUS + 'Hero_Speed_Debuff.png');

    // Props (crystals, static missiles/bombs used as decorative drops/obstacles)
    const PROPS = OBJ_BASE + 'Props/';
    this.load.image('cp_crystal_1', PROPS + 'Crystal_01.png');
    this.load.image('cp_crystal_2', PROPS + 'Crystal_02.png');
    this.load.image('cp_crystal_3', PROPS + 'Crystal_03.png');
    this.load.image('cp_prop_explosion_1', PROPS + 'Explosion_01.png');
    this.load.image('cp_prop_explosion_2', PROPS + 'Explosion_02.png');
    this.load.image('cp_prop_missile_1',   PROPS + 'Missile_01.png');
    this.load.image('cp_prop_missile_2',   PROPS + 'Missile_02.png');
    this.load.image('cp_prop_missile_3',   PROPS + 'Missile_03.png');
    this.load.image('cp_prop_rocket_eff_1', PROPS + 'Rocket_Effect_01.png');
    this.load.image('cp_prop_rocket_eff_2', PROPS + 'Rocket_Effect_02.png');
    // === END CRAFTPIX GAME OBJECTS ===

    // === END CRAFTPIX FACTION ASSETS ===

    for (let i = 1; i <= 3; i++) {
      const id = String(i).padStart(2, "0");
      this.load.image(`boss_${id}`, `assets/bosses/boss_${id}.png`);
    }
    this.load.image("boss-aax-img", "assets/boss-aax.png");
    this.load.image("aax-horn-entry-img", "assets/enteringhornmode.png");
    this.load.image("aax-expressions-img", "assets/expressions.png");
    this.load.image("aax-death-img", "assets/deathanimation.png");

    // Legacy background images — kept for safety (bg_base/bg_stars may be referenced
    // by older code paths); ScrollingBackground now uses craftpix assets instead.
    // @deprecated — remove once craftpix parallax system is fully confirmed stable
    this.load.image("bg_base", "assets/backgrounds/bg_base.png");
    this.load.image("bg_stars", "assets/backgrounds/bg_stars.png");
    this.load.image("bg_planets", "assets/backgrounds/bg_planets.png");

    // === CRAFTPIX BOSS SPRITES (Phase 07-04) ===
    // Individual PNG pattern — craftpix ships individual frames, NOT spritesheets.
    // Both Boss_01 and Boss_02 have: Flight, Attack_01-04, Death, Idle_01-02 (10 frames each).
    const BOSS_BASE = 'assets/craftpix-981156-space-shooter-game-kit/Boss-spaceship-game-sprites/PNG/';

    // Boss_01 frames (wing/skull-shaped mechanical boss — wave 4)
    for (let i = 0; i <= 9; i++) {
      const n = String(i).padStart(3, '0');
      this.load.image(`boss01_flight_${i}`,  BOSS_BASE + `Boss_01/Boss_Sprites/Flight_${n}.png`);
      this.load.image(`boss01_atk1_${i}`,   BOSS_BASE + `Boss_01/Boss_Sprites/Attack_01_${n}.png`);
      this.load.image(`boss01_atk2_${i}`,   BOSS_BASE + `Boss_01/Boss_Sprites/Attack_02_${n}.png`);
      this.load.image(`boss01_atk3_${i}`,   BOSS_BASE + `Boss_01/Boss_Sprites/Attack_03_${n}.png`);
      this.load.image(`boss01_atk4_${i}`,   BOSS_BASE + `Boss_01/Boss_Sprites/Attack_04_${n}.png`);
      this.load.image(`boss01_idle1_${i}`,  BOSS_BASE + `Boss_01/Boss_Sprites/Idle_01_${n}.png`);
      this.load.image(`boss01_idle2_${i}`,  BOSS_BASE + `Boss_01/Boss_Sprites/Idle_02_${n}.png`);
      this.load.image(`boss01_death_${i}`,  BOSS_BASE + `Boss_01/Boss_Sprites/Death_${n}.png`);
    }
    // Boss_01 effect sprite sequences (Explosion 8fr, Laser 10fr, Missile 10fr, Shot 8fr)
    for (let i = 1; i <= 8; i++) {
      const n = String(i).padStart(3, '0');
      this.load.image(`boss01_expl_${i}`, BOSS_BASE + `Boss_01/Effects_Sprites/Explosion_${n}.png`);
      this.load.image(`boss01_shot_${i}`, BOSS_BASE + `Boss_01/Effects_Sprites/Shot_${n}.png`);
    }
    for (let i = 0; i <= 9; i++) {
      const n = String(i).padStart(3, '0');
      this.load.image(`boss01_laser_${i}`,   BOSS_BASE + `Boss_01/Effects_Sprites/Laser_${n}.png`);
      this.load.image(`boss01_missile_${i}`, BOSS_BASE + `Boss_01/Effects_Sprites/Missile_${n}.png`);
    }

    // Boss_02 frames (warship-style boss — wave 8)
    for (let i = 0; i <= 9; i++) {
      const n = String(i).padStart(3, '0');
      this.load.image(`boss02_flight_${i}`,  BOSS_BASE + `Boss_02/Boss_Sprites/Flight_${n}.png`);
      this.load.image(`boss02_atk1_${i}`,   BOSS_BASE + `Boss_02/Boss_Sprites/Attack_01_${n}.png`);
      this.load.image(`boss02_atk2_${i}`,   BOSS_BASE + `Boss_02/Boss_Sprites/Attack_02_${n}.png`);
      this.load.image(`boss02_atk3_${i}`,   BOSS_BASE + `Boss_02/Boss_Sprites/Attack_03_${n}.png`);
      this.load.image(`boss02_atk4_${i}`,   BOSS_BASE + `Boss_02/Boss_Sprites/Attack_04_${n}.png`);
      this.load.image(`boss02_idle1_${i}`,  BOSS_BASE + `Boss_02/Boss_Sprites/Idle_01_${n}.png`);
      this.load.image(`boss02_idle2_${i}`,  BOSS_BASE + `Boss_02/Boss_Sprites/Idle_02_${n}.png`);
      this.load.image(`boss02_death_${i}`,  BOSS_BASE + `Boss_02/Boss_Sprites/Death_${n}.png`);
    }
    // Boss_02 effect sprite sequences
    for (let i = 1; i <= 8; i++) {
      const n = String(i).padStart(3, '0');
      this.load.image(`boss02_expl_${i}`, BOSS_BASE + `Boss_02/Effects_Sprites/Explosion_${n}.png`);
      this.load.image(`boss02_shot_${i}`, BOSS_BASE + `Boss_02/Effects_Sprites/Shot_${n}.png`);
    }
    for (let i = 0; i <= 9; i++) {
      const n = String(i).padStart(3, '0');
      this.load.image(`boss02_laser_${i}`,   BOSS_BASE + `Boss_02/Effects_Sprites/Laser_${n}.png`);
      this.load.image(`boss02_missile_${i}`, BOSS_BASE + `Boss_02/Effects_Sprites/Missile_${n}.png`);
    }

    // Boss_03 frames (claw-type boss — wave 12)
    for (let i = 0; i <= 9; i++) {
      const n = String(i).padStart(3, '0');
      this.load.image(`boss03_flight_${i}`,  BOSS_BASE + `Boss_03/Boss_Sprites/Flight_${n}.png`);
      this.load.image(`boss03_atk1_${i}`,   BOSS_BASE + `Boss_03/Boss_Sprites/Attack_01_${n}.png`);
      this.load.image(`boss03_atk2_${i}`,   BOSS_BASE + `Boss_03/Boss_Sprites/Attack_02_${n}.png`);
      this.load.image(`boss03_atk3_${i}`,   BOSS_BASE + `Boss_03/Boss_Sprites/Attack_03_${n}.png`);
      this.load.image(`boss03_atk4_${i}`,   BOSS_BASE + `Boss_03/Boss_Sprites/Attack_04_${n}.png`);
      this.load.image(`boss03_idle1_${i}`,  BOSS_BASE + `Boss_03/Boss_Sprites/Idle_01_${n}.png`);
      this.load.image(`boss03_idle2_${i}`,  BOSS_BASE + `Boss_03/Boss_Sprites/Idle_02_${n}.png`);
      this.load.image(`boss03_death_${i}`,  BOSS_BASE + `Boss_03/Boss_Sprites/Death_${n}.png`);
    }
    // Boss_03 effect sprite sequences
    for (let i = 1; i <= 8; i++) {
      const n = String(i).padStart(3, '0');
      this.load.image(`boss03_expl_${i}`, BOSS_BASE + `Boss_03/Effects_Sprites/Explosion_${n}.png`);
      this.load.image(`boss03_shot_${i}`, BOSS_BASE + `Boss_03/Effects_Sprites/Shot_${n}.png`);
    }
    for (let i = 0; i <= 9; i++) {
      const n = String(i).padStart(3, '0');
      this.load.image(`boss03_laser_${i}`,   BOSS_BASE + `Boss_03/Effects_Sprites/Laser_${n}.png`);
      this.load.image(`boss03_missile_${i}`, BOSS_BASE + `Boss_03/Effects_Sprites/Missile_${n}.png`);
    }
    // Boss Icons — 3 portrait icons for UI/HUD
    this.load.image('cp_boss_icon_1', BOSS_BASE + 'Boss_Icons/Icon_01.png');
    this.load.image('cp_boss_icon_2', BOSS_BASE + 'Boss_Icons/Icon_02.png');
    this.load.image('cp_boss_icon_3', BOSS_BASE + 'Boss_Icons/Icon_03.png');
    // === END CRAFTPIX BOSS SPRITES ===

    // === CRAFTPIX BACKGROUND SYSTEM (Phase 07-03) ===
    const CP_BASE = 'assets/craftpix-981156-space-shooter-game-kit/';
    const MAP_BASE = CP_BASE + 'Space-shooter-game-level-map-pack/PNG/Maps/';
    const VBG_BASE = CP_BASE + 'Space-vertical-game-backgrounds/PNG/';

    // Map base layers (4 area bases — 1080x3000px)
    for (let m = 1; m <= 4; m++) {
      const id = String(m).padStart(2, '0');
      this.load.image(`cp_map_${m}_base`, MAP_BASE + `Map_${id}/Layers/BG_1080x3000.png`);
    }

    // Vertical BG overlay packs for all 4 areas (Space_BG_01-04)
    for (let b = 1; b <= 4; b++) {
      const id = String(b).padStart(2, '0');
      const folder = VBG_BASE + `Space_BG_${id}/Layers/`;
      this.load.image(`cp_vbg_${b}_bg`,      folder + 'BG.png');
      this.load.image(`cp_vbg_${b}_planets`, folder + 'Planets.png');
      this.load.image(`cp_vbg_${b}_stars`,   folder + 'Stars.png');
      this.load.image(`cp_vbg_${b}_meteors`, folder + 'Meteors.png');
    }

    // You_Win / You_Lose GUI panels (needed for Plan 06 results screen)
    const GUI_BASE = CP_BASE + 'Space-shooter-game-gui/PNG/';
    this.load.image('gui_you_win_window',  GUI_BASE + 'You_Win/Window.png');
    this.load.image('gui_you_win_header',  GUI_BASE + 'You_Win/Header.png');
    this.load.image('gui_you_lose_window', GUI_BASE + 'You_Lose/Window.png');
    this.load.image('gui_you_lose_header', GUI_BASE + 'You_Lose/Header.png');

    // Card UI GUI elements
    this.load.image('gui_card_panel',  GUI_BASE + 'Hangar/Table_01.png');       // 370x611 card bg
    this.load.image('gui_star_gold',   GUI_BASE + 'Level_Menu/Star_03.png');    // 292x280 filled
    this.load.image('gui_star_empty',  GUI_BASE + 'Level_Menu/Star_01.png');    // 292x280 empty
    this.load.image('gui_btn_table',   GUI_BASE + 'Upgrade/Price_BTN_Table.png'); // 211x101 button
    this.load.image('gui_inv_hex',     GUI_BASE + 'Shop/Table_01.png');         // 421x171 hex slot
    this.load.image('gui_portrait_frame', GUI_BASE + 'Ship_Shop/Table_01.png'); // portrait border for dialogue
    this.load.image('gui_dialogue_window', GUI_BASE + 'Accept/Window.png');     // 940x780 dialogue box bg
    // Craftpix 2D planet scene layers (1080x1920 portrait — dramatic background features)
    const BG2D_BASE = CP_BASE + 'Space-shooter-2d-game-backgrounds/PNG/';
    for (let i = 1; i <= 4; i++) {
      const id = String(i).padStart(2, '0');
      this.load.image(`cp_bg_planets_${i}`, BG2D_BASE + `Space_BG_${id}/Layers/Planets.png`);
    }
    // === END CRAFTPIX BACKGROUND SYSTEM ===

    for (let i = 1; i <= 6; i++) {
      const id = String(i).padStart(2, "0");
      this.load.image(`meteor_${id}`, `assets/objects/meteor_${id}.png`);
    }

    this.load.image("health_dot", "assets/ui/health_dot.png");
    this.load.image("pause_btn", "assets/ui/pause_btn.png");

    // Drop icons — CraftPix assets (transparent backgrounds, no processing needed)
    this.load.image('drop_heart',       BONUS + 'HP_Bonus.png');
    this.load.image('drop_shield',      BONUS + 'Barrier_Bonus.png');
    this.load.image('drop_magnet',      BONUS + 'Magnet_Bonus.png');
    this.load.image('drop_boost',       BONUS + 'Rockets_Bonus.png');
    this.load.image('drop_bomb',        PROPS + 'Bomb_01.png');
    this.load.image('drop_elite_shard', 'assets/drops/elite_shard.png');

    // ── Space station sprites (single complete images per station) ──────────
    const STRUCT = 'assets/structures/';
    this.load.image('station_military_01', STRUCT + 'station_military_01.png');
    this.load.image('station_military_02', STRUCT + 'station_military_02.png');
    this.load.image('station_research_01', STRUCT + 'station_research_01.png');
    this.load.image('station_research_02', STRUCT + 'station_research_02.png');
    this.load.image('station_derelict_01', STRUCT + 'station_derelict_01.png');
    this.load.image('station_derelict_02', STRUCT + 'station_derelict_02.png');
    this.load.image('station_outpost_01',  STRUCT + 'station_outpost_01.png');
    this.load.image('station_outpost_02',  STRUCT + 'station_outpost_02.png');
    this.load.image('station_fuel_01',     STRUCT + 'station_fuel_01.png');
    this.load.image('station_fuel_02',     STRUCT + 'station_fuel_02.png');
    // Turret and overlay assets
    this.load.image('turret_idle_base',   STRUCT + 'turrets/turret_idle_base.webp');
    this.load.image('turret_bullet',      STRUCT + 'turrets/turret_bullet.webp');
    this.load.image('hostile_beacon',     STRUCT + 'hostile_beacon_base.webp');
    this.load.image('friendly_shield',    STRUCT + 'friendly_shield_base.webp');

    // Weapon card icons — the 10 active weapons (AI-generated PNGs with transparent backgrounds)
    for (const wid of ['W01','W06','W10','W14','W18','W20','W23','W28','W32','W34']) {
      const names = { W01:'Pulse_Ring', W06:'Tracker_Bolts', W10:'Railgun', W14:'Plasma_Whip',
        W18:'Ricochet_Round', W20:'Arc_Discharge', W23:'Orbital_Drones', W28:'Nova_Bomb',
        W32:'Frost_Cross', W34:'Inferno_Trail' };
      this.load.image(`wicon_${wid}`, `assets/weapons/${wid}_${names[wid]}.png`);
    }

    // Upgrade icons — loaded as _src, circle-clipped in create() via _processUpgradeIcons()
    for (const id of [
      'G01','G02','G03','G04','G05','G06',
      'Gn01','Gn02','Gn03','Gn04','Gn05','Gn06','Gn07','Gn08',
      'B01','B02','B03','B04','B05','B06','B07','B08',
      'P01','P02','P03','P04','P05','P06','P07','P08',
      'R01','R02','R03','R04','R05','R06',
      'Au01','Au02','Au03','Au04',
      // Phase 11 Kill weapons — AI-generated concept sprites
      'K01','K02','K03','K04','K05','K06','K07','K08',
    ]) {
      this.load.image(`upgrade_${id}_src`, `assets/upgrade-icons/${id}.png`);
    }

    // === PHASE 5 AUDIO ===
    // SFX — generated by: node scripts/generate-sfx-phase5.js
    const AUDIO_SFX_KEYS = [
      'weapon_main_gun', 'weapon_twin_laser', 'weapon_orbital_cannon',
      'weapon_rear_guard', 'weapon_homing',
      'hit_impact',
      'death_grunt', 'death_zigzagger', 'death_diver', 'death_leader', 'death_bomber',
      'enemy_bullet_fire',
      'pickup_heart', 'pickup_shield', 'pickup_bomb', 'pickup_magnet', 'pickup_boost',
      'bomb_detonate', 'xp_collect', 'magnet_activate',
      'shield_hit', 'shield_break', 'shield_recharge', 'zone_stinger',
      'level_up', 'card_appear', 'ship_evolve',
      'wave_complete', 'player_death', 'victory_stinger',
      'elite_spawn', 'card_select', 'ui_click',
    ];
    // Phase 14 SFX — weapon fire, weapon hits, boss attacks, boss states
    const PHASE14_SFX_KEYS = [
      // Weapon fire sounds (10 weapons)
      'weapon_pulse_ring', 'weapon_tracker_bolts', 'weapon_railgun',
      'weapon_plasma_whip', 'weapon_ricochet', 'weapon_arc_discharge',
      'weapon_orbital_drone', 'weapon_nova_bomb', 'weapon_frost_cross', 'weapon_inferno_trail',
      // Weapon hit variants
      'hit_energy', 'hit_electric', 'hit_ice', 'hit_fire', 'hit_melee',
      // Boss attack SFX
      'boss_jaw_cannon', 'boss_strafe', 'boss_laser', 'boss_missile_salvo',
      'boss_bombardment', 'boss_scream', 'boss_horn_beam',
      // Boss state SFX
      'boss_phase_transition', 'boss_fury', 'boss_death', 'boss_hit',
      // Scrapyard
      'scrapyard_purchase',
    ];
    // Phase C — ambient + system sounds (generated by ElevenLabs)
    const PHASE_C_SFX_KEYS = [
      // Engine/ambient
      'engine_hum', 'engine_boost', 'space_ambient', 'enemy_swarm_approach',
      // Gravity slingshot
      'gravity_pull', 'slingshot_whoosh',
      // Environmental hazards
      'solar_flare_warning', 'solar_flare_sweep', 'asteroid_impact',
      'emp_pulse', 'black_hole_ambient',
      // Debris + drones
      'debris_collect', 'drone_assemble',
      // Shield ram
      'shield_ram_hit', 'shield_charge',
      // Distress signal
      'distress_signal', 'npc_rescued',
      // Beacon
      'beacon_place', 'beacon_territory', 'beacon_destroyed',
      // Warp rift
      'warp_open', 'warp_enter', 'warp_exit',
      // Blackbox
      'blackbox_pickup', 'blackbox_decode',
      // Time dilation
      'time_slow', 'time_bubble_pop',
      // Weapon fusion
      'fusion_merge', 'fusion_ready',
    ];
    for (const key of [...AUDIO_SFX_KEYS, ...PHASE14_SFX_KEYS, ...PHASE_C_SFX_KEYS]) {
      this.load.audio(key, `assets/audio/sfx/${key}.mp3`);
    }

    // Music tracks — user supplies Suno .mp3 files in assets/audio/music/
    // Expected filenames: menu.mp3, early_zone.mp3, mid_zone.mp3, intense_zone.mp3, boss_battle.mp3, victory.mp3
    const MUSIC_KEYS = ['menu', 'early_zone', 'mid_zone', 'intense_zone', 'boss_battle', 'victory', 'arden'];
    for (const key of MUSIC_KEYS) {
      this.load.audio(`music_${key}`, `assets/audio/music/${key}.mp3`);
    }

    // Voice lines — generated by: node scripts/generate-sfx-phase5.js + apply-radio-filter.js
    // Files missing before generation scripts run — Phaser logs warnings, game runs without error.
    // VoiceManager.fireChatter() / announceUpgrade() guard via cache.audio.exists() checks.
    const CHATTER_KEYS = [
      // Wave start (8 lines)
      'chatter_wave_start_01', 'chatter_wave_start_02', 'chatter_wave_start_03',
      'chatter_wave_start_04', 'chatter_wave_start_05', 'chatter_wave_start_06',
      'chatter_wave_start_07', 'chatter_wave_start_08',
      // Bomber spawn (5 lines)
      'chatter_bomber_01', 'chatter_bomber_02', 'chatter_bomber_03',
      'chatter_bomber_04', 'chatter_bomber_05',
      // Boss entry (7 lines)
      'chatter_boss_entry_01', 'chatter_boss_entry_02', 'chatter_boss_entry_03',
      'chatter_boss_entry_04', 'chatter_boss_entry_05', 'chatter_boss_entry_06', 'chatter_boss_entry_07',
      // Boss 75% (6 lines)
      'chatter_boss_75_01', 'chatter_boss_75_02', 'chatter_boss_75_03',
      'chatter_boss_75_04', 'chatter_boss_75_05', 'chatter_boss_75_06',
      // Boss 50% (5 lines)
      'chatter_boss_50_01', 'chatter_boss_50_02', 'chatter_boss_50_03',
      'chatter_boss_50_04', 'chatter_boss_50_05',
      // Boss phase 1 regen (5 lines)
      'chatter_boss_regen_01', 'chatter_boss_regen_02', 'chatter_boss_regen_03',
      'chatter_boss_regen_04', 'chatter_boss_regen_05',
      // Boss phase 2 entry (8 lines)
      'chatter_boss_p2_01', 'chatter_boss_p2_02', 'chatter_boss_p2_03', 'chatter_boss_p2_04',
      'chatter_boss_p2_05', 'chatter_boss_p2_06', 'chatter_boss_p2_07', 'chatter_boss_p2_08',
      // Boss phase 2 at 25% (7 lines)
      'chatter_boss_p2_25_01', 'chatter_boss_p2_25_02', 'chatter_boss_p2_25_03',
      'chatter_boss_p2_25_04', 'chatter_boss_p2_25_05', 'chatter_boss_p2_25_06', 'chatter_boss_p2_25_07',
      // Boss death (4 lines)
      'chatter_boss_death_01', 'chatter_boss_death_02', 'chatter_boss_death_03', 'chatter_boss_death_04',
      // Player hit (6 lines)
      'chatter_player_hit_01', 'chatter_player_hit_02', 'chatter_player_hit_03',
      'chatter_player_hit_04', 'chatter_player_hit_05', 'chatter_player_hit_06',
      // Enemy death (8 lines)
      'chatter_death_01', 'chatter_death_02', 'chatter_death_03', 'chatter_death_04',
      'chatter_death_05', 'chatter_death_06', 'chatter_death_07', 'chatter_death_08',
      // Wave clear (7 lines)
      'chatter_wave_clear_01', 'chatter_wave_clear_02', 'chatter_wave_clear_03',
      'chatter_wave_clear_04', 'chatter_wave_clear_05', 'chatter_wave_clear_06', 'chatter_wave_clear_07',
      // Player killed (7 lines)
      'chatter_player_killed_01', 'chatter_player_killed_02', 'chatter_player_killed_03',
      'chatter_player_killed_04', 'chatter_player_killed_05', 'chatter_player_killed_06', 'chatter_player_killed_07',
      // Kill streak (20 lines)
      'chatter_streak_01', 'chatter_streak_02', 'chatter_streak_03', 'chatter_streak_04', 'chatter_streak_05',
      'chatter_streak_06', 'chatter_streak_07', 'chatter_streak_08', 'chatter_streak_09', 'chatter_streak_10',
      'chatter_streak_11', 'chatter_streak_12', 'chatter_streak_13', 'chatter_streak_14', 'chatter_streak_15',
      'chatter_streak_16', 'chatter_streak_17', 'chatter_streak_18', 'chatter_streak_19', 'chatter_streak_20',
    ];
    for (const key of CHATTER_KEYS) {
      this.load.audio(key, `assets/audio/voice/${key}.mp3`);
    }

    // Ship computer lines — one per unique upgrade name (generated by generate-sfx-phase5.js)
    // Only load files that actually exist on disk to avoid decode errors.
    const COMPUTER_VOICE_FILES = [
      'black_hole_grenade', 'bullet_storm', 'chrono_capacitor', 'combat_stims',
      'cosmic_rebirth', 'crit_cascade', 'dark_matter_core', 'death_nova',
      'dual_burner', 'event_horizon', 'galactic_arsenal', 'god_mode_core',
      'gravity_coil', 'hull_patch', 'ion_refractor', 'lucky_charm', 'lucky_stars',
      'max_hp_upgrade', 'micro_shield', 'nebula_rounds', 'orbital_cannon',
      'overcharged_cell', 'photon_devastator', 'plasma_burst', 'pulsar_shield',
      'quantum_phase', 'reactor_tick', 'rear_guard', 'seeker_drone',
      'singularity_engine', 'spread_cannon', 'supernova_form', 'targeting_ai',
      'targeting_lens', 'thruster_tweak', 'twin_laser_array', 'undying_protocol',
      'void_shield', 'warp_boosters', 'warp_strike',
    ];
    for (const name of COMPUTER_VOICE_FILES) {
      this.load.audio(`computer_${name}`, `assets/audio/voice/computer_${name}.mp3`);
    }

    this.load.image("damage_bonus", "assets/powerups/damage_bonus.png");
    this.load.image("rockets_bonus", "assets/powerups/rockets_bonus.png");
    this.load.image("armor_bonus", "assets/powerups/armor_bonus.png");
    this.load.image(
      "enemy_destroy_bonus",
      "assets/powerups/enemy_destroy_bonus.png",
    );
    this.load.image("magnet_bonus", "assets/powerups/magnet_bonus.png");

    // ── Narrative portraits (animated spritesheets — webp for fast loading) ──
    this.load.spritesheet('figgykun_nervous', 'assets/portraits/figgykun_nervous_spritesheet.webp', {
      frameWidth: 256, frameHeight: 256,  // 1024/4 = 256
    });
    this.load.spritesheet('figgykun_normal', 'assets/portraits/figgykunnormal.webp', {
      frameWidth: 362, frameHeight: 616,  // 2172/6=362, 3696/6=616, 6x6=36 frames
    });
    this.load.spritesheet('figgykun_normal2', 'assets/portraits/figgykunnormal2.webp', {
      frameWidth: 366, frameHeight: 616,  // 2196/6=366, 3696/6=616, 6x6=36 frames
    });
    this.load.spritesheet('figgykun_blink', 'assets/portraits/figgykunblink.webp', {
      frameWidth: 480, frameHeight: 836,  // 2880/6=480, 5016/6=836, 6x6=36 frames
    });
    this.load.spritesheet('figgykun_scared', 'assets/portraits/figgykunscared.webp', {
      frameWidth: 368, frameHeight: 658,  // 2208/6=368, 3948/6=658, 6x6=36 frames
    });
    this.load.spritesheet('figgykun_beforehelmet', 'assets/portraits/figgykunbeforehelmet.webp', {
      frameWidth: 368, frameHeight: 654,  // 2208/6=368, 3924/6=654, 6x6=36 frames
    });
    this.load.spritesheet('figgykun_helmeton', 'assets/portraits/figgykunhelmeton.webp', {
      frameWidth: 362, frameHeight: 864,  // 2172/6=362, 5184/6=864, 6x6=36 frames
    });
    this.load.spritesheet('figgykun_helmettalking1', 'assets/portraits/figgykunhelmettalking1.webp', {
      frameWidth: 496, frameHeight: 864,  // 2976/6=496, 5184/6=864, 6x6=36 frames
    });
    this.load.spritesheet('figgykun_helmettalking2', 'assets/portraits/figgykunhelmettalking2.webp', {
      frameWidth: 496, frameHeight: 864,  // 2976/6=496, 5184/6=864, 6x6=36 frames
    });
    this.load.spritesheet('figgykun_brokenhelmettalk', 'assets/portraits/figgykunbrokenhelmettalk.webp', {
      frameWidth: 496, frameHeight: 864,  // 3968/8=496, 6912/8=864, 8x8=64 frames
    });
    // FiGGY-KUN helmet explosion video — NOT preloaded into Phaser cache
    // (DOM <video> streams it directly to avoid memory bloat)
    // ── Jose portrait spritesheets ──────────────────────────────────────────
    this.load.spritesheet('jose_talk1', 'assets/portraits/josetalk1.webp', {
      frameWidth: 496, frameHeight: 864,  // 2976/6=496, 5184/6=864, 6x6=36 frames
    });
    this.load.spritesheet('jose_talk2', 'assets/portraits/josetalk2.webp', {
      frameWidth: 496, frameHeight: 864,
    });
    this.load.spritesheet('jose_blink', 'assets/portraits/joseblink.webp', {
      frameWidth: 496, frameHeight: 864,
    });
    this.load.spritesheet('jose_helmeton', 'assets/portraits/josehelmeton.webp', {
      frameWidth: 496, frameHeight: 864,
    });
    this.load.spritesheet('jose_helmetbroken', 'assets/portraits/josehelmetbroken.webp', {
      frameWidth: 496, frameHeight: 864,
    });
    this.load.spritesheet('jose_brokentalk1', 'assets/portraits/josebrokenhelmettalk1.webp', {
      frameWidth: 496, frameHeight: 864,
    });
    this.load.spritesheet('jose_brokentalk2', 'assets/portraits/josebrokenhelmettalke2.webp', {
      frameWidth: 496, frameHeight: 864,
    });

    // ── Nanobot swarm spritesheet ─────────────────────────────────────────
    this.load.spritesheet('nanobot_swarm', 'assets/nanobots/nanobotswarmanimation.webp', {
      frameWidth: 640, frameHeight: 640,  // 3840/6=640 (6x6 grid, 36 frames)
    });
  }

  create() {
    if (this.textures.exists("boss-aax-img")) {
      const src = this.textures.get("boss-aax-img").source[0];
      if (src.width > 32) {
        const img = this._removeWhiteBG(src.image);
        this.textures.addSpriteSheet("boss-aax", img, {
          frameWidth: Math.floor(src.width / 3),
          frameHeight: Math.floor(src.height / 4),
        });
      }
      this.textures.remove("boss-aax-img");
    }

    const sheetDefs = [
      { rawKey: "aax-horn-entry-img", key: "aax-horn-entry" },
      { rawKey: "aax-expressions-img", key: "aax-expressions" },
      { rawKey: "aax-death-img", key: "aax-death" },
    ];
    for (const { rawKey, key } of sheetDefs) {
      if (this.textures.exists(rawKey)) {
        const src = this.textures.get(rawKey).source[0];
        if (src.width > 32) {
          const cleaned = this._removeWhiteBG(src.image);
          this.textures.addSpriteSheet(key, cleaned, {
            frameWidth: 640,
            frameHeight: 736,
          });
        }
        this.textures.remove(rawKey);
      }
    }

    // Remove white background from MK-VI Omega ship sprite (Ship_LVL_Final.png)
    if (this.textures.exists('cp_player_lv6')) {
      const lv6Src = this.textures.get('cp_player_lv6').source[0];
      if (lv6Src.width > 32) {
        const cleaned = this._removeWhiteBG(lv6Src.image);
        this.textures.remove('cp_player_lv6');
        this.textures.addImage('cp_player_lv6', cleaned);
      }
    }

    this._processDropPNGs();      // strip solid backgrounds from AI-generated PNGs
    this._generateDropTextures(); // programmatic fallback for any that didn't load
    this._processUpgradeIcons();  // circle-clip AI-generated upgrade icons
    this._generatePortraitPlaceholders(); // narrative system placeholder portraits
    this._generateParticleTextures(); // ART-02: placeholder particle textures for Phase 25
    this._generateAmbientTextures(); // ART-04: ambient nebula & debris textures for Phase 27
    this._generateTotemTextures();   // TOTEM-13: procedural totem sprite textures for Phase 28
    this._createLudoAnimations();    // Create animations from Ludo animated spritesheets
    this.scene.start("Menu");
  }

  // Strip solid backgrounds from AI-generated drop PNGs.
  // Uses corner-flood-fill so it handles any BG color (black, white, grey).
  _processDropPNGs() {
    for (const type of ['heart', 'shield', 'bomb', 'magnet', 'boost']) {
      const srcKey = `drop_${type}_src`;
      if (!this.textures.exists(srcKey)) continue;
      const src = this.textures.get(srcKey).source[0];
      // Require a real image, not Phaser's tiny error placeholder
      if (src && src.width > 32) {
        try {
          const canvas = this._removeCornerBG(src.image);
          this.textures.addCanvas(`drop_${type}`, canvas);
        } catch (e) {
          console.warn(`[drops] bg removal failed for ${type}, falling back to programmatic`);
        }
      }
      this.textures.remove(srcKey);
    }
  }

  // Flood-fill background removal seeded from all 4 corners.
  // Works for any uniform BG color (black, white, grey, etc.).
  _removeCornerBG(image, thresh = 50) {
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const px = data.data;
    const w = canvas.width;
    const h = canvas.height;

    // Use top-left corner as the reference background color
    const bgR = px[0], bgG = px[1], bgB = px[2];

    const visited = new Uint8Array(w * h);
    const qx = [], qy = [];

    const tryAdd = (x, y) => {
      if (x < 0 || x >= w || y < 0 || y >= h) return;
      const pi = y * w + x;
      if (visited[pi]) return;
      const i = pi * 4;
      const dist = Math.abs(px[i] - bgR) + Math.abs(px[i + 1] - bgG) + Math.abs(px[i + 2] - bgB);
      if (dist < thresh) {
        visited[pi] = 1;
        qx.push(x); qy.push(y);
      }
    };

    // Seed from all 4 corners
    tryAdd(0, 0); tryAdd(w - 1, 0); tryAdd(0, h - 1); tryAdd(w - 1, h - 1);

    let qi = 0;
    while (qi < qx.length) {
      const x = qx[qi], y = qy[qi]; qi++;
      px[(y * w + x) * 4 + 3] = 0; // transparent
      tryAdd(x - 1, y); tryAdd(x + 1, y);
      tryAdd(x, y - 1); tryAdd(x, y + 1);
    }

    ctx.putImageData(data, 0, 0);
    return canvas;
  }

  // Circle-clip AI-generated upgrade icons so they display as perfect circles
  // with no white/grey square corners from the source PNG.
  _processUpgradeIcons() {
    const SIZE = 172; // matches ICON_R * 2 in UpgradeCardUI (86 * 2)
    const ids = [
      'G01','G02','G03','G04','G05','G06',
      'Gn01','Gn02','Gn03','Gn04','Gn05','Gn06','Gn07','Gn08',
      'B01','B02','B03','B04','B05','B06','B07','B08',
      'P01','P02','P03','P04','P05','P06','P07','P08',
      'R01','R02','R03','R04','R05','R06',
      'Au01','Au02','Au03','Au04',
    ];
    for (const id of ids) {
      const srcKey = `upgrade_${id}_src`;
      if (!this.textures.exists(srcKey)) continue;
      const src = this.textures.get(srcKey).source[0];
      if (!src || src.width < 32) { this.textures.remove(srcKey); continue; }
      try {
        const canvas = document.createElement('canvas');
        canvas.width  = SIZE;
        canvas.height = SIZE;
        const ctx = canvas.getContext('2d');
        ctx.save();
        ctx.beginPath();
        ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 1, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(src.image, 0, 0, SIZE, SIZE);
        ctx.restore();
        this.textures.addCanvas(`upgrade_${id}`, canvas);
      } catch (e) {
        console.warn(`[upgrade-icons] circle-clip failed for ${id}:`, e.message);
      }
      this.textures.remove(srcKey);
    }
  }

  _generateDropTextures() {
    const SIZE = 80;
    // backing: subtle tinted circle so icon reads against varied backgrounds without a solid box
    const types = {
      heart:        { draw: this._drawHeart.bind(this),       backing: 0x220000 },
      shield:       { draw: this._drawShield.bind(this),      backing: 0x001133 },
      bomb:         { draw: this._drawBomb.bind(this),        backing: 0x221100 },
      magnet:       { draw: this._drawMagnet.bind(this),      backing: 0x003322 },
      boost:        { draw: this._drawBoost.bind(this),       backing: 0x221100 },
    };

    for (const [type, cfg] of Object.entries(types)) {
      // Skip if already registered by _processDropPNGs() (AI PNG loaded successfully)
      if (this.textures.exists(`drop_${type}`)) continue;

      const gfx = this.make.graphics({ x: 0, y: 0, add: false });
      // Subtle backing circle (tinted, 0.3 opacity) — gives depth without a visible black box
      gfx.fillStyle(cfg.backing, 0.3);
      gfx.fillCircle(40, 40, 38);
      // Icon shape centered at (40, 40)
      cfg.draw(gfx);
      gfx.generateTexture(`drop_${type}`, SIZE, SIZE);
      gfx.destroy();
    }
  }

  _drawHeart(gfx) {
    const cx = 40, cy = 44, r = 20;
    gfx.fillStyle(0xFF2244, 1);
    gfx.beginPath();
    const pts = [
      { x: cx,           y: cy + r * 0.9  },
      { x: cx - r * 0.55, y: cy + r * 0.35 },
      { x: cx - r * 0.95, y: cy           },
      { x: cx - r * 0.95, y: cy - r * 0.3  },
      { x: cx - r * 0.7,  y: cy - r * 0.6  },
      { x: cx - r * 0.35, y: cy - r * 0.7  },
      { x: cx,            y: cy - r * 0.45  },
      { x: cx + r * 0.35, y: cy - r * 0.7  },
      { x: cx + r * 0.7,  y: cy - r * 0.6  },
      { x: cx + r * 0.95, y: cy - r * 0.3  },
      { x: cx + r * 0.95, y: cy           },
      { x: cx + r * 0.55, y: cy + r * 0.35 },
    ];
    gfx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) gfx.lineTo(pts[i].x, pts[i].y);
    gfx.closePath();
    gfx.fillPath();
  }

  _drawShield(gfx) {
    const cx = 40, cy = 40;
    gfx.fillStyle(0x4488FF, 1);
    gfx.beginPath();
    gfx.moveTo(cx,      cy + 30);
    gfx.lineTo(cx - 24, cy +  4);
    gfx.lineTo(cx - 26, cy - 14);
    gfx.lineTo(cx,      cy - 22);
    gfx.lineTo(cx + 26, cy - 14);
    gfx.lineTo(cx + 24, cy +  4);
    gfx.closePath();
    gfx.fillPath();
  }

  _drawBomb(gfx) {
    const cx = 40, cy = 44;
    // Dark gray body (visible on dark background)
    gfx.fillStyle(0x444444, 1);
    gfx.fillCircle(cx, cy, 22);
    // White highlight
    gfx.fillStyle(0xffffff, 0.5);
    gfx.fillCircle(cx - 8, cy - 8, 6);
    // Brown fuse
    gfx.lineStyle(4, 0x886633, 1);
    gfx.beginPath();
    gfx.moveTo(cx, cy - 22);
    gfx.lineTo(cx + 8, cy - 32);
    gfx.strokePath();
    // Orange tip
    gfx.fillStyle(0xFF6600, 1);
    gfx.fillCircle(cx + 8, cy - 33, 4);
    gfx.fillStyle(0xFFDD00, 0.8);
    gfx.fillCircle(cx + 8, cy - 33, 2);
  }

  _drawMagnet(gfx) {
    const cx = 40, cy = 42;
    const armW = 10, armH = 20, gapW = 14;
    gfx.fillStyle(0x00DDCC, 1);
    // Left arm
    gfx.fillRect(cx - gapW - armW, cy - armH, armW, armH + 8);
    // Right arm
    gfx.fillRect(cx + gapW,        cy - armH, armW, armH + 8);
    // Top connecting arc approximated as filled rect + circle
    gfx.fillRect(cx - gapW - armW, cy - armH - 14, gapW * 2 + armW * 2, 14);
    gfx.fillCircle(cx, cy - armH - 7, gapW + armW / 2);
    // Pole tips: left=red, right=blue
    gfx.fillStyle(0xFF2222, 1);
    gfx.fillRect(cx - gapW - armW, cy - 4, armW, 12);
    gfx.fillStyle(0x2222FF, 1);
    gfx.fillRect(cx + gapW,        cy - 4, armW, 12);
  }

  _drawBoost(gfx) {
    const cx = 40, cy = 40;
    gfx.fillStyle(0xFFCC00, 1);
    // Left chevron
    gfx.beginPath();
    gfx.moveTo(cx - 16, cy - 24);
    gfx.lineTo(cx -  4, cy);
    gfx.lineTo(cx - 16, cy + 24);
    gfx.lineTo(cx -  8, cy + 24);
    gfx.lineTo(cx +  4, cy);
    gfx.lineTo(cx -  8, cy - 24);
    gfx.closePath();
    gfx.fillPath();
    // Right chevron
    gfx.beginPath();
    gfx.moveTo(cx +  2, cy - 24);
    gfx.lineTo(cx + 14, cy);
    gfx.lineTo(cx +  2, cy + 24);
    gfx.lineTo(cx + 10, cy + 24);
    gfx.lineTo(cx + 22, cy);
    gfx.lineTo(cx + 10, cy - 24);
    gfx.closePath();
    gfx.fillPath();
  }

  // Generate canvas-drawn placeholder portraits for narrative system.
  // Flat colored squares with character initial — replaced by real art later.
  _generatePortraitPlaceholders() {
    const portraits = {
      darian_neutral:    { bg: 0x1A3A5C, label: 'D',  border: 0x4FC3F7 },
      darian_open:       { bg: 0x1A3A5C, label: 'D+', border: 0x4FC3F7 },
      figgykun_normal:   { bg: 0x1A4C1A, label: 'F',  border: 0x66BB6A },
      figgykun_beforehelmet: { bg: 0x1A4C1A, label: 'F',  border: 0x66BB6A },
      figgykun_nervous:  { bg: 0x1A4C1A, label: 'F',  border: 0x66BB6A },
      figgykun_scared:   { bg: 0x3C2A00, label: 'F!', border: 0x66BB6A },
      figgykun_cracked:  { bg: 0x3C2A00, label: 'F!', border: 0x66BB6A },
      figgykun_defeated: { bg: 0x1A3A1A, label: 'F~', border: 0x66BB6A },
      jose_steady:       { bg: 0x0A3A3A, label: 'J',  border: 0x00BCD4 },
      jose_bright:       { bg: 0x0A4A4A, label: 'J+', border: 0x00BCD4 },
      jose_flicker:      { bg: 0x0A2A3A, label: 'J~', border: 0x00BCD4 },
      jose_dark:         { bg: 0x0A1A2A, label: 'J-', border: 0x00BCD4 },
      aax_calm:          { bg: 0x3A1A0A, label: 'A',  border: 0xFF5722 },
      aax_smug:          { bg: 0x4A2A0A, label: 'A;', border: 0xFF5722 },
      aax_rage:          { bg: 0x5A0A0A, label: 'A!', border: 0xFF5722 },
      aax_unhinged:      { bg: 0x5A2A0A, label: 'A*', border: 0xFF5722 },
    };

    const SIZE = 80;
    for (const [key, cfg] of Object.entries(portraits)) {
      if (this.textures.exists(key)) continue; // skip if real art exists
      const gfx = this.make.graphics({ x: 0, y: 0, add: false });
      gfx.fillStyle(cfg.bg, 1);
      gfx.fillRect(0, 0, SIZE, SIZE);
      gfx.lineStyle(2, cfg.border, 1);
      gfx.strokeRect(1, 1, SIZE - 2, SIZE - 2);
      gfx.generateTexture(key, SIZE, SIZE);
      gfx.destroy();

      // Add character label via a small text rendered to canvas
      const canvas = this.textures.get(key).source[0].image;
      if (canvas?.getContext) {
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 32px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cfg.label, SIZE / 2, SIZE / 2);
      }
    }
  }

  // ART-02: Placeholder particle textures — will be replaced with
  // Ludo-generated art when user says "call Ludo now".
  // Generates 4 texture keys used by all downstream particle emitters:
  //   particle_circle (16x16), particle_spark (8x8),
  //   particle_soft (32x32), particle_ring (32x32).
  _generateParticleTextures() {
    // 1. particle_circle — 16x16 filled white circle with soft alpha gradient
    if (!this.textures.exists('particle_circle')) {
      const SIZE_C = 16;
      const canvas = document.createElement('canvas');
      canvas.width = SIZE_C;
      canvas.height = SIZE_C;
      const ctx = canvas.getContext('2d');
      // Radial gradient: center fully opaque white, edge transparent
      const grad = ctx.createRadialGradient(
        SIZE_C / 2, SIZE_C / 2, 0,
        SIZE_C / 2, SIZE_C / 2, SIZE_C / 2,
      );
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.4, 'rgba(255,255,255,0.8)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, SIZE_C, SIZE_C);
      this.textures.addCanvas('particle_circle', canvas);
    }

    // 2. particle_spark — 8x8 bright white filled rectangle (tiny, fast)
    if (!this.textures.exists('particle_spark')) {
      const SIZE_S = 8;
      const canvas = document.createElement('canvas');
      canvas.width = SIZE_S;
      canvas.height = SIZE_S;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(1, 1, SIZE_S - 2, SIZE_S - 2);
      this.textures.addCanvas('particle_spark', canvas);
    }

    // 3. particle_soft — 32x32 larger soft circle (thrust trail, ambient effects)
    if (!this.textures.exists('particle_soft')) {
      const SIZE_L = 32;
      const canvas = document.createElement('canvas');
      canvas.width = SIZE_L;
      canvas.height = SIZE_L;
      const ctx = canvas.getContext('2d');
      const grad = ctx.createRadialGradient(
        SIZE_L / 2, SIZE_L / 2, 0,
        SIZE_L / 2, SIZE_L / 2, SIZE_L / 2,
      );
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.3, 'rgba(255,255,255,0.6)');
      grad.addColorStop(0.7, 'rgba(255,255,255,0.2)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, SIZE_L, SIZE_L);
      this.textures.addCanvas('particle_soft', canvas);
    }

    // 4. particle_ring — 32x32 ring (stroke only, no fill, lineWidth 2)
    //    Used for boss warning expanding ring effects.
    if (!this.textures.exists('particle_ring')) {
      const SIZE_R = 32;
      const canvas = document.createElement('canvas');
      canvas.width = SIZE_R;
      canvas.height = SIZE_R;
      const ctx = canvas.getContext('2d');
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(SIZE_R / 2, SIZE_R / 2, SIZE_R / 2 - 2, 0, Math.PI * 2);
      ctx.stroke();
      this.textures.addCanvas('particle_ring', canvas);
    }
  }

  // ART-04: Ambient space textures — semi-transparent nebula cloud and small debris chunk.
  // Used by ParallaxBackground to populate far/mid parallax layers with drifting objects.
  _generateAmbientTextures() {
    // 1. nebula_ambient — 128x128 soft cloud shape via overlapping radial gradients
    if (!this.textures.exists('nebula_ambient')) {
      const SIZE_N = 128;
      const canvas = document.createElement('canvas');
      canvas.width = SIZE_N;
      canvas.height = SIZE_N;
      const ctx = canvas.getContext('2d');

      // Three overlapping radial gradients for organic nebula shape
      const colors = [
        { r: 60, g: 80, b: 180 },   // blue
        { r: 120, g: 40, b: 160 },   // purple
        { r: 40, g: 140, b: 160 },   // teal
      ];
      for (let i = 0; i < 3; i++) {
        const c = colors[i];
        const ox = 64 + (i - 1) * 20;              // offset centers for organic shape
        const oy = 64 + (i === 1 ? -15 : 10);
        const grad = ctx.createRadialGradient(ox, oy, 0, ox, oy, 60);
        grad.addColorStop(0, `rgba(${c.r},${c.g},${c.b},0.3)`);
        grad.addColorStop(0.5, `rgba(${c.r},${c.g},${c.b},0.1)`);
        grad.addColorStop(1, `rgba(${c.r},${c.g},${c.b},0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, SIZE_N, SIZE_N);
      }
      this.textures.addCanvas('nebula_ambient', canvas);
    }

    // 2. debris_ambient — 16x16 irregular polygon in grey/brown tones
    if (!this.textures.exists('debris_ambient')) {
      const SIZE_D = 16;
      const canvas = document.createElement('canvas');
      canvas.width = SIZE_D;
      canvas.height = SIZE_D;
      const ctx = canvas.getContext('2d');

      // Irregular polygon for rocky debris look
      ctx.fillStyle = 'rgba(140,130,120,0.8)';
      ctx.beginPath();
      ctx.moveTo(3, 6);
      ctx.lineTo(7, 2);
      ctx.lineTo(13, 4);
      ctx.lineTo(14, 10);
      ctx.lineTo(10, 14);
      ctx.lineTo(4, 12);
      ctx.closePath();
      ctx.fill();

      // Slight highlight edge for depth
      ctx.strokeStyle = 'rgba(180,170,160,0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
      this.textures.addCanvas('debris_ambient', canvas);
    }
  }

  // TOTEM-13: Totem sprite textures — Ludo-generated art with canvas fallback.
  _generateTotemTextures() {
    // Use Ludo-generated art if loaded, aliasing to the keys TotemManager expects
    if (this.textures.exists('ludo_totem_ready')) {
      // Alias Ludo textures to the keys used by TotemManager
      if (!this.textures.exists('totem_sprite_ready'))
        this.textures.addImage('totem_sprite_ready', this.textures.get('ludo_totem_ready').source[0].image);
      if (!this.textures.exists('totem_sprite_activating') && this.textures.exists('ludo_totem_activating'))
        this.textures.addImage('totem_sprite_activating', this.textures.get('ludo_totem_activating').source[0].image);
      if (!this.textures.exists('totem_sprite_dormant') && this.textures.exists('ludo_totem_dormant'))
        this.textures.addImage('totem_sprite_dormant', this.textures.get('ludo_totem_dormant').source[0].image);
      console.log('[PreloadScene] Using Ludo-generated totem art');
      return; // Skip canvas fallback
    }

    // Fallback: procedural canvas textures
    console.log('[PreloadScene] Ludo totem art not loaded — using procedural fallback');
    const SIZE = 64;

    // ── Helper: draw the obelisk shape + optional energy effects ──
    const drawTotem = (ctx, baseColor, glowColor, energyColor, isDormant) => {
      const cx = SIZE / 2;
      const cy = SIZE / 2;

      // --- Dark base hexagon (wider bottom, narrower top) for 3D monolith feel ---
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx - 14, cy + 22);  // bottom-left
      ctx.lineTo(cx + 14, cy + 22);  // bottom-right
      ctx.lineTo(cx + 10, cy - 24);  // top-right
      ctx.lineTo(cx, cy - 28);       // apex
      ctx.lineTo(cx - 10, cy - 24);  // top-left
      ctx.closePath();

      // Gradient fill: darker at bottom, lighter at top
      const bodyGrad = ctx.createLinearGradient(cx, cy + 22, cx, cy - 28);
      bodyGrad.addColorStop(0, baseColor.dark);
      bodyGrad.addColorStop(0.5, baseColor.mid);
      bodyGrad.addColorStop(1, baseColor.light);
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.restore();

      if (isDormant) {
        // Dormant: no glow, no conduits, just the silhouette at reduced alpha
        return;
      }

      // --- Inner glow gradient from center ---
      const glowGrad = ctx.createRadialGradient(cx, cy - 4, 0, cx, cy - 4, 24);
      glowGrad.addColorStop(0, glowColor.center);
      glowGrad.addColorStop(0.6, glowColor.mid);
      glowGrad.addColorStop(1, glowColor.edge);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = glowGrad;
      ctx.fillRect(0, 0, SIZE, SIZE);
      ctx.globalCompositeOperation = 'source-over';

      // --- Energy conduit lines (3-4 glowing lines along surface) ---
      ctx.strokeStyle = energyColor;
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = 0.8;

      // Left conduit
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy + 12);
      ctx.lineTo(cx - 6, cy - 4);
      ctx.lineTo(cx - 4, cy - 16);
      ctx.stroke();

      // Right conduit
      ctx.beginPath();
      ctx.moveTo(cx + 8, cy + 12);
      ctx.lineTo(cx + 6, cy - 4);
      ctx.lineTo(cx + 4, cy - 16);
      ctx.stroke();

      // Center conduit
      ctx.beginPath();
      ctx.moveTo(cx, cy + 14);
      ctx.lineTo(cx, cy - 18);
      ctx.stroke();

      // Small energy dots along conduits
      ctx.globalAlpha = 1.0;
      ctx.fillStyle = energyColor;
      const dots = [
        [cx - 6, cy + 2], [cx + 6, cy + 2],
        [cx, cy - 8], [cx - 3, cy - 14],
      ];
      for (const [dx, dy] of dots) {
        ctx.beginPath();
        ctx.arc(dx, dy, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // --- Bright core highlight at upper third (focal point) ---
      const coreGrad = ctx.createRadialGradient(cx, cy - 10, 0, cx, cy - 10, 8);
      coreGrad.addColorStop(0, 'rgba(255,255,255,0.9)');
      coreGrad.addColorStop(0.4, glowColor.center);
      coreGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = coreGrad;
      ctx.fillRect(0, 0, SIZE, SIZE);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1.0;
    };

    // 1. totem_sprite_ready — Teal sci-fi obelisk with energy conduits
    if (!this.textures.exists('totem_sprite_ready')) {
      const canvas = document.createElement('canvas');
      canvas.width = SIZE;
      canvas.height = SIZE;
      const ctx = canvas.getContext('2d');
      drawTotem(ctx,
        { dark: '#0a2a2a', mid: '#1a4a4a', light: '#2a6a5a' },
        { center: 'rgba(0,255,204,0.6)', mid: 'rgba(0,255,204,0.2)', edge: 'rgba(0,255,204,0)' },
        '#00ffcc',
        false,
      );
      this.textures.addCanvas('totem_sprite_ready', canvas);
    }

    // 2. totem_sprite_activating — Orange/gold energy buildup
    if (!this.textures.exists('totem_sprite_activating')) {
      const canvas = document.createElement('canvas');
      canvas.width = SIZE;
      canvas.height = SIZE;
      const ctx = canvas.getContext('2d');
      drawTotem(ctx,
        { dark: '#2a1a0a', mid: '#4a3a1a', light: '#6a5a2a' },
        { center: 'rgba(255,170,0,0.7)', mid: 'rgba(255,170,0,0.3)', edge: 'rgba(255,170,0,0)' },
        '#ffcc44',
        false,
      );
      // Additional outer glow ring to simulate energy buildup
      const outerGlow = ctx.createRadialGradient(SIZE / 2, SIZE / 2, 20, SIZE / 2, SIZE / 2, 32);
      outerGlow.addColorStop(0, 'rgba(255,170,0,0)');
      outerGlow.addColorStop(0.5, 'rgba(255,170,0,0.15)');
      outerGlow.addColorStop(1, 'rgba(255,170,0,0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = outerGlow;
      ctx.fillRect(0, 0, SIZE, SIZE);
      ctx.globalCompositeOperation = 'source-over';
      this.textures.addCanvas('totem_sprite_activating', canvas);
    }

    // 3. totem_sprite_dormant — Grey, desaturated, no glow
    if (!this.textures.exists('totem_sprite_dormant')) {
      const canvas = document.createElement('canvas');
      canvas.width = SIZE;
      canvas.height = SIZE;
      const ctx = canvas.getContext('2d');
      ctx.globalAlpha = 0.6; // Lower overall alpha for "spent" look
      drawTotem(ctx,
        { dark: '#1a1a1a', mid: '#333333', light: '#444444' },
        {}, // not used when dormant
        '',  // not used when dormant
        true,
      );
      ctx.globalAlpha = 1.0;
      this.textures.addCanvas('totem_sprite_dormant', canvas);
    }
  }

  /**
   * Create Phaser animations from Ludo-generated animated spritesheets.
   * Each spritesheet is a 4x4 grid (16 frames). Guard with texture existence
   * checks so the game still works if any spritesheet failed to load.
   */
  _createLudoAnimations() {
    // Totem ready — slow idle loop (8 fps)
    if (this.textures.exists('ludo_totem_ready_anim')) {
      this.anims.create({
        key: 'anim_totem_ready',
        frames: this.anims.generateFrameNumbers('ludo_totem_ready_anim', { start: 0, end: 15 }),
        frameRate: 8,
        repeat: -1,
      });
    }
    // Totem activating — faster energy buildup loop (10 fps)
    if (this.textures.exists('ludo_totem_activating_anim')) {
      this.anims.create({
        key: 'anim_totem_activating',
        frames: this.anims.generateFrameNumbers('ludo_totem_activating_anim', { start: 0, end: 15 }),
        frameRate: 10,
        repeat: -1,
      });
    }
    // Warp portal — swirling portal loop (12 fps)
    if (this.textures.exists('ludo_warp_portal_anim')) {
      this.anims.create({
        key: 'anim_warp_portal',
        frames: this.anims.generateFrameNumbers('ludo_warp_portal_anim', { start: 0, end: 15 }),
        frameRate: 12,
        repeat: -1,
      });
    }
    // Black hole — slow ominous rotation (6 fps)
    if (this.textures.exists('ludo_black_hole_anim')) {
      this.anims.create({
        key: 'anim_black_hole',
        frames: this.anims.generateFrameNumbers('ludo_black_hole_anim', { start: 0, end: 15 }),
        frameRate: 6,
        repeat: -1,
      });
    }
    // Shrine heal — green healing pulse (8 fps)
    if (this.textures.exists('ludo_shrine_heal_anim')) {
      this.anims.create({
        key: 'anim_shrine_heal',
        frames: this.anims.generateFrameNumbers('ludo_shrine_heal_anim', { start: 0, end: 15 }),
        frameRate: 8,
        repeat: -1,
      });
    }
    // Shrine speed — yellow lightning flash (10 fps)
    if (this.textures.exists('ludo_shrine_speed_anim')) {
      this.anims.create({
        key: 'anim_shrine_speed',
        frames: this.anims.generateFrameNumbers('ludo_shrine_speed_anim', { start: 0, end: 15 }),
        frameRate: 10,
        repeat: -1,
      });
    }
    // Shrine mystery — purple swirl (8 fps)
    if (this.textures.exists('ludo_shrine_mystery_anim')) {
      this.anims.create({
        key: 'anim_shrine_mystery',
        frames: this.anims.generateFrameNumbers('ludo_shrine_mystery_anim', { start: 0, end: 15 }),
        frameRate: 8,
        repeat: -1,
      });
    }
    // Shrine cursed — dark red ominous pulse (6 fps)
    if (this.textures.exists('ludo_shrine_cursed_anim')) {
      this.anims.create({
        key: 'anim_shrine_cursed',
        frames: this.anims.generateFrameNumbers('ludo_shrine_cursed_anim', { start: 0, end: 15 }),
        frameRate: 6,
        repeat: -1,
      });
    }
    // Gravity planet — slow rotation (4 fps)
    if (this.textures.exists('ludo_gravity_planet_anim')) {
      this.anims.create({
        key: 'anim_gravity_planet',
        frames: this.anims.generateFrameNumbers('ludo_gravity_planet_anim', { start: 0, end: 15 }),
        frameRate: 4,
        repeat: -1,
      });
    }
    // Drone — idle hover bob (8 fps)
    if (this.textures.exists('ludo_drone_anim')) {
      this.anims.create({
        key: 'anim_drone',
        frames: this.anims.generateFrameNumbers('ludo_drone_anim', { start: 0, end: 15 }),
        frameRate: 8,
        repeat: -1,
      });
    }
    // Beacon — light beam pulse (8 fps)
    if (this.textures.exists('ludo_beacon_anim')) {
      this.anims.create({
        key: 'anim_beacon',
        frames: this.anims.generateFrameNumbers('ludo_beacon_anim', { start: 0, end: 15 }),
        frameRate: 8,
        repeat: -1,
      });
    }
    // Blackbox — holographic flicker (10 fps)
    if (this.textures.exists('ludo_blackbox_anim')) {
      this.anims.create({
        key: 'anim_blackbox',
        frames: this.anims.generateFrameNumbers('ludo_blackbox_anim', { start: 0, end: 15 }),
        frameRate: 10,
        repeat: -1,
      });
    }
    // Scan station — scanning beam sweep (8 fps)
    if (this.textures.exists('ludo_scan_station_anim')) {
      this.anims.create({
        key: 'anim_scan_station',
        frames: this.anims.generateFrameNumbers('ludo_scan_station_anim', { start: 0, end: 15 }),
        frameRate: 8,
        repeat: -1,
      });
    }
    // NPC ship — damage smoke effect (6 fps)
    if (this.textures.exists('ludo_npc_ship_anim')) {
      this.anims.create({
        key: 'anim_npc_ship',
        frames: this.anims.generateFrameNumbers('ludo_npc_ship_anim', { start: 0, end: 15 }),
        frameRate: 6,
        repeat: -1,
      });
    }
    // Companion — engine glow (8 fps)
    if (this.textures.exists('ludo_companion_anim')) {
      this.anims.create({
        key: 'anim_companion',
        frames: this.anims.generateFrameNumbers('ludo_companion_anim', { start: 0, end: 15 }),
        frameRate: 8,
        repeat: -1,
      });
    }
  }

  _removeWhiteBG(image) {
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const px = data.data;
    const w = canvas.width;
    const h = canvas.height;

    const idx = (x, y) => (y * w + x) * 4;
    const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

    const colorDist = (r, g, b, ref) =>
      Math.abs(r - ref[0]) + Math.abs(g - ref[1]) + Math.abs(b - ref[2]);

    // A pixel is "neutral" (candidate background) if it is grayish and not near-black.
    // This prevents colourful sprite pixels (orange flames, red horns, skin tones) from
    // ever being added to the BG palette or accidentally removed as background.
    const isNeutral = (r, g, b) => {
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      return (max - min) < 40 && max > 60;
    };

    // Sample full edge perimeter — skip saturated/dark sprite pixels that happen to
    // reach the image border (e.g. flames touching the top edge of the boss sprite).
    const edgeColors = new Map();
    const sampleEdge = (ex, ey) => {
      const i = idx(ex, ey);
      const r = px[i], g = px[i + 1], b = px[i + 2];
      if (!isNeutral(r, g, b)) return;
      const qr = Math.round(r / 5) * 5;
      const qg = Math.round(g / 5) * 5;
      const qb = Math.round(b / 5) * 5;
      const key = `${qr},${qg},${qb}`;
      edgeColors.set(key, (edgeColors.get(key) || 0) + 1);
    };
    for (let ex = 0; ex < w; ex += 3) {
      sampleEdge(ex, 0); sampleEdge(ex, 1); sampleEdge(ex, h - 2); sampleEdge(ex, h - 1);
    }
    for (let ey = 0; ey < h; ey += 3) {
      sampleEdge(0, ey); sampleEdge(1, ey); sampleEdge(w - 2, ey); sampleEdge(w - 1, ey);
    }

    // No neutral edge pixels → no removable background
    if (edgeColors.size === 0) { ctx.putImageData(data, 0, 0); return canvas; }

    const sorted = [...edgeColors.entries()].sort((a, b) => b[1] - a[1]);
    const bgPalette = sorted.slice(0, 4).map(e => e[0].split(',').map(Number));

    const THRESH = 60;

    // A pixel is BG only if it is neutral AND colour-close to the detected palette.
    // Colourful pixels are never classified as background regardless of palette proximity.
    const isBG = (x, y) => {
      const i = idx(x, y);
      const r = px[i], g = px[i + 1], b = px[i + 2];
      if (!isNeutral(r, g, b)) return false;
      return bgPalette.some(ref => colorDist(r, g, b, ref) < THRESH);
    };

    // Pass 1: flood-fill from all edge BG pixels (removes outer/connected background)
    const removed = new Uint8Array(w * h);
    const queue = [];
    for (let x = 0; x < w; x++) {
      if (isBG(x, 0))     { removed[x] = 1;               queue.push(x); }
      if (isBG(x, h - 1)) { const bi = (h - 1) * w + x;  removed[bi] = 1; queue.push(bi); }
    }
    for (let y = 1; y < h - 1; y++) {
      if (isBG(0, y))     { removed[y * w] = 1;           queue.push(y * w); }
      if (isBG(w - 1, y)) { const ri = y * w + w - 1;     removed[ri] = 1; queue.push(ri); }
    }
    let head = 0;
    while (head < queue.length) {
      const pi = queue[head++];
      const x = pi % w, y = (pi - x) / w;
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
        const npi = ny * w + nx;
        if (removed[npi]) continue;
        if (isBG(nx, ny)) { removed[npi] = 1; queue.push(npi); }
      }
    }

    // Pass 2: remove interior BG islands — checkerboard regions enclosed by sprite
    // content (e.g. the area behind the boss head, surrounded by flames) are never
    // reachable from the edge by the flood-fill above, so sweep globally and remove
    // any remaining pixel that still qualifies as BG.
    for (let i = 0; i < w * h; i++) {
      if (!removed[i]) {
        const x = i % w, y = (i - x) / w;
        if (isBG(x, y)) removed[i] = 1;
      }
    }

    // Apply transparency
    for (let i = 0; i < w * h; i++) {
      if (removed[i]) px[i * 4 + 3] = 0;
    }

    // Anti-alias: fade neutral edge pixels bordering removed areas
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const pi = y * w + x;
        if (removed[pi]) continue;
        const i = idx(x, y);
        const r = px[i], g = px[i + 1], b = px[i + 2];
        if (!isNeutral(r, g, b)) continue;
        const minDist = Math.min(...bgPalette.map(ref => colorDist(r, g, b, ref)));
        if (minDist < THRESH) {
          let bordersRemoved = false;
          for (const [dx, dy] of DIRS) {
            const nx = x + dx, ny = y + dy;
            if (nx >= 0 && nx < w && ny >= 0 && ny < h && removed[ny * w + nx]) {
              bordersRemoved = true; break;
            }
          }
          if (bordersRemoved) {
            const t = 1 - minDist / THRESH;
            px[i + 3] = Math.floor(px[i + 3] * (1 - t * 0.85));
          }
        }
      }
    }

    ctx.putImageData(data, 0, 0);
    return canvas;
  }
}
