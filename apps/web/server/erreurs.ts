/**
 * Erreurs des fournisseurs d'IA, classées pour décider de la bascule
 * vers le fournisseur de secours et du message montré à l'utilisateur.
 */
export type CodeErreurIA = "limite" | "indisponible" | "configuration" | "reponse_invalide" | "audio_illisible";

export class ErreurFournisseur extends Error {
  constructor(
    public readonly code: CodeErreurIA,
    message: string,
    public readonly fournisseur?: string,
  ) {
    super(message);
    this.name = "ErreurFournisseur";
  }
}

/** Erreurs qui justifient d'essayer le fournisseur suivant. */
export function justifieBascule(e: unknown): boolean {
  return e instanceof ErreurFournisseur && e.code !== "audio_illisible";
}

/** Traduit une réponse HTTP en erreur classée (sans recopier de données sensibles). */
export async function erreurHttp(fournisseur: string, reponse: Response): Promise<ErreurFournisseur> {
  const detail = (await reponse.text().catch(() => "")).slice(0, 300);
  if (reponse.status === 429) return new ErreurFournisseur("limite", `${fournisseur} : limite de requêtes atteinte`, fournisseur);
  if (reponse.status >= 500) return new ErreurFournisseur("indisponible", `${fournisseur} : service indisponible (${reponse.status})`, fournisseur);
  return new ErreurFournisseur("configuration", `${fournisseur} : requête refusée (${reponse.status}) ${detail}`, fournisseur);
}

/** Lit le JSON produit par le modèle, même entouré d'un bloc ```json. */
export function lireJsonModele(fournisseur: string, texte: string | undefined): unknown {
  if (!texte) throw new ErreurFournisseur("reponse_invalide", `${fournisseur} : réponse vide`, fournisseur);
  const nettoye = texte.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(nettoye);
  } catch {
    throw new ErreurFournisseur("reponse_invalide", `${fournisseur} : JSON illisible`, fournisseur);
  }
}
