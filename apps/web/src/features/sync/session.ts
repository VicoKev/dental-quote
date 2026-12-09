import { db } from "@/db";

/** Connexion de cet appareil au compte du cabinet. Absente : appareil seul, sans synchronisation. */
export type Session = {
  jeton: string;
  cabinetId: string;
  email: string;
  nomAppareil: string;
};

/** Avancement de la synchronisation, propre à cet appareil. */
export type EtatSync = {
  /** Dernier numéro de séquence serveur reçu. */
  curseur: number;
  /** Plus grand horodatage local déjà envoyé (les modifications plus récentes restent à envoyer). */
  envoye: string;
  /** Compteurs de numérotation déjà remontés (JSON), pour ne les renvoyer qu'en cas de changement. */
  compteursEnvoyes?: string;
  /** Date ISO de la dernière synchronisation réussie. */
  derniere?: string;
};

const CLE_SESSION = "session";
const CLE_ETAT = "etatSync";
export const ETAT_INITIAL: EtatSync = { curseur: 0, envoye: "" };

export async function lireSession(): Promise<Session | undefined> {
  return (await db.meta.get(CLE_SESSION))?.valeur as Session | undefined;
}
export const ecrireSession = (s: Session) => db.meta.put({ cle: CLE_SESSION, valeur: s });

export async function lireEtatSync(): Promise<EtatSync> {
  return ((await db.meta.get(CLE_ETAT))?.valeur as EtatSync | undefined) ?? ETAT_INITIAL;
}
export const ecrireEtatSync = (e: EtatSync) => db.meta.put({ cle: CLE_ETAT, valeur: e });

export async function effacerSession(): Promise<void> {
  await db.meta.bulkDelete([CLE_SESSION, CLE_ETAT]);
}
