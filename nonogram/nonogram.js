'use strict';

const board = document.querySelector('#board');
const gameArea = document.querySelector('.game');
const pictureArea = document.querySelector('.picture-area');
const gallery = document.querySelector('#gallery');
const collectionDialog = document.querySelector('#collections-dialog');
const collectionList = document.querySelector('#collection-list');
const reveal = document.querySelector('#reveal');
const feedback = document.querySelector('#feedback');
const saveState = document.querySelector('#save-state');
const timer = document.querySelector('#timer');
const tools = document.querySelector('.edit-actions');
const undoButton = document.querySelector('#undo');
const checkButton = document.querySelector('#check');
const resetButton = document.querySelector('#reset');
const resetDialog = document.querySelector('#reset-dialog');
const nextButton = document.querySelector('#next');
const difficultyButtons = [...document.querySelectorAll('[data-level]')];
const levels = Object.keys(pictures);
// Difficulty and original position identify a picture in links and saved games.
const catalog = levels.flatMap((difficulty) =>
  pictures[difficulty].map((picture, index) => ({ difficulty, id: index + 1, picture }))
);
let collection = '';
const prefix = 'puzzle-room:nonogram:v1:';
const games = new Map();
const lastPicture = {};
const pixels = [];
const lines = [];
const markNames = ['blank', 'filled', 'crossed'];
let level;
let number;
let game;
let size;
let tool = 1;
let stroke = null;
let clockStart = null;
let savedSecond = 0;
let cursor = 0;

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(prefix + key));
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(prefix + key, JSON.stringify(value));
    saveState.textContent = 'Progress is saved for each picture on this device.';
    saveState.classList.remove('unavailable');
  } catch {
    saveState.textContent = 'Progress can’t be saved on this device.';
    saveState.classList.add('unavailable');
  }
}

function isComplete(marks, art) {
  return marks.every((mark, index) => (mark === 1) === (art[index] !== '.'));
}

function loadPicture(difficulty, id) {
  const key = difficulty + ':' + id;
  if (games.has(key)) return games.get(key);

  const picture = pictures[difficulty][id - 1];
  const art = picture.rows.join('');
  const saved = read(key);
  const valid = (marks) => typeof marks === 'string' && marks.length === art.length && /^[012]+$/.test(marks);
  const marks = valid(saved?.marks) ? Array.from(saved.marks, Number) : Array(art.length).fill(0);
  const history = Array.isArray(saved?.history) ? saved.history.slice(-100).filter(valid) : [];
  const elapsed = Number.isFinite(saved?.elapsed) && saved.elapsed >= 0 ? saved.elapsed : 0;
  const solved = isComplete(marks, art);
  const entry = { key, picture, art, marks, elapsed, history, solved };
  games.set(key, entry);
  return entry;
}

function elapsedTime() {
  return game.elapsed + (clockStart === null ? 0 : performance.now() - clockStart);
}

function save() {
  const elapsed = elapsedTime();
  savedSecond = Math.floor(elapsed / 1000);
  write(game.key, { marks: game.marks.join(''), history: game.history, elapsed });
}

function updateTimer() {
  const seconds = Math.floor(elapsedTime() / 1000);
  const text = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  if (timer.textContent !== text) timer.textContent = text;
  if (clockStart !== null && !stroke && seconds >= savedSecond + 5) save();
}

function startTimer() {
  if (!game.solved && !document.hidden && clockStart === null && (game.elapsed || game.history.length)) {
    clockStart = performance.now();
  }
}

function pause() {
  finishStroke();
  if (clockStart === null) return;
  game.elapsed = elapsedTime();
  clockStart = null;
  save();
}

function drawPicture(canvas, rows) {
  canvas.width = canvas.height = rows.length;
  const context = canvas.getContext('2d');
  rows.forEach((row, y) => {
    Array.from(row).forEach((color, x) => {
      if (color === '.') return;
      context.fillStyle = palette[color];
      context.fillRect(x, y, 1, 1);
    });
  });
}

function galleryItems() {
  return catalog.filter((item) => collection
    ? item.picture.collection === collection
    : item.difficulty === level);
}

function isCurrent(item) {
  return item.difficulty === level && item.id === number;
}

