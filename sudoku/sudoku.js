'use strict';

const isKiller = document.body.dataset.variant === 'killer-sudoku';
const storagePrefix = isKiller ? 'puzzle-room:killer-sudoku:v1:' : 'puzzle-room:sudoku:v1:';
const levels = ['easy', 'medium', 'hard'];
const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const cellCount = 81;
const historyLimit = 100;
const board = document.querySelector('#board');
const keypad = document.querySelector('#keypad');
const difficultyButtons = [...document.querySelectorAll('[data-level]')];
const timer = document.querySelector('#timer');
const saveState = document.querySelector('#save-state');
const undoButton = document.querySelector('#undo');
const eraseButton = document.querySelector('#erase');
const notesButton = document.querySelector('#notes');
const checkButton = document.querySelector('#check');
const newButton = document.querySelector('#new');
const newDialog = document.querySelector('#new-dialog');
const progress = document.querySelector('#progress');
const progressCount = document.querySelector('#progress-count');
const feedback = document.querySelector('#feedback');

const games = new Map();
const cells = [];
const incorrectCells = new Set();
let level;
let game;
let clues;
let solution;
let selected;
let selection = new Set();
let dragPointer = null;
let notesMode = false;
let clockStart = null;
let lastSavedSecond = 0;

function showStorageStatus(available) {
  const message = available
    ? 'Progress is saved separately for each difficulty on this device.'
    : 'Progress can’t be saved on this device.';
  if (saveState.textContent !== message) saveState.textContent = message;
  saveState.classList.toggle('unavailable', !available);
}

function readStorage(key) {
  try {
    return JSON.parse(localStorage.getItem(storagePrefix + key));
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(storagePrefix + key, JSON.stringify(value));
    showStorageStatus(true);
  } catch {
    showStorageStatus(false);
  }
}

function randomSeed() {
  const words = crypto.getRandomValues(new Uint32Array(2));
  return Array.from(words, (word) => word.toString(36).padStart(7, '0')).join('');
}

function gameKey(difficulty, seed) {
  return 'game:' + difficulty + ':' + seed;
}

function resumeSeed(difficulty) {
  const seed = readStorage('seed:' + difficulty);
  if (typeof seed === 'string' && seed) return seed;
  if (isKiller) return null;

  const index = readStorage(difficulty)?.puzzleIndex;
  if (Number.isInteger(index) && classicPuzzles[difficulty][index]) {
    return 'classic-' + (index + 1);
  }
  return null;
}

function puzzleFor(difficulty, seed) {
  if (isKiller) return generateKillerSudoku(seed, difficulty);
  const match = /^classic-([1-5])$/.exec(seed);
  if (!match) return generateSudoku(seed, difficulty);

  const original = classicPuzzles[difficulty][Number(match[1]) - 1];
  return {
    clues: Array.from(original.clues, Number),
    solution: Array.from(original.solution, Number),
  };
}

function isDigit(value) {
  return Number.isInteger(value) && value >= 0 && value <= 9;
}

function isMask(value) {
  return Number.isInteger(value) && value >= 0 && value < 512;
}

function loadGame(difficulty, seed, fixed) {
  const restored = {
    seed,
    values: Array(cellCount).fill(0),
    notes: Array(cellCount).fill(0),
    history: [],
    elapsed: 0,
    started: false,
  };
  let saved = readStorage(gameKey(difficulty, seed));
  if (!saved) {
    if (isKiller) return restored;
    const original = readStorage(difficulty);
    if (!Number.isInteger(original?.puzzleIndex) || seed !== 'classic-' + (original.puzzleIndex + 1)) {
      return restored;
    }
    saved = original;
  }

  for (let index = 0; index < cellCount; index++) {
    if (fixed[index]) continue;
    const value = saved.values?.[index];
    const notes = saved.notes?.[index];
    if (isDigit(value)) restored.values[index] = value;
    if (!restored.values[index] && isMask(notes)) restored.notes[index] = notes;
  }

  if (Array.isArray(saved.history)) {
    for (const move of saved.history.slice(-historyLimit)) {
      // Older saves recorded a single cell per move.
      const entries = Array.isArray(move) ? move : [move];
      if (entries.length && entries.length <= cellCount && entries.every((entry) =>
        Number.isInteger(entry?.index) && fixed[entry.index] === 0 &&
        isDigit(entry.value) && isMask(entry.notes)
      )) restored.history.push(entries);
    }
  }
  if (Number.isFinite(saved.elapsed) && saved.elapsed >= 0) restored.elapsed = saved.elapsed;
  restored.started = saved.started === true;
  return restored;
}

