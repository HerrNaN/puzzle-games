import type { Difficulty } from '../difficulty.ts';
import type { Cage } from './cages.ts';
import { bitCounts, positions, shuffle, solveSudoku, sudokuRandom, units } from '../sudoku/generator.ts';

const cageSettings = {
  easy: { count: 39, maxSize: 4 },
  medium: { count: 36, maxSize: 4 },
  hard: { count: 32, maxSize: 5 },
  extreme: { count: 25, maxSize: 6 },
};

const adjacentPairs: [number, number][] = [];
const neighbors: number[][] = positions.map(() => []);
for (const index of positions) {
  if (index % 9 < 8) adjacentPairs.push([index, index + 1]);
  if (index < 72) adjacentPairs.push([index, index + 9]);
}
for (const [left, right] of adjacentPairs) {
  neighbors[left].push(right);
  neighbors[right].push(left);
}

function joinCages(first: Cage, second: Cage, solution: number[], maxSize: number) {
  if (first === second || first.cells.length + second.cells.length > maxSize) return null;
  const cells = first.cells.concat(second.cells);
  if (new Set(cells.map((index) => solution[index])).size !== cells.length) return null;
  return { cells, sum: first.sum + second.sum };
}

// Match opposite colors of a checkerboard. There are 40 odd squares and
// 41 even ones, so the one unmatched square must join a neighboring pair.
function partitionCages(solution: number[], random: () => number) {
  const partners = new Map<number, number>();
  const choices = neighbors.map((cells) => shuffle(cells.slice(), random));

  // If a neighbor is taken, try moving its partner to a different square.
  function pair(odd: number, visited: Set<number>): boolean {
    for (const even of choices[odd]) {
      if (visited.has(even)) continue;
      visited.add(even);
      const partner = partners.get(even);
      if (partner === undefined || pair(partner, visited)) {
        partners.set(even, odd);
        return true;
      }
    }
    return false;
  }

  const odds = positions.filter((index) => index % 2 === 1);
  for (const odd of shuffle(odds, random)) {
    if (!pair(odd, new Set())) return null;
  }
  const extra = positions.find((index) => index % 2 === 0 && !partners.has(index));
  if (extra === undefined) return null;
  const cages = Array.from(partners, ([even, odd]) => ({
    cells: [even, odd],
    sum: solution[even] + solution[odd],
  }));
  for (const neighbor of choices[extra]) {
    const cage = cages.find((entry) => entry.cells.includes(neighbor));
    if (!cage || cage.cells.some((index) => solution[index] === solution[extra])) continue;
    cage.cells.push(extra);
    cage.sum += solution[extra];
    return cages;
  }
  return null;
}

// A digit set fits a cage only if it has the right size and total.
const cageSets: number[][][] = Array.from({ length: 7 }, () => Array.from({ length: 46 }, () => []));
for (let mask = 1; mask < 512; mask++) {
  const size = bitCounts[mask];
  if (size > 6) continue;
  let sum = 0;
  for (let digit = 1; digit <= 9; digit++) {
    if (mask & (1 << (digit - 1))) sum += digit;
  }
  cageSets[size][sum].push(mask);
}

function restrictCage(cage: Cage, candidates: Uint16Array) {
  const { cells, sum } = cage;
  const allowed = new Uint16Array(cells.length);

  // Only keep digits that can participate in a complete assignment.
  function assign(offset: number, remaining: number): boolean {
    if (!remaining) return true;
    let options = candidates[cells[offset]] & remaining;
    let found = false;
    while (options) {
      const digit = options & -options;
      options ^= digit;
      if (assign(offset + 1, remaining ^ digit)) {
        allowed[offset] |= digit;
        found = true;
      }
    }
    return found;
  }

  for (const mask of cageSets[cells.length][sum]) assign(0, mask);
  let changed = false;
  for (let offset = 0; offset < cells.length; offset++) {
    const index = cells[offset];
    if (candidates[index] !== allowed[offset]) changed = true;
    candidates[index] = allowed[offset];
  }
  return changed;
}

function restrictUnit(unit: number[], candidates: Uint16Array) {
  let fixed = 0;
  let seen = 0;
  let repeated = 0;
  for (const index of unit) {
    const mask = candidates[index];
    if (bitCounts[mask] === 1) fixed |= mask;
    repeated |= seen & mask;
    seen |= mask;
  }

  let changed = false;
  for (const index of unit) {
    const mask = candidates[index];
    if (bitCounts[mask] === 1) continue;
    const onlyPosition = mask & ~repeated;
    const reduced = onlyPosition || (mask & ~fixed);
    if (reduced !== mask) {
      candidates[index] = reduced;
      changed = true;
    }
  }
  return changed;
}

// Starting with every digit possible, eliminate only impossible choices.
// Reaching one candidate per cell proves uniqueness without guessing.
function deduceGrid(cages: Cage[]) {
  // The unaccounted cells of a row, column or box add to 45 minus
  // the sums of all cages contained entirely inside it.
  const constraints = cages.slice();
  for (const unit of units) {
    const remaining = new Set(unit);
    let sum = 45;
    for (const cage of cages) {
      if (!cage.cells.every((index) => remaining.has(index))) continue;
      for (const index of cage.cells) remaining.delete(index);
      sum -= cage.sum;
    }
    if (remaining.size && remaining.size <= 4) {
      constraints.push({ cells: [...remaining], sum });
    }
  }
  const candidates = new Uint16Array(81).fill(511);
  let changed;
  do {
    changed = false;
    for (const cage of constraints) {
      if (restrictCage(cage, candidates)) changed = true;
    }
    for (const unit of units) {
      if (restrictUnit(unit, candidates)) changed = true;
    }
  } while (changed);
  return candidates;
}

function isDeducible(cages: Cage[]) {
  return deduceGrid(cages).every((mask) => bitCounts[mask] === 1);
}

// Merging can only increase cage sizes. Keep the merge only if the
// remaining sums still force every digit.
function combineCages(cages: Cage[], solution: number[], settings: { count: number; maxSize: number }, random: () => number) {
  const groups: Cage[] = [];
  for (const cage of cages) {
    for (const index of cage.cells) groups[index] = cage;
  }
  for (const [left, right] of shuffle(adjacentPairs.slice(), random)) {
    if (cages.length <= settings.count) break;
    const first = groups[left];
    const second = groups[right];
    const merged = joinCages(first, second, solution, settings.maxSize);
    if (!merged) continue;
    const trial = cages.filter((cage) => cage !== first && cage !== second);
    trial.push(merged);
    if (!isDeducible(trial)) continue;
    for (const index of merged.cells) groups[index] = merged;
    cages = trial;
  }
  return cages;
}

export function generateKillerSudoku(seed: string, difficulty: Difficulty) {
  const random = sudokuRandom('killer:' + difficulty + ':' + seed);
  const solution = Array<number>(81).fill(0);
  solveSudoku(solution, random);
  let cages;
  let attempts = 0;
  do {
    cages = partitionCages(solution, random);
    attempts++;
  } while ((!cages || !isDeducible(cages)) && attempts < 200);
  if (!cages) cages = partitionCages(solution, () => Math.random());
  if (!cages) cages = partitionCages(solution, () => Math.random());
  if (!cages) cages = [{ cells: positions, sum: 45 * 9 }];
  cages = combineCages(cages, solution, cageSettings[difficulty], random);
  for (const cage of cages) cage.cells.sort((a, b) => a - b);
  return { clues: Array<number>(81).fill(0), solution, cages };
}