function isSolved(item) {
  return loadPicture(item.difficulty, item.id).solved;
}

function renderTheme() {
  const theme = collections[game.picture.collection];
  drawPicture(document.querySelector('#cover'), theme.cover);
  document.querySelector('#theme-title').textContent = theme.title;
  document.querySelector('#theme-description').textContent = theme.description;
  const source = game.picture.source || theme.source;
  const credit = document.querySelector('#art-credit');
  if (source.url) {
    const link = document.createElement('a');
    link.href = source.url;
    link.textContent = source.credit;
    credit.replaceChildren(link);
    if (source.licenseUrl) {
      const license = document.createElement('a');
      license.href = source.licenseUrl;
      license.textContent = source.license;
      credit.append(' · ', license);
    }
  } else {
    credit.textContent = source.credit;
  }
}

function openCollections() {
  collectionList.replaceChildren();
  const all = { title: 'All pictures', description: 'Browse every theme by difficulty.' };
  for (const [key, theme] of Object.entries({ '': all, ...collections })) {
    const items = catalog.filter((item) => !key || item.picture.collection === key);
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(key === collection));
    if (theme.cover) {
      const cover = document.createElement('canvas');
      cover.setAttribute('aria-hidden', 'true');
      drawPicture(cover, theme.cover);
      button.append(cover);
    }
    const title = document.createElement('strong');
    title.textContent = theme.title;
    const count = document.createElement('span');
    count.textContent = items.filter(isSolved).length + ' / ' + items.length + ' solved';
    const description = document.createElement('span');
    description.className = 'description';
    description.textContent = theme.description;
    button.append(title, count, description);
    button.addEventListener('click', () => {
      collectionDialog.close();
      collection = key;
      const target = items.find(isCurrent) || items.find((item) => {
        const entry = loadPicture(item.difficulty, item.id);
        return !entry.solved && entry.marks.some(Boolean);
      }) || items.find((item) => !isSolved(item)) || items[0];
      activate(target.difficulty, target.id);
    });
    collectionList.append(button);
  }
  collectionDialog.showModal();
}

function renderGallery() {
  const items = galleryItems();
  gallery.classList.toggle('themed', Boolean(collection));
  const buttons = items.map((item, index) => {
    const { difficulty, id, picture } = item;
    const entry = loadPicture(difficulty, id);
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-current', String(isCurrent(item)));
    let label = difficulty + ' picture ' + (index + 1);
    if (entry.solved) {
      const canvas = document.createElement('canvas');
      drawPicture(canvas, picture.rows);
      button.append(canvas);
      label += ', solved, ' + picture.name;
    } else {
      button.textContent = index + 1;
      if (entry.marks.some(Boolean)) {
        button.classList.add('started');
        label += ', in progress';
      }
    }
    if (collection) {
      const dimension = document.createElement('small');
      dimension.textContent = picture.rows.length + '×' + picture.rows.length;
      button.append(dimension);
    }
    button.setAttribute('aria-label', label);
    button.addEventListener('click', () => activate(difficulty, id));
    return button;
  });
  gallery.replaceChildren(...buttons);
  document.querySelector('#gallery-title').textContent = collection ? collections[collection].title : 'Pictures';
  document.querySelector('#count').textContent = collection
    ? items.filter(isSolved).length + ' of ' + items.length + ' solved'
    : 'Picture ' + number + ' of ' + buttons.length;

  for (const button of difficultyButtons) {
    const difficulty = button.dataset.level;
    const group = catalog.filter((item) => item.difficulty === difficulty &&
      (!collection || item.picture.collection === collection));
    button.disabled = !group.length;
    button.setAttribute('aria-pressed', String(level === difficulty));
    button.querySelector('span').textContent = group.filter(isSolved).length + ' of ' + group.length + ' solved';
  }
}

