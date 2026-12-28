import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export type PdfJsModule = typeof import('pdfjs-dist');

/**
 * Shared CDN CMap path matching the installed `pdfjs-dist` version.
 * Avoids copying 169 CJK CMap files (~1.11 MB) into renderer & Electron builds.
 */
export const PDF_CMAP_URL = 'https://unpkg.com/pdfjs-dist@6.4.299/cmaps/';

let pdfJsPromise: Promise<PdfJsModule> | null = null;

/**
 * Lazily imports `pdfjs-dist` once and initializes `GlobalWorkerOptions.workerSrc`
 * using Vite's bundled worker asset URL with CDN fallback.
 */
export function loadPdfJs(): Promise<PdfJsModule> {
  if (!pdfJsPromise) {
    pdfJsPromise = import('pdfjs-dist').then((pdfjsLib) => {
      if (typeof window !== 'undefined' && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
        pdfjsLib.GlobalWorkerOptions.workerSrc =
          pdfjsWorker ||
          `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;
      }
      return pdfjsLib;
    });
  }
  return pdfJsPromise;
}
