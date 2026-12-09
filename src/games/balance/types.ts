/**
 * Balance-scale reasoning, laid out like the "Cán cân thăng bằng" workbook:
 *
 *   clue scales (a chain)          questions
 *   [🐯] = [🐂]                     🐯 nặng bằng … 🐂     (read one scale)
 *   [🐂] = [🐘🐘]                   🐂 nặng bằng … 🐘
 *   [🐊🐊] = [🐘]                   🐘 nặng bằng … 🐊
 *                                   🐂 nặng bằng … 🐊     (join two scales)
 *                                   🐯 nặng bằng … 🐊
 *
 * Items are indices 0..k-1 in chain order: each clue links item i and i+1,
 * and weights never increase along the chain (equal is allowed, as in the book).
 * Which picture an index shows is chosen outside the engine.
 */
export interface PanItem {
  item: number;
  count: number;
}

/** A balanced scale used as a clue. */
export interface Scale {
  left: PanItem;
  right: PanItem;
}

/** "1 × `heavy` weighs the same as `answer` × `light`" */
export interface Question {
  heavy: number;
  light: number;
  answer: number;
  /** clue indices that connect the two items (shown as the hint) */
  path: number[];
}

export interface BalanceConfig {
  /** number of clue scales (items in the chain = clues + 1) */
  clues: number;
  /** allowed weight ratios between neighbouring items (1 = same weight) */
  ratios: number[];
  /** how many "join two or more scales" questions to add after the direct ones */
  derived: number;
  /** largest number a child must write */
  maxAnswer: number;
  /** most items drawn on one pan of a clue scale */
  maxPerPan: number;
}

export interface BalancePuzzle {
  /** weight of each item (lightest = 1) */
  weights: number[];
  clues: Scale[];
  questions: Question[];
  key: string;
}
