/**
 * Tiny typed event bus. Mini-games only *emit* game events; systems such as
 * the RewardManager subscribe. This keeps each mini-game independent from
 * the farm world (rewards, inventory, progress).
 */
export interface GameEvents {
  /** A puzzle was solved. `rewardItems` are symbol ids the player earned. */
  'puzzle:solved': { gameId: string; levelId: string; rewardItems: string[]; attemptsUsed: number };
  /** The player used all attempts on a puzzle. */
  'puzzle:failed': { gameId: string; levelId: string };
  /** Inventory changed (emitted by RewardManager). */
  'inventory:changed': { total: number; items: Record<string, number>; delta: number; itemId: string | null };
}

type Handler<T> = (payload: T) => void;

export class EventBus<E extends object> {
  private handlers = new Map<keyof E, Set<Handler<any>>>();

  on<K extends keyof E>(type: K, handler: Handler<E[K]>): () => void {
    let set = this.handlers.get(type);
    if (!set) this.handlers.set(type, (set = new Set()));
    set.add(handler);
    return () => set!.delete(handler);
  }

  emit<K extends keyof E>(type: K, payload: E[K]): void {
    this.handlers.get(type)?.forEach((h) => h(payload));
  }
}

export const bus = new EventBus<GameEvents>();
