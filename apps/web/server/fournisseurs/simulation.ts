import { estDentValide } from "@dental-quote/core";
import type { FournisseurIA, SortieIA } from "./types";

/**
 * Fournisseur de démonstration, sans IA : un analyseur à base de règles qui
 * comprend des consignes simples (« Extraction de la 36 à 25 000 francs »).
 * Il sert aux tests automatiques et à essayer l'assistant sans clé d'API.
 * Pour l'audio, il ne transcrit rien : il fait comme si la phrase d'exemple avait été dite.
 */
export const PHRASE_AUDIO_SIMULEE = "Extraction de la 36 à 25 000 francs";

const NOMBRES: Record<string, number> = {
  un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10,
  quinze: 15, vingt: 20, trente: 30, quarante: 40, cinquante: 50, cent: 100,
};

function lireMontant(segment: string): number | undefined {
  const m = segment.match(/(\d[\d\s .]*)\s*(mille|k\b)?\s*(?:francs?|fcfa|f\b|cfa)?/gi);
  if (!m) return undefined;
  for (const brut of m.reverse()) {
    const r = brut.match(/(\d[\d\s .]*)\s*(mille|k\b)?/i);
    if (!r?.[1]) continue;
    let n = Number(r[1].replace(/[\s .]/g, ""));
    if (r[2]) n *= 1000;
    // Un nombre de deux chiffres seul est une dent, pas un prix.
    if (n >= 100) return n;
  }
  return undefined;
}

function lireDents(segment: string): number[] {
  const dents = [...segment.matchAll(/\b(?:dents?|la|les|sur|et)\s+(\d{2})\b/gi)].map((m) => Number(m[1]));
  return [...new Set(dents.filter(estDentValide))];
}

function lireQuantite(segment: string): number | undefined {
  const m = segment.match(/^\s*(\d|un|une|deux|trois|quatre|cinq|six)\s+/i);
  if (!m?.[1]) return undefined;
  return Number(m[1]) || NOMBRES[m[1].toLowerCase()];
}

function lireDesignation(segment: string): string {
  const coupe = segment
    .replace(/^\s*(\d|un|une|deux|trois|quatre|cinq|six)\s+/i, "")
    .split(/\s+(?:de la|des|sur|à|a|pour|dents?|la|les)\b|\s+\d/i)[0]
    ?.trim()
    .replace(/s$/i, "") ?? "";
  return coupe.charAt(0).toUpperCase() + coupe.slice(1);
}

export function analyserConsigne(texte: string): SortieIA {
  const actions: unknown[] = [];
  const confirmations: string[] = [];
  const segments = texte.split(/\s*(?:[;,.]|\bpuis\b)\s*/i).filter((s) => s.trim());

  for (const segment of segments) {
    const patient = segment.match(/\b(?:[Pp]atiente?|[Pp]our)\s+((?:M\.|Mme|Mlle|Monsieur|Madame)?\s*[\p{Lu}][\p{L}'-]+(?:\s+[\p{Lu}][\p{L}'-]+)*)/u);
    const remise = segment.match(/remise\s+de\s+(\d+)\s*(%|pour\s*cent|francs?|fcfa)?/i);
    const assurance = segment.match(/assurance\s+([\p{L}][\p{L}\s-]*?)\s+(?:à\s+)?(\d{1,3})\s*(?:%|pour\s*cent)/iu);

    if (remise?.[1]) {
      const pourcentage = !remise[2] || /%|cent/i.test(remise[2]);
      actions.push({ type: "definir_remise", remise: { type: pourcentage ? "pourcentage" : "montant", valeur: Number(remise[1]) } });
      confirmations.push("remise appliquée");
    } else if (assurance?.[1] && assurance[2]) {
      actions.push({ type: "definir_assurance", assurance: { nom: assurance[1].trim(), taux: Number(assurance[2]) } });
      confirmations.push("assurance ajoutée");
    } else if (patient?.[1] && !/\d/.test(segment)) {
      actions.push({ type: "definir_patient", patient: { nom: patient[1].trim() } });
      confirmations.push("patient renseigné");
    } else {
      const designation = lireDesignation(segment);
      if (!designation) continue;
      const prix = lireMontant(segment);
      if (!prix) {
        actions.push({ type: "demander_precision", question: `Quel est le prix de « ${designation} » ?` });
        continue;
      }
      const dents = lireDents(segment);
      const quantite = lireQuantite(segment);
      actions.push({
        type: "ajouter_ligne",
        designation,
        prixUnitaire: prix,
        ...(dents.length > 0 ? { dents } : {}),
        ...(quantite && quantite > 1 ? { quantite } : {}),
      });
      confirmations.push(`${designation.toLowerCase()} ajouté`);
    }
  }

  const message =
    confirmations.length > 0
      ? `C'est noté : ${confirmations.join(", ")}.`
      : actions.length > 0
        ? "Il me manque une information."
        : "Je n'ai pas compris la consigne. Essayez par exemple : « Extraction de la 36 à 25 000 francs ».";
  return { transcription: texte, message, actions };
}

/** Réponse à « Quel est le prix de « X » ? » : un montant seul suffit. */
function repondreQuestion(question: string, texte: string): SortieIA | undefined {
  const designation = question.match(/prix de « (.+) »/)?.[1];
  const prix = lireMontant(texte);
  if (!designation || !prix) return undefined;
  return {
    transcription: texte,
    message: `C'est noté : ${designation.toLowerCase()} ajouté.`,
    actions: [{ type: "ajouter_ligne", designation, prixUnitaire: prix }],
  };
}

export const fournisseurSimulation: FournisseurIA = {
  nom: "simulation",
  async interpreter(entree) {
    const texte = entree.audio ? PHRASE_AUDIO_SIMULEE : (entree.texte ?? "");
    return (entree.question && repondreQuestion(entree.question, texte)) || analyserConsigne(texte);
  },
};
