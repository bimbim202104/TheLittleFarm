import { SudokuConfig } from '../games/sudoku/types';

/**
 * Level definitions are data. Adding a level (or a 4×4 board) means adding an
 * entry here – no new game code.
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

export type LevelDef = SudokuLevel; // later: | BalanceLevel | ...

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
];

export const findLevel = (id: string) => LEVELS.find((l) => l.id === id);
