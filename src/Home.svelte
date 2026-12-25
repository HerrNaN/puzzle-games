<script lang="ts">
  import Masthead from './components/Masthead.svelte';
  import { pageHref } from './router.ts';
</script>

<svelte:head><title>Puzzle Room</title></svelte:head>

<Masthead />

<main>
  <h1 class="intro">Puzzles</h1>
  <nav class="puzzle-list" aria-label="Choose a puzzle">
    <a class="puzzle-link" href={pageHref('/sudoku')}>
      <span class="sudoku-preview" aria-hidden="true">
        <span>3</span><span></span><span>7</span>
        <span></span><span>8</span><span></span>
        <span>6</span><span>2</span><span></span>
      </span>
      <div>
        <h2>Sudoku</h2>
        <p>Easy, medium and hard</p>
      </div>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>
    </a>
    <a class="puzzle-link" href={pageHref('/killer-sudoku')}>
      <span class="sudoku-preview killer-preview" aria-hidden="true">
        <span>11</span><span></span><span>9</span>
        <span>7</span><span>18</span><span></span>
        <span></span><span></span><span></span>
      </span>
      <div>
        <h2>Killer Sudoku</h2>
        <p>Easy, medium and hard</p>
      </div>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>
    </a>
    <a class="puzzle-link" href={pageHref('/nonogram')}>
      <svg class="nonogram-preview" viewBox="0 0 50 50" aria-hidden="true">
        <rect width="50" height="50" fill="#eef3fb"/>
        <path fill="#d44459" d="M20 0h10v10h10v10h10v10H40v10H30v10H20V40H10V30H0V20h10V10h10z"/>
        <path fill="#fa87a7" d="M10 10h10v10H10z"/>
        <path stroke="#b8c2d0" stroke-width=".65" d="M10 0v50M20 0v50M30 0v50M40 0v50M0 10h50M0 20h50M0 30h50M0 40h50"/>
      </svg>
      <div>
        <h2>Nonogram</h2>
        <p>Reveal hidden pictures</p>
      </div>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>
    </a>
  </nav>
</main>

<style>
  .puzzle-list {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
    gap: 16px;
  }

  .puzzle-link {
    display: flex;
    align-items: center;
    gap: clamp(12px, 4vw, 22px);
    padding: clamp(14px, 4vw, 24px);
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 14px;
    color: var(--ink);
    text-decoration: none;
  }

  .puzzle-link:hover { border-color: var(--accent); }
  .puzzle-link h2 { font-size: clamp(1.55rem, 7.6vw, 2rem); }
  .puzzle-link p { margin: 4px 0 0; color: var(--muted); font-size: .85rem; }
  .puzzle-link svg:last-child { margin-left: auto; color: var(--accent); }

  .sudoku-preview, .nonogram-preview {
    flex: none;
    width: clamp(60px, 19vw, 84px);
    height: auto;
    aspect-ratio: 1;
    border: 1px solid var(--grid-edge);
    border-radius: 5px;
    overflow: hidden;
  }

  .sudoku-preview {
    display: grid;
    grid-template: repeat(3, 1fr) / repeat(3, 1fr);
    gap: 1px;
    background: var(--grid-line);
    font-size: clamp(.8rem, 3.8vw, 1rem);
    font-weight: 600;
  }

  .sudoku-preview span {
    display: grid;
    place-items: center;
    background: var(--peer);
  }
  .sudoku-preview span:nth-child(5) { color: var(--accent-strong); background: var(--selected); }

  .killer-preview span {
    place-items: start;
    padding: 2px;
    color: #82420d;
    background: #fff3dd;
    font-size: clamp(.55rem, 2.4vw, .75rem);
  }
  .killer-preview span:nth-child(3),
  .killer-preview span:nth-child(4),
  .killer-preview span:nth-child(6),
  .killer-preview span:nth-child(7) { background: var(--peer); color: var(--accent-strong); }
  .killer-preview span:nth-child(5) { color: #82420d; background: #fff3dd; }
  .killer-preview span:nth-child(1),
  .killer-preview span:nth-child(2),
  .killer-preview span:nth-child(6) { border-bottom: 1px dashed #82420d; }
  .killer-preview span:nth-child(2),
  .killer-preview span:nth-child(4),
  .killer-preview span:nth-child(5),
  .killer-preview span:nth-child(7) { border-right: 1px dashed #82420d; }

  .nonogram-preview { stroke: none; }
</style>
