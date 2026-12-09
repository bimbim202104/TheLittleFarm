import { describe, expect, it } from 'vitest';
import { EventBus, GameEvents } from '../src/core/events';
import { createMemoryStore } from '../src/core/storage';
import { createRng } from '../src/core/rng';
import { RewardManager } from '../src/systems/rewardManager';
import { LevelManager } from '../src/systems/levelManager';
import { LEVELS } from '../src/data/levels';

describe('RewardManager (only reacts to game events)', () => {
  it('adds on solve, removes one on fail, never below zero', () => {
    const bus = new EventBus<GameEvents>();
    const rm = new RewardManager(bus, createMemoryStore());
    bus.emit('puzzle:failed', { gameId: 'sudoku', levelId: 'x' });
    expect(rm.total).toBe(0);
    bus.emit('puzzle:solved', { gameId: 'sudoku', levelId: 'x', rewardItems: ['apple'], attemptsUsed: 1 });
    bus.emit('puzzle:solved', { gameId: 'sudoku', levelId: 'x', rewardItems: ['banana'], attemptsUsed: 1 });
    expect(rm.total).toBe(2);
    bus.emit('puzzle:failed', { gameId: 'sudoku', levelId: 'x' });
    expect(rm.inventory).toEqual({ apple: 1 });
  });

  it('persists the basket', () => {
    const store = createMemoryStore();
    const bus = new EventBus<GameEvents>();
    new RewardManager(bus, store).add('pear', 2);
    expect(new RewardManager(new EventBus<GameEvents>(), store).total).toBe(2);
  });
});

describe('LevelManager', () => {
  it('builds rounds with one distinct picture per symbol', () => {
    const lm = new LevelManager(new EventBus<GameEvents>(), createMemoryStore(), createRng(1));
    for (const level of LEVELS)
      for (let i = 0; i < 20; i++) {
        const round = lm.nextRound(level);
        expect(round.symbols).toHaveLength(level.sudoku.size);
        expect(new Set(round.symbols.map((s) => s.id)).size).toBe(level.sudoku.size);
      }
  });
  it('does not repeat a 2×2 structure back to back', () => {
    const lm = new LevelManager(new EventBus<GameEvents>(), createMemoryStore(), createRng(2));
    let prev = '';
    for (let i = 0; i < 50; i++) {
      const k = lm.nextRound(LEVELS[0]).puzzle.key;
      expect(k).not.toBe(prev);
      prev = k;
    }
  });
});
