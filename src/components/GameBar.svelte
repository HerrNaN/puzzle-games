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
    gap: 7px;
  }

  .game-info, .clock {
    display: flex;
    align-items: center;
  }

  .game-info { justify-content: space-between; }

  .difficulties {
    display: grid;
    gap: 2px;
    padding: 3px;
    border: 1px solid var(--line);
    background: #ebece9;
    border-radius: var(--radius);
  }

  .difficulties button {
    min-height: 48px;
    border: 0;
    border-radius: 7px;
    padding: 4px;
    background: transparent;
    color: var(--muted);
    font-size: .84rem;
    font-weight: 600;
  }

  .difficulties button span {
    display: block;
    margin-top: 2px;
    font-size: .75rem;
    font-weight: 400;
    font-variant-numeric: tabular-nums;
  }

  .difficulties button[aria-pressed="true"] {
    background: var(--surface);
    color: var(--accent-strong);
    box-shadow: 0 1px 3px #17283d20;
  }

  .clock {
    gap: 5px;
    padding-left: 8px;
    color: var(--muted);
    font-size: .88rem;
    font-variant-numeric: tabular-nums;
  }
  .clock svg { width: 17px; height: 17px; }

  .difficulties.wide-middle button { font-size: clamp(.72rem, 3.4vw, .9rem); padding-inline: 1px; }
  .wide-middle button span { font-size: .73rem; }

  .save-state {
    color: var(--muted);
    font-size: .78rem;
    line-height: 1.4;
  }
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
    .game-bar { grid-column: 1; }
    .save-state { font-size: .81rem; }
  }
</style>
