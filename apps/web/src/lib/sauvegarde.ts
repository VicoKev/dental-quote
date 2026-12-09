import { Cabinet, Devis, Template } from "@dental-quote/core";
import { z } from "zod";

/** Format du fichier de sauvegarde (export/import JSON). */
export const Sauvegarde = z.object({
  format: z.literal("dental-quote"),
  version: z.literal(1),
  exporteLe: z.string(),
  /** Compteurs de numérotation de l'appareil, par année. */
  compteurs: z.record(z.string(), z.number().int().min(0)),
  cabinets: z.array(Cabinet),
  templates: z.array(Template),
  devis: z.array(Devis),
});
export type Sauvegarde = z.infer<typeof Sauvegarde>;

type Enregistrement = { id: string; updatedAt: string };

/**
 * Renvoie les enregistrements importés à écrire : ceux absents localement
 * ou plus récents que la version locale (la dernière modification l'emporte).
 */
export function aEcrire<T extends Enregistrement>(locaux: T[], importes: T[]): T[] {
  const parId = new Map(locaux.map((l) => [l.id, l]));
  return importes.filter((i) => {
    const local = parId.get(i.id);
    return !local || i.updatedAt > local.updatedAt;
  });
}

/** Garde, pour chaque année, le plus grand compteur : un numéro n'est jamais réutilisé. */
export function fusionnerCompteurs(
  a: Record<string, number>,
  b: Record<string, number>,
): Record<string, number> {
  const resultat = { ...a };
  for (const [annee, n] of Object.entries(b)) resultat[annee] = Math.max(resultat[annee] ?? 0, n);
  return resultat;
}

export function lireSauvegarde(texte: string): { ok: true; sauvegarde: Sauvegarde } | { ok: false; erreur: string } {
  let json: unknown;
  try {
    json = JSON.parse(texte);
  } catch {
    return { ok: false, erreur: "Ce fichier n'est pas un fichier JSON valide." };
  }
  const r = Sauvegarde.safeParse(json);
  if (!r.success) {
    const premier = r.error.issues[0];
    return {
      ok: false,
      erreur: `Fichier de sauvegarde invalide${premier ? ` (${premier.path.join(".")} : ${premier.message})` : ""}.`,
    };
  }
  return { ok: true, sauvegarde: r.data };
}
