import { nonogramLevels as levels } from '../difficulty.ts';
import type { Difficulty } from '../difficulty.ts';
import { isRecord, savedElapsed } from '../save-data.ts';
import { pictures } from './pictures.ts';
import type { Picture } from './pictures.ts';

export interface Game {
  key: string;
  picture: Picture;
  art: string;
  marks: number[];
  elapsed: number;
  history: string[];
  solved: boolean;
}

export interface CatalogItem {
  difficulty: Difficulty;
  id: number;
  picture: Picture;
}

export interface Line {
  indices: number[];
  groups: number[];
  text: string;
}

export interface Stroke {
  marks: number[];
  last: number;
  mark: number;
  source: number;
  erase: boolean;
}

// Difficulty and original position identify a picture in links and saved games.
export const catalog: CatalogItem[] = levels.flatMap((difficulty) =>
  pictures[difficulty].map((picture, index) => ({ difficulty, id: index + 1, picture }))
);

const historyLimit = 100;

export function pictureKey(difficulty: Difficulty, id: number) {
  return difficulty + ':' + id;
}

export function isPictureId(difficulty: Difficulty, id: unknown): id is number {
  return typeof id === 'number' && Number.isInteger(id) && id > 0 && id <= pictures[difficulty].length;
}

export function restoreGame(difficulty: Difficulty, id: number, stored: unknown): Game {
  const picture = pictures[difficulty][id - 1];
  const art = picture.rows.join('');
  const saved = isRecord(stored) ? stored : null;
  const valid = (marks: unknown): marks is string =>
    typeof marks === 'string' && marks.length === art.length && /^[012]+$/.test(marks);
  const savedMarks = saved?.marks;
  const marks = valid(savedMarks) ? Array.from(savedMarks, Number) : Array<number>(art.length).fill(0);
  const history: string[] = Array.isArray(saved?.history) ? saved.history.slice(-historyLimit).filter(valid) : [];
  const elapsed = savedElapsed(saved?.elapsed);
  const solved = isComplete(marks, art);
  return { key: pictureKey(difficulty, id), picture, art, marks, elapsed, history, solved };
}

function isComplete(marks: readonly number[], art: string) {
  return marks.every((mark, index) => (mark === 1) === (art[index] !== '.'));
}

function runs(indices: readonly number[], filled: (index: number) => boolean) {
  const groups = [];
  let length = 0;
  for (const index of indices) {
    if (filled(index)) {
      length++;
    } else if (length) {
      groups.push(length);
      length = 0;
    }
  }
  if (length) groups.push(length);
  return groups.length ? groups : [0];
}

export function describeLine(indices: number[], art: string): Line {
  const groups = runs(indices, (index) => art[index] !== '.');
  return { indices, groups, text: groups.join(', ') };
}

export function lineMatches(line: Line, marks: readonly number[]) {
  return runs(line.indices, (index) => marks[index] === 1).join(', ') === line.text;
}

export function commitMarks(game: Game, marks: number[]): Game {
  if (game.solved) return game;
  const previous = game.marks.join('');
  if (previous === marks.join('')) return game;
  const history = [...game.history, previous].slice(-historyLimit);
  return { ...game, marks, history, solved: isComplete(marks, game.art) };
}

function toggledMark(current: number, tool: number) {
  return current === tool ? 0 : tool;
}

export function toggleMark(game: Game, index: number, tool: number): Game {
  const marks = game.marks.slice();
  marks[index] = toggledMark(marks[index], tool);
  return commitMarks(game, marks);
}

export function undoMove(game: Game): Game {
  const previous = game.history.at(-1);
  if (game.solved || previous === undefined) return game;
  return { ...game, marks: Array.from(previous, Number), history: game.history.slice(0, -1) };
}

export function resetGame(game: Game): Game {
  return { ...game, elapsed: 0, marks: Array<number>(game.marks.length).fill(0), history: [], solved: false };
}

export function incorrectMarks(marks: readonly number[], art: string) {
  const incorrect: number[] = [];
  marks.forEach((mark, index) => {
    if (mark !== 0 && (mark === 1) !== (art[index] !== '.')) incorrect.push(index);
  });
  return incorrect;
}

export function beginStroke(marks: readonly number[], index: number, tool: number): Stroke {
  const source = marks[index];
  const mark = toggledMark(source, tool);
  const next = marks.slice();
  next[index] = mark;
  return { marks: next, last: index, mark, source, erase: tool === 0 };
}

// A drag is a single undoable move. Crossing a different type of mark
// leaves it intact so long strokes can pass over existing work.
export function extendStroke(stroke: Stroke, index: number, size: number): Stroke {
  const x = index % size;
  const y = Math.floor(index / size);
  const fromX = stroke.last % size;
  const fromY = Math.floor(stroke.last / size);
  const steps = Math.max(Math.abs(x - fromX), Math.abs(y - fromY));
  if (!steps) return stroke;

  const marks = stroke.marks.slice();
  for (let step = 1; step <= steps; step++) {
    const col = Math.round(fromX + (x - fromX) * step / steps);
    const row = Math.round(fromY + (y - fromY) * step / steps);
    const index = row * size + col;
    if (!stroke.erase && marks[index] !== stroke.source) continue;
    marks[index] = stroke.mark;
  }
  return { ...stroke, marks, last: index };
}
