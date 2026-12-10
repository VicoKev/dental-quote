import { z } from "zod";
import { Base, Id, Taux } from "./commun";

export const Praticien = z.object({
  id: Id,
  nom: z.string().trim().min(1).max(120),
  titre: z.string().max(80).optional(),
  numeroOrdre: z.string().max(40).optional(),
  /**
   * Signature manuscrite (PNG transparent, recadré). Apposée uniquement sur les
   * devis finalisés. Taille bornée : elle voyage avec le cabinet (sauvegarde, synchronisation).
   */
  signature: z
    .string()
    .startsWith("data:image/png;base64,")
    .max(100_000)
    .optional(),
});
export type Praticien = z.infer<typeof Praticien>;

export const AssuranceCabinet = z.object({
  id: Id,
  nom: z.string().trim().min(1).max(100),
  tauxDefaut: Taux,
});
export type AssuranceCabinet = z.infer<typeof AssuranceCabinet>;

export const Cabinet = Base.extend({
  nom: z.string().trim().min(1).max(120),
  logo: z.string().optional(),
  /** Cachet du cabinet (PNG transparent), apposé avec la signature sur les devis finalisés. */
  cachet: z.string().startsWith("data:image/png;base64,").max(150_000).optional(),
  adresse: z.string().max(300),
  telephones: z.array(z.string().max(30)).max(5),
  email: z.string().max(120).optional(),
  ifu: z.string().max(40).optional(),
  rccm: z.string().max(60).optional(),
  praticiens: z.array(Praticien).max(20),
  modesPaiement: z.array(z.string().trim().min(1).max(60)).max(20),
  assurances: z.array(AssuranceCabinet).max(50),
  conditionsDefaut: z.string().max(2000).optional(),
  purgeJours: z.number().int().min(7).max(3650),
});
export type Cabinet = z.infer<typeof Cabinet>;
