import { EventBus, GameEvents } from '../core/events';
import { KeyValueStore } from '../core/storage';

/**
 * Owns the player's basket / inventory. Mini-games never touch it directly:
 * they emit 'puzzle:solved' / 'puzzle:failed' and this system applies the
 * reward policy. Later the farm (coins, seeds, diamonds…) plugs in here.
 */
export class RewardManager {
  private items: Record<string, number>;
  /** order items were earned, so a penalty removes the most recent one */
  private history: string[];

  constructor(private bus: EventBus<GameEvents>, private store: KeyValueStore) {
    this.items = store.get('inventory', {} as Record<string, number>);
    this.history = store.get('inventoryHistory', [] as string[]);
    bus.on('puzzle:solved', (e) => e.rewardItems.forEach((id) => this.add(id)));
    bus.on('puzzle:failed', () => this.removeOne());
  }

  get total(): number {
    return Object.values(this.items).reduce((a, b) => a + b, 0);
  }

  get inventory(): Readonly<Record<string, number>> {
    return this.items;
  }

  add(itemId: string, amount = 1) {
    this.items[itemId] = (this.items[itemId] ?? 0) + amount;
    for (let i = 0; i < amount; i++) this.history.push(itemId);
    this.save(amount, itemId);
  }

  /** Penalty: remove one item if the basket is not empty. Returns the removed id. */
  removeOne(): string | null {
    if (this.total === 0) return null;
    let id = this.history.pop() ?? null;
    if (!id || !this.items[id]) id = Object.keys(this.items).find((k) => this.items[k] > 0) ?? null;
    if (!id) return null;
    this.items[id]--;
    if (this.items[id] <= 0) delete this.items[id];
    this.save(-1, id);
    return id;
  }

  private save(delta: number, itemId: string | null) {
    this.store.set('inventory', this.items);
    this.store.set('inventoryHistory', this.history.slice(-200));
    this.bus.emit('inventory:changed', { total: this.total, items: { ...this.items }, delta, itemId });
  }
}
