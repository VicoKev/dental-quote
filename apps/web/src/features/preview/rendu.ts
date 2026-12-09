import { GlobalWorkerOptions, getDocument } from "pdfjs-dist";
// oxlint-disable-next-line import/default -- import « ?url » géré par Vite
import workerPdfjs from "pdfjs-dist/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = workerPdfjs;

/**
 * Dessine les pages d'un PDF dans des canvas de la largeur demandée (en px CSS).
 * `maxPages` limite le rendu (une seule page pour les miniatures).
 */
export async function rendrePages(
  binaire: ArrayBuffer,
  largeur: number,
  { maxPages = Infinity, ratio = window.devicePixelRatio || 1 } = {},
): Promise<HTMLCanvasElement[]> {
  const tache = getDocument({ data: new Uint8Array(binaire) });
  try {
    const doc = await tache.promise;
    const pages: HTMLCanvasElement[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, maxPages); n++) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const vue = page.getViewport({ scale: (largeur / base.width) * ratio });
      const canvas = document.createElement("canvas");
      canvas.width = vue.width;
      canvas.height = vue.height;
      await page.render({ canvas, viewport: vue }).promise;
      pages.push(canvas);
    }
    return pages;
  } finally {
    await tache.destroy();
  }
}
