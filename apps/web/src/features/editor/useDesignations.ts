import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/db";

/** Désignations déjà utilisées dans le cabinet, les plus fréquentes d'abord (aucun prix). */
export function useDesignations(): string[] {
  return (
    useLiveQuery(async () => {
      const compte = new Map<string, number>();
      await db.devis.each((d) => {
        if (d.deletedAt) return;
        for (const l of d.lignes) {
          const nom = l.designation.trim();
          if (nom) compte.set(nom, (compte.get(nom) ?? 0) + 1);
        }
      });
      return [...compte.entries()].toSorted((a, b) => b[1] - a[1]).map(([nom]) => nom);
    }, []) ?? []
  );
}
