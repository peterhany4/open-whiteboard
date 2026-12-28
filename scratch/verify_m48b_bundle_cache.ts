import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  MAX_PDF_PREVIEW_CACHE,
  cachePdfPreview,
  evictPdfPreview,
  getPdfPreviewCacheKeys,
} from '../src/tools/ExportEngine';
import { PDF_CMAP_URL } from '../src/canvas/pdfLoader';

function readText(relPath: string): string {
  return fs.readFileSync(relPath, 'utf8');
}

function test_pdf_preview_cache_enforces_lru_cap_and_eviction() {
  for (const key of getPdfPreviewCacheKeys()) {
    evictPdfPreview(key);
  }

  const fakeCanvas = (id: string) => ({ id } as unknown as HTMLCanvasElement);

  for (let i = 0; i < MAX_PDF_PREVIEW_CACHE; i++) {
    cachePdfPreview(`doc-${i}`, fakeCanvas(`doc-${i}`));
  }
  assert.equal(getPdfPreviewCacheKeys().length, MAX_PDF_PREVIEW_CACHE);

  // Promote doc-0 to most-recently-used; doc-1 should now be evicted first.
  cachePdfPreview('doc-0', fakeCanvas('doc-0-promoted'));
  cachePdfPreview('doc-overflow', fakeCanvas('doc-overflow'));

  const keysAfterOverflow = getPdfPreviewCacheKeys();
  assert.equal(keysAfterOverflow.length, MAX_PDF_PREVIEW_CACHE);
  assert.ok(keysAfterOverflow.includes('doc-0'), 'promoted doc-0 must remain cached');
  assert.ok(!keysAfterOverflow.includes('doc-1'), 'oldest doc-1 must be evicted');
  assert.ok(keysAfterOverflow.includes('doc-overflow'));

  evictPdfPreview('doc-2');
  assert.ok(!getPdfPreviewCacheKeys().includes('doc-2'));

  for (const key of getPdfPreviewCacheKeys()) {
    evictPdfPreview(key);
  }
}

function test_single_pdfjs_loader_and_cmap_source() {
  assert.ok(PDF_CMAP_URL.startsWith('https://unpkg.com/pdfjs-dist@'));
  assert.ok(PDF_CMAP_URL.endsWith('/cmaps/'));

  const callSites = [
    'src/canvas/CanvasViewport.tsx',
    'src/components/canvas/PDFDocumentWidget.tsx',
    'src/components/pdf/PdfPagePickerModal.tsx',
    'src/tools/ExportEngine.ts',
  ];

  for (const file of callSites) {
    const src = readText(file);
    assert.ok(!src.includes('unpkg.com/pdfjs-dist'), `${file} must import PDF_CMAP_URL instead of duplicating CDN URL`);
    assert.ok(!src.includes('pdfjs-dist/build/pdf.worker.min.mjs'), `${file} must rely on pdfLoader.ts for worker setup`);
    assert.ok(!/import\s+\*\s+as\s+\w+\s+from\s+['"]pdfjs-dist['"]/.test(src), `${file} must not statically import pdfjs-dist`);
    assert.ok(!src.includes("import('pdfjs-dist')"), `${file} must use loadPdfJs()`);
  }
}

function test_lazy_boundaries_and_vercel_immutable_headers() {
  const appSrc = readText('src/App.tsx');
  assert.ok(appSrc.includes('lazy(') && appSrc.includes('<Suspense'), 'App.tsx must lazy-load views with Suspense');

  const viewportSrc = readText('src/canvas/CanvasViewport.tsx');
  assert.ok(
    viewportSrc.includes("import('../components/pdf/PdfPagePickerModal')") && viewportSrc.includes('<Suspense'),
    'CanvasViewport.tsx must lazy-load PdfPagePickerModal with Suspense'
  );

  const vercelConfig = JSON.parse(readText('vercel.json')) as {
    headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
  };
  const assetRule = vercelConfig.headers?.find((entry) => entry.source === '/assets/(.*)');
  assert.ok(assetRule, 'vercel.json must configure headers for /assets/(.*)');
  const cacheHeader = assetRule.headers.find((h) => h.key.toLowerCase() === 'cache-control');
  assert.equal(cacheHeader?.value, 'public, max-age=31536000, immutable');
}

export async function runAllTests() {
  const cases: [string, () => void][] = [
    ['test_pdf_preview_cache_enforces_lru_cap_and_eviction', test_pdf_preview_cache_enforces_lru_cap_and_eviction],
    ['test_single_pdfjs_loader_and_cmap_source', test_single_pdfjs_loader_and_cmap_source],
    ['test_lazy_boundaries_and_vercel_immutable_headers', test_lazy_boundaries_and_vercel_immutable_headers],
  ];

  for (const [name, fn] of cases) {
    fn();
    console.log(`PASS: ${name}`);
  }
  console.log(`\nMilestone 48B suite passed (${cases.length}/${cases.length}).`);
}
