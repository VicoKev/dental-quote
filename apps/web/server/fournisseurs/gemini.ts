import { ReponseBruteIA } from "@dental-quote/core";
import { CONSIGNE_SYSTEME, messageUtilisateur } from "../consigne";
import { ErreurFournisseur, erreurHttp, fetchAvecReprises, lireJsonModele } from "../erreurs";
import type { Fetch, FournisseurIA } from "./types";

const URL_API = "https://generativelanguage.googleapis.com/v1beta/models";

/**
 * Sur le palier gratuit, chaque modèle a son propre quota journalier (20 requêtes
 * pour les modèles récents). Enchaîner plusieurs modèles multiplie la capacité.
 */
export const MODELES_GEMINI_PAR_DEFAUT = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.5-flash"];

/** Durée pendant laquelle un modèle saturé (429) ou absent (404) est sauté. */
const MISE_A_L_ECART_MS = 15 * 60_000;

/** « a, b ,c » → ["a", "b", "c"] ; vide → liste par défaut. */
export function lireModelesGemini(valeur: string | undefined): string[] {
  const modeles = (valeur ?? "").split(",").map((m) => m.trim()).filter(Boolean);
  return modeles.length > 0 ? modeles : MODELES_GEMINI_PAR_DEFAUT;
}

/**
 * Gemini : un seul appel, l'audio est envoyé directement au modèle
 * qui transcrit et comprend en même temps. Si un modèle est saturé,
 * le suivant de la liste prend le relais.
 */
export function creerGemini({
  cle,
  modeles,
  fetch = globalThis.fetch,
  maintenant = Date.now,
}: {
  cle: string;
  modeles: readonly string[];
  fetch?: Fetch;
  maintenant?: () => number;
}): FournisseurIA {
  const ecartesJusqua = new Map<string, number>();

  async function appeler(modele: string, entree: Parameters<FournisseurIA["interpreter"]>[0], signal?: AbortSignal) {
      const parts: object[] = [{ text: messageUtilisateur(entree) }];
      if (entree.audio) {
        parts.push({ inlineData: { mimeType: entree.audio.type, data: Buffer.from(entree.audio.donnees).toString("base64") } });
      }
      const reponse = await fetchAvecReprises(
        fetch,
        `${URL_API}/${encodeURIComponent(modele)}:generateContent`,
        {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": cle },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: CONSIGNE_SYSTEME }] },
            contents: [{ role: "user", parts }],
            generationConfig: { responseMimeType: "application/json", temperature: 0 },
          }),
          signal,
        },
        "gemini",
      );
      if (!reponse.ok) throw await erreurHttp("gemini", reponse);
      const corps = (await reponse.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      const texte = corps.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("");
      const analyse = ReponseBruteIA.safeParse(lireJsonModele("gemini", texte));
      if (!analyse.success) throw new ErreurFournisseur("reponse_invalide", "gemini : réponse hors format", "gemini");
      return analyse.data;
  }

  return {
    nom: "gemini",
    async interpreter(entree, signal) {
      const t = maintenant();
      const actifs = modeles.filter((m) => (ecartesJusqua.get(m) ?? 0) <= t);
      // Tous écartés : on retente quand même la liste complète plutôt que d'échouer sans essayer.
      const candidats = actifs.length > 0 ? actifs : modeles;
      let derniere: unknown;
      for (const modele of candidats) {
        try {
          return await appeler(modele, entree, signal);
        } catch (e) {
          if (!(e instanceof ErreurFournisseur) || signal?.aborted) throw e;
          // Quota épuisé ou modèle retiré : on l'écarte un moment. Surcharge persistante : on passe juste au suivant.
          const ecarter = e.code === "limite" || e.statut === 404;
          if (!ecarter && e.code !== "indisponible") throw e;
          if (ecarter) ecartesJusqua.set(modele, maintenant() + MISE_A_L_ECART_MS);
          derniere = e;
        }
      }
      throw derniere;
    },
  };
}
