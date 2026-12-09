import { describe, expect, it } from 'vitest';
import { EventBus, GameEvents } from '../src/core/events';
import { createMemoryStore } from '../src/core/storage';
import { createRng } from '../src/core/rng';
import { RewardManager } from '../src/systems/rewardManager';
import { LevelManager } from '../src/systems/levelManager';
import { LEVELS, SudokuLevel } from '../src/data/levels';
import { WEIGHT_CHAINS } from '../src/data/symbolSets';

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
        if (level.gameId !== 'sudoku') continue;
        const round = lm.nextRound(level);
        expect(round.symbols).toHaveLength(level.sudoku.size);
        expect(new Set(round.symbols.map((s) => s.id)).size).toBe(level.sudoku.size);
      }
  });
  it('does not repeat a 2×2 structure back to back', () => {
    const lm = new LevelManager(new EventBus<GameEvents>(), createMemoryStore(), createRng(2));
    let prev = '';
    for (let i = 0; i < 50; i++) {
      const k = lm.nextRound(LEVELS[0] as SudokuLevel).puzzle.key;
      expect(k).not.toBe(prev);
      prev = k;
    }
  });
});

describe('LevelManager – balance rounds', () => {
  it('keeps pictures in heavy → light order', () => {
    const lm = new LevelManager(new EventBus<GameEvents>(), createMemoryStore(), createRng(3));
    for (const level of LEVELS)
      for (let i = 0; i < 30; i++) {
        if (level.gameId !== 'balance') continue;
        const round = lm.nextBalanceRound(level);
        expect(round.items).toHaveLength(round.puzzle.weights.length);
        const chain = Object.values(WEIGHT_CHAINS).find((c) => c.includes(round.items[0].id))!;
        const pos = round.items.map((s) => chain.indexOf(s.id));
        expect(pos.every((p, j) => p >= 0 && (j === 0 || p > pos[j - 1]))).toBe(true);
      }
  });
});

describe('Sfx settings', () => {
  it('speaker button cycles all → noMusic → off → all and remembers it', async () => {
    const { Sfx } = await import('../src/systems/sfx');
    const { createMemoryStore } = await import('../src/core/storage');
    const store = createMemoryStore();
    const sfx = new Sfx(store);
    expect(sfx.mode).toBe('all');
    expect(sfx.cycleSound()).toBe('noMusic');
    expect(sfx.cycleSound()).toBe('off');
    expect(new Sfx(store).mode).toBe('off');
    expect(sfx.cycleSound()).toBe('all');
    // without an AudioContext (before the first tap) nothing throws
    sfx.play('correct');
    sfx.say('praise');
  });
});
