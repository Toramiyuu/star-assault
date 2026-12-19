/**
 * Backwards-compatible weapon configuration adapters.
 * Canonical data lives in weaponCatalogue.js.
 */
import { WEAPON_CATALOGUE, WEAPON_IDS } from './weaponCatalogue.js';

export const WEAPON_CONFIGS = Object.freeze(Object.fromEntries(WEAPON_IDS.map((id) => {
  const entry = WEAPON_CATALOGUE[id];
  return [id, Object.freeze({
    id,
    name: entry.name,
    category: entry.category,
    description: entry.description,
    glowColor: entry.glowColor,
    starterEligible: entry.starterEligible,
    evolutionPassive: entry.evolutionPassive,
    iconKey: entry.iconKey,
    animationKey: entry.animationKey,
    maxLevel: entry.maxLevel,
  })];
})));

export const WEAPON_STATS = Object.freeze(Object.fromEntries(WEAPON_IDS.map((id) => {
  const entry = WEAPON_CATALOGUE[id];
  return [id, Object.freeze({ name: entry.name, levels: entry.levels })];
})));

export const WEAPON_RATINGS = Object.freeze(Object.fromEntries(
  WEAPON_IDS.map((id) => [id, WEAPON_CATALOGUE[id].ratings]),
));
