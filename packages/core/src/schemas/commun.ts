import { z } from "zod";
import { estDentValide } from "../dents";

export const MONTANT_MAX = 50_000_000;

export const Id = z.string().min(1);
export const Horodatage = z.string().min(1);

/** Montant entier en FCFA, zéro autorisé (ligne en cours de saisie, acte offert). */
export const Montant = z.number().int().min(0).max(MONTANT_MAX);
/** Montant entier strictement positif en FCFA. */
export const MontantPositif = z.number().int().min(1).max(MONTANT_MAX);
/** Pourcentage de 0 à 100. */
export const Taux = z.number().min(0).max(100);

export const Dent = z
  .number()
  .int()
  .refine(estDentValide, { message: "Numéro de dent invalide (notation FDI)" });

export const Base = z.object({
  id: Id,
  cabinetId: Id,
  updatedAt: Horodatage,
  deletedAt: Horodatage.optional(),
  /** Horloge hybride de la dernière modification (synchronisation) : voir `core/sync`. */
  hlc: z.string().max(80).optional(),
});
