import { creerGemini, MODELES_GEMINI_PAR_DEFAUT } from "./fournisseurs/gemini";
import type { Fetch, FournisseurIA } from "./fournisseurs/types";

/**
 * Clé Gemini propre à un cabinet : saisie sur l'appareil, envoyée à chaque demande
 * (en-tête x-cle-gemini) et utilisée le temps de l'appel. Elle n'est ni enregistrée
 * ni journalisée par le serveur.
 */
export const ENTETE_CLE = "x-cle-gemini";

/** Lettres, chiffres, « - », « _ » et « . » : refuse d'emblée un copier-coller abîmé. */
const FORMAT_CLE = /^[\w.-]{20,128}$/;

export function formatCleValide(cle: string): boolean {
  return FORMAT_CLE.test(cle);
}

/**
 * Un fournisseur par clé, gardé en mémoire tant que l'instance vit : il retient quels
 * modèles sont saturés, pour ne pas les retenter à chaque dictée. Taille bornée.
 */
const TAILLE_MAX_CACHE = 100;

export function creerCacheFournisseurs(fetch?: Fetch) {
  const cache = new Map<string, FournisseurIA>();
  return (cle: string): FournisseurIA => {
    let fournisseur = cache.get(cle);
    if (fournisseur) {
      // Réinsertion : l'entrée devient la plus récente.
      cache.delete(cle);
    } else {
      fournisseur = creerGemini({ cle, modeles: MODELES_GEMINI_PAR_DEFAUT, fetch });
      if (cache.size >= TAILLE_MAX_CACHE) cache.delete(cache.keys().next().value!);
    }
    cache.set(cle, fournisseur);
    return fournisseur;
  };
}

export type VerificationCle = "valide" | "refusee" | "indisponible";

/**
 * Vérifie une clé auprès de Google en listant les modèles : l'appel ne consomme
 * pas le quota de génération.
 */
export async function verifierCleGemini(cle: string, fetchFn: Fetch = globalThis.fetch): Promise<VerificationCle> {
  try {
    const reponse = await fetchFn("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", {
      headers: { "x-goog-api-key": cle },
      signal: AbortSignal.timeout(10_000),
    });
    if (reponse.ok) return "valide";
    return [400, 401, 403].includes(reponse.status) ? "refusee" : "indisponible";
  } catch {
    return "indisponible";
  }
}
