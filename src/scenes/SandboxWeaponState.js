import { getWeaponDefinition, normalizeWeaponId } from '../config/weaponCatalogue.js';

export function equipSandboxWeapon(scene, id, level) {
  const canonicalId = normalizeWeaponId(id);
  const definition = getWeaponDefinition(canonicalId);
  if (!definition) return null;
  const actualLevel = Math.max(1, Math.min(Number(level) || 1, definition.maxLevel));
  const maxSlots = scene.shipEvolution?.getWeaponSlots?.() ?? 4;
  const alreadyOwned = scene.upgradeManager?.weaponSlots?.has(canonicalId);
  if (!alreadyOwned && scene.upgradeManager?.weaponSlots?.size >= maxSlots) return null;
  const weapon = scene.weaponManager?.addWeapon(canonicalId, actualLevel);
  if (!weapon) return null;
  scene.upgradeManager.weaponSlots.set(canonicalId, weapon.level);
  scene.upgradeManager.ownedUpgrades.set(canonicalId, weapon.level);
  scene.upgradeManager.reconcileSynergies?.({ silent: true });
  return { id: canonicalId, level: weapon.level, weapon };
}

export function removeSandboxWeapon(scene, id) {
  const canonicalId = normalizeWeaponId(id);
  scene.weaponManager?.removeWeapon(canonicalId);
  scene.upgradeManager?.weaponSlots?.delete(canonicalId);
  scene.upgradeManager?.ownedUpgrades?.delete(canonicalId);
  scene.upgradeManager?.reconcileSynergies?.({ silent: true });
  return canonicalId;
}

export function resetSandboxWeaponState(scene) {
  for (const id of [...(scene.weaponManager?.weapons?.keys?.() || [])]) scene.weaponManager.removeWeapon(id);
  scene.upgradeManager.ownedUpgrades = new Map();
  scene.upgradeManager.weaponSlots = new Map();
  scene.upgradeManager.passiveSlots = new Map();
  scene.upgradeManager.activeSynergies.clear();
}
