import { validate, ValidationResult } from './validator';
import { Cell, Grid, Puzzle, emptyGrid } from './types';

/**
 * Feedback after a wrong Check, by attempt number:
 *   1 → 'shake'      board shakes, wrong pictures wobble (answers are kept)
 *   2 → 'highlight'  + rows/columns to look at again are highlighted
 *   3 → 'failed'     round over: penalty, then a new puzzle
 * The correct answer is never revealed.
 */
export type Feedback = 'solved' | 'shake' | 'highlight' | 'failed';
export type SessionStatus = 'playing' | 'solved' | 'failed';

export interface CheckOutcome {
  feedback: Feedback;
  attempt: number;
  attemptsLeft: number;
  result: ValidationResult;
}

export class SudokuSession {
  readonly entries: Grid;
  status: SessionStatus = 'playing';
  wrongAttempts = 0;

  constructor(readonly puzzle: Puzzle, readonly maxAttempts = 3) {
    this.entries = emptyGrid(puzzle.size);
  }

  isTarget(cell: Cell): boolean {
    return this.puzzle.targets.some((t) => t.r === cell.r && t.c === cell.c);
  }

  /** Place (or clear with null) a picture. No checking happens here. */
  place(cell: Cell, symbol: number | null): boolean {
    if (this.status !== 'playing' || !this.isTarget(cell)) return false;
    this.entries[cell.r][cell.c] = symbol;
    return true;
  }

  get(cell: Cell): number | null {
    return this.entries[cell.r][cell.c];
  }

  /** Check is only allowed once every target cell is filled. */
  canCheck(): boolean {
    return this.status === 'playing' && this.puzzle.targets.every((t) => this.entries[t.r][t.c] != null);
  }

  check(): CheckOutcome {
    if (!this.canCheck()) throw new Error('check() called before all target cells are filled');
    const result = validate(this.puzzle, this.entries);
    if (result.correct) {
      this.status = 'solved';
      return { feedback: 'solved', attempt: this.wrongAttempts + 1, attemptsLeft: this.maxAttempts - this.wrongAttempts, result };
    }
    this.wrongAttempts++;
    const left = this.maxAttempts - this.wrongAttempts;
    let feedback: Feedback;
    if (left <= 0) {
      this.status = 'failed';
      feedback = 'failed';
    } else feedback = this.wrongAttempts === 1 ? 'shake' : 'highlight';
    return { feedback, attempt: this.wrongAttempts, attemptsLeft: Math.max(0, left), result };
  }

  /** Symbols placed in target cells (used as the reward: they "fly into the basket"). */
  answerSymbols(): number[] {
    return this.puzzle.targets.map((t) => this.entries[t.r][t.c]!).filter((v) => v != null);
  }
}