function elapsedTime() {
  return game.elapsed + (clockStart === null ? 0 : performance.now() - clockStart);
}

function saveGame() {
  const elapsed = elapsedTime();
  lastSavedSecond = Math.floor(elapsed / 1000);
  writeStorage(gameKey(level, game.seed), { ...game, elapsed });
}

function updateTimer() {
  const seconds = Math.floor(elapsedTime() / 1000);
  const formatted = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  if (timer.textContent !== formatted) timer.textContent = formatted;
  if (seconds >= lastSavedSecond + 5) saveGame();
}

function showFeedback(message, tone = '') {
  feedback.textContent = message;
  feedback.dataset.tone = tone;
}

function isSolved(puzzle = games.get(level)) {
  return puzzle.solution.every((value, index) =>
    puzzle.clues[index] || puzzle.game.values[index] === value
  );
}

function difficultyStatus(puzzle) {
  if (!puzzle) return 'New';
  if (isSolved(puzzle)) return 'Solved';
  const filled = puzzle.game.values.filter(Boolean).length;
  if (filled) return filled + ' filled';
  if (puzzle.game.notes.some(Boolean) || puzzle.game.started) return 'In progress';
  return 'New';
}

function renderDifficulties() {
  for (const button of difficultyButtons) {
    const difficulty = button.dataset.level;
    button.setAttribute('aria-pressed', String(difficulty === level));
    button.querySelector('span').textContent = difficultyStatus(games.get(difficulty));
  }
}

function startClock() {
  if (game.started && !document.hidden && !isSolved() && clockStart === null) {
    clockStart = performance.now();
  }
}

function stopClock() {
  if (clockStart === null) return;
  game.elapsed = elapsedTime();
  clockStart = null;
}

function pauseClockAndSave() {
  if (clockStart === null) return;
  stopClock();
  saveGame();
}

function loadPuzzle(difficulty, seed) {
  const puzzle = puzzleFor(difficulty, seed);
  puzzle.game = loadGame(difficulty, seed, puzzle.clues);
  return puzzle;
}

function activateGame(difficulty, seed) {
  pauseClockAndSave();

  level = difficulty;
  if (seed || !games.has(level)) {
    games.set(level, loadPuzzle(level, seed || randomSeed()));
  }
  ({ clues, solution, game } = games.get(level));
  if (isKiller) drawCages(games.get(level).cages, cells);
  selected = clues.indexOf(0);
  selection = new Set([selected]);
  dragPointer = null;
  notesMode = false;
  incorrectCells.clear();
  lastSavedSecond = Math.floor(game.elapsed / 1000);
  writeStorage('level', level);
  writeStorage('seed:' + level, game.seed);
  updatePuzzleLink(level, game.seed);
  renderDifficulties();

  const completed = isSolved();
  showFeedback(completed ? 'Puzzle complete!' : '', completed ? 'success' : '');
  startClock();
  updateTimer();
  render();
}

