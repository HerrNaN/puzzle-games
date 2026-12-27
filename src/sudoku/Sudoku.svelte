<script lang="ts">
  import { onMount } from 'svelte';
  import { SvelteMap, SvelteSet } from 'svelte/reactivity';
  import CopyLink from '../components/CopyLink.svelte';
  import GameBar from '../components/GameBar.svelte';
  import InfoDialog from '../components/InfoDialog.svelte';
  import Masthead from '../components/Masthead.svelte';
  import { isDifficulty, levels } from '../difficulty.ts';
  import type { Difficulty } from '../difficulty.ts';
  import { getCageInfo } from '../killer-sudoku/cages.ts';
  import type { Cage } from '../killer-sudoku/cages.ts';
  import { updatePuzzleLink } from '../puzzle-link.ts';
  import { readStoredValue } from '../storage.ts';
  import {
    boxNumber, checkEntries, classicSeed, digits, emptySelectedCells, enterDigit, eraseCells,
    isSolved, puzzleFor, restoreGame, undoMove,
  } from './game.ts';
  import type { Game, Puzzle } from './game.ts';

  let { isKiller = false }: { isKiller?: boolean } = $props();
  const cells: HTMLButtonElement[] = [];
  const games = new SvelteMap<Difficulty, Puzzle>();
  const incorrectCells = new SvelteSet<number>();
  let board = $state<HTMLDivElement>();
  let newDialog: HTMLDialogElement | undefined;
  let clockStart: number | null = null;
  let lastSavedSecond = 0;
  let dragPointer: number | null = null;
  let level = $state<Difficulty>('easy');
  let selected = $state(0);
  let selection = $state(new SvelteSet<number>());
  let notesMode = $state(false);
  let storageAvailable = $state(true);
  let time = $state('0:00');
  let link = $state('');
  let feedback = $state({ message: '', tone: '' });

  const title = $derived(isKiller ? 'Killer Sudoku' : 'Sudoku');
  const saveMessage = 'Progress is saved separately for each difficulty on this device.';
  const storagePrefix = $derived(isKiller ? 'puzzle-room:killer-sudoku:v1:' : 'puzzle-room:sudoku:v1:');
  const puzzle = $derived(games.get(level));
  const game = $derived(puzzle?.game);
  const clues = $derived(puzzle?.clues ?? []);
  const grouped = $derived(selection.size > 1);
  const enteringNotes = $derived(notesMode);
  const activeRow = $derived(Math.floor(selected / 9));
  const activeColumn = $derived(selected % 9);
  const currentValue = $derived(clues?.[selected] || game?.values[selected]);
  const cages = $derived(puzzle?.cages && new Map(
    puzzle.cages.flatMap((cage) => cage.cells.map((index) => [index, cage]))
  ));
  const currentCage = $derived(cages?.get(selected));
  const cageInfo = $derived(currentCage && game && getCageInfo(currentCage, game.values));
  const completed = $derived(!!puzzle && isSolved(puzzle));
  const keypadDisabled = $derived(completed || (grouped && !enteringNotes));
  const canErase = $derived([...selection].some((index) => game?.values[index] || game?.notes[index]));
  const noteCells = $derived(puzzle && enteringNotes ? emptySelectedCells(puzzle, selection) : []);
  const selectedValues = $derived(grouped && !enteringNotes
    ? new Set([...selection].map((index) => clues[index] || game?.values[index]).filter(Boolean))
    : null);
  const difficultyOptions = $derived(levels.map((id) => ({
    id,
    label: id.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' '),
    status: difficultyStatus(games.get(id)),
  })));

  function readStorage(key: string) {
    return readStoredValue(storagePrefix + key);
  }

  function writeStorage(key: string, value: string | Game) {
    try {
      localStorage.setItem(storagePrefix + key, JSON.stringify(value));
      storageAvailable = true;
    } catch {
      storageAvailable = false;
    }
  }

  function randomSeed() {
    const words = crypto.getRandomValues(new Uint32Array(2));
    return Array.from(words, (word) => word.toString(36).padStart(7, '0')).join('');
  }

  function gameKey(difficulty: Difficulty, seed: string) {
    return 'game:' + difficulty + ':' + seed;
  }

  function resumeSeed(difficulty: Difficulty) {
    const seed = readStorage('seed:' + difficulty);
    if (typeof seed === 'string' && seed) return seed;
    return isKiller ? null : classicSeed(difficulty, readStorage(difficulty));
  }

  function elapsedTime() {
    return (game?.elapsed ?? 0) + (clockStart === null ? 0 : performance.now() - clockStart);
  }

  function saveGame() {
    if (!game) return;
    const elapsed = elapsedTime();
    lastSavedSecond = Math.floor(elapsed / 1000);
    writeStorage(gameKey(level, game.seed), { ...game, elapsed });
  }

  function updateTimer() {
    const seconds = Math.floor(elapsedTime() / 1000);
    time = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    if (seconds >= lastSavedSecond + 5) saveGame();
  }

  function showFeedback(message: string, tone = '') {
    feedback = { message, tone };
  }

  function difficultyStatus(puzzle: Puzzle | undefined) {
    if (!puzzle) return 'New';
    if (isSolved(puzzle)) return 'Solved';
    const filled = puzzle.game.values.filter(Boolean).length;
    if (filled) return filled + ' filled';
    if (puzzle.game.notes.some(Boolean) || puzzle.game.started) return 'In progress';
    return 'New';
  }

  function startClock() {
    if (game?.started && !document.hidden && !completed && clockStart === null) {
      clockStart = performance.now();
    }
  }

  function stopClock() {
    if (!game || clockStart === null) return;
    game.elapsed = elapsedTime();
    clockStart = null;
  }

  function pauseClockAndSave() {
    if (clockStart === null) return;
    stopClock();
    saveGame();
  }

  function loadPuzzle(difficulty: Difficulty, seed: string): Puzzle {
    const definition = puzzleFor(difficulty, seed, isKiller);
    const saved = readStorage(gameKey(difficulty, seed));
    const legacy = saved || isKiller ? undefined : readStorage(difficulty);
    const active = $state<Puzzle>({ ...definition, game: restoreGame(seed, definition.clues, saved, legacy) });
    return active;
  }

  function activateGame(difficulty: Difficulty, seed?: string) {
    pauseClockAndSave();

    let active = seed ? undefined : games.get(difficulty);
    if (!active) {
      active = loadPuzzle(difficulty, seed || randomSeed());
      games.set(difficulty, active);
    }
    level = difficulty;
    const { game, clues } = active;
    selected = clues.indexOf(0);
    selection = new SvelteSet([selected]);
    dragPointer = null;
    notesMode = false;
    incorrectCells.clear();
    lastSavedSecond = Math.floor(game.elapsed / 1000);
    writeStorage('level', level);
    writeStorage('seed:' + level, game.seed);
    link = updatePuzzleLink(level, game.seed);

    showFeedback(completed ? 'Puzzle complete!' : '', completed ? 'success' : '');
    startClock();
    updateTimer();
  }

  function describeCell(row: number, column: number, digit: number, notes: number, given: number, cage: Cage | undefined, wrong: boolean) {
    let description = digit ? String(digit) : 'empty';
    if (!digit && notes) {
      description = 'notes ' + digits.filter((number) => notes & (1 << (number - 1))).join(', ');
    }
    if (given) description += ', given';
    if (cage) {
      const start = cage.cells[0];
      description += ', cage total ' + cage.sum + ', starting at row ' +
        (Math.floor(start / 9) + 1) + ', column ' + (start % 9 + 1);
    }
    if (wrong) description += ', incorrect';
    return 'Row ' + (row + 1) + ', column ' + (column + 1) + ', ' + description;
  }

  function selectCell(index: number, extend = false) {
    if (index === selected && (extend || selection.size === 1)) return;
    if (!extend) selection.clear();
    selection.add(index);
    selected = index;
  }

  function extendDrag(event: PointerEvent) {
    if (!board || event.pointerId !== dragPointer) return;
    const rect = board.getBoundingClientRect();
    const column = Math.floor((event.clientX - rect.left - board.clientLeft) * 9 / board.clientWidth);
    const row = Math.floor((event.clientY - rect.top - board.clientTop) * 9 / board.clientHeight);
    if (column < 0 || column >= 9 || row < 0 || row >= 9) return;

    // Fast drags can cross several cells between pointer events.
    const fromRow = Math.floor(selected / 9);
    const fromColumn = selected % 9;
    const rows = row - fromRow;
    const columns = column - fromColumn;
    const steps = Math.max(Math.abs(rows), Math.abs(columns));
    for (let step = 1; step < steps; step++) {
      const nextRow = Math.round(fromRow + rows * step / steps);
      const nextColumn = Math.round(fromColumn + columns * step / steps);
      selection.add(nextRow * 9 + nextColumn);
    }
    selectCell(row * 9 + column, true);
  }

  function startDrag(event: PointerEvent, index: number) {
    if (!board || !event.isPrimary || event.button !== 0 || dragPointer !== null) return;
    event.preventDefault();
    dragPointer = event.pointerId;
    board.setPointerCapture(dragPointer);
    selectCell(index);
    cells[index].focus({ preventScroll: true });
  }

  function endDrag(event: PointerEvent) {
    if (event.pointerId !== dragPointer) return;
    extendDrag(event);
    cells[selected].focus({ preventScroll: true });
    dragPointer = null;
  }

  function releaseDrag(event: PointerEvent) {
    if (event.pointerId === dragPointer) {
      cells[selected].focus({ preventScroll: true });
      dragPointer = null;
    }
  }

  function finishEdit(next: Game) {
    if (!puzzle || next === puzzle.game) return;
    puzzle.game = next;
    incorrectCells.clear();
    showFeedback('');
    if (completed) {
      stopClock();
      showFeedback('Puzzle complete!', 'success');
    } else {
      startClock();
    }
    updateTimer();
    saveGame();
  }

  function playDigit(digit: number, repeat = false) {
    if (!puzzle || (repeat && !enteringNotes)) return;
    finishEdit(enterDigit(puzzle, digit, selection, selected, notesMode));
  }

  function undo() {
    if (!puzzle) return;
    const move = undoMove(puzzle);
    if (!move) return;
    selection = new SvelteSet(move.cells);
    selected = move.cells[move.cells.length - 1];
    finishEdit(move.game);
  }

  function erase() {
    if (puzzle) finishEdit(eraseCells(puzzle, selection));
  }

  function toggleNotes() {
    if (completed) return;
    notesMode = !notesMode;
  }

  function checkPuzzle() {
    if (!puzzle || completed) return;
    const { filled, incorrect } = checkEntries(puzzle);
    incorrectCells.clear();
    for (const index of incorrect) incorrectCells.add(index);

    if (incorrect.length) {
      const count = incorrect.length;
      showFeedback(count === 1 ? 'One entry needs another look.' : count + ' entries need another look.', 'error');
    } else if (filled) {
      showFeedback('All entries are correct so far.', 'success');
    } else {
      showFeedback('Enter a number to check your progress.');
    }
  }

  function handleKey(event: KeyboardEvent) {
    const onBoard = event.target instanceof Node && board?.contains(event.target);
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && key === 'z') {
      event.preventDefault();
      undo();
      if (onBoard) cells[selected].focus();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (onBoard && key.startsWith('arrow')) {
      const rowIndex = Math.floor(selected / 9);
      const column = selected % 9;
      const positions: Partial<Record<string, number>> = {
        arrowup: Math.max(0, rowIndex - 1) * 9 + column,
        arrowdown: Math.min(8, rowIndex + 1) * 9 + column,
        arrowleft: rowIndex * 9 + Math.max(0, column - 1),
        arrowright: rowIndex * 9 + Math.min(8, column + 1),
      };
      const next = positions[key];
      if (next === undefined) return;
      event.preventDefault();
      selectCell(next, event.shiftKey);
      cells[next].focus();
    } else if (/^[1-9]$/.test(key)) {
      event.preventDefault();
      playDigit(Number(key), event.repeat);
    } else if (key === 'delete' || key === 'backspace') {
      event.preventDefault();
      erase();
    } else if (key === 'n') {
      event.preventDefault();
      toggleNotes();
    }
  }

  function onVisibilityChange() {
    if (document.hidden) {
      pauseClockAndSave();
    } else {
      startClock();
      updateTimer();
    }
  }

  onMount(() => {
    const query = new URLSearchParams(location.search);
    const requestedSeed = query.get('seed');
    // A seed-only link must have the same default on every device.
    const requestedLevel = query.get('difficulty') || (requestedSeed ? 'easy' : readStorage('level'));
    const initialLevel = isDifficulty(requestedLevel) ? requestedLevel : 'easy';
    for (const difficulty of levels) {
      const seed = difficulty === initialLevel && requestedSeed ? requestedSeed : resumeSeed(difficulty);
      if (seed) games.set(difficulty, loadPuzzle(difficulty, seed));
    }
    activateGame(initialLevel);

    const interval = setInterval(updateTimer, 250);
    return () => {
      clearInterval(interval);
      pauseClockAndSave();
    };
  });
