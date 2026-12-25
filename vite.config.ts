import { resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';

const root = resolve(import.meta.dirname, 'src');

const puzzleTitles = {
  sudoku: 'Sudoku',
  'killer-sudoku': 'Killer Sudoku',
  nonogram: 'Nonogram',
};

const staticPuzzlePages: Plugin = {
  name: 'static-puzzle-pages',
  apply: 'build',
  enforce: 'post',
  generateBundle(_options, bundle) {
    // Serve the same app at each puzzle URL on hosts that only serve directory indexes.
    const entry = bundle['index.html'];
    if (entry?.type !== 'asset' || typeof entry.source !== 'string') {
      this.error('The app shell must be emitted before the puzzle pages can be generated.');
    }
    const shell = entry.source.replace('<head>', '<head>\n  <base href="../">');
    for (const [slug, title] of Object.entries(puzzleTitles)) {
      const source = shell
        .replace('<title>Puzzle Room</title>', `<title>${title} · Puzzle Room</title>`)
        .replace(
          /(<meta name="description" content=")[^"]*/,
          `$1Play ${title} in Puzzle Room. Pick a difficulty and pick up where you left off.`,
        );
      this.emitFile({ type: 'asset', fileName: `${slug}/index.html`, source });
    }
  },
};

export default defineConfig({
  root,
  base: './',
  plugins: [svelte(), staticPuzzlePages],
  build: {
    outDir: resolve(import.meta.dirname, 'dist'),
    emptyOutDir: true,
  },
});
