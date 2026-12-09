import { ReponseBruteIA } from "@dental-quote/core";
import { CONSIGNE_SYSTEME, messageUtilisateur } from "../consigne";
import { ErreurFournisseur, erreurHttp, lireJsonModele } from "../erreurs";
import type { Fetch, FournisseurIA } from "./types";

const URL_API = "https://generativelanguage.googleapis.com/v1beta/models";

/**
 * Gemini : un seul appel, l'audio est envoyé directement au modèle
 * qui transcrit et comprend en même temps.
 */
export function creerGemini({ cle, modele, fetch = globalThis.fetch }: { cle: string; modele: string; fetch?: Fetch }): FournisseurIA {
  return {
    nom: "gemini",
    async interpreter(entree, signal) {
      const parts: object[] = [{ text: messageUtilisateur(entree) }];
      if (entree.audio) {
        parts.push({ inlineData: { mimeType: entree.audio.type, data: Buffer.from(entree.audio.donnees).toString("base64") } });
      }
      let reponse: Response;
      try {
        reponse = await fetch(`${URL_API}/${encodeURIComponent(modele)}:generateContent`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": cle },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: CONSIGNE_SYSTEME }] },
            contents: [{ role: "user", parts }],
            generationConfig: { responseMimeType: "application/json", temperature: 0 },
          }),
          signal,
        });
      } catch {
        throw new ErreurFournisseur("indisponible", "gemini : service injoignable", "gemini");
      }
      if (!reponse.ok) throw await erreurHttp("gemini", reponse);
      const corps = (await reponse.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      const texte = corps.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("");
      const analyse = ReponseBruteIA.safeParse(lireJsonModele("gemini", texte));
      if (!analyse.success) throw new ErreurFournisseur("reponse_invalide", "gemini : réponse hors format", "gemini");
      return analyse.data;
    },
  };
}
