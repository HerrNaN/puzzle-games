<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import CopyLink from '../components/CopyLink.svelte';
  import GameBar from '../components/GameBar.svelte';
  import InfoDialog from '../components/InfoDialog.svelte';
  import Masthead from '../components/Masthead.svelte';
  import { isDifficulty, nonogramLevels as levels } from '../difficulty.ts';
  import type { Difficulty } from '../difficulty.ts';
  import { updatePuzzleLink } from '../puzzle-link.ts';
  import { readStoredValue } from '../storage.ts';
  import PictureCanvas from './PictureCanvas.svelte';
  import {
    beginStroke, catalog, commitMarks, describeLine, extendStroke, incorrectMarks, isPictureId,
    lineMatches, pictureKey, resetGame, restoreGame, toggleMark, undoMove,
  } from './game.ts';
  import type { CatalogItem, Game, Line, Stroke } from './game.ts';
  import { collections, palette, pictures } from './pictures.ts';
  import type { ArtSource, CollectionId } from './pictures.ts';

  type CollectionChoice = '' | CollectionId;
  const allCollections: Record<CollectionChoice, { title: string; description: string; cover?: string[] }> = {
    '': { title: 'All pictures', description: 'Browse every theme by difficulty.' },
    ...collections,
  };
  const collectionIds: CollectionChoice[] = ['', ...Object.keys(collections) as CollectionId[]];
  const levelLabels = { easy: 'Easy · 5×5', medium: 'Medium · 10×10', hard: 'Hard · 15×15' };
  const saveMessage = 'Progress is saved for each picture on this device.';
  const prefix = 'puzzle-room:nonogram:v1:';
  const games = new Map<string, Game>();
  const lastPicture: Record<(typeof levels)[number], number> = { easy: 1, medium: 1, hard: 1 };
  const pixels: HTMLButtonElement[] = [];
  const markNames = ['blank', 'filled', 'crossed'];
  const wrongMarks = new SvelteSet<number>();
  let board = $state<HTMLDivElement>();
  let collectionDialog: HTMLDialogElement | undefined;
  let resetDialog: HTMLDialogElement | undefined;
  let clockStart: number | null = null;
  let savedSecond = 0;
  let collection = $state<CollectionChoice>('');
  let level = $state<Difficulty>('easy');
  let number = $state(1);
  let game = $state<Game>();
  let tool = $state(1);
  let drag = $state.raw<{ pointer: number; stroke: Stroke } | null>(null);
  let cursor = $state(0);
  let cursorActive = $state(false);
  let revealing = $state(false);
  let storageAvailable = $state(true);
  let time = $state('0:00');
  let link = $state('');
  let feedback = $state({ message: '', tone: '' });

  const size = $derived(game?.picture.rows.length ?? 0);
  const marks = $derived(drag?.stroke.marks ?? game?.marks ?? []);
  const art = $derived(game?.art ?? '');
  const offsets = $derived(Array.from({ length: size }, (_, index) => index));
  const columns = $derived(offsets.map((x) => describeLine(offsets.map((y) => y * size + x), art)));
  const rows = $derived(offsets.map((y) => describeLine(offsets.map((x) => y * size + x), art)));
  const theme = $derived(game && collections[game.picture.collection]);
  const source = $derived<ArtSource | undefined>(game?.picture.source || theme?.source);
  const items = $derived(catalog.filter((item) => collection
    ? item.picture.collection === collection
    : item.difficulty === level));
  const group = $derived(catalog.filter((item) => !collection || item.picture.collection === collection));
  const current = $derived(items.findIndex(isCurrent));
  const count = $derived(collection
    ? items.filter(isSolved).length + ' of ' + items.length + ' solved'
    : 'Picture ' + number + ' of ' + items.length);
  const difficultyOptions = $derived(levels.map((id) => {
    const options = group.filter((item) => item.difficulty === id);
    return {
      id,
      label: levelLabels[id],
      status: options.filter(isSolved).length + ' of ' + options.length + ' solved',
      disabled: !options.length,
    };
  }));
  const collectionOptions = $derived(collectionIds.map((id) => ({
    id,
    theme: allCollections[id],
    items: catalog.filter((item) => !id || item.picture.collection === id),
  })));

  function read(key: string) {
    return readStoredValue(prefix + key);
  }

  function write(key: string, value: string | number | { marks: string; history: string[]; elapsed: number }) {
    try {
      localStorage.setItem(prefix + key, JSON.stringify(value));
      storageAvailable = true;
    } catch {
      storageAvailable = false;
    }
  }

  function loadPicture(difficulty: Difficulty, id: number): Game {
    const key = pictureKey(difficulty, id);
    const existing = games.get(key);
    if (existing) return existing;

    const entry = $state(restoreGame(difficulty, id, read(key)));
    games.set(key, entry);
    return entry;
  }

  function elapsedTime() {
    return (game?.elapsed ?? 0) + (clockStart === null ? 0 : performance.now() - clockStart);
  }

  function save() {
    if (!game) return;
    const elapsed = elapsedTime();
    savedSecond = Math.floor(elapsed / 1000);
    write(game.key, { marks: game.marks.join(''), history: game.history, elapsed });
  }

  function updateTimer() {
    const seconds = Math.floor(elapsedTime() / 1000);
    time = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    if (clockStart !== null && !drag && seconds >= savedSecond + 5) save();
  }

  function startTimer() {
    if (game && !game.solved && !document.hidden && clockStart === null && (game.elapsed || game.history.length)) {
      clockStart = performance.now();
    }
  }

  function pause() {
    finishStroke();
    if (!game || clockStart === null) return;
    game.elapsed = elapsedTime();
    clockStart = null;
    save();
  }

  function isCurrent(item: CatalogItem) {
    return item.difficulty === level && item.id === number;
  }

  function isSolved(item: CatalogItem) {
    return loadPicture(item.difficulty, item.id).solved;
  }

  function selectCollection(id: CollectionChoice, options: CatalogItem[]) {
    collectionDialog?.close();
    collection = id;
    const target = options.find(isCurrent) || options.find((item) => {
      const entry = loadPicture(item.difficulty, item.id);
      return !entry.solved && entry.marks.some(Boolean);
    }) || options.find((item) => !isSolved(item)) || options[0];
    activate(target.difficulty, target.id);
  }

  function selectDifficulty(difficulty: Difficulty) {
    const last = lastPicture[difficulty];
    if (!collection || pictures[difficulty][last - 1].collection === collection) {
      activate(difficulty, last);
      return;
    }
    const options = group.filter((item) => item.difficulty === difficulty);
    const target = options.find((item) => !isSolved(item)) || options[0];
    activate(difficulty, target.id);
  }

  function nextPicture() {
    const next = current + 1;
    const ordered = items.slice(next).concat(items.slice(0, next - 1));
    const target = ordered.find((item) => !isSolved(item)) || ordered[0];
    if (target) activate(target.difficulty, target.id);
  }

  function isMatched(line: Line) {
    return !!game && !game.solved && lineMatches(line, game.marks);
  }

  function setCursor(index: number) {
    cursor = index;
    cursorActive = true;
  }

  function updateFeedback(animate = false) {
    revealing = animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!game?.solved) {
      feedback = { message: '', tone: '' };
      return;
    }

    let message = 'Picture complete!';
    if (items.every(isSolved)) {
      message = collection ? 'Collection complete!' : 'You’ve solved every picture at this difficulty!';
    }
    feedback = { message, tone: 'success' };
  }

  function endReveal() {
    revealing = false;
  }

  function activate(difficulty: Difficulty, id: number) {
    if (game) pause();
    level = difficulty;
    number = id;
    lastPicture[level] = number;
    game = loadPicture(level, number);
    cursor = 0;
    cursorActive = false;
    tool = 1;
    wrongMarks.clear();
    write('level', level);
    write('last:' + level, number);
    write('collection', collection);
    link = updatePuzzleLink(level, number, collection);
    updateFeedback();
    savedSecond = Math.floor(game.elapsed / 1000);
    startTimer();
    updateTimer();
  }

  function finishMove(next: Game) {
    if (!game || next === game) return;
    Object.assign(game, next);
    if (game.solved) {
      game.elapsed = elapsedTime();
      clockStart = null;
    } else {
      startTimer();
    }
    wrongMarks.clear();
    save();
    updateFeedback(game.solved);
  }

  async function resetPicture() {
    if (!game) return;
    drag = null;
    clockStart = null;
    Object.assign(game, resetGame(game));
    save();
    cursor = 0;
    cursorActive = false;
    tool = 1;
    wrongMarks.clear();
    updateFeedback();
    updateTimer();
    await tick();
    pixels[0]?.focus({ preventScroll: true });
  }

  function toggle(index: number, mark: number) {
    if (game && !drag) finishMove(toggleMark(game, index, mark));
  }

  function undo() {
    if (!game || drag) return;
    const next = undoMove(game);
    if (next === game) return;
    Object.assign(game, next);
    wrongMarks.clear();
    save();
    updateFeedback();
  }

  function check() {
    if (!game) return;
    wrongMarks.clear();
    for (const index of incorrectMarks(marks, game.art)) wrongMarks.add(index);
    const errors = wrongMarks.size;
    if (errors) {
      feedback = {
        message: errors === 1 ? 'One mark needs another look.' : errors + ' marks need another look.',
        tone: 'error',
      };
    } else {
      feedback = {
        message: marks.some(Boolean) ? 'All marks are correct so far.' : 'Fill or cross a square to check it.',
        tone: 'success',
      };
    }
  }

  function startStroke(event: PointerEvent) {
    const pixel = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('.pixel') : null;
    if (!board || !pixel || !game || game.solved || drag || !event.isPrimary || ![0, 2].includes(event.button)) return;
    event.preventDefault();
    const index = Number(pixel.dataset.index);
    const mark = event.button === 2 ? 2 : tool;
    drag = { pointer: event.pointerId, stroke: beginStroke(game.marks, index, mark) };
    board.setPointerCapture(event.pointerId);
    pixel.focus({ preventScroll: true });
  }

  function moveStroke(event: PointerEvent) {
    if (event.pointerId !== drag?.pointer) return;
    const first = pixels[0].getBoundingClientRect();
    const last = pixels[size * size - 1].getBoundingClientRect();
    const x = Math.floor((event.clientX - first.left) * size / (last.right - first.left));
    const y = Math.floor((event.clientY - first.top) * size / (last.bottom - first.top));
    if (x < 0 || y < 0 || x >= size || y >= size) return;

    const stroke = extendStroke(drag.stroke, y * size + x, size);
    if (stroke === drag.stroke) return;
    drag = { ...drag, stroke };
    setCursor(stroke.last);
  }

  function finishStroke() {
    if (!drag || !game) return;
    const { stroke } = drag;
    drag = null;
    pixels[stroke.last]?.focus({ preventScroll: true });
    finishMove(commitMarks(game, stroke.marks));
  }

  function endStroke(event: PointerEvent) {
    if (event.pointerId !== drag?.pointer) return;
    moveStroke(event);
    finishStroke();
  }

  function releaseStroke(event: PointerEvent) {
    if (event.pointerId === drag?.pointer) finishStroke();
  }

  function handleKey(event: KeyboardEvent) {
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && key === 'z') {
      event.preventDefault();
      undo();
      return;
    }
    if (drag || event.ctrlKey || event.metaKey || event.altKey) return;
    const row = Math.floor(cursor / size);
    const col = cursor % size;
    const moves: Partial<Record<string, number>> = {
      arrowleft: cursor - Number(col > 0),
      arrowright: cursor + Number(col < size - 1),
      arrowup: cursor - (row > 0 ? size : 0),
      arrowdown: cursor + (row < size - 1 ? size : 0),
    };
    const next = Object.hasOwn(moves, key) ? moves[key] : undefined;
    if (next !== undefined) {
      event.preventDefault();
      pixels[next].focus();
    } else if ([' ', 'x', 'delete', 'backspace'].includes(key)) {
      event.preventDefault();
      if (event.repeat) return;
      const mark = key === ' ' ? 1 : key === 'x' ? 2 : 0;
      toggle(cursor, mark);
    }
  }

  function onVisibilityChange() {
    if (document.hidden) pause();
    else startTimer();
  }

  onMount(() => {
    for (const difficulty of levels) {
      const saved = read('last:' + difficulty);
      lastPicture[difficulty] = isPictureId(difficulty, saved) ? saved : 1;
    }
    const query = new URLSearchParams(location.search);
    const requested = query.get('difficulty') || (query.has('seed') ? 'easy' : read('level'));
    const initial = isDifficulty(requested) && levels.includes(requested as Difficulty) ? requested : 'easy';
    const seed = Number(query.get('seed'));
    let initialId = isPictureId(initial, seed) ? seed : lastPicture[initial];
    const requestedCollection = query.get('collection') ?? (query.has('seed') ? '' : read('collection'));
    if (query.has('collection') && !query.has('seed') && pictures[initial][initialId - 1].collection !== requestedCollection) {
      const first = pictures[initial].findIndex((picture) => picture.collection === requestedCollection);
      if (first !== -1) initialId = first + 1;
    }
    const pictureCollection = pictures[initial][initialId - 1].collection;
    if (pictureCollection === requestedCollection) collection = pictureCollection;
    activate(initial, initialId);
    const interval = setInterval(updateTimer, 500);
    return () => {
      clearInterval(interval);
      pause();
    };
  });
