<script lang="ts">
  import type { Difficulty } from '../difficulty.ts';

  interface Props {
    levels: { id: Difficulty; label: string; status: string; disabled?: boolean }[];
    active: Difficulty;
    onselect: (difficulty: Difficulty) => void;
    storageAvailable: boolean;
    saveMessage: string;
    time: string;
    wideMiddle?: boolean;
  }

  let { levels, active, onselect, storageAvailable, saveMessage, time, wideMiddle = false }: Props = $props();

  const cols = $derived(wideMiddle && levels.length === 3 ? '1fr 1.25fr 1fr' : `repeat(${levels.length}, 1fr)`);
</script>

<div class="game-bar">
  <div class={['difficulties', { 'wide-middle': wideMiddle }]} style="grid-template-columns: {cols}" aria-label="Difficulty" aria-describedby="save-state" role="group">
    {#each levels as { id, label, status, disabled } (id)}
      <button type="button" data-level={id} aria-pressed={id === active} {disabled} onclick={() => onselect(id)}>
        {label} <span>{status}</span>
      </button>
    {/each}
  </div>
  <div class="game-info">
    <span class={['save-state', { unavailable: !storageAvailable }]} id="save-state" role="status">
      {storageAvailable ? saveMessage : 'Progress can’t be saved on this device.'}
    </span>
    <div class="clock">
      <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
      <span id="timer" role="timer" aria-label="Elapsed time">{time}</span>
    </div>
  </div>
</div>

<style>
  .game-bar {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 4px 8px;
  }

  /* On compact layouts the save status is dropped and the clock sits beside
     the difficulty picker. If storage is unavailable, a short "Not saving"
     indicator replaces the clock without adding a row. */
  .game-info { display: contents; }

  .clock {
    display: flex;
    align-items: center;
    grid-column: 2;
    grid-row: 1;
    gap: 4px;
    color: var(--muted);
    font-size: .78rem;
    font-variant-numeric: tabular-nums;
  }
  .clock svg { width: 15px; height: 15px; }

  .difficulties {
    display: grid;
    gap: 2px;
    padding: 2px;
    border: 1px solid var(--line);
    background: #ebece9;
    border-radius: 8px;
  }

  .difficulties button {
    min-height: 38px;
    border: 0;
    border-radius: 6px;
    padding: 2px 1px;
    background: transparent;
    color: var(--muted);
    font-size: .74rem;
    font-weight: 600;
    line-height: 1.1;
  }

  .difficulties button span {
    display: block;
    margin-top: 1px;
    font-size: .64rem;
    font-weight: 400;
    line-height: 1.1;
    font-variant-numeric: tabular-nums;
  }

  .difficulties button[aria-pressed="true"] {
    background: var(--surface);
    color: var(--accent-strong);
    box-shadow: 0 1px 3px #17283d20;
  }

  .difficulties.wide-middle button {
    font-size: clamp(.58rem, 2.6vw, .76rem);
    padding-inline: 1px;
  }
  .wide-middle button span { font-size: .62rem; }

  .save-state {
    display: none;
    color: var(--muted);
    font-size: .7rem;
    line-height: 1.3;
  }
  .save-state.unavailable {
    display: block;
    grid-column: 2;
    grid-row: 1;
    font-size: 0;
    line-height: 0;
    white-space: nowrap;
  }
  .save-state.unavailable::after {
    content: 'Not saving';
    font-size: .68rem;
    line-height: 1;
  }
  .save-state.unavailable ~ .clock { display: none; }
  .save-state::before {
    content: '';
    display: inline-block;
    vertical-align: .12em;
    width: .48em;
    height: .48em;
    margin-right: .4em;
    border-radius: 50%;
    background: #368056;
  }
  .save-state.unavailable::before { background: #a45d15; }

  @media (min-width: 760px) {
    .game-bar {
      grid-column: 1;
      grid-template-columns: 1fr;
      align-items: normal;
      gap: 7px;
    }
    .game-info {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .clock {
      grid-column: auto;
      grid-row: auto;
      gap: 5px;
      padding-left: 8px;
      font-size: .88rem;
    }
    .clock svg { width: 17px; height: 17px; }
    .difficulties {
      padding: 3px;
      border-radius: var(--radius);
    }
    .difficulties button {
      min-height: 48px;
      padding: 4px;
      border-radius: 7px;
      font-size: .84rem;
      line-height: normal;
    }
    .difficulties button span {
      margin-top: 2px;
      font-size: .75rem;
      line-height: normal;
    }
    .difficulties.wide-middle button {
      font-size: clamp(.72rem, 3.4vw, .9rem);
    }
    .wide-middle button span { font-size: .73rem; }
    .save-state { display: block; font-size: .81rem; line-height: 1.4; }
    .save-state.unavailable {
      grid-column: auto;
      grid-row: auto;
      font-size: .81rem;
      line-height: 1.4;
      white-space: normal;
    }
    .save-state.unavailable::after { content: none; }
    .save-state.unavailable ~ .clock { display: flex; }
  }

  @media (min-width: 760px) and (max-height: 820px) {
    .game-bar {
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: 4px 8px;
    }
    .game-info { display: contents; }
    .clock {
      grid-column: 2;
      grid-row: 1;
      gap: 4px;
      padding-left: 0;
      font-size: .78rem;
    }
    .clock svg { width: 15px; height: 15px; }
    .difficulties { padding: 2px; border-radius: 8px; }
    .difficulties button {
      min-height: 36px;
      padding: 2px 1px;
      border-radius: 6px;
      font-size: .76rem;
      line-height: 1.1;
    }
    .difficulties button span {
      margin-top: 1px;
      font-size: .65rem;
      line-height: 1.1;
    }
    .difficulties.wide-middle button { font-size: .74rem; }
    .wide-middle button span { font-size: .64rem; }
    .save-state { display: none; }
    .save-state.unavailable {
      display: block;
      grid-column: 2;
      grid-row: 1;
      font-size: 0;
      line-height: 0;
      white-space: nowrap;
    }
    .save-state.unavailable::after {
      content: 'Not saving';
      font-size: .68rem;
      line-height: 1;
    }
    .save-state.unavailable ~ .clock { display: none; }
  }

  @media (min-width: 760px) and (max-height: 700px) {
    .difficulties button { min-height: 30px; }
    .difficulties button span { display: none; }
  }
</style>
