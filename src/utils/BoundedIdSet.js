/** FIFO-bounded membership cache for recent combat IDs. Exact counters live elsewhere. */
export class BoundedIdSet {
  constructor(limit = 4096) {
    this.limit = Math.max(16, limit);
    this._entries = new Map();
  }

  has(id) { return this._entries.has(id); }

  add(id) {
    if (id == null || this._entries.has(id)) return false;
    this._entries.set(id, true);
    if (this._entries.size > this.limit) {
      const oldest = this._entries.keys().next().value;
      this._entries.delete(oldest);
    }
    return true;
  }

  get size() { return this._entries.size; }
  clear() { this._entries.clear(); }
}
