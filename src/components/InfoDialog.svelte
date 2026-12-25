<script lang="ts">
  let { title, paragraphs, note }: { title: string; paragraphs: string[]; note?: string } = $props();
  let dialog: HTMLDialogElement | undefined;

  function show() {
    if (!dialog) return;
    dialog.returnValue = '';
    dialog.showModal();
  }
</script>

<button class="info-button" type="button" aria-haspopup="dialog" aria-label={title} title={title} onclick={show}>
  <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5h.01"/></svg>
</button>

<dialog bind:this={dialog} class="info-dialog" aria-labelledby="info-title">
  <div class="info-head">
    <h2 id="info-title">{title}</h2>
    <form method="dialog">
      <button class="info-close" aria-label="Close">×</button>
    </form>
  </div>
  <div class="info-body">
    {#each paragraphs as paragraph}
      <p>{paragraph}</p>
    {/each}
    {#if note}
      <p class="info-note">{note}</p>
    {/if}
  </div>
</dialog>

<style>
  .info-button {
    flex: none;
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--accent-strong);
  }
  .info-button:hover { border-color: var(--accent); }
  .info-button svg { width: 18px; height: 18px; }

  .info-dialog {
    width: min(100% - 32px, 420px);
    max-height: calc(100dvh - 32px);
    overflow-y: auto;
  }

  .info-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }
  .info-head h2 { font-size: 1.55rem; line-height: 1.15; }

  .info-close {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    padding: 0;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--muted);
    font-size: 1.6rem;
    line-height: 1;
  }
  .info-close:hover { color: var(--ink); background: var(--paper); }

  .info-body {
    display: grid;
    gap: 10px;
    margin-top: 12px;
  }
  .info-body p {
    margin: 0;
    color: var(--ink);
    font-size: .92rem;
    line-height: 1.5;
  }
  .info-body .info-note {
    margin-top: 2px;
    padding-top: 10px;
    border-top: 1px solid var(--line);
    color: var(--muted);
    font-size: .8rem;
  }

  @media (min-width: 760px) {
    .info-button { width: 44px; height: 44px; }
    .info-button svg { width: 20px; height: 20px; }
  }

  @media (min-width: 760px) and (max-height: 700px) {
    .info-button { width: 36px; height: 36px; }
    .info-button svg { width: 18px; height: 18px; }
  }
</style>
