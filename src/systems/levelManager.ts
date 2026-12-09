import { createRng, Rng } from '../core/rng';
import { EventBus, GameEvents } from '../core/events';
import { KeyValueStore } from '../core/storage';
import { LEVELS, LevelDef } from '../data/levels';
import { SYMBOL_SETS, SymbolDef } from '../data/symbolSets';
import { generatePuzzle } from '../games/sudoku/generator';
import { Puzzle } from '../games/sudoku/types';

export interface SudokuRound {
  level: LevelDef;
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

  nextRound(level: LevelDef): SudokuRound {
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