</script>

<svelte:document onvisibilitychange={onVisibilityChange} />
<svelte:window onpagehide={pauseClockAndSave} onpageshow={startClock} />
<svelte:head><title>{title} · Puzzle Room</title></svelte:head>

<Masthead home label={title}>
  <div class="masthead-actions">
    <CopyLink {link} />
    <InfoDialog
      title={'How to play ' + title}
      paragraphs={[
        isKiller
          ? 'Use 1–9 once per row, column and 3 × 3 box. Each dashed cage must add up to its small number, with no repeats.'
          : 'Fill every row, column, and 3 × 3 box with the numbers 1–9.',
        'Drag across cells to select multiple. Tap one cell to end the selection. Use arrows to move, Shift + arrows to select, 1–9 to enter digits and N to toggle notes.',
      ]}
      note={storageAvailable ? saveMessage : 'Progress can’t be saved on this device.'}
    />
  </div>
</Masthead>

<main class="puzzle-page">
  {#if game}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions (shortcuts also work from the keypad and other controls) -->
    <section class="game" aria-label={title + ' game'} onkeydown={handleKey}>
      <div class="top-bar">
        <GameBar
          levels={difficultyOptions}
          active={level}
          onselect={(difficulty) => { if (difficulty !== level) activateGame(difficulty); }}
          {storageAvailable}
          {saveMessage}
          {time}
        />
        <div class="action-area">
          <div class="game-actions">
            <button id="check" type="button" disabled={completed} onclick={checkPuzzle}>Check puzzle</button>
            <button id="new" type="button" onclick={() => { if (newDialog) { newDialog.returnValue = ''; newDialog.showModal(); } }}>New puzzle</button>
          </div>
          <p id="feedback" role="status" data-tone={feedback.tone}>{feedback.message}</p>
        </div>
      </div>

      <div
        bind:this={board}
        class={['board', { 'multi-select': grouped, killer: isKiller }]}
        id="board"
        role="grid" tabindex="-1"
        aria-multiselectable="true"
        aria-label={title + ' board'}
        onpointermove={extendDrag}
        onpointerup={endDrag}
        onlostpointercapture={releaseDrag}
      >
        {#each digits as _, row}
          <div class="board-row" role="row">
            {#each digits as _, column}
              {const index = $derived(row * 9 + column)}
              {const given = $derived(clues[index])}
              {const digit = $derived(given || game.values[index])}
              {const notes = $derived(game.notes[index])}
              {const active = $derived(selection.has(index))}
              {const wrong = $derived(incorrectCells.has(index))}
              {const cage = $derived(cages?.get(index))}
              <button
                bind:this={cells[index]}
                type="button"
                role="gridcell"
                class={['cell', {
                  given: Boolean(given),
                  peer: row === activeRow || column === activeColumn ||
                    boxNumber(row, column) === boxNumber(activeRow, activeColumn),
                  match: digit && digit === currentValue,
                  selected: active,
                  'join-top': grouped && active && selection.has(index - 9),
                  'join-bottom': grouped && active && selection.has(index + 9),
                  'join-left': grouped && active && column > 0 && selection.has(index - 1),
                  'join-right': grouped && active && column < 8 && selection.has(index + 1),
                  'active-cage': cage && cage === currentCage,
                  'cage-top': cage && !cage.cells.includes(index - 9),
                  'cage-bottom': cage && !cage.cells.includes(index + 9),
                  'cage-left': cage && (column === 0 || !cage.cells.includes(index - 1)),
                  'cage-right': cage && (column === 8 || !cage.cells.includes(index + 1)),
                  wrong,
                }]}
                data-sum={cage?.cells[0] === index ? cage.sum : undefined}
                tabindex={selected === index ? 0 : -1}
                aria-selected={active}
                aria-readonly={Boolean(given)}
                aria-label={describeCell(row, column, digit, notes, given, cage, wrong)}
                onclick={(event) => { if (event.detail === 0) selectCell(index); }}
                onpointerdown={(event) => startDrag(event, index)}
              >
                <span aria-hidden="true" hidden={!digit}>{digit || ''}</span>
                <span class="candidates" aria-hidden="true" hidden={Boolean(digit || !notes)}>
                  {#each digits as candidate}
                    <span>{notes & (1 << (candidate - 1)) ? candidate : ''}</span>
                  {/each}
                </span>
                <span class="selection-outline" aria-hidden="true"></span>
              </button>
            {/each}
          </div>
        {/each}
      </div>

      <div class="controls">
        {#if cageInfo}
          <div class="cage-info" role="status" aria-atomic="true">
            <strong id="cage-total">Cage total {cageInfo.total}</strong>
            <span id="cage-remaining" class={{ conflict: cageInfo.conflict }}>{cageInfo.message}</span>
          </div>
        {/if}
        <div class="keypad" id="keypad" class:notes-mode={enteringNotes} role="group" aria-label="Enter a number">
          {#each digits as digit}
            <button type="button" disabled={keypadDisabled} onclick={() => playDigit(digit)}
              aria-pressed={enteringNotes
                ? noteCells.some((index) => game.notes[index] & (1 << (digit - 1)))
                : selectedValues ? selectedValues.has(digit) : undefined}>
              {digit}
            </button>
          {/each}
        </div>
        <div class="edit-actions" role="group" aria-label="Edit puzzle">
          <button id="undo" type="button" title="Undo (Ctrl or Command + Z)" disabled={completed || !game.history.length} onclick={undo}>
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9 5 4 10l5 5M4 10h10a5 5 0 0 1 0 10h-2"/></svg>
            Undo
          </button>
          <button id="erase" type="button" title="Erase (Backspace or Delete)" disabled={completed || !canErase} onclick={erase}>
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m4 14 9-9a2 2 0 0 1 3 0l4 4a2 2 0 0 1 0 3l-7 7H9zM8 10l8 6M13 19h8"/></svg>
            Erase
          </button>
          <button id="notes" type="button" aria-pressed={enteringNotes} title="Toggle notes (N)" disabled={completed} onclick={toggleNotes}>
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m14 6 4 4M5 19l1-5L16 4a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3L10 18z"/></svg>
            Notes
          </button>
        </div>
      </div>
    </section>
  {/if}
</main>

<dialog bind:this={newDialog} id="new-dialog" aria-labelledby="dialog-title"
  onclose={(event) => { if (event.currentTarget.returnValue === 'next') activateGame(level, randomSeed()); }}>
  <form method="dialog">
    <h2 id="dialog-title">Start a new puzzle?</h2>
    <p>Keep a copy of the current link to return to this puzzle later.</p>
    <div class="dialog-actions">
      <!-- svelte-ignore a11y_autofocus (focus the safer action when the modal opens) -->
      <button type="submit" value="cancel" autofocus>Keep playing</button>
      <button type="submit" value="next">New puzzle</button>
    </div>
  </form>
</dialog>

<style>
  .game {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .top-bar {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .action-area {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  #feedback:empty { display: block; }

  .board {
    display: grid;
    flex: none;
    width: 100%;
    margin-top: auto;
    grid-template-rows: repeat(9, minmax(0, 1fr));
    aspect-ratio: 1;
    border: 2px solid var(--grid-edge);
    overflow: hidden;
    touch-action: pinch-zoom;
    background: var(--surface);
  }

  .controls {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-bottom: auto;
  }

  #feedback {
    margin: 0;
    height: 1.35em;
    font-size: .75rem;
    line-height: 1.35;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .board-row {
    --grid-top-width: 1px;
    --grid-bottom-width: 1px;
    display: grid;
    grid-template-columns: repeat(9, minmax(0, 1fr));
  }
  .board-row:nth-child(3n + 4) { --grid-top-width: 2px; }
  .board-row:nth-child(3n):not(:last-child) { --grid-bottom-width: 2px; }
  .board-row:last-child { --grid-bottom-width: 0px; }

  .cell {
    --grid-left-width: 1px;
    --grid-right-width: 1px;
    display: grid;
    place-items: center;
    position: relative;
    min-width: 0;
    padding: 0;
    border: 0;
    border-right: var(--grid-right-width) solid var(--grid-line);
    border-bottom: var(--grid-bottom-width) solid var(--grid-line);
    border-radius: 0;
    background: var(--surface);
    color: var(--accent-strong);
    font: 600 clamp(1.05rem, 5vw, 1.85rem)/1 system-ui, sans-serif;
    user-select: none;
  }
  .cell:nth-child(3n + 4) { --grid-left-width: 2px; }
  .cell:nth-child(3n):not(:last-child) {
    --grid-right-width: 2px;
    border-right-color: var(--grid-edge);
  }
  .board-row:nth-child(3n):not(:last-child) .cell { border-bottom-color: var(--grid-edge); }
  .cell:last-child { --grid-right-width: 0px; }
  .cell.given { color: var(--ink); }
  .cell.peer { background: var(--peer); }
  .cell.match { background: var(--match); }
  .cell.wrong { background: #fde7e6; color: var(--error); }
  .cell.selected { background: var(--selected); box-shadow: inset 0 0 0 2px var(--accent); }
  .cell.selected.wrong { background: #f9d5d4; box-shadow: inset 0 0 0 2px var(--error); }
  .cell:focus-visible { outline: 3px solid currentColor; outline-offset: -3px; }
  .cell.selected:focus-visible { box-shadow: none; }

  .multi-select .cell.selected { box-shadow: none; }
  .multi-select .cell.selected:focus-visible {
    outline: none;
    background: #aec8f7;
  }

  .selection-outline {
    --selection-stroke: 2px;
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .multi-select .selected .selection-outline {
    z-index: 1;
    border: var(--selection-stroke) solid var(--accent);
  }

  /* End each edge at the far side of the adjoining stroke at inside corners. */
  .multi-select .selected.join-top .selection-outline {
    top: calc(-1 * (var(--grid-top-width) + var(--selection-stroke)));
    border-top: 0;
  }
  .multi-select .selected.join-bottom .selection-outline {
    bottom: calc(-1 * (var(--grid-bottom-width) + var(--selection-stroke)));
    border-bottom: 0;
  }
  .multi-select .selected.join-left .selection-outline {
    left: calc(-1 * (var(--grid-left-width) + var(--selection-stroke)));
    border-left: 0;
  }
  .multi-select .selected.join-right .selection-outline {
    right: calc(-1 * (var(--grid-right-width) + var(--selection-stroke)));
    border-right: 0;
  }

  .candidates {
    display: grid;
    grid-template: repeat(3, 1fr) / repeat(3, 1fr);
    place-items: center;
    width: 88%;
    height: 88%;
    color: var(--accent-strong);
    font-size: clamp(.52rem, 2.45vw, .8rem);
    font-weight: 500;
  }

  .keypad {
    display: grid;
    grid-template-columns: repeat(9, minmax(0, 1fr));
    gap: clamp(3px, 1.2vw, 7px);
  }

  .keypad button {
    min-width: 0;
    min-height: 44px;
    padding: 0;
    border: 1px solid #d5e0f3;
    border-radius: 7px;
    background: #e8effb;
    color: var(--accent-strong);
    font-size: clamp(1.02rem, 4vw, 1.45rem);
    font-weight: 650;
  }
  .keypad button:active { background: var(--selected); }
  .keypad button[aria-pressed="true"] {
    border-color: var(--accent);
    background: var(--selected);
  }

  #notes[aria-pressed="true"]:disabled { opacity: 1; }

.keypad.notes-mode button { font-style: italic; }

  @media (hover: hover) {
    .keypad button:where(:hover:enabled) { background: var(--match); }
    #new:hover { border-color: var(--accent); }
  }

  @media (max-width: 759px) and (max-height: 700px) {
    .controls .cage-info { display: none; }
  }

  @media (min-width: 760px) {
    .game {
      display: grid;
      flex: none;
      overflow: visible;
      gap: 12px;
    }
    .top-bar { grid-column: 1; grid-row: 1; gap: 12px; }
    .action-area { gap: 4px; }
    .board { grid-column: 1; grid-row: 2; width: auto; margin-top: 0; }
    .controls {
      grid-column: 2;
      grid-row: 2;
      gap: 14px;
      max-height: 530px;
      overflow: hidden;
      align-self: center;
      margin-bottom: 0;
    }
    .keypad { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px; }
    .keypad button { min-height: 46px; }
    #feedback { font-size: .83rem; line-height: 1.35; height: 1.35em; }
  }

  @media (min-width: 760px) and (max-height: 820px) {
    .game, .top-bar { gap: 6px; }
  }

  @media (min-width: 760px) and (max-height: 720px) {
    main.puzzle-page { margin-block: 2px 4px; }
    .game, .top-bar { gap: 4px; }
    .controls { max-height: min(530px, calc(100dvh - 172px)); }
  }

  @media (min-width: 760px) and (max-height: 700px) {
    main.puzzle-page { margin-block: 0 2px; }
    .game, .top-bar { gap: 2px; }
    .action-area { gap: 1px; }
    #feedback { font-size: .78rem; }
  }

  @media (min-width: 760px) and (max-height: 560px) {
    main.puzzle-page { margin-block: 4px; }
    .game {
      flex: 1;
      min-height: 0;
      grid-template-columns: auto minmax(250px, 1fr);
      grid-template-rows: auto minmax(0, 1fr);
      gap: 6px 12px;
      align-items: center;
    }
    .board {
      grid-column: 1;
      grid-row: 1 / span 2;
      width: auto;
      height: 100%;
      max-height: 100%;
      aspect-ratio: 1;
      align-self: center;
    }
    .top-bar { grid-column: 2; grid-row: 1; gap: 6px; align-self: start; }
    .controls .cage-info { display: none; }
    .controls {
      grid-column: 2;
      grid-row: 2;
      height: 100%;
      max-height: none;
      min-height: 0;
      align-self: stretch;
      margin-bottom: 0;
      gap: 4px;
      padding: 4px 10px;
      overflow-y: auto;
    }
  }

  .candidates[hidden] { display: none; }

  .board.killer {
    container-type: inline-size;
    --cage-line: #97531c;
    --cage-fill: #ffedd1;
  }

  .killer .cell {
    --inset: clamp(2px, .6cqi, 4px);
    --sum-size: clamp(8px, 2.8cqi, 13px);
    --edge: 1px dashed var(--cage-line);
    font-size: clamp(14px, 4.85cqi, 26px);
  }

  .cell.active-cage:not(.selected, .wrong) { background: var(--cage-fill); }

  /* Extend open sides across the grid line to meet the next cell. */
  .killer .cell::before {
    content: '';
    position: absolute;
    inset: -1px;
    pointer-events: none;
  }
  .cell.cage-top::before { top: var(--inset); border-top: var(--edge); }
  .cell.cage-bottom::before { bottom: var(--inset); border-bottom: var(--edge); }
  .cell.cage-left::before { left: var(--inset); border-left: var(--edge); }
  .cell.cage-right::before { right: var(--inset); border-right: var(--edge); }

  .cell[data-sum]::after {
    content: attr(data-sum);
    position: absolute;
    top: var(--inset);
    left: var(--inset);
    background: inherit;
    color: #753706;
    padding: 0 1px;
    font: 700 var(--sum-size)/1 system-ui, sans-serif;
    pointer-events: none;
  }

  .killer .cell > span:first-child {
    transform: translateY(11%);
  }

  /* Reserve space for the sum in every cell, including across thicker box lines. */
  .killer .candidates {
    position: absolute;
    top: calc(var(--inset) + var(--sum-size));
    left: 1.1cqi;
    width: 8.5cqi;
    height: calc(100cqi / 9 - 2 * var(--inset) - var(--sum-size) - 3px);
    grid-template-rows: repeat(3, minmax(0, 1fr));
    font-size: clamp(6.5px, 2.3cqi, 12px);
  }

  .cage-info {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 4px;
    font-size: .85rem;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .cage-info strong { color: #753706; }
  .cage-info .conflict { color: var(--error); }
</style>
