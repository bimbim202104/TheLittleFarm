import { SudokuConfig } from '../games/sudoku/types';
import { BalanceConfig } from '../games/balance/types';

/**
 * Level definitions are data. Adding a level (or a 4×4 board) means adding an
 * entry here – no new game code. `gameId` says which mini-game plays it.
 */
export interface SudokuLevel {
  id: string;
  gameId: 'sudoku';
  title: string;
  subtitle: string;
  /** symbol sets picked at random for each puzzle */
  symbolSets: string[];
  sudoku: SudokuConfig;
  maxAttempts: number;
}

export interface BalanceLevel {
  id: string;
  gameId: 'balance';
  title: string;
  subtitle: string;
  /** chains from data/symbolSets.ts (items ordered heaviest → lightest) */
  chains: string[];
  balance: BalanceConfig;
  maxAttempts: number;
}

export type LevelDef = SudokuLevel | BalanceLevel;

export const LEVELS: LevelDef[] = [
  {
    id: 'sudoku-2x2',
    gameId: 'sudoku',
    title: '4 ô',
    subtitle: 'Tìm hình còn thiếu',
    symbolSets: ['fruits'],
    sudoku: { size: 2, mode: 'fill_all', blanks: [1, 1] },
    maxAttempts: 3,
  },
  {
    id: 'sudoku-3x3-q1',
    gameId: 'sudoku',
    title: '9 ô – Dễ',
    subtitle: 'Tìm hình ở dấu ?',
    symbolSets: ['fruits', 'vegetables', 'animals'],
    sudoku: { size: 3, mode: 'single_target', steps: [1, 1], givens: [3, 5] },
    maxAttempts: 3,
  },
  {
    id: 'sudoku-3x3-q2',
    gameId: 'sudoku',
    title: '9 ô – Suy luận',
    subtitle: 'Dấu ? cần nghĩ nhiều bước',
    symbolSets: ['fruits', 'vegetables', 'animals'],
    sudoku: { size: 3, mode: 'single_target', steps: [2, 2], givens: [3, 4] },
    maxAttempts: 3,
  },
  {
    id: 'sudoku-3x3-fill',
    gameId: 'sudoku',
    title: '9 ô – Điền hết',
    subtitle: 'Điền tất cả ô trống',
    symbolSets: ['fruits', 'vegetables', 'animals'],
    sudoku: { size: 3, mode: 'fill_all', blanks: [3, 5] },
    maxAttempts: 3,
  },
  {
    id: 'balance-1',
    gameId: 'balance',
    title: 'Cân – Dễ',
    subtitle: 'Bao nhiêu thì cân bằng?',
    chains: ['animals', 'fruits'],
    // ratios ≥ 2 only: with real pictures "1 cow = 1 duck" would look wrong
    balance: { items: [2, 3], ratios: [2, 3], distance: [1, 2], maxAnswer: 4, maxPerPan: 4 },
    maxAttempts: 3,
  },
  {
    id: 'balance-2',
    gameId: 'balance',
    title: 'Cân – Suy luận',
    subtitle: 'Nối các cân với nhau',
    chains: ['animals', 'fruits'],
    balance: { items: [3, 4], ratios: [2, 3], distance: [2, 3], minAnswer: 2, maxAnswer: 8, maxPerPan: 4, shuffleClues: true },
    maxAttempts: 3,
  },
];

export const findLevel = (id: string) => LEVELS.find((l) => l.id === id);
