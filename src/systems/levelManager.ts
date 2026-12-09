import { createRng, Rng } from '../core/rng';
import { EventBus, GameEvents } from '../core/events';
import { KeyValueStore } from '../core/storage';
import { BalanceLevel, LEVELS, LevelDef, SudokuLevel } from '../data/levels';
import { SYMBOL_SETS, SymbolDef, WEIGHT_CHAINS, findSymbol } from '../data/symbolSets';
import { generatePuzzle } from '../games/sudoku/generator';
import { Puzzle } from '../games/sudoku/types';
import { generateBalance } from '../games/balance/generator';
import { BalancePuzzle } from '../games/balance/types';

export interface BalanceRound {
  level: BalanceLevel;
  puzzle: BalancePuzzle;
  /** items[i] is the picture for chain item i (heaviest first) */
  items: SymbolDef[];
}

export interface SudokuRound {
  level: SudokuLevel;
  puzzle: Puzzle;
  /** symbols[i] is the picture for symbol index i */
  symbols: SymbolDef[];
}

interface LevelProgress {
  solved: number;
  failed: number;
}

/** Picks levels, builds rounds (puzzle + pictures), avoids repeats, tracks progress. */
export class LevelManager {
  private recentKeys = new Map<string, string[]>();
  private recentPictures = new Map<string, string>();
  private progress: Record<string, LevelProgress>;

  constructor(bus: EventBus<GameEvents>, private store: KeyValueStore, private rng: Rng = createRng()) {
    this.progress = store.get('progress', {} as Record<string, LevelProgress>);
    bus.on('puzzle:solved', (e) => this.bump(e.levelId, 'solved'));
    bus.on('puzzle:failed', (e) => this.bump(e.levelId, 'failed'));
  }

  get levels(): LevelDef[] {
    return LEVELS;
  }

  progressOf(levelId: string): LevelProgress {
    return this.progress[levelId] ?? { solved: 0, failed: 0 };
  }

  nextBalanceRound(level: BalanceLevel): BalanceRound {
    const recent = this.recentKeys.get(level.id) ?? [];
    const puzzle = generateBalance(level.balance, { rng: this.rng, avoid: new Set(recent) });
    recent.push(puzzle.key);
    this.recentKeys.set(level.id, recent.slice(-30));
    // pick k pictures from a chain, keeping heavy → light order
    const chain = WEIGHT_CHAINS[this.rng.pick(level.chains)];
    const k = puzzle.weights.length;
    const idx = this.rng
      .shuffle(chain.map((_, i) => i))
      .slice(0, k)
      .sort((a, b) => a - b);
    return { level, puzzle, items: idx.map((i) => findSymbol(chain[i])!) };
  }

  nextRound(level: SudokuLevel): SudokuRound {
    const recent = this.recentKeys.get(level.id) ?? [];
    const puzzle = generatePuzzle(level.sudoku, { rng: this.rng, avoid: new Set(recent) });
    recent.push(puzzle.key);
    // remember a few recent structures (tiny boards have very few)
    this.recentKeys.set(level.id, recent.slice(-(puzzle.size === 2 ? 4 : 30)));

    // choose pictures, avoiding the exact same picture combination twice in a row
    let symbols: SymbolDef[] = [];
    for (let i = 0; i < 10; i++) {
      const set = SYMBOL_SETS[this.rng.pick(level.symbolSets)];
      symbols = this.rng.shuffle(set.symbols.slice()).slice(0, puzzle.size);
      const sig = symbols.map((s) => s.id).sort().join(',');
      if (sig !== this.recentPictures.get(level.id)) {
        this.recentPictures.set(level.id, sig);
        break;
      }
    }
    return { level, puzzle, symbols };
  }

  private bump(levelId: string, field: keyof LevelProgress) {
    const p = (this.progress[levelId] ??= { solved: 0, failed: 0 });
    p[field]++;
    this.store.set('progress', this.progress);
  }
}
