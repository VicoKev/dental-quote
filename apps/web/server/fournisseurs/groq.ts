import { ReponseBruteIA } from "@dental-quote/core";
import { CONSIGNE_SYSTEME, messageUtilisateur } from "../consigne";
import { ErreurFournisseur, erreurHttp, lireJsonModele } from "../erreurs";
import type { Fetch, FournisseurIA } from "./types";

const URL_API = "https://api.groq.com/openai/v1";
/** Indice de vocabulaire pour Whisper : améliore la reconnaissance des termes du métier. */
const VOCABULAIRE = "Devis dentaire : extraction, détartrage, composite, couronne céramo-métallique, dent 36, francs CFA.";

/** Groq : Whisper transcrit l'audio, puis un modèle de langage le traduit en actions. */
export function creerGroq({
  cle,
  modele,
  modeleTranscription,
  fetch = globalThis.fetch,
}: {
  cle: string;
  modele: string;
  modeleTranscription: string;
  fetch?: Fetch;
}): FournisseurIA {
  const appeler = async (chemin: string, init: RequestInit) => {
    try {
      return await fetch(`${URL_API}${chemin}`, { ...init, headers: { ...init.headers, authorization: `Bearer ${cle}` } });
    } catch {
      throw new ErreurFournisseur("indisponible", "groq : service injoignable", "groq");
    }
  };

  return {
    nom: "groq",
    async interpreter(entree, signal) {
      let transcription = entree.texte;
      if (entree.audio) {
        const formulaire = new FormData();
        formulaire.append("file", new Blob([entree.audio.donnees], { type: entree.audio.type }), "dictee.wav");
        formulaire.append("model", modeleTranscription);
        formulaire.append("language", "fr");
        formulaire.append("response_format", "json");
        formulaire.append("prompt", VOCABULAIRE);
        const r = await appeler("/audio/transcriptions", { method: "POST", body: formulaire, signal });
        if (!r.ok) throw await erreurHttp("groq", r);
        transcription = ((await r.json()) as { text?: string }).text?.trim();
        if (!transcription) throw new ErreurFournisseur("audio_illisible", "Aucune parole reconnue dans l'enregistrement.", "groq");
      }

      const r = await appeler("/chat/completions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          model: modele,
          temperature: 0,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: CONSIGNE_SYSTEME },
            { role: "user", content: messageUtilisateur(entree, transcription) },
          ],
        }),
        signal,
      });
      if (!r.ok) throw await erreurHttp("groq", r);
      const corps = (await r.json()) as { choices?: { message?: { content?: string } }[] };
      const analyse = ReponseBruteIA.safeParse(lireJsonModele("groq", corps.choices?.[0]?.message?.content));
      if (!analyse.success) throw new ErreurFournisseur("reponse_invalide", "groq : réponse hors format", "groq");
      // La transcription de Whisper fait foi : le modèle de langage ne l'a pas entendue.
      return { ...analyse.data, transcription: transcription ?? analyse.data.transcription };
    },
  };
}
