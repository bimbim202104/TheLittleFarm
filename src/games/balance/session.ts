import { Attempts, Feedback } from '../shared/attempts';
import { BalancePuzzle } from './types';

export interface BalanceOutcome {
  feedback: Feedback;
  /** -1: left pan heavier (too few on the right), 0: balanced, 1: right pan heavier */
  tilt: -1 | 0 | 1;
  attemptsLeft: number;
}

/** One balance question: the child puts items on the right pan, then presses Check. */
export class BalanceSession {
  count = 0;
  status: 'playing' | 'solved' | 'failed' = 'playing';
  private attempts: Attempts;

  constructor(readonly puzzle: BalancePuzzle, readonly maxAttempts = 3, readonly maxOnPan = 10) {
    this.attempts = new Attempts(maxAttempts);
  }

  get wrongAttempts() {
    return this.attempts.wrong;
  }

  /** Add (+1) or remove (-1) one item. No checking happens here. */
  change(delta: 1 | -1): boolean {
    if (this.status !== 'playing') return false;
    const next = this.count + delta;
    if (next < 0 || next > this.maxOnPan) return false;
    this.count = next;
    return true;
  }

  canCheck() {
    return this.status === 'playing' && this.count > 0;
  }

  /** Which way the scale would tip with the current answer. */
  tilt(): -1 | 0 | 1 {
    const { weights, question } = this.puzzle;
    const left = weights[question.left.item] * question.left.count;
    const right = weights[question.ask] * this.count;
    return left === right ? 0 : left > right ? -1 : 1;
  }

  check(): BalanceOutcome {
    if (!this.canCheck()) throw new Error('check() needs at least one item on the pan');
    const tilt = this.tilt();
    const feedback = this.attempts.register(tilt === 0);
    if (feedback === 'solved') this.status = 'solved';
    if (feedback === 'failed') this.status = 'failed';
    return { feedback, tilt, attemptsLeft: this.attempts.left };
  }
}
