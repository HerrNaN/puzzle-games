import type { Difficulty } from '../difficulty.ts';
import type { Cage } from '../killer-sudoku/cages.ts';
import { generateKillerSudoku } from '../killer-sudoku/generator.ts';
import { isRecord, savedElapsed } from '../save-data.ts';
import { classicPuzzles } from './classic.ts';
import { generateSudoku } from './generator.ts';

interface CellEdit {
  index: number;
  value: number;
  notes: number;
}

export interface Game {
  seed: string;
  values: number[];
  notes: number[];
  history: CellEdit[][];
  elapsed: number;
  started: boolean;
}

interface PuzzleDefinition {
  clues: number[];
  solution: number[];
  cages?: Cage[];
}

export interface Puzzle extends PuzzleDefinition {
  game: Game;
}

export const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const cellCount = 81;
const historyLimit = 100;

export function puzzleFor(difficulty: Difficulty, seed: string, isKiller: boolean): PuzzleDefinition {
  if (isKiller) return generateKillerSudoku(seed, difficulty);
  const match = /^classic-([1-5])$/.exec(seed);
  if (!match) return generateSudoku(seed, difficulty);

  const original = classicPuzzles[difficulty][Number(match[1]) - 1];
  return {
    clues: Array.from(original.clues, Number),
    solution: Array.from(original.solution, Number),
  };
}

function legacyPuzzleIndex(saved: unknown) {
  const index = isRecord(saved) ? saved.puzzleIndex : undefined;
  return typeof index === 'number' && Number.isInteger(index) ? index : undefined;
}

export function classicSeed(difficulty: Difficulty, saved: unknown) {
  const index = legacyPuzzleIndex(saved);
  return index !== undefined && classicPuzzles[difficulty][index] ? 'classic-' + (index + 1) : null;
}

function isDigit(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 9;
}

function isMask(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < 512;
}

export function restoreGame(seed: string, fixed: readonly number[], saved: unknown, legacy?: unknown): Game {
  const restored: Game = {
    seed,
    values: Array<number>(cellCount).fill(0),
    notes: Array<number>(cellCount).fill(0),
    history: [],
    elapsed: 0,
    started: false,
  };
  if (!saved) {
    const index = legacyPuzzleIndex(legacy);
    if (index === undefined || seed !== 'classic-' + (index + 1)) return restored;
    saved = legacy;
  }

  if (!isRecord(saved)) return restored;
  const savedValues: unknown[] = Array.isArray(saved.values) ? saved.values : [];
  const savedNotes: unknown[] = Array.isArray(saved.notes) ? saved.notes : [];

  for (let index = 0; index < cellCount; index++) {
    if (fixed[index]) continue;
    const value = savedValues[index];
    const notes = savedNotes[index];
    if (isDigit(value)) restored.values[index] = value;
    if (!restored.values[index] && isMask(notes)) restored.notes[index] = notes;
  }

  if (Array.isArray(saved.history)) {
    for (const move of saved.history.slice(-historyLimit)) {
      // Older saves recorded a single cell per move.
      const entries: unknown[] = Array.isArray(move) ? move : [move];
      if (entries.length && entries.length <= cellCount && entries.every((entry): entry is CellEdit =>
        isRecord(entry) && typeof entry.index === 'number' &&
        Number.isInteger(entry.index) && fixed[entry.index] === 0 &&
        isDigit(entry.value) && isMask(entry.notes)
      )) restored.history.push(entries);
    }
  }
  restored.elapsed = savedElapsed(saved.elapsed);
  restored.started = saved.started === true;
  return restored;
}

export function boxNumber(row: number, column: number) {
  return Math.floor(row / 3) * 3 + Math.floor(column / 3);
}

export function isSolved(puzzle: Puzzle) {
  return puzzle.solution.every((value, index) =>
    puzzle.clues[index] || puzzle.game.values[index] === value
  );
}

export function emptySelectedCells(puzzle: Puzzle, selection: ReadonlySet<number>) {
  return Array.from(selection).filter((index) => !puzzle.clues[index] && !puzzle.game.values[index]);
}

function applyEdits(puzzle: Puzzle, changes: CellEdit[]): Game {
  const { clues, game } = puzzle;
  const values = game.values.slice();
  const notes = game.notes.slice();
  const previous: CellEdit[] = [];
  for (const { index, value, notes: mask } of changes) {
    if (clues[index] || (values[index] === value && notes[index] === mask)) continue;
    previous.push({ index, value: values[index], notes: notes[index] });
    values[index] = value;
    notes[index] = mask;
  }
  if (!previous.length) return game;
  const history = [...game.history, previous].slice(-historyLimit);
  return { ...game, values, notes, history, started: true };
}

export function enterDigit(puzzle: Puzzle, digit: number, selection: ReadonlySet<number>, selected: number, notesMode: boolean): Game {
  const { game } = puzzle;
  if (isSolved(puzzle)) return game;

  if (!notesMode) {
    if (selection.size === 1) {
      const value = game.values[selected] === digit ? 0 : digit;
      return applyEdits(puzzle, [{ index: selected, value, notes: 0 }]);
    }
    // Multi-select without notes: fill the digit in all empty selected cells.
    return applyEdits(puzzle, emptySelectedCells(puzzle, selection).map((index) => ({
      index,
      value: digit,
      notes: 0,
    })));
  }

  const empty = emptySelectedCells(puzzle, selection);
  const bit = 1 << (digit - 1);
  const remove = empty.some((index) => game.notes[index] & bit);
  return applyEdits(puzzle, empty.map((index) => ({
    index,
    value: 0,
    notes: remove ? game.notes[index] & ~bit : game.notes[index] | bit,
  })));
}

export function eraseCells(puzzle: Puzzle, selection: ReadonlySet<number>): Game {
  if (isSolved(puzzle)) return puzzle.game;
  return applyEdits(puzzle, Array.from(selection, (index) => ({ index, value: 0, notes: 0 })));
}

export function undoMove(puzzle: Puzzle) {
  const { game } = puzzle;
  const move = game.history.at(-1);
  if (!move || isSolved(puzzle)) return;
  const values = game.values.slice();
  const notes = game.notes.slice();
  for (const entry of move) {
    values[entry.index] = entry.value;
    notes[entry.index] = entry.notes;
  }
  return {
    game: { ...game, values, notes, history: game.history.slice(0, -1) },
    cells: move.map(({ index }) => index),
  };
}

export function checkEntries(puzzle: Puzzle) {
  let filled = 0;
  const incorrect: number[] = [];
  puzzle.game.values.forEach((value, index) => {
    if (!value) return;
    filled++;
    if (value !== puzzle.solution[index]) incorrect.push(index);
  });
  return { filled, incorrect };
}