function runs(indices, filled) {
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

function makeClue(indices, direction) {
  const clue = document.createElement('div');
  clue.className = 'clue ' + direction + '-clue';
  clue.setAttribute('role', direction + 'header');
  const groups = runs(indices, (index) => game.art[index] !== '.');
  for (const length of groups) {
    const span = document.createElement('span');
    span.textContent = length;
    clue.append(span);
  }
  const text = groups.join(', ');
  clue.setAttribute('aria-label', text);
  lines.push({ indices, text, clue });
  return clue;
}

function makeRow() {
  const row = document.createElement('div');
  row.className = 'pic-row';
  row.setAttribute('role', 'row');
  board.append(row);
  return row;
}

function buildBoard() {
  board.replaceChildren();
  board.dataset.size = size;
  board.style.setProperty('--size', size);
  pictureArea.style.setProperty('--gutter', size === 5 ? '24%' : '18%');
  pixels.length = lines.length = 0;
  const header = makeRow();
  const corner = document.createElement('span');
  corner.className = 'corner';
  corner.setAttribute('role', 'gridcell');
  corner.textContent = '#' + (galleryItems().findIndex(isCurrent) + 1);
  header.append(corner);
  const offsets = Array.from({ length: size }, (_, i) => i);
  for (const x of offsets) {
    header.append(makeClue(offsets.map((y) => y * size + x), 'column'));
  }
  for (const y of offsets) {
    const row = makeRow();
    row.append(makeClue(offsets.map((x) => y * size + x), 'row'));
    for (const x of offsets) {
      const index = y * size + x;
      const pixel = document.createElement('button');
      pixel.type = 'button';
      pixel.className = 'pixel';
      pixel.dataset.index = index;
      pixel.setAttribute('role', 'gridcell');
      pixel.tabIndex = index === 0 ? 0 : -1;
      pixel.addEventListener('focus', () => setCursor(index));
      pixel.addEventListener('click', (event) => {
        if (event.detail === 0) toggle(index, tool);
      });
      pixels.push(pixel);
      row.append(pixel);
      paint(index);
    }
  }
}

function paint(index) {
  const pixel = pixels[index];
  const mark = game.marks[index];
  const x = index % size;
  const y = Math.floor(index / size);
  pixel.dataset.mark = mark;
  pixel.setAttribute('aria-label', 'Row ' + (y + 1) + ' (' + lines[size + y].text +
    '), column ' + (x + 1) + ' (' + lines[x].text + '), ' + markNames[mark]);
}

function setCursor(index) {
  pixels[cursor].tabIndex = -1;
  cursor = index;
  pixels[index].tabIndex = 0;
  lines.forEach(({ clue }, i) => {
    clue.classList.toggle('current', i === index % size || i === size + Math.floor(index / size));
  });
}

function startReveal() {
  for (const [index, color] of Array.from(game.art).entries()) {
    if (color === '.') continue;
    const diagonal = Math.floor(index / size) + index % size;
    const delay = 400 + 800 * diagonal / (2 * (size - 1));
    pixels[index].style.setProperty('--color', palette[color]);
    pixels[index].style.setProperty('--delay', delay + 'ms');
  }
  gameArea.classList.add('revealing');
  board.hidden = false;
}

reveal.addEventListener('animationend', (event) => {
  if (event.animationName !== 'settle-picture') return;
  board.hidden = true;
  gameArea.classList.remove('revealing');
});

function render(animate = false) {
  const solved = game.solved;
  gameArea.classList.remove('revealing');
  board.inert = solved;
  board.hidden = tools.hidden = undoButton.hidden = checkButton.hidden = solved;
  document.querySelector('#keyboard-help').hidden = solved;
  reveal.hidden = !solved;
  undoButton.disabled = !game.history.length;
  resetButton.disabled = !game.history.length && !game.elapsed && !game.marks.some(Boolean);
  nextButton.classList.toggle('primary', solved);
  feedback.textContent = '';
  if (solved) {
    drawPicture(reveal.querySelector('canvas'), game.picture.rows);
    reveal.querySelector('canvas').setAttribute('aria-label', game.picture.name);
    reveal.querySelector('figcaption').textContent = game.picture.name;
    feedback.textContent = 'Picture complete!';
    if (galleryItems().every(isSolved)) {
      feedback.textContent = collection ? 'Collection complete!' : 'You’ve solved every picture at this difficulty!';
    }
    feedback.dataset.tone = 'success';
    if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) startReveal();
  } else {
    for (const line of lines) {
      const actual = runs(line.indices, (index) => game.marks[index] === 1);
      line.clue.classList.toggle('matched', actual.join(', ') === line.text);
    }
  }
  renderGallery();
}

