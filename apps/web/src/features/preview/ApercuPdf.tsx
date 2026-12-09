import { useEffect, useRef, useState } from "react";
import type { DonneesPdf } from "@/pdf/DevisPdf";
import { genererPdfBinaire } from "./moteur";
import { rendrePages } from "./rendu";

const DELAI_MS = 150;
/** Pas de largeur suivi : évite de régénérer l'aperçu pour chaque pixel de redimensionnement. */
const PAS_LARGEUR = 40;

/**
 * Largeur utile du conteneur, arrondie. Vaut 0 tant qu'il est masqué (onglet « Édition » sur mobile) :
 * l'aperçu attend alors d'être visible pour se dessiner.
 */
function useLargeur(element: React.RefObject<HTMLElement | null>): number {
  const [largeur, setLargeur] = useState(0);
  useEffect(() => {
    const cible = element.current;
    if (!cible) return;
    const observateur = new ResizeObserver(([entree]) => {
      const brute = entree?.contentRect.width ?? 0;
      setLargeur(brute === 0 ? 0 : Math.max(PAS_LARGEUR, Math.round(brute / PAS_LARGEUR) * PAS_LARGEUR));
    });
    observateur.observe(cible);
    return () => observateur.disconnect();
  }, [element]);
  return largeur;
}

/** Aperçu fidèle : génère le vrai PDF et l'affiche page par page. */
export function ApercuPdf({ donnees }: { donnees: DonneesPdf }) {
  const conteneur = useRef<HTMLDivElement>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const version = useRef(0);
  const largeur = useLargeur(conteneur);

  useEffect(() => {
    if (largeur === 0) return;
    const maVersion = ++version.current;
    const minuterie = setTimeout(async () => {
      setEnCours(true);
      try {
        const binaire = await genererPdfBinaire(donnees);
        if (maVersion !== version.current) return;
        const cible = conteneur.current;
        if (!cible) return;
        const pages = await rendrePages(binaire, cible.clientWidth);
        for (const canvas of pages) {
          canvas.style.width = "100%";
          canvas.className = "rounded-sm bg-white shadow-md";
        }
        if (maVersion !== version.current) return;
        cible.replaceChildren(...pages);
        setErreur(null);
      } catch (e) {
        if (maVersion === version.current) setErreur(String(e));
      } finally {
        if (maVersion === version.current) setEnCours(false);
      }
    }, DELAI_MS);
    return () => clearTimeout(minuterie);
  }, [donnees, largeur]);

  return (
    <div className="relative">
      {erreur ? (
        <p className="mb-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          Aperçu indisponible : {erreur}
        </p>
      ) : null}
      <div ref={conteneur} className="flex flex-col gap-4" aria-label="Aperçu du devis" />
      {enCours ? (
        <span className="absolute top-2 right-2 rounded bg-foreground/70 px-2 py-0.5 text-xs text-background">
          Mise à jour…
        </span>
      ) : null}
    </div>
  );
}
