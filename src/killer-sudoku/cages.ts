export interface Cage {
  cells: number[];
  sum: number;
}

export function getCageInfo(cage: Cage, values: number[]) {
  const entries = cage.cells.map((index) => values[index]).filter(Boolean);
  const remaining = cage.sum - entries.reduce((sum, digit) => sum + digit, 0);
  const empty = cage.cells.length - entries.length;
  let message;
  let conflict = false;
  if (new Set(entries).size !== entries.length) {
    message = 'Repeated digit in cage';
    conflict = true;
  } else if (remaining < 0 || (empty && remaining === 0)) {
    message = 'Cage total too high';
    conflict = true;
  } else if (!empty && remaining > 0) {
    message = 'Cage total too low';
    conflict = true;
  } else if (!empty) {
    message = 'Total reached';
  } else {
    message = remaining + ' left in ' + empty + (empty === 1 ? ' cell' : ' cells');
  }

  return { total: cage.sum, message, conflict };
}
