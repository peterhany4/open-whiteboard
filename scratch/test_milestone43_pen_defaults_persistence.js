/**
 * Open Whiteboard — Milestone 43 Test Runner
 *
 * Bundles the TypeScript verification suite (browser/Electron mocks required)
 * with Vite, then executes it in Node.
 */

import { build } from 'vite';
import path from 'node:path';

async function main() {
  console.log('Bundling Milestone 43 test with Vite...');
  await build({
    build: {
      lib: {
        entry: path.resolve('scratch/verify_m43_pen_defaults_persistence.ts'),
        formats: ['es'],
        fileName: 'bundle_verify_m43',
      },
      outDir: path.resolve('scratch/dist_verify'),
      emptyOutDir: true,
      rollupOptions: {
        external: ['node:assert', 'node:assert/strict', 'assert', 'node:fs', 'fs', 'node:path', 'path'],
      },
    },
    logLevel: 'warn',
  });

  console.log('Running Milestone 43 verification suite...\n');
  await import('./dist_verify/bundle_verify_m43.js');
}

main().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
