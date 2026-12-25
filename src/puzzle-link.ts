import type { Difficulty } from './difficulty.ts';

export function updatePuzzleLink(difficulty: Difficulty, seed: string | number, collection?: string) {
  const url = new URL(location.href);
  const puzzleParams = new URLSearchParams({ difficulty, seed: String(seed) });
  if (collection !== undefined) url.searchParams.delete('collection');
  if (collection) puzzleParams.set('collection', collection);
  const originalParams = new URLSearchParams(url.search);
  url.search = puzzleParams.toString();
  for (const [name, value] of originalParams) {
    if (!puzzleParams.has(name)) url.searchParams.append(name, value);
  }
  if (url.href !== location.href) {
    // Keep the router's history state when updating the puzzle within a page.
    history.replaceState(history.state, '', url);
  }

  // Share only the puzzle identity, even when the page has extra parameters.
  url.search = puzzleParams.toString();
  url.hash = '';
  return url.href;
}

