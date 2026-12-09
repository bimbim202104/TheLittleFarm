import { Attempts, Feedback } from '../shared/attempts';
import { BalancePuzzle } from './types';

export interface BalanceOutcome {
  feedback: Feedback;
  /** indices of questions answered wrongly */
  wrong: number[];
  /** clue scales to glow on the 2nd wrong try (union of the wrong questions' paths) */
  hintClues: number[];
  attemptsLeft: number;
}

/** One page of balance questions: the child writes a number in every blank, then presses Check. */
export class BalanceSession {
  readonly answers: (number | null)[];
  status: 'playing' | 'solved' | 'failed' = 'playing';
  private attempts: Attempts;

  constructor(readonly puzzle: BalancePuzzle, readonly maxAttempts = 3) {
    this.answers = puzzle.questions.map(() => null);
    this.attempts = new Attempts(maxAttempts);
  }

  get wrongAttempts() {
    return this.attempts.wrong;
  }

  /** Write (or clear) a number. No checking happens here. */
  set(question: number, value: number | null): boolean {
    if (this.status !== 'playing' || question < 0 || question >= this.answers.length) return false;
    this.answers[question] = value;
    return true;
  }

  canCheck() {
    return this.status === 'playing' && this.answers.every((a) => a != null);
  }

  check(): BalanceOutcome {
    if (!this.canCheck()) throw new Error('check() needs every blank filled');
    const { questions } = this.puzzle;
    const wrong = questions.map((q, i) => (this.answers[i] === q.answer ? -1 : i)).filter((i) => i >= 0);
    const hintClues = [...new Set(wrong.flatMap((i) => questions[i].path))].sort((a, b) => a - b);
    const feedback = this.attempts.register(wrong.length === 0);
    if (feedback === 'solved') this.status = 'solved';
    if (feedback === 'failed') this.status = 'failed';
    return { feedback, wrong, hintClues, attemptsLeft: this.attempts.left };
  }
}
