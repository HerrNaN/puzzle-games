'use strict';

const copyButton = document.querySelector('#copy-link');
const copyLabel = copyButton.querySelector('span');
const linkField = document.querySelector('#puzzle-link');
let copyTimeout;

function updatePuzzleLink(difficulty, seed, collection) {
  const url = new URL(location.href);
  const puzzleParams = new URLSearchParams({ difficulty, seed });
  if (collection !== undefined) url.searchParams.delete('collection');
  if (collection) puzzleParams.set('collection', collection);
  const originalParams = new URLSearchParams(url.search);
  url.search = puzzleParams;
  for (const [name, value] of originalParams) {
    if (!puzzleParams.has(name)) url.searchParams.append(name, value);
  }
  if (url.href !== location.href) {
    try {
      history.replaceState(history.state, '', url);
    } catch (error) {
      // Some browsers restrict changing a local file's query via history.
      if (url.protocol !== 'file:' || error.name !== 'SecurityError') throw error;
      location.replace(url);
    }
  }

  // Share only the puzzle identity, even when the page has extra parameters.
  url.search = puzzleParams;
  url.hash = '';
  linkField.value = url.href;
  linkField.hidden = true;
  clearTimeout(copyTimeout);
  copyLabel.textContent = 'Copy link';
}

async function copyPuzzleLink() {
  const link = linkField.value;
  try {
    await navigator.clipboard.writeText(link);
    if (link !== linkField.value) return;
    copyLabel.textContent = 'Copied!';
    clearTimeout(copyTimeout);
    copyTimeout = setTimeout(() => { copyLabel.textContent = 'Copy link'; }, 2000);
  } catch {
    if (link !== linkField.value) return;
    linkField.hidden = false;
    linkField.focus();
    linkField.select();
  }
}

copyButton.addEventListener('click', copyPuzzleLink);
