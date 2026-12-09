import { type Cabinet, devisExemple, type Template } from "@dental-quote/core";
import { useEffect, useState } from "react";
import { genererPdfBinaire } from "@/features/preview/moteur";
import { rendrePages } from "@/features/preview/rendu";

const LARGEUR_PX = 320;
const DELAI_MS = 250;

/** Miniatures déjà calculées, par version du modèle et du cabinet. */
const cache = new Map<string, string>();
/** Une génération à la fois : la galerie ne bloque pas l'aperçu principal. */
let file: Promise<unknown> = Promise.resolve();

function cle(template: Template, cabinet: Cabinet) {
  return `${template.id}:${template.updatedAt}:${cabinet.updatedAt}`;
}

async function generer(template: Template, cabinet: Cabinet): Promise<string> {
  const devis = devisExemple({ cabinetId: cabinet.id, templateId: template.id, maintenant: template.updatedAt });
  const binaire = await genererPdfBinaire({ devis, cabinet, template });
  const [page] = await rendrePages(binaire, LARGEUR_PX, { maxPages: 1, ratio: 2 });
  if (!page) throw new Error("Miniature vide");
  return page.toDataURL("image/jpeg", 0.85);
}

/**
 * Image (data URL) de la première page d'un devis d'exemple rendu avec ce modèle
 * (undefined sans modèle).
 * Garde l'image précédente pendant le recalcul pour éviter le clignotement.
 */
export function useMiniature(template: Template | undefined, cabinet: Cabinet): string | undefined {
  const k = template ? cle(template, cabinet) : "";
  const [derniere, setDerniere] = useState<string>();

  useEffect(() => {
    if (!template || cache.has(k)) return;
    let actif = true;
    const minuterie = setTimeout(() => {
      file = file
        .catch(() => undefined)
        .then(async () => {
          if (!actif) return;
          const url = cache.get(k) ?? (await generer(template, cabinet));
          cache.set(k, url);
          if (actif) setDerniere(url);
        });
    }, DELAI_MS);
    return () => {
      actif = false;
      clearTimeout(minuterie);
    };
  }, [k, template, cabinet]);

  if (!template) return undefined;
  return cache.get(k) ?? derniere;
}
