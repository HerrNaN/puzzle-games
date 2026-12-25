<script lang="ts">
  import type { Snippet } from 'svelte';
  import { pageHref } from '../router.ts';

  let { home = false, label = 'Puzzle Room', children }: { home?: boolean; label?: string; children?: Snippet } = $props();
</script>

{#snippet brand()}
  <span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
  {label}
{/snippet}

<header class="masthead">
  <div class="masthead-inner">
    {#if home}
      <a class="wordmark" href={pageHref('/')} aria-label="Puzzle Room home">{@render brand()}</a>
    {:else}
      <span class="wordmark">{@render brand()}</span>
    {/if}
    {@render children?.()}
  </div>
</header>

<style>
  .masthead { position: relative; border-bottom: 1px solid var(--line); }

  .masthead-inner {
    max-width: 1040px;
    min-height: 48px;
    margin-inline: auto;
    padding: 6px 16px;
    display: flex;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
  }

  .wordmark {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: var(--ink);
    text-decoration: none;
    white-space: nowrap;
    font-family: Georgia, serif;
    font-size: 1.08rem;
    font-weight: bold;
    letter-spacing: -.025em;
  }

  .brand-mark {
    display: grid;
    grid-template: repeat(2, 5px) / repeat(2, 5px);
    place-content: center;
    gap: 2px;
    width: 24px;
    height: 24px;
    background: var(--accent);
    border-radius: 6px;
  }
  .brand-mark i { background: white; border-radius: 1px; }
  .brand-mark i:last-child { opacity: .5; }

  @media (min-width: 760px) {
    .masthead-inner { padding-inline: 32px; min-height: 58px; }
    .wordmark { font-size: 1.3rem; }
  }

  @media (min-width: 760px) and (max-height: 820px) {
    .masthead-inner { min-height: 46px; padding-block: 4px; }
  }

  @media (min-width: 760px) and (max-height: 720px) {
    .masthead-inner { padding-block: 2px; }
  }

  @media (min-width: 760px) and (max-height: 700px) {
    .masthead-inner { min-height: 38px; padding-block: 1px; }
  }
</style>
