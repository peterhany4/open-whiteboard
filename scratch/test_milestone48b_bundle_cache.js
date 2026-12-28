import { build } from 'vite';
import path from 'node:path';

async function main() {
  console.log('Bundling Milestone 48B verification suite with Vite...');
  await build({
    build: {
      lib: {
        entry: path.resolve('scratch/verify_m48b_bundle_cache.ts'),
        formats: ['es'],
        fileName: 'bundle_verify_m48b',
      },
      outDir: path.resolve('scratch/dist_verify'),
      emptyOutDir: true,
      rollupOptions: {
        external: ['node:assert/strict', 'node:fs', 'node:path'],
      },
    },
    logLevel: 'warn',
  });

  console.log('Running Milestone 48B verification suite...');
  const { runAllTests } = await import('./dist_verify/bundle_verify_m48b.js');
  await runAllTests();
}

main().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
