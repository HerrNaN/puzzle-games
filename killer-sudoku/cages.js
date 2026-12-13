'use strict';

const cageTotal = document.querySelector('#cage-total');
const cageRemaining = document.querySelector('#cage-remaining');

function drawCages(cages, cells) {
  for (const cage of cages) {
    const start = cage.cells[0];
    const row = Math.floor(start / 9) + 1;
    const column = start % 9 + 1;
    for (const index of cage.cells) {
      const entry = cells[index];
      entry.cage = cage;
      entry.cageDescription = 'cage total ' + cage.sum + ', starting at row ' + row + ', column ' + column;
      const { cell } = entry;
      cell.classList.toggle('cage-top', !cage.cells.includes(index - 9));
      cell.classList.toggle('cage-bottom', !cage.cells.includes(index + 9));
      cell.classList.toggle('cage-left', index % 9 === 0 || !cage.cells.includes(index - 1));
      cell.classList.toggle('cage-right', index % 9 === 8 || !cage.cells.includes(index + 1));
      if (index === start) cell.dataset.sum = cage.sum;
      else delete cell.dataset.sum;
    }
  }
}

function updateCageInfo(cage, values) {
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

  const total = 'Cage total ' + cage.sum;
  if (cageTotal.textContent !== total) cageTotal.textContent = total;
  if (cageRemaining.textContent !== message) cageRemaining.textContent = message;
  cageRemaining.classList.toggle('conflict', conflict);
}
