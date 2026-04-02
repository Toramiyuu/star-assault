import { DebugLogger } from './DebugLogger.js';

export class DropUnlockManager {
  constructor(scene) {
    this.scene = scene;
    this.unlockedDrops = new Set(['heart', 'shield']); // Start with basic drops
  }

  /**
   * Unlocks a new drop type, making it eligible to spawn from enemies.
   * @param {string} dropType - The ID of the drop type to unlock (e.g., 'bomb', 'magnet').
   */
  unlockDrop(dropType) {
    if (!this.unlockedDrops.has(dropType)) {
      this.unlockedDrops.add(dropType);
      DebugLogger.instance?.log('GAME', `Drop type UNLOCKED: ${dropType}`);
    }
  }

  /**
   * Returns the list of drop types that may spawn from enemies.
   * @returns {string[]} - Allowed drop type IDs.
   */
  getPool() {
    return Array.from(this.unlockedDrops);
  }
}
