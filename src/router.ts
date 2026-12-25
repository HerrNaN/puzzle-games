import { createRouter } from 'sv-router';
import Home from './Home.svelte';

// Generated directory indexes point their base URL at the site root.
const baseUrl = import.meta.env.DEV ? import.meta.url : document.baseURI;
const base = new URL('./', baseUrl).pathname.slice(0, -1);
const sudoku = () => import('./sudoku/Sudoku.svelte');
const killerSudoku = () => import('./killer-sudoku/KillerSudoku.svelte');
const nonogram = () => import('./nonogram/Nonogram.svelte');

const { p } = createRouter({
  [base || '/']: Home,
  [base + '/index.html']: Home,
  [base + '/sudoku']: sudoku,
  [base + '/sudoku/index.html']: sudoku,
  [base + '/killer-sudoku']: killerSudoku,
  [base + '/killer-sudoku/index.html']: killerSudoku,
  [base + '/nonogram']: nonogram,
  [base + '/nonogram/index.html']: nonogram,
});

export function pageHref(route: '/' | '/sudoku' | '/killer-sudoku' | '/nonogram') {
  const path = p(base + route);
  return path.endsWith('/') ? path : path + '/';
}
