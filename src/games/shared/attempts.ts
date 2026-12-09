/**
 * The 3-try rule shared by every mini-game:
 *   wrong #1 → 'shake'      (shake, wobble the mistake, keep the answer)
 *   wrong #2 → 'highlight'  (+ point at the area to look at again)
 *   wrong #3 → 'failed'     (round over: penalty, new question)
 * The correct answer is never revealed.
 */
export type Feedback = 'solved' | 'shake' | 'highlight' | 'failed';

export class Attempts {
  wrong = 0;
  constructor(readonly max = 3) {}

  get left(): number {
    return Math.max(0, this.max - this.wrong);
  }

  register(correct: boolean): Feedback {
    if (correct) return 'solved';
    this.wrong++;
    if (this.wrong >= this.max) return 'failed';
    return this.wrong === 1 ? 'shake' : 'highlight';
  }
}
