import type { DonneesPdf } from "@/pdf/DevisPdf";
import { genererPdfBinaire } from "./moteur";

function nomFichier({ devis }: DonneesPdf): string {
  const nom = devis.patient.nom.trim().replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_|_$/g, "");
  return `Devis_${devis.numero ?? "brouillon"}${nom ? `_${nom}` : ""}.pdf`;
}

async function fichierPdf(donnees: DonneesPdf): Promise<File> {
  const binaire = await genererPdfBinaire(donnees);
  return new File([binaire], nomFichier(donnees), { type: "application/pdf" });
}

function telecharger(fichier: File) {
  const url = URL.createObjectURL(fichier);
  const a = document.createElement("a");
  a.href = url;
  a.download = fichier.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * L'appareil sait-il partager un fichier (feuille de partage : WhatsApp, e-mail…) ?
 * Vrai sur la plupart des téléphones, rarement sur ordinateur.
 */
export function partageDisponible(): boolean {
  try {
    return !!navigator.canShare?.({ files: [new File([""], "devis.pdf", { type: "application/pdf" })] });
  } catch {
    return false;
  }
}

/** Ouvre la feuille de partage du système avec le PDF ; repli sur le téléchargement. */
export async function partagerPdf(donnees: DonneesPdf): Promise<"partage" | "telecharge" | "annule"> {
  const fichier = await fichierPdf(donnees);
  if (navigator.canShare?.({ files: [fichier] })) {
    try {
      await navigator.share({ files: [fichier], title: fichier.name });
      return "partage";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "annule";
    }
  }
  telecharger(fichier);
  return "telecharge";
}

export async function telechargerPdf(donnees: DonneesPdf) {
  telecharger(await fichierPdf(donnees));
}

/** Ouvre le PDF dans un nouvel onglet pour l'imprimer. */
export async function imprimerPdf(donnees: DonneesPdf) {
  // L'onglet est ouvert immédiatement (au clic) pour ne pas être bloqué comme fenêtre surgissante.
  const onglet = window.open("", "_blank");
  const fichier = await fichierPdf(donnees);
  const url = URL.createObjectURL(fichier);
  if (onglet) onglet.location.href = url;
  else telecharger(fichier);
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
