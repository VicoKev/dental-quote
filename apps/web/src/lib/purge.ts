const JOUR_MS = 86_400_000;
/** Délai avant effacement définitif d'un devis supprimé. */
export const DELAI_EFFACEMENT_JOURS = 30;

type DevisMin = { id: string; updatedAt: string; deletedAt?: string };

/** Détermine quels devis supprimer (inactifs) et lesquels effacer définitivement. */
export function selectionnerPurge(
  devis: DevisMin[],
  purgeJours: number,
  instant: number,
): { aSupprimer: string[]; aEffacer: string[] } {
  const limite = new Date(instant - purgeJours * JOUR_MS).toISOString();
  const limiteEffacement = new Date(instant - DELAI_EFFACEMENT_JOURS * JOUR_MS).toISOString();
  return {
    aSupprimer: devis.filter((d) => !d.deletedAt && d.updatedAt < limite).map((d) => d.id),
    aEffacer: devis.filter((d) => d.deletedAt !== undefined && d.deletedAt < limiteEffacement).map((d) => d.id),
  };
}
