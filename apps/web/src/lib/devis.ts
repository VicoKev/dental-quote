import { notifier } from "@/components/notifications";
import { db } from "@/db";
import { maintenant } from "@/lib/ids";

/**
 * Suppression immédiate (logique) avec possibilité d'annuler : pas de fenêtre
 * de confirmation qui interrompt, et aucune perte en cas d'erreur de doigt.
 */
export async function supprimerDevis(id: string): Promise<void> {
  const d = await db.devis.get(id);
  if (!d) return;
  const t = maintenant();
  await db.devis.put({ ...d, deletedAt: t, updatedAt: t });
  notifier(`Devis ${d.numero ?? "brouillon"}${d.patient.nom ? ` de ${d.patient.nom}` : ""} supprimé`, {
    action: {
      libelle: "Annuler",
      onClick: () => {
        const { deletedAt: _, ...restaure } = d;
        void db.devis.put({ ...restaure, updatedAt: maintenant() });
      },
    },
  });
}
