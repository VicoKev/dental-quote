import type { DonneesPdf } from "@/pdf/DevisPdf";

/**
 * Génère les PDF dans un Web Worker pour ne pas bloquer l'interface.
 * Repli sur le fil principal si le worker n'est pas disponible.
 */
let worker: Worker | null | undefined;
let prochainId = 0;
const enAttente = new Map<number, { resoudre: (b: ArrayBuffer) => void; rejeter: (e: Error) => void }>();

function obtenirWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL("./pdf.worker.ts", import.meta.url), { type: "module" });
    worker.addEventListener("message", (e: MessageEvent<{ id: number; tampon?: ArrayBuffer; erreur?: string }>) => {
      const attente = enAttente.get(e.data.id);
      if (!attente) return;
      enAttente.delete(e.data.id);
      if (e.data.tampon) attente.resoudre(e.data.tampon);
      else attente.rejeter(new Error(e.data.erreur ?? "Erreur de génération"));
    });
    worker.addEventListener("error", () => {
      for (const a of enAttente.values()) a.rejeter(new Error("Worker indisponible"));
      enAttente.clear();
      worker?.terminate();
      worker = null;
    });
  } catch {
    worker = null;
  }
  return worker;
}

async function genererSurFilPrincipal(donnees: DonneesPdf): Promise<ArrayBuffer> {
  const { genererPdf } = await import("@/pdf/generer");
  return (await genererPdf(donnees)).arrayBuffer();
}

export async function genererPdfBinaire(donnees: DonneesPdf): Promise<ArrayBuffer> {
  const w = obtenirWorker();
  if (!w) return genererSurFilPrincipal(donnees);
  const id = ++prochainId;
  try {
    return await new Promise<ArrayBuffer>((resoudre, rejeter) => {
      enAttente.set(id, { resoudre, rejeter });
      w.postMessage({ id, donnees });
    });
  } catch {
    return genererSurFilPrincipal(donnees);
  }
}