function setTool(mark) {
  tool = mark;
  for (const button of tools.children) {
    button.setAttribute('aria-pressed', String(Number(button.dataset.mark) === mark));
  }
}

function activate(difficulty, id) {
  if (game) pause();
  level = difficulty;
  number = id;
  lastPicture[level] = number;
  game = loadPicture(level, number);
  size = game.picture.rows.length;
  cursor = 0;
  setTool(1);
  write('level', level);
  write('last:' + level, number);
  write('collection', collection);
  updatePuzzleLink(level, number, collection);
  renderTheme();
  buildBoard();
  render();
  savedSecond = Math.floor(game.elapsed / 1000);
  startTimer();
  updateTimer();
}

function commit(previous) {
  if (previous === game.marks.join('')) return;
  game.history.push(previous);
  if (game.history.length > 100) game.history.shift();
  game.solved = isComplete(game.marks, game.art);
  if (game.solved) {
    game.elapsed = elapsedTime();
    clockStart = null;
  } else {
    startTimer();
  }
  board.querySelectorAll('.wrong').forEach((pixel) => pixel.classList.remove('wrong'));
  save();
  render(game.solved);
}

function resetPicture() {
  clockStart = null;
  game.elapsed = 0;
  game.marks.fill(0);
  game.history = [];
  game.solved = false;
  save();
  cursor = 0;
  setTool(1);
  buildBoard();
  render();
  updateTimer();
  pixels[0].focus({ preventScroll: true });
}

function toggle(index, mark) {
  if (game.solved || stroke) return;
  const previous = game.marks.join('');
  game.marks[index] = game.marks[index] === mark ? 0 : mark;
  paint(index);
  commit(previous);
}

function undo() {
  if (game.solved || stroke || !game.history.length) return;
  game.marks = Array.from(game.history.pop(), Number);
  pixels.forEach((pixel, index) => {
    pixel.classList.remove('wrong');
    paint(index);
  });
  save();
  render();
}

function check() {
  let errors = 0;
  game.marks.forEach((mark, index) => {
    const wrong = mark !== 0 && (mark === 1) !== (game.art[index] !== '.');
    pixels[index].classList.toggle('wrong', wrong);
    if (wrong) errors++;
  });
  feedback.dataset.tone = errors ? 'error' : 'success';
  if (errors) feedback.textContent = errors === 1 ? 'One mark needs another look.' : errors + ' marks need another look.';
  else feedback.textContent = game.marks.some(Boolean) ? 'All marks are correct so far.' : 'Fill or cross a square to check it.';
}

// A drag is a single undoable move. Crossing a different type of mark
// leaves it intact so long strokes can pass over existing work.
board.addEventListener('pointerdown', (event) => {
  const pixel = event.target.closest('.pixel');
  if (!pixel || stroke || !event.isPrimary || ![0, 2].includes(event.button)) return;
  event.preventDefault();
  const index = Number(pixel.dataset.index);
  const mark = event.button === 2 ? 2 : tool;
  const source = game.marks[index];
  stroke = {
    pointer: event.pointerId, previous: game.marks.join(''), last: index,
    mark: mark === source ? 0 : mark, source, erase: mark === 0,
  };
  board.setPointerCapture(event.pointerId);
  pixel.focus({ preventScroll: true });
  game.marks[index] = stroke.mark;
  paint(index);
});

function extendStroke(event) {
  if (event.pointerId !== stroke?.pointer) return;
  const first = pixels[0].getBoundingClientRect();
  const last = pixels.at(-1).getBoundingClientRect();
  const x = Math.floor((event.clientX - first.left) * size / (last.right - first.left));
  const y = Math.floor((event.clientY - first.top) * size / (last.bottom - first.top));
  if (x < 0 || y < 0 || x >= size || y >= size) return;
  const fromX = stroke.last % size;
  const fromY = Math.floor(stroke.last / size);
  const steps = Math.max(Math.abs(x - fromX), Math.abs(y - fromY));
  if (!steps) return;
  for (let step = 1; step <= steps; step++) {
    const col = Math.round(fromX + (x - fromX) * step / steps);
    const row = Math.round(fromY + (y - fromY) * step / steps);
    const index = row * size + col;
    if (!stroke.erase && game.marks[index] !== stroke.source) continue;
    game.marks[index] = stroke.mark;
    paint(index);
  }
  stroke.last = y * size + x;
  setCursor(stroke.last);
}

