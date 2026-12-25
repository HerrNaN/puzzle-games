<script lang="ts">
  import { tick } from 'svelte';

  let { title, link }: { title: string; link: string } = $props();
  let field: HTMLInputElement | undefined;
  let showLink = $state(false);
  let copied = $state(false);
  let copyTimeout: ReturnType<typeof setTimeout> | undefined;

  // Switching puzzles invalidates the feedback and any in-flight copy.
  $effect(() => {
    if (link) {
      showLink = false;
      copied = false;
    }
    return () => clearTimeout(copyTimeout);
  });

  async function copyPuzzleLink() {
    const value = link;
    try {
      await navigator.clipboard.writeText(value);
      if (value !== link || !field?.isConnected) return;
      copied = true;
      clearTimeout(copyTimeout);
      copyTimeout = setTimeout(() => { copied = false; }, 2000);
    } catch {
      if (value !== link || !field?.isConnected) return;
      showLink = true;
      await tick();
      if (value !== link || !field?.isConnected) return;
      field.focus();
      field.select();
    }
  }
</script>

<div class="title-row">
  <h1>{title}</h1>
  <button id="copy-link" type="button" disabled={!link} onclick={copyPuzzleLink}>
    <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 15 6-6M7 11l-2 2a4.25 4.25 0 0 0 6 6l2-2M11 7l2-2a4.25 4.25 0 0 1 6 6l-2 2"/></svg>
    <span aria-live="polite">{copied ? 'Copied!' : 'Copy link'}</span>
  </button>
</div>
<input bind:this={field} id="puzzle-link" aria-label="Puzzle link to copy" type="text" value={link} readonly hidden={!showLink}>

<style>
  #copy-link {
    flex: var(--puzzle-copy-flex, initial);
    display: flex;
    align-items: center;
    gap: 5px;
    min-height: 44px;
    padding: 0 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--accent-strong);
    font-size: .85rem;
    font-weight: 600;
  }
  #copy-link:hover { border-color: var(--accent); }

  #puzzle-link {
    width: 100%;
    margin-top: 10px;
    padding: 10px;
    color: var(--ink);
    background: var(--surface);
    border: 1px solid var(--accent);
    border-radius: 6px;
    font-size: 1rem;
  }
</style>
