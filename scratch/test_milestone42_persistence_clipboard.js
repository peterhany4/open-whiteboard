/**
 * Open Whiteboard — Milestone 42 Test Runner
 *
 * Bundles the TypeScript verification suite (browser/Electron mocks required)
 * with Vite, then executes it in Node.
 */

import { build } from 'vite';
import path from 'node:path';

async function main() {
  console.log('Bundling Milestone 42 test with Vite...');
  await build({
    build: {
      lib: {
        entry: path.resolve('scratch/verify_m42_persistence_clipboard.ts'),
        formats: ['es'],
        fileName: 'bundle_verify_m42',
      },
      outDir: path.resolve('scratch/dist_verify'),
      emptyOutDir: true,
      rollupOptions: {
        external: ['node:assert', 'node:assert/strict', 'assert', 'node:fs', 'fs', 'node:path', 'path'],
      },
    },
    logLevel: 'warn',
  });

  console.log('Running Milestone 42 verification suite...\n');
  await import('./dist_verify/bundle_verify_m42.js');
}

main().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