function buildBoard() {
  for (let rowIndex = 0; rowIndex < 9; rowIndex++) {
    const row = document.createElement('div');
    row.className = 'board-row';
    row.setAttribute('role', 'row');

    for (let column = 0; column < 9; column++) {
      const index = rowIndex * 9 + column;
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cell';
      cell.setAttribute('role', 'gridcell');
      const value = document.createElement('span');
      value.setAttribute('aria-hidden', 'true');
      const candidates = document.createElement('span');
      candidates.className = 'candidates';
      candidates.setAttribute('aria-hidden', 'true');
      const marks = digits.map(() => document.createElement('span'));
      candidates.append(...marks);
      const outline = document.createElement('span');
      outline.className = 'selection-outline';
      outline.setAttribute('aria-hidden', 'true');
      cell.append(value, candidates, outline);
      cell.addEventListener('focus', () => {
        if (index !== selected) selectCell(index);
      });
      cell.addEventListener('click', (event) => {
        // Pointer selection is handled on press, before the drag starts.
        if (event.detail === 0) selectCell(index);
      });
      cell.addEventListener('pointerdown', (event) => {
        if (!event.isPrimary || event.button !== 0 || dragPointer !== null) return;
        event.preventDefault();
        dragPointer = event.pointerId;
        board.setPointerCapture(dragPointer);
        selectCell(index);
        cell.focus({ preventScroll: true });
      });
      row.append(cell);
      cells.push({ cell, value, candidates, marks, rowIndex, column });
    }
    board.append(row);
  }
}

function boxNumber(row, column) {
  return Math.floor(row / 3) * 3 + Math.floor(column / 3);
}

function renderBoard() {
  const current = cells[selected];
  const currentValue = clues[selected] || game.values[selected];
  const grouped = selection.size > 1;
  board.classList.toggle('multi-select', grouped);
  if (isKiller) updateCageInfo(current.cage, game.values);
  cells.forEach(({ cell, value, candidates, marks, rowIndex, column }, index) => {
    const given = clues[index];
    const digit = given || game.values[index];
    const notes = game.notes[index];
    const active = selection.has(index);
    const wrong = incorrectCells.has(index);
    const peer = rowIndex === current.rowIndex || column === current.column ||
      boxNumber(rowIndex, column) === boxNumber(current.rowIndex, current.column);

    cell.classList.toggle('given', Boolean(given));
    cell.classList.toggle('peer', peer);
    cell.classList.toggle('match', Boolean(digit && digit === currentValue));
    cell.classList.toggle('selected', active);
    if (grouped && active) {
      cell.classList.toggle('join-top', selection.has(index - 9));
      cell.classList.toggle('join-bottom', selection.has(index + 9));
      cell.classList.toggle('join-left', column > 0 && selection.has(index - 1));
      cell.classList.toggle('join-right', column < 8 && selection.has(index + 1));
    }
    if (isKiller) cell.classList.toggle('active-cage', cells[index].cage === current.cage);
    cell.classList.toggle('wrong', wrong);
    cell.tabIndex = selected === index ? 0 : -1;
    cell.setAttribute('aria-selected', String(active));
    cell.setAttribute('aria-readonly', String(Boolean(given)));
    value.textContent = digit || '';
    value.hidden = !digit;
    candidates.hidden = Boolean(digit || !notes);
    if (!candidates.hidden) {
      marks.forEach((mark, markIndex) => {
        mark.textContent = notes & (1 << markIndex) ? digits[markIndex] : '';
      });
    }

    let description = 'empty';
    if (digit) description = String(digit);
    if (!digit && notes) {
      description = 'notes ' + digits.filter((number) => notes & (1 << (number - 1))).join(', ');
    }
    if (given) description += ', given';
    if (isKiller) description += ', ' + cells[index].cageDescription;
    if (wrong) description += ', incorrect';
    cell.setAttribute('aria-label', 'Row ' + (rowIndex + 1) + ', column ' + (column + 1) + ', ' + description);
  });
}

function selectedEmptyCells() {
  return Array.from(selection).filter((index) => !clues[index] && !game.values[index]);
}

