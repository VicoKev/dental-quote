import type { Devis, Ligne } from "../schemas/devis";

export type Totaux = {
  lignes: { id: string; montant: number }[];
  sousTotal: number;
  remise: number;
  total: number;
  partAssurance: number;
  resteACharge: number;
};

/** Arrondi au franc le plus proche (les montants sont toujours positifs). */
const arrondir = (n: number) => Math.round(n);

export function montantLigne(ligne: Pick<Ligne, "quantite" | "prixUnitaire">): number {
  return ligne.quantite * ligne.prixUnitaire;
}

/**
 * Calcule les totaux d'un devis. Rien n'est stocké : on recalcule toujours
 * à partir des lignes.
 *
 * - La remise ne peut pas dépasser le sous-total.
 * - La part assurance est calculée après remise.
 */
export function calculerTotaux(
  devis: Pick<Devis, "lignes" | "remise" | "assurance">,
): Totaux {
  const lignes = devis.lignes.map((l) => ({ id: l.id, montant: montantLigne(l) }));
  const sousTotal = lignes.reduce((s, l) => s + l.montant, 0);

  let remise = 0;
  if (devis.remise) {
    remise =
      devis.remise.type === "montant"
        ? devis.remise.valeur
        : arrondir((sousTotal * devis.remise.valeur) / 100);
  }
  remise = Math.min(remise, sousTotal);

  const total = sousTotal - remise;
  const partAssurance = devis.assurance ? arrondir((total * devis.assurance.taux) / 100) : 0;

  return { lignes, sousTotal, remise, total, partAssurance, resteACharge: total - partAssurance };
}
