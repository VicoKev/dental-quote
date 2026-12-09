import { z } from "zod";
import { Cabinet } from "../schemas/cabinet";
import { Devis } from "../schemas/devis";
import { Template } from "../schemas/template";

export * from "./hlc";

/* ------------------------------------------------------------------ */
/* Échanges de synchronisation (appli ↔ serveur)                        */
/* ------------------------------------------------------------------ */

export const TABLES_SYNC = ["cabinets", "templates", "devis"] as const;
export const TableSync = z.enum(TABLES_SYNC);
export type TableSync = z.infer<typeof TableSync>;

/** Schéma de validation de chaque table synchronisée (le serveur refuse ce qui n'est pas conforme). */
export const SCHEMAS_SYNC = { cabinets: Cabinet, templates: Template, devis: Devis } as const;

export const Changement = z.object({ table: TableSync, record: z.record(z.string(), z.unknown()) });
export type Changement = z.infer<typeof Changement>;

export const LIMITE_PUSH = 200;

export const RequetePush = z.object({
  changements: z.array(Changement).max(LIMITE_PUSH),
  /** Compteurs de numérotation de l'appareil (par année) : remontés pour ne jamais réutiliser un numéro. */
  compteurs: z.record(z.string().regex(/^\d{4}$/), z.number().int().min(0)).optional(),
});
export type RequetePush = z.infer<typeof RequetePush>;

export type ReponsePush = {
  /** Nombre d'enregistrements acceptés (plus récents que la version du serveur). */
  acceptes: number;
  /** Rejetés pour non-conformité : ils ne seront pas renvoyés. */
  refuses: { table: TableSync; id: string; erreur: string }[];
};

export type ReponsePull = {
  changements: Changement[];
  /** À renvoyer au prochain appel (`since`). */
  curseur: number;
  /** Vrai s'il reste des changements à récupérer immédiatement. */
  encore: boolean;
};

/** Valide un enregistrement reçu pour une table : renvoie un message d'erreur, ou rien si conforme. */
export function verifierEnregistrement(table: TableSync, record: unknown): string | undefined {
  const r = SCHEMAS_SYNC[table].safeParse(record);
  if (r.success) return r.data.hlc ? undefined : "horodatage de synchronisation (hlc) manquant";
  return r.error.issues
    .slice(0, 3)
    .map((i) => `${i.path.join(".")} : ${i.message}`)
    .join(" ; ");
}

/* ------------------------------------------------------------------ */
/* Compte et appareils                                                  */
/* ------------------------------------------------------------------ */

/** Réponse à une inscription, connexion ou utilisation de code d'invitation. */
export type ReponseConnexion = {
  /** Jeton de l'appareil (secret, révocable), à envoyer en « Authorization: Bearer ». */
  jeton: string;
  cabinetId: string;
  appareil: { id: string; lettre: string; nom: string; compteurs: Record<string, number> };
};

export type AppareilListe = {
  id: string;
  nom: string;
  lettre: string;
  creeLe: string;
  vuLe: string;
  revoque: boolean;
  actuel: boolean;
};

export type ErreurApiSync = { erreur: string; message: string };