</script>

<svelte:document onvisibilitychange={onVisibilityChange} />
<svelte:window onpagehide={pause} onpageshow={startTimer} />
<svelte:head><title>Nonogram · Puzzle Room</title></svelte:head>

<Masthead home label="Nonogram">
  <div class="masthead-actions">
    <button id="browse" type="button" aria-label="Collections" aria-haspopup="dialog" onclick={() => collectionDialog?.showModal()}>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/></svg>
      <span class="browse-label">Collections</span>
    </button>
    <CopyLink {link} />
    <InfoDialog
      title="How to play Nonogram"
      paragraphs={[
        'The numbers give each filled group’s length in order. Leave at least one blank between groups.',
        'Tap or drag to draw. Use arrows to move, Space to fill, X to cross and Delete to erase.',
      ]}
      note={storageAvailable ? saveMessage : 'Progress can’t be saved on this device.'}
    />
  </div>
</Masthead>

{#snippet clue(line: Line, direction: 'row' | 'column', current: boolean)}
  <div class={['clue', { 'row-clue': direction === 'row', 'column-clue': direction === 'column', current, matched: isMatched(line) }]}
    role={direction + 'header'} aria-label={line.text}>
    {#each line.groups as length}<span>{length}</span>{/each}
  </div>
{/snippet}

<main class="puzzle-page">
  {#if theme}
    <div class="theme">
      <PictureCanvas rows={theme.cover} />
      <div>
        <h2 id="theme-title">{theme.title}</h2>
        <p id="theme-description">{theme.description}</p>
        <div id="art-credit">
          {#if source?.url}
            <a href={source.url}>{source.credit}</a>
            {#if source.licenseUrl} · <a href={source.licenseUrl}>{source.license}</a>{/if}
          {:else}
            {source?.credit}
          {/if}
        </div>
      </div>
    </div>
  {/if}

  {#if game}
    <section class={['game', { revealing }]} aria-label="Nonogram game">
      <GameBar
        levels={difficultyOptions}
        active={level}
        onselect={selectDifficulty}
        {storageAvailable}
        {saveMessage}
        {time}
        wideMiddle
      />

      <div class="picture-area" style:--gutter={size === 5 ? '24%' : '18%'}>
        <div bind:this={board} id="board" class="pic-grid" role="grid" tabindex="-1" aria-label="Nonogram"
          data-size={size} style:--size={size}
          inert={game.solved} hidden={game.solved && !revealing}
          onpointerdown={startStroke} onpointermove={moveStroke} onpointerup={endStroke}
          onlostpointercapture={releaseStroke} onkeydown={handleKey}
          oncontextmenu={(event) => event.preventDefault()}>
          {#key game.key}
            <div class="pic-row" role="row">
              <span class="corner" role="gridcell">#{current + 1}</span>
              {#each columns as line, x}
                {@render clue(line, 'column', cursorActive && x === cursor % size)}
              {/each}
            </div>
            {#each rows as line, y}
              <div class="pic-row" role="row">
                {@render clue(line, 'row', cursorActive && y === Math.floor(cursor / size))}
                {#each columns as column, x}
                  {const index = $derived(y * size + x)}
                  {const mark = $derived(marks[index])}
                  {const color = $derived(revealing ? palette[game.art[index]] : undefined)}
                  <button
                    bind:this={pixels[index]}
                    type="button"
                    class={['pixel', { wrong: wrongMarks.has(index) }]}
                    role="gridcell"
                    data-index={index}
                    data-mark={mark}
                    tabindex={index === cursor ? 0 : -1}
                    aria-label={'Row ' + (y + 1) + ' (' + line.text + '), column ' + (x + 1) +
                      ' (' + column.text + '), ' + markNames[mark]}
                    style:--color={color}
                    style:--delay={color ? 400 + 800 * (x + y) / (2 * (size - 1)) + 'ms' : undefined}
                    onfocus={() => setCursor(index)}
                    onclick={(event) => { if (event.detail === 0) toggle(index, tool); }}
                  ></button>
                {/each}
              </div>
            {/each}
          {/key}
        </div>
        <figure id="reveal" hidden={!game.solved}>
          {#if game.solved}
            <PictureCanvas rows={game.picture.rows} label={game.picture.name} onanimationend={endReveal} />
            <figcaption>{game.picture.name}</figcaption>
          {/if}
        </figure>
      </div>

      <div class="controls">
        <div class="edit-actions" role="group" aria-label="Drawing tool" hidden={game.solved}>
          <button type="button" data-mark="1" aria-pressed={tool === 1} onclick={() => { tool = 1; }}>
            <svg aria-hidden="true" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" fill="currentColor"/></svg>
            Fill
          </button>
          <button type="button" data-mark="2" aria-pressed={tool === 2} onclick={() => { tool = 2; }}>
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 5l14 14M19 5 5 19"/></svg>
            Cross
          </button>
          <button type="button" data-mark="0" aria-pressed={tool === 0} onclick={() => { tool = 0; }}>
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m4 14 9-9a2 2 0 0 1 3 0l4 4a2 2 0 0 1 0 3l-7 7H9zM8 10l8 6M13 19h8"/></svg>
            Erase
          </button>
        </div>
        <div class="game-actions">
          <button id="undo" type="button" hidden={game.solved} disabled={!game.history.length} onclick={undo}>Undo</button>
          <button id="check" type="button" hidden={game.solved} onclick={check}>Check puzzle</button>
          <button id="reset" type="button" disabled={!game.history.length && !game.elapsed && !marks.some(Boolean)}
            onclick={() => { if (resetDialog) { resetDialog.returnValue = ''; resetDialog.showModal(); } }}>Reset puzzle</button>
          <button id="next" type="button" class={{ primary: game.solved }} onclick={nextPicture}>Next picture</button>
        </div>
        <div class="controls-more">
          <p id="feedback" role="status" data-tone={feedback.tone}>{feedback.message}</p>
          <div class="collection">
            <div class="progress-label">
              <h2 id="gallery-title">{collection ? collections[collection].title : 'Pictures'}</h2>
              <span id="count">{count}</span>
            </div>
            <div id="gallery" class={{ themed: Boolean(collection) }} role="group" aria-label="Choose a picture">
              {#each items as item, index (item)}
                {const entry = $derived(loadPicture(item.difficulty, item.id))}
                {const started = $derived(!entry.solved && entry.marks.some(Boolean))}
                {const label = $derived(item.difficulty + ' picture ' + (index + 1) +
                  (entry.solved ? ', solved, ' + item.picture.name : started ? ', in progress' : ''))}
                <button type="button" class={{ started }} aria-current={isCurrent(item)} aria-label={label}
                  onclick={() => activate(item.difficulty, item.id)}>
                  {#if entry.solved}
                    <PictureCanvas rows={item.picture.rows} />
                  {:else}
                    {index + 1}
                  {/if}
                  {#if collection}<small>{item.picture.rows.length}×{item.picture.rows.length}</small>{/if}
                </button>
              {/each}
            </div>
          </div>
        </div>
      </div>
    </section>
  {/if}
</main>

<dialog bind:this={collectionDialog} id="collections-dialog" aria-labelledby="collections-title">
  <div class="title-row">
    <h2 id="collections-title">Collections</h2>
    <form method="dialog"><button aria-label="Close collections">×</button></form>
  </div>
  <div id="collection-list">
    {#each collectionOptions as option (option.id)}
      <button type="button" aria-pressed={option.id === collection} onclick={() => selectCollection(option.id, option.items)}>
        {#if option.theme.cover}<PictureCanvas rows={option.theme.cover} />{/if}
        <strong>{option.theme.title}</strong>
        <span>{option.items.filter(isSolved).length} / {option.items.length} solved</span>
        <span class="description">{option.theme.description}</span>
      </button>
    {/each}
  </div>
</dialog>
<dialog bind:this={resetDialog} id="reset-dialog" aria-labelledby="reset-title" aria-describedby="reset-description"
  onclose={(event) => { if (event.currentTarget.returnValue === 'next') resetPicture(); }}>
  <form method="dialog">
    <h2 id="reset-title">Reset this picture?</h2>
    <p id="reset-description">Clear all marks, undo history and time for this picture. A solved picture will be hidden again.</p>
    <div class="dialog-actions">
      <!-- svelte-ignore a11y_autofocus (focus the safer action when the modal opens) -->
      <button value="cancel" autofocus>Cancel</button>
      <button value="next">Reset puzzle</button>
    </div>
  </form>
</dialog>

<style>
  .game {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .picture-area {
    display: grid;
    flex: none;
    grid-column: 1;
    width: 100%;
    container-type: inline-size;
    background: var(--surface);
  }

  .controls {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
    overflow: hidden;
  }

  .controls-more {
    display: grid;
    flex: 1;
    min-height: 0;
    align-content: start;
    gap: 8px;
    padding-bottom: 2px;
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .edit-actions, .game-actions { flex: none; }
  #feedback { font-size: .78rem; line-height: 1.35; }

  .pic-grid, #reveal {
    grid-area: 1 / 1;
    min-width: 0;
    width: 100%;
    aspect-ratio: 1;
    border: 2px solid var(--grid-edge);
    overflow: hidden;
  }

  .pic-grid {
    display: grid;
    grid-template-rows: var(--gutter) repeat(var(--size), minmax(0, 1fr));
    font-size: clamp(10px, 3.6cqi, 16px);
    font-weight: 650;
    font-variant-numeric: tabular-nums;
    line-height: 1;
    touch-action: pinch-zoom;
    user-select: none;
  }

  .pic-grid[data-size="5"] { font-size: clamp(14px, 5cqi, 21px); }
  .pic-row {
    display: grid;
    grid-template-columns: var(--gutter) repeat(var(--size), minmax(0, 1fr));
  }

  .clue, .corner {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: .34em;
    background: var(--peer);
    border-right: 1px solid var(--grid-line);
    border-bottom: 1px solid var(--grid-line);
  }
  .corner { justify-content: center; color: var(--muted); font-size: .9em; }
  .row-clue { padding-right: .4em; }
  .column-clue { flex-direction: column; padding-bottom: .4em; }
  .column-clue:has(:nth-child(4)) { gap: .1em; }
  .clue.current { background: var(--match); color: var(--accent-strong); }
  .clue.matched { color: #226746; background: #e2f1e8; }
  .clue.matched.current { background: #c9e6d5; }

  .pixel {
    display: grid;
    place-items: center;
    min-width: 0;
    min-height: 0;
    padding: 0;
    border: 0;
    border-right: 1px solid var(--grid-line);
    border-bottom: 1px solid var(--grid-line);
    background: var(--surface);
    color: var(--muted);
    border-radius: 0;
  }
  .pic-row > :nth-child(5n+1):not(:last-child) { border-right: 2px solid var(--grid-edge); }
  .pic-row:nth-child(5n+1):not(:last-child) > * { border-bottom: 2px solid var(--grid-edge); }
  .pic-row:last-child > * { border-bottom: 0; }
  .pic-row > :last-child { border-right: 0; }
  .pixel[data-mark="1"] { background: var(--ink); }
  .pixel[data-mark="2"]::after {
    content: '';
    width: 62%;
    aspect-ratio: 1;
    background:
      linear-gradient(45deg, transparent 44%, currentColor 45% 55%, transparent 56%),
      linear-gradient(-45deg, transparent 44%, currentColor 45% 55%, transparent 56%);
  }
  .pixel.wrong { background: #fde7e6; color: var(--error); }
  .pixel.wrong[data-mark="1"] { background: var(--error); }
  .pixel:focus-visible { outline: 2px solid #408afa; outline-offset: -2px; }
  @media (hover: hover) {
    .pixel:hover { box-shadow: inset 0 0 0 2px #6993e5; }
  }

  #reveal {
    position: relative;
    margin: 0;
  }
  #reveal :global(canvas) {
    position: absolute;
    top: 11%;
    left: 17%;
    width: 66%;
  }
  figcaption {
    position: absolute;
    top: 82%;
    width: 100%;
    text-align: center;
    font: 500 7cqi/1.1 Georgia, serif;
  }

  /* Color the actual squares first. The canvas takes over at the exact
     position of the playing area, then moves to the center of the frame. */
  .revealing .pixel {
    animation: lose-lines 850ms 400ms ease both;
  }
  .revealing .pixel[data-mark="1"] {
    animation: lose-lines 850ms 400ms ease both, color-in 750ms var(--delay) ease both;
  }
  .revealing .clue, .revealing .corner, .revealing .pixel::after {
    animation: fade-out 850ms 400ms ease both;
  }
  .revealing .pic-grid { animation: fade-out 180ms 2100ms ease both; }
  .revealing #reveal :global(canvas) { animation: settle-picture 3.2s ease-in-out both; }
  .revealing figcaption { animation: fade-out 450ms 2700ms ease reverse both; }
  .revealing #gallery [aria-current="true"] :global(canvas) {
    animation: fade-out 400ms 2100ms ease reverse both;
  }
  @keyframes lose-lines { to { border-color: transparent; } }
  @keyframes color-in { to { background-color: var(--color); } }
  @keyframes fade-out { to { opacity: 0; } }
  @keyframes settle-picture {
    0%, 60%, 71% {
      top: var(--gutter);
      left: var(--gutter);
      width: calc(100% - var(--gutter));
    }
    0%, 60% { opacity: 0; }
    66%, 100% { opacity: 1; }
    100% { top: 11%; left: 17%; width: 66%; }
  }
  .collection { border-top: 1px solid var(--line); padding-top: 8px; }
  .collection h2 { font-size: 1.3rem; color: var(--ink); }
  #gallery {
    margin-top: 6px;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 5px;
  }
  #gallery button {
    position: relative;
    min-height: 38px;
    display: grid;
    place-items: center;
    background: var(--paper);
    color: var(--muted);
    border: 1px solid var(--line);
    border-radius: 7px;
    font-size: .82rem;
    font-weight: 600;
  }
  #gallery button[aria-current="true"] {
    border-color: var(--accent);
    box-shadow: inset 0 0 0 1px var(--accent);
    color: var(--accent-strong);
    background: var(--peer);
  }
  #gallery :global(canvas) { width: 32px; }
  #gallery .started::after {
    content: '';
    position: absolute;
    bottom: 5px;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--accent);
  }
  #gallery button:hover { border-color: var(--accent); }
  .game-actions {
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
    gap: 5px;
  }
  .game-actions button {
    padding-inline: 2px;
    font-size: .76rem;
    line-height: 1.15;
  }
  #next { border-color: var(--accent); color: var(--accent-strong); }
  #next.primary { background: var(--accent); color: white; }
  .pic-grid[hidden], #reveal[hidden], .edit-actions[hidden], .game-actions button[hidden] { display: none; }

  #browse {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 36px;
    padding: 0;
    color: var(--accent-strong);
    background: transparent;
    border: 0;
    font-size: .85rem;
    font-weight: 600;
  }
  #browse svg { width: 17px; height: 17px; }
  #browse:hover { text-decoration: underline; }

  .theme {
    display: none;
    flex: none;
    align-items: center;
    gap: 12px;
    margin-bottom: 12px;
  }
  .theme h2 { font-size: 1.4rem; }
  .theme p { margin: 2px 0; font-size: .85rem; line-height: 1.35; }
  #art-credit { font-size: .75rem; color: var(--muted); line-height: 1.4; }
  #art-credit a { color: var(--accent-strong); }

  #collections-dialog { width: min(100% - 24px, 460px); padding: 16px; }
  #collections-dialog form button {
    width: 44px;
    height: 44px;
    font-size: 1.6rem;
    color: var(--muted);
    border: none;
    background: transparent;
  }
  #collection-list { display: grid; gap: 8px; margin-top: 8px; }
  #collection-list button {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 4px 10px;
    padding: 13px;
    background: var(--surface);
    text-align: left;
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  #collection-list button:hover { border-color: var(--accent); }
  #collection-list [aria-pressed="true"] { border-color: var(--accent); background: var(--peer); }
  #collection-list :global(canvas) { width: 36px; grid-area: 1 / 1 / 3; }
  #collection-list strong { grid-column: 2; font-size: .95rem; }
  #collection-list button:first-child strong { grid-column: 1 / 3; }
  #collection-list button:first-child .description { grid-column-start: 1; }
  #collection-list span { color: var(--muted); font-size: .77rem; }
  #collection-list .description { grid-column: 2 / -1; line-height: 1.4; }
  #gallery.themed { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  #gallery.themed button { min-height: 64px; grid-template-rows: 36px 18px; }
  #gallery.themed .started::after { top: 8px; right: 8px; }
  #gallery small { font-size: .71rem; font-weight: 500; }
  @media (min-width: 760px) {
    .theme { display: flex; }
    .theme h2 { font-size: 1.25rem; }
    .game {
      display: grid;
      flex: none;
      overflow: visible;
      gap: 12px;
    }
    .controls {
      grid-column: 2;
      grid-row: 2;
      gap: 14px;
      max-height: 530px;
      overflow: hidden;
    }
    .controls-more {
      align-content: normal;
      gap: 12px;
      padding-bottom: 0;
    }
    .game-actions {
      grid-auto-flow: row;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 7px;
    }
    .game-actions button {
      padding-inline: 4px;
      font-size: .86rem;
      line-height: normal;
    }
    .collection { padding-top: 10px; }
    .collection h2 { font-size: 1.55rem; }
    #gallery { margin-top: 8px; gap: 7px; }
    #gallery button { min-height: 48px; font-size: .9rem; }
    #browse { min-height: 44px; }
    #feedback { font-size: .83rem; line-height: 1.5; }
  }

  @media (min-width: 760px) and (max-height: 860px) {
    .theme { display: none; }
  }

  @media (min-width: 760px) and (max-height: 720px) {
    main.puzzle-page { margin-block: 2px 4px; }
    .controls { max-height: min(530px, calc(100dvh - 172px)); }
  }

  @media (min-width: 760px) and (max-height: 680px) {
    .controls { max-height: min(530px, calc(100dvh - 130px)); }
  }

  @media (min-width: 760px) and (max-height: 560px) {
    main.puzzle-page { margin-block: 4px; }
    #browse { min-height: 36px; }
    .game {
      flex: 1;
      min-height: 0;
      grid-template-columns: auto minmax(250px, 1fr);
      grid-template-rows: auto minmax(0, 1fr);
      gap: 6px 12px;
      align-items: center;
    }
    .picture-area {
      grid-column: 1;
      grid-row: 1 / span 2;
      width: auto;
      height: 100%;
      max-height: 100%;
      aspect-ratio: 1;
      align-self: center;
    }
    .game > :global(.game-bar) { grid-column: 2; grid-row: 1; align-self: start; }
    .controls {
      grid-column: 2;
      grid-row: 2;
      height: 100%;
      max-height: none;
      min-height: 0;
      align-self: stretch;
      gap: 8px;
      padding: 10px 12px;
    }
    .controls-more { gap: 8px; }
    .collection h2 { font-size: 1.3rem; }
    #gallery button { min-height: 38px; }
  }

  @media (max-width: 340px) {
    #browse { width: 36px; padding: 0; justify-content: center; gap: 0; }
    .browse-label { display: none; }
  }

  @media (max-width: 380px) {
    #collection-list button { padding: 10px; gap: 4px 7px; }
    #collection-list :global(canvas) { width: 27px; }
    #collection-list strong { font-size: .83rem; }
    #collection-list span { font-size: .7rem; }
  }
</style>
