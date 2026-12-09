/**
 * Balance-scale reasoning (like the "Cán cân thăng bằng" workbook):
 * a few balanced scales are shown as clues, e.g.
 *     1 cow = 2 pigs,  1 pig = 2 sheep
 * and the child works out how many sheep balance 1 cow.
 *
 * Items are indices 0..k-1 ordered from heaviest (0) to lightest (k-1).
 * Which picture each index shows is chosen outside the engine.
 */
export interface PanItem {
  item: number;
  count: number;
}

/** A balanced scale used as a clue. Pans hold one kind of item each (for now). */
export interface Scale {
  left: PanItem;
  right: PanItem;
}

export interface BalanceConfig {
  /** how many different items are in the chain, [min, max] */
  items: [number, number];
  /** allowed weight ratios between neighbours in the chain (e.g. [1, 2, 3]) */
  ratios: number[];
  /** chain distance between the two items in the question, [min, max] */
  distance: [number, number];
  /** largest answer a child must count to */
  maxAnswer: number;
  /** smallest answer (e.g. 2 so "suy luận" questions are never just "1") */
  minAnswer?: number;
  /** most items drawn on one pan of a clue scale */
  maxPerPan: number;
  /** show clues in random order instead of heaviest → lightest */
  shuffleClues?: boolean;
}

export interface BalancePuzzle {
  /** weight of each item (lightest = 1) */
  weights: number[];
  clues: Scale[];
  /** "`count` × `item` on the left = ? × `ask` on the right" */
  question: { left: PanItem; ask: number };
  answer: number;
  /** indices into `clues` that are needed to answer (used for the hint) */
  path: number[];
  key: string;
}
