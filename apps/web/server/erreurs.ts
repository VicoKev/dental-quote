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
    /** Statut HTTP d'origine, quand l'erreur vient d'une réponse. */
    public readonly statut?: number,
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
  const detail = (await reponse.text().catch(() => "")).slice(0, 1000);
  if (reponse.status === 429) {
    // Le détail (quel quota, par minute ou par jour) est utile dans les journaux ; il ne contient aucune donnée du devis.
    const quota = /Quota exceeded for metric: ([^,]+), limit: (\d+)/.exec(detail);
    const precision = quota ? ` (${quota[1]!.split("/").pop()}, limite ${quota[2]})` : "";
    return new ErreurFournisseur("limite", `${fournisseur} : limite de requêtes atteinte${precision}`, fournisseur, 429);
  }
  if (reponse.status >= 500) return new ErreurFournisseur("indisponible", `${fournisseur} : service indisponible (${reponse.status})`, fournisseur, reponse.status);
  return new ErreurFournisseur("configuration", `${fournisseur} : requête refusée (${reponse.status}) ${detail.slice(0, 300)}`, fournisseur, reponse.status);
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

const STATUTS_PASSAGERS = new Set([500, 502, 503, 504]);
const PAUSES_MS = [800, 2000];

/**
 * Appel HTTP avec reprises : les offres gratuites sont parfois surchargées (503)
 * ou le réseau coupe un instant. On réessaie deux fois, avec une courte pause.
 * Pas de reprise sur une limite de quota (429) : c'est au fournisseur de secours de prendre le relais.
 */
export async function fetchAvecReprises(
  fetchFn: typeof fetch,
  url: string,
  init: RequestInit,
  fournisseur: string,
  pauses: readonly number[] = PAUSES_MS,
): Promise<Response> {
  for (let essai = 0; ; essai++) {
    let reponse: Response | undefined;
    try {
      reponse = await fetchFn(url, init);
      if (!STATUTS_PASSAGERS.has(reponse.status) || essai >= pauses.length) return reponse;
    } catch (e) {
      if (init.signal?.aborted || essai >= pauses.length) {
        if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) throw e;
        throw new ErreurFournisseur("indisponible", `${fournisseur} : service injoignable`, fournisseur);
      }
    }
    await new Promise((ok) => setTimeout(ok, pauses[essai]));
    if (init.signal?.aborted) throw new ErreurFournisseur("indisponible", `${fournisseur} : délai dépassé`, fournisseur);
  }
}