function renderControls() {
  const completed = isSolved();
  const enteringNotes = notesMode || selection.size > 1;
  const filled = game.values.filter(Boolean).length;
  const emptyAtStart = clues.filter((number) => !number).length;
  progress.max = emptyAtStart;
  progress.value = filled;
  progressCount.textContent = filled + ' / ' + emptyAtStart;
  undoButton.disabled = completed || game.history.length === 0;
  eraseButton.disabled = completed || !Array.from(selection).some((index) => game.values[index] || game.notes[index]);
  notesButton.disabled = completed || selection.size > 1;
  notesButton.setAttribute('aria-pressed', String(enteringNotes));
  checkButton.disabled = completed;

  const empty = enteringNotes ? selectedEmptyCells() : [];
  Array.from(keypad.children).forEach((button, index) => {
    button.disabled = completed;
    if (!enteringNotes) {
      button.removeAttribute('aria-pressed');
      return;
    }

    const bit = 1 << index;
    const hasNote = empty.some((cellIndex) => game.notes[cellIndex] & bit);
    button.setAttribute('aria-pressed', String(hasNote));
  });
}

function render() {
  renderBoard();
  renderControls();
}

function selectCell(index, extend = false) {
  if (index === selected && (extend || selection.size === 1)) return;
  if (!extend) selection.clear();
  selection.add(index);
  selected = index;
  render();
}

function extendDrag(event) {
  if (event.pointerId !== dragPointer) return;
  const rect = board.getBoundingClientRect();
  const column = Math.floor((event.clientX - rect.left - board.clientLeft) * 9 / board.clientWidth);
  const row = Math.floor((event.clientY - rect.top - board.clientTop) * 9 / board.clientHeight);
  if (column < 0 || column >= 9 || row < 0 || row >= 9) return;

  // Fast drags can cross several cells between pointer events.
  const start = cells[selected];
  const rows = row - start.rowIndex;
  const columns = column - start.column;
  const steps = Math.max(Math.abs(rows), Math.abs(columns));
  for (let step = 1; step < steps; step++) {
    const nextRow = Math.round(start.rowIndex + rows * step / steps);
    const nextColumn = Math.round(start.column + columns * step / steps);
    selection.add(nextRow * 9 + nextColumn);
  }
  selectCell(row * 9 + column, true);
}

board.addEventListener('pointermove', extendDrag);
board.addEventListener('pointerup', (event) => {
  if (event.pointerId !== dragPointer) return;
  extendDrag(event);
  cells[selected].cell.focus({ preventScroll: true });
});
board.addEventListener('lostpointercapture', (event) => {
  if (event.pointerId === dragPointer) dragPointer = null;
});

function finishEdit() {
  incorrectCells.clear();
  showFeedback('');
  if (isSolved()) {
    stopClock();
    showFeedback('Puzzle complete!', 'success');
  } else {
    startClock();
  }
  updateTimer();
  saveGame();
  renderDifficulties();
  render();
}

function editCells(changes) {
  const previous = [];
  for (const { index, value, notes } of changes) {
    if (clues[index] || (game.values[index] === value && game.notes[index] === notes)) continue;
    previous.push({ index, value: game.values[index], notes: game.notes[index] });
    game.values[index] = value;
    game.notes[index] = notes;
  }
  if (!previous.length) return;
  game.history.push(previous);
  if (game.history.length > historyLimit) game.history.shift();
  game.started = true;
  finishEdit();
}

function enterDigit(digit, repeat = false) {
  if (isSolved()) return;
  if (!notesMode && selection.size === 1) {
    if (repeat) return;
    const value = game.values[selected] === digit ? 0 : digit;
    editCells([{ index: selected, value, notes: 0 }]);
    return;
  }

  const empty = selectedEmptyCells();
  const bit = 1 << (digit - 1);
  const remove = empty.every((index) => game.notes[index] & bit);
  editCells(empty.map((index) => ({
    index,
    value: 0,
    notes: remove ? game.notes[index] & ~bit : game.notes[index] | bit,
  })));
}

