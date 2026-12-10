import type { ActionRejetee, EtatDevisIA } from "@dental-quote/core";

/** Réponse de POST /api/ia/commande (actions encore désignées par références courtes L1, M1…). */
export type ReponseIA = {
  transcription: string;
  message: string;
  actions: unknown[];
  rejetees: ActionRejetee[];
  fournisseur: string;
};

export type EtatServiceIA = {
  disponible: boolean;
  fournisseurs: string[];
  simulation: boolean;
  codeRequis: boolean;
};

export type CodeErreurClient =
  | "hors_ligne"
  | "reseau"
  | "code"
  | "cle"
  | "limite"
  | "indisponible"
  | "configuration"
  | "non_configure"
  | "reponse_invalide"
  | "audio_illisible"
  | "trop_lourd"
  | "requete"
  | "annule";

export class ErreurAssistant extends Error {
  constructor(
    public readonly code: CodeErreurClient,
    message: string,
  ) {
    super(message);
    this.name = "ErreurAssistant";
  }
}

const MESSAGE_RESEAU = "Impossible de joindre l'assistant. Vérifiez la connexion, ou saisissez à la main.";

async function lireErreur(reponse: Response): Promise<ErreurAssistant> {
  const corps = (await reponse.json().catch(() => null)) as { erreur?: string; message?: string } | null;
  const code = (corps?.erreur ?? "indisponible") as CodeErreurClient;
  return new ErreurAssistant(code, corps?.message ?? MESSAGE_RESEAU);
}

async function appeler(url: string, init: RequestInit): Promise<Response> {
  if (!navigator.onLine) {
    throw new ErreurAssistant("hors_ligne", "L'assistant a besoin d'Internet. La saisie manuelle fonctionne hors ligne.");
  }
  try {
    return await fetch(url, init);
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw new ErreurAssistant("annule", "Demande annulée.");
    throw new ErreurAssistant("reseau", MESSAGE_RESEAU);
  }
}

export type DemandeIA = {
  etat: EtatDevisIA;
  texte?: string;
  audio?: Blob;
  /** Question posée par l'assistant au tour précédent, à laquelle cette demande répond. */
  question?: string;
  code?: string;
  /** Clé Gemini du cabinet : prioritaire sur la clé du serveur (le code devient inutile). */
  cle?: string;
  signal?: AbortSignal;
};

export async function interrogerAssistant({ etat, texte, audio, question, code, cle, signal }: DemandeIA): Promise<ReponseIA> {
  const requete = { etat, texte: texte?.trim() || undefined, question };
  const entetes: Record<string, string> = cle ? { "x-cle-gemini": cle } : code ? { "x-code-acces": code } : {};
  let corps: BodyInit;
  if (audio) {
    const formulaire = new FormData();
    formulaire.set("requete", JSON.stringify(requete));
    formulaire.set("audio", audio, "dictee.wav");
    corps = formulaire;
  } else {
    entetes["content-type"] = "application/json";
    corps = JSON.stringify(requete);
  }
  const reponse = await appeler("/api/ia/commande", { method: "POST", headers: entetes, body: corps, signal });
  if (!reponse.ok) throw await lireErreur(reponse);
  return (await reponse.json()) as ReponseIA;
}

export async function lireEtatService(signal?: AbortSignal): Promise<EtatServiceIA> {
  const reponse = await appeler("/api/ia/etat", { signal });
  if (!reponse.ok) throw await lireErreur(reponse);
  return (await reponse.json()) as EtatServiceIA;
}

/**
 * Vérifie un code d'accès sans consommer de quota : le serveur contrôle le code
 * avant de lire la demande, une requête vide suffit (401 = code refusé).
 */
export async function verifierCodeAssistant(code: string): Promise<boolean> {
  const propre = code.trim();
  const reponse = await appeler("/api/ia/commande", {
    method: "POST",
    headers: { "content-type": "application/json", ...(propre ? { "x-code-acces": propre } : {}) },
    body: "{}",
  });
  return reponse.status !== 401;
}

/** Vérifie une clé Gemini auprès de Google, via le serveur, sans consommer de quota. */
export async function verifierCleGemini(cle: string): Promise<boolean> {
  const reponse = await appeler("/api/ia/cle", { method: "POST", headers: { "x-cle-gemini": cle.trim() } });
  if (!reponse.ok) throw await lireErreur(reponse);
  return ((await reponse.json()) as { valide: boolean }).valide;
}
