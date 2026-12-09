/// <reference lib="webworker" />
import { genererPdf } from "@/pdf/generer";
import type { DonneesPdf } from "@/pdf/DevisPdf";

type Requete = { id: number; donnees: DonneesPdf };

self.addEventListener("message", async (e: MessageEvent<Requete>) => {
  const { id, donnees } = e.data;
  try {
    const tampon = await (await genererPdf(donnees)).arrayBuffer();
    (self as unknown as Worker).postMessage({ id, tampon }, [tampon]);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, erreur: String(err) });
  }
});
