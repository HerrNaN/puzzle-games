import type { Difficulty } from '../difficulty.ts';

// Seeded links depend on both the random sequence and the order of the search.
export function sudokuRandom(seed: string) {
  let state = 2166136261;
  for (let index = 0; index < seed.length; index++) {
    state = Math.imul(state ^ seed.charCodeAt(index), 16777619);
  }

  // Mulberry32 uses 32-bit integer operations across browsers.
  return function random() {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: T[], random: () => number) {
  for (let index = items.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [items[index], items[other]] = [items[other], items[index]];
  }
  return items;
}

export const positions = Array.from({ length: 81 }, (_, index) => index);
export const units: number[][] = Array.from({ length: 27 }, () => []);
const memberships = positions.map((index) => {
  const row = Math.floor(index / 9);
  const column = index % 9;
  const box = Math.floor(row / 3) * 3 + Math.floor(column / 3);
  const groups = [row, 9 + column, 18 + box];
  for (const group of groups) units[group].push(index);
  return groups;
});

// Each bit stands for one digit from 1 to 9.
export const bitCounts = new Uint8Array(512);
for (let mask = 1; mask < bitCounts.length; mask++) {
  bitCounts[mask] = 1 + bitCounts[mask & (mask - 1)];
}

function usedDigits(board: number[]) {
  const used = new Uint16Array(27);
  for (const index of positions) {
    if (!board[index]) continue;
    const bit = 1 << (board[index] - 1);
    for (const group of memberships[index]) used[group] |= bit;
  }
  return used;
}

function availableDigits(used: Uint16Array, index: number) {
  const [row, column, box] = memberships[index];
  return 511 & ~(used[row] | used[column] | used[box]);
}

// With a random source, build one full grid. Otherwise count up to two
// solutions, restoring the input after each branch.
export function solveSudoku(board: number[], random?: () => number) {
  const used = usedDigits(board);
  let solutions = 0;

  function search() {
    let choice = -1;
    let options = 0;
    let fewest = 10;
    for (let index = 0; index < 81; index++) {
      if (board[index]) continue;
      const mask = availableDigits(used, index);
      const count = bitCounts[mask];
      if (!count) return;
      if (count < fewest) {
        choice = index;
        options = mask;
        fewest = count;
        if (count === 1) break;
      }
    }
    if (choice === -1) {
      solutions++;
      return;
    }

    const bits = [];
    while (options) {
      const bit = options & -options;
      bits.push(bit);
      options ^= bit;
    }
    if (random) shuffle(bits, random);
    for (const bit of bits) {
      board[choice] = 32 - Math.clz32(bit);
      for (const group of memberships[choice]) used[group] |= bit;
      search();
      if (random && solutions) return;
      for (const group of memberships[choice]) used[group] ^= bit;
      board[choice] = 0;
      if (solutions === 2) return;
    }
  }

  search();
  return solutions;
}

function rateSudoku(clues: number[]): Difficulty {
  const board = clues.slice();
  const candidates = new Uint16Array(81);
  let rating: Difficulty = 'easy';

  // Easy needs only cells with one candidate. Medium also needs digits
  // with only one possible position in a row, column or box.
  while (board.includes(0)) {
    const used = usedDigits(board);
    let changed = false;
    for (const index of positions) {
      candidates[index] = board[index] ? 0 : availableDigits(used, index);
      if (bitCounts[candidates[index]] === 1) {
        board[index] = 32 - Math.clz32(candidates[index]);
        changed = true;
      }
    }
    if (changed) continue;

    rating = 'medium';
    for (const unit of units) {
      let seen = 0;
      let repeated = 0;
      for (const index of unit) {
        repeated |= seen & candidates[index];
        seen |= candidates[index];
      }
      const singles = seen & ~repeated;
      for (const index of unit) {
        const bit = singles & candidates[index];
        if (bit) {
          board[index] = 32 - Math.clz32(bit);
          changed = true;
        }
      }
    }
    if (!changed) return 'hard';
  }
  return rating;
}

export function generateSudoku(seed: string, difficulty: Difficulty) {
  const random = sudokuRandom(seed);
  const target = { easy: 40, medium: 33, hard: 27 }[difficulty];
  if (!target) throw new RangeError('Unknown difficulty');

  while (true) {
    const solution = Array<number>(81).fill(0);
    solveSudoku(solution, random);
    const clues = solution.slice();
    let remaining = 81;
    for (const index of shuffle(positions.slice(), random)) {
      clues[index] = 0;
      if (solveSudoku(clues) === 1) {
        remaining--;
        if (remaining === target) break;
      } else {
        clues[index] = solution[index];
      }
    }
    if (remaining === target && rateSudoku(clues) === difficulty) {
      return { clues, solution };
    }
  }
}
