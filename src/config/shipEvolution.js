// ── Ship Evolution Config ─────────────────────────────────────────────────────
// 6 ship levels, each with a static sprite, display scale, weapon slots,
// and weapon max level. Transition spritesheets animate between levels.

export const SHIP_LEVELS = [
  {
    level: 1,
    textureKey: 'cp_player_lv1',
    scale: 0.080,
    weaponSlots: 1,
    weaponMaxLevel: 1,
    label: 'MK-I Scout',
  },
  {
    level: 2,
    textureKey: 'cp_player_lv2',
    scale: 0.085,
    weaponSlots: 2,
    weaponMaxLevel: 2,
    label: 'MK-II Striker',
  },
  {
    level: 3,
    textureKey: 'cp_player_lv3',
    scale: 0.082,
    weaponSlots: 2,
    weaponMaxLevel: 3,
    label: 'MK-III Vanguard',
  },
  {
    level: 4,
    textureKey: 'cp_player_lv4',
    scale: 0.100,
    weaponSlots: 3,
    weaponMaxLevel: 3,
    label: 'MK-IV Dreadnought',
  },
  {
    level: 5,
    textureKey: 'cp_player_lv5',
    scale: 0.094,
    weaponSlots: 3,
    weaponMaxLevel: 4,
    label: 'MK-V Apex',
  },
  {
    level: 6,
    textureKey: 'cp_player_lv6',
    scale: 0.113,
    weaponSlots: 4, // was 3 — Lvl 6 was a combat no-op at wave 11 (balance audit §8)
    weaponMaxLevel: 4,
    label: 'MK-VI Omega',
  },
];

// Which wave triggers each evolution (wave number -> target ship level)
export const EVOLUTION_TRIGGERS = {
  2: 2,
  5: 3,
  7: 4,
  9: 5,
  11: 6,
};

// Messages shown during each evolution
export const EVOLUTION_MESSAGES = {
  2: { title: 'NANOBOT UPGRADE', subtitle: 'Weapon Bay Expanded', detail: '2 weapon slots · Weapon Lv.2 unlocked', nanobotText: 'Nanobots are upgrading your ship...' },
  3: { title: 'NANOBOT UPGRADE', subtitle: 'Weapon Core Enhanced', detail: 'Weapon Lv.3 unlocked', nanobotText: 'Nanobots are upgrading your ship...' },
  4: { title: 'NANOBOT UPGRADE', subtitle: 'Full Arsenal', detail: '3 weapon slots unlocked', nanobotText: 'Nanobots are upgrading your ship...' },
  5: { title: 'CORE OVERCHARGE', subtitle: 'Weapons Overcharged', detail: 'Weapon Level 4 unlocked', nanobotText: 'Nanobots are overcharging your core...' },
  6: { title: 'FINAL EVOLUTION', subtitle: 'Omega Protocol', detail: '4 weapon slots unlocked · Maximum weapon level 4', nanobotText: 'Nanobots are initiating Omega Protocol...' },
};
