<script lang="ts">
  import { tick } from 'svelte';

  let { link }: { link: string } = $props();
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

<div class="copy-link">
  <button id="copy-link" type="button" disabled={!link} title={copied ? 'Copied!' : 'Copy link'} onclick={copyPuzzleLink}>
    {#if copied}
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m5 12 4 4 10-10"/></svg>
    {:else}
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 15 6-6M7 11l-2 2a4.25 4.25 0 0 0 6 6l2-2M11 7l2-2a4.25 4.25 0 0 1 6 6l-2 2"/></svg>
    {/if}
    <span class="copy-label" aria-live="polite">{copied ? 'Copied!' : 'Copy link'}</span>
  </button>
  <input bind:this={field} id="puzzle-link" aria-label="Puzzle link to copy" type="text" value={link} readonly hidden={!showLink}>
</div>

<style>
  .copy-link { flex: none; }

  #copy-link {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    width: 36px;
    height: 36px;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--accent-strong);
    font-size: .85rem;
    font-weight: 600;
  }
  #copy-link:hover { border-color: var(--accent); }
  #copy-link svg { width: 17px; height: 17px; }

  .copy-label {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
    border: 0;
  }

  #puzzle-link {
    position: absolute;
    top: calc(100% + 4px);
    left: 50%;
    transform: translateX(-50%);
    width: min(calc(100vw - 24px), 340px);
    z-index: 20;
    margin: 0;
    padding: 8px;
    color: var(--ink);
    background: var(--surface);
    border: 1px solid var(--accent);
    border-radius: 6px;
    font-size: .95rem;
    box-shadow: 0 6px 18px #17283d26;
  }

  @media (min-width: 760px) {
    #copy-link {
      width: auto;
      height: 44px;
      padding: 0 10px;
    }
    .copy-label {
      position: static;
      width: auto;
      height: auto;
      margin: 0;
      overflow: visible;
      clip: auto;
      white-space: normal;
    }
    #puzzle-link {
      top: calc(100% + 6px);
      left: auto;
      right: 32px;
      transform: none;
      width: 360px;
      padding: 10px;
      font-size: 1rem;
    }
  }

  @media (min-width: 760px) and (max-height: 700px) {
    #copy-link { height: 36px; }
  }
</style>
