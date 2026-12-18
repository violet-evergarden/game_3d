import { defineConfig } from 'vite';

/**
 * Resolve the public base path.
 *  - Local dev / preview: always "/"
 *  - GitHub Actions: "/<repo>/" for project sites, "/" for "<user>.github.io" sites.
 * The repository name is injected automatically by GitHub Actions, so no manual
 * editing is required after forking or renaming the repository.
 */
function resolveBase() {
  if (!process.env.GITHUB_ACTIONS) return '/';
  const repo = (process.env.GITHUB_REPOSITORY || '').split('/')[1] || '';
  if (!repo || repo.toLowerCase().endsWith('.github.io')) return '/';
  return `/${repo}/`;
}

export default defineConfig({
  base: resolveBase(),
  server: {
    host: true,
    port: 5173,
  },
  preview: {
    host: true,
    port: 4173,
  },
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
  },
});
