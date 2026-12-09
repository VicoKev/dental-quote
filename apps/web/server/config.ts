import { creerGemini, lireModelesGemini } from "./fournisseurs/gemini";
import { creerGroq } from "./fournisseurs/groq";
import { fournisseurSimulation } from "./fournisseurs/simulation";
import type { FournisseurIA } from "./fournisseurs/types";

export type ConfigIA = {
  /** Dans l'ordre d'essai : le principal, puis le secours. */
  fournisseurs: FournisseurIA[];
  /** Code à fournir par l'appli (en-tête x-code-acces) ; aucun contrôle s'il est vide. */
  codeAcces?: string;
  /** Problèmes de configuration à signaler (sans jamais révéler de clé). */
  avertissements: string[];
};

type Env = Record<string, string | undefined>;

/**
 * Lit la configuration dans les variables d'environnement.
 * IA_FOURNISSEUR = gemini | groq | simulation (par défaut : le premier qui a une clé).
 * L'autre fournisseur, s'il a une clé, sert de secours.
 */
export function configDepuisEnv(env: Env): ConfigIA {
  const avertissements: string[] = [];
  const disponibles: Record<string, FournisseurIA | undefined> = {};

  if (env.GEMINI_API_KEY) {
    disponibles.gemini = creerGemini({ cle: env.GEMINI_API_KEY, modeles: lireModelesGemini(env.GEMINI_MODELE) });
  }
  if (env.GROQ_API_KEY) {
    if (env.GROQ_MODELE) {
      disponibles.groq = creerGroq({
        cle: env.GROQ_API_KEY,
        modele: env.GROQ_MODELE,
        modeleTranscription: env.GROQ_MODELE_TRANSCRIPTION || "whisper-large-v3-turbo",
      });
    } else {
      avertissements.push("GROQ_API_KEY est définie mais GROQ_MODELE est vide : Groq est ignoré.");
    }
  }
  disponibles.simulation = fournisseurSimulation;

  const demande = env.IA_FOURNISSEUR?.trim().toLowerCase();
  if (demande && !(demande in disponibles)) avertissements.push(`IA_FOURNISSEUR=${demande} n'est pas utilisable (clé absente ?).`);

  const principal = (demande && disponibles[demande]) || disponibles.gemini || disponibles.groq;
  const fournisseurs: FournisseurIA[] = [];
  if (principal) fournisseurs.push(principal);
  if (principal?.nom !== "simulation") {
    const secours = principal?.nom === "gemini" ? disponibles.groq : disponibles.gemini;
    if (secours) fournisseurs.push(secours);
  }
  return { fournisseurs, codeAcces: env.IA_CODE_ACCES?.trim() || undefined, avertissements };
}
