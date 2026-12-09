import type { EtatDevisIA } from "@dental-quote/core";

export type AudioIA = { donnees: Uint8Array<ArrayBuffer>; type: string };

export type EntreeIA = {
  /** Enregistrement de la dictée (WAV mono 16 kHz produit par l'appli). */
  audio?: AudioIA;
  /** Consigne écrite (alternative à la voix). */
  texte?: string;
  etat: EtatDevisIA;
  /** Dernière question posée par l'assistant, si l'utilisateur y répond. */
  question?: string;
};

/** Réponse brute du modèle : les actions sont validées ensuite. */
export type SortieIA = { transcription: string; message: string; actions: unknown[] };

export interface FournisseurIA {
  readonly nom: string;
  interpreter(entree: EntreeIA, signal?: AbortSignal): Promise<SortieIA>;
}

export type Fetch = typeof fetch;