function finishStroke() {
  if (!stroke) return;
  const { previous, last } = stroke;
  stroke = null;
  pixels[last].focus({ preventScroll: true });
  commit(previous);
}

board.addEventListener('contextmenu', (event) => event.preventDefault());
board.addEventListener('pointermove', extendStroke);
board.addEventListener('pointerup', (event) => {
  if (event.pointerId !== stroke?.pointer) return;
  extendStroke(event);
  finishStroke();
});
board.addEventListener('lostpointercapture', (event) => {
  if (event.pointerId === stroke?.pointer) finishStroke();
});

board.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if ((event.ctrlKey || event.metaKey) && key === 'z') {
    event.preventDefault();
    undo();
    return;
  }
  if (stroke || event.ctrlKey || event.metaKey || event.altKey) return;
  const row = Math.floor(cursor / size);
  const col = cursor % size;
  const moves = {
    arrowleft: cursor - Number(col > 0),
    arrowright: cursor + Number(col < size - 1),
    arrowup: cursor - (row > 0 ? size : 0),
    arrowdown: cursor + (row < size - 1 ? size : 0),
  };
  if (Object.hasOwn(moves, key)) {
    event.preventDefault();
    pixels[moves[key]].focus();
  } else if ([' ', 'x', 'delete', 'backspace'].includes(key)) {
    event.preventDefault();
    if (event.repeat) return;
    const mark = key === ' ' ? 1 : key === 'x' ? 2 : 0;
    toggle(cursor, mark);
  }
});

document.querySelector('#browse').addEventListener('click', openCollections);
for (const button of difficultyButtons) {
  button.addEventListener('click', () => {
    const difficulty = button.dataset.level;
    const last = lastPicture[difficulty];
    if (!collection || pictures[difficulty][last - 1].collection === collection) {
      activate(difficulty, last);
      return;
    }
    const options = galleryItems().filter((item) => item.difficulty === difficulty);
    const target = options.find((item) => !isSolved(item)) || options[0];
    activate(difficulty, target.id);
  });
}
for (const button of tools.children) {
  button.addEventListener('click', () => setTool(Number(button.dataset.mark)));
}
undoButton.addEventListener('click', undo);
checkButton.addEventListener('click', check);
resetButton.addEventListener('click', () => {
  resetDialog.returnValue = '';
  resetDialog.showModal();
});
resetDialog.addEventListener('close', () => {
  if (resetDialog.returnValue === 'next') resetPicture();
});
nextButton.addEventListener('click', () => {
  const items = galleryItems();
  const next = items.findIndex(isCurrent) + 1;
  const ordered = items.slice(next).concat(items.slice(0, next - 1));
  const target = ordered.find((item) => !isSolved(item)) || ordered[0];
  if (target) activate(target.difficulty, target.id);
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
  else startTimer();
});
window.addEventListener('pagehide', pause);
window.addEventListener('pageshow', startTimer);

function validNumber(difficulty, id) {
  return Number.isInteger(id) && id > 0 && id <= pictures[difficulty].length;
}

for (const difficulty of levels) {
  const saved = read('last:' + difficulty);
  lastPicture[difficulty] = validNumber(difficulty, saved) ? saved : 1;
}
const query = new URLSearchParams(location.search);
const requested = query.get('difficulty') || (query.has('seed') ? 'easy' : read('level'));
const initial = levels.includes(requested) ? requested : 'easy';
const seed = Number(query.get('seed'));
let initialId = validNumber(initial, seed) ? seed : lastPicture[initial];
const requestedCollection = query.get('collection') ?? (query.has('seed') ? '' : read('collection'));
if (query.has('collection') && !query.has('seed') && pictures[initial][initialId - 1].collection !== requestedCollection) {
  const first = pictures[initial].findIndex((picture) => picture.collection === requestedCollection);
  if (first !== -1) initialId = first + 1;
}
if (pictures[initial][initialId - 1].collection === requestedCollection) collection = requestedCollection;
activate(initial, initialId);
setInterval(updateTimer, 500);