function undo() {
  if (isSolved() || !game.history.length) return;
  const move = game.history.pop();
  selection = new Set(move.map((entry) => entry.index));
  for (const entry of move) {
    selected = entry.index;
    game.values[selected] = entry.value;
    game.notes[selected] = entry.notes;
  }
  finishEdit();
}

function erase() {
  if (!isSolved()) editCells(Array.from(selection, (index) => ({ index, value: 0, notes: 0 })));
}

function toggleNotes() {
  if (isSolved() || selection.size > 1) return;
  notesMode = !notesMode;
  renderControls();
}

function checkPuzzle() {
  if (isSolved()) return;
  incorrectCells.clear();
  let filled = 0;
  game.values.forEach((value, index) => {
    if (!value) return;
    filled++;
    if (value !== solution[index]) incorrectCells.add(index);
  });

  if (incorrectCells.size) {
    const count = incorrectCells.size;
    showFeedback(count === 1 ? 'One entry needs another look.' : count + ' entries need another look.', 'error');
  } else if (filled) {
    showFeedback('All entries are correct so far.', 'success');
  } else {
    showFeedback('Enter a number to check your progress.');
  }
  renderBoard();
}

buildBoard();
for (const digit of digits) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = digit;
  button.addEventListener('click', () => enterDigit(digit));
  keypad.append(button);
}

for (const button of difficultyButtons) {
  button.addEventListener('click', () => {
    if (button.dataset.level !== level) activateGame(button.dataset.level);
  });
}
undoButton.addEventListener('click', undo);
eraseButton.addEventListener('click', erase);
notesButton.addEventListener('click', toggleNotes);
checkButton.addEventListener('click', checkPuzzle);
newButton.addEventListener('click', () => {
  newDialog.returnValue = '';
  newDialog.showModal();
});
newDialog.addEventListener('close', () => {
  if (newDialog.returnValue !== 'next') return;
  activateGame(level, randomSeed());
});

document.querySelector('.game').addEventListener('keydown', (event) => {
  const onBoard = board.contains(event.target);
  const key = event.key.toLowerCase();
  if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && key === 'z') {
    event.preventDefault();
    undo();
    if (onBoard) cells[selected].cell.focus();
    return;
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return;

  if (onBoard && key.startsWith('arrow')) {
    const { rowIndex, column } = cells[selected];
    const positions = {
      arrowup: Math.max(0, rowIndex - 1) * 9 + column,
      arrowdown: Math.min(8, rowIndex + 1) * 9 + column,
      arrowleft: rowIndex * 9 + Math.max(0, column - 1),
      arrowright: rowIndex * 9 + Math.min(8, column + 1),
    };
    if (positions[key] === undefined) return;
    event.preventDefault();
    selectCell(positions[key], event.shiftKey);
    cells[positions[key]].cell.focus();
  } else if (/^[1-9]$/.test(key)) {
    event.preventDefault();
    enterDigit(Number(key), event.repeat);
  } else if (key === 'delete' || key === 'backspace') {
    event.preventDefault();
    erase();
  } else if (key === 'n') {
    event.preventDefault();
    toggleNotes();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pauseClockAndSave();
  } else {
    startClock();
    updateTimer();
  }
});
window.addEventListener('pagehide', pauseClockAndSave);
window.addEventListener('pageshow', startClock);
const query = new URLSearchParams(location.search);
const requestedSeed = query.get('seed');
// A seed-only link must have the same default on every device.
const requestedLevel = query.get('difficulty') || (requestedSeed ? 'easy' : readStorage('level'));
const initialLevel = levels.includes(requestedLevel) ? requestedLevel : 'easy';
for (const difficulty of levels) {
  const seed = difficulty === initialLevel && requestedSeed ? requestedSeed : resumeSeed(difficulty);
  if (seed) games.set(difficulty, loadPuzzle(difficulty, seed));
}
activateGame(initialLevel);
setInterval(updateTimer, 250);
