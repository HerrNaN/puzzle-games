# Puzzle Room

Puzzle Room is a Svelte frontend for Sudoku, Killer Sudoku, and Nonogram. Each game has a separate page and saves progress in the browser.

The app starts from `src/index.html`. The route table in `src/router.ts` wires the game components into sv-router for navigation within the site.

## Local development

With [mise](https://mise.jdx.dev/installing-mise.html) installed, run these commands from the repository root.

```sh
mise install
mise run install
mise run dev
```

Open the URL Vite prints. The first command installs the pinned Node.js and pnpm versions. The second installs frontend dependencies from `pnpm-lock.yaml`.

Run `mise run check` to type-check the Svelte components, TypeScript modules, and Vite configuration.

## Production build

```sh
mise run build
mise run preview
```

Serve `dist/` with a static host that serves directory indexes. Vite generates a copy of the app shell at each puzzle URL so direct visits and reloads work on static hosting. The Dockerfile builds the same site with mise and copies the output to the root of the OCI image.
