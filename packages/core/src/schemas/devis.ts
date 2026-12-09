import { z } from "zod";
import { Cabinet } from "./cabinet";
import { Template } from "./template";
import { Base, Dent, Horodatage, Id, Montant, Taux } from "./commun";

export const Ligne = z.object({
  id: Id,
  dents: z.array(Dent).max(32),
  designation: z.string().max(200),
  quantite: z.number().int().min(1).max(99),
  prixUnitaire: Montant,
});
export type Ligne = z.infer<typeof Ligne>;

export const Remise = z.discriminatedUnion("type", [
  z.object({ type: z.literal("montant"), valeur: Montant }),
  z.object({ type: z.literal("pourcentage"), valeur: Taux }),
]);
export type Remise = z.infer<typeof Remise>;

export const AssuranceDevis = z.object({
  assuranceId: Id.optional(),
  /** Peut être vide pendant la saisie ; exigé à la finalisation. */
  nom: z.string().max(100),
  taux: Taux,
});
export type AssuranceDevis = z.infer<typeof AssuranceDevis>;

export const Patient = z.object({
  nom: z.string().max(120),
  telephone: z.string().max(30).optional(),
  age: z.number().int().min(0).max(130).optional(),
});
export type Patient = z.infer<typeof Patient>;

export const StatutDevis = z.enum(["brouillon", "finalise"]);
export type StatutDevis = z.infer<typeof StatutDevis>;

export const Devis = Base.extend({
  numero: z.string().optional(),
  deviceId: Id,
  templateId: Id,
  praticienId: Id.optional(),
  statut: StatutDevis,
  creeLe: Horodatage,
  finaliseLe: Horodatage.optional(),
  validiteJours: z.number().int().min(1).max(365),
  patient: Patient,
  lignes: z.array(Ligne).max(100),
  remise: Remise.optional(),
  assurance: AssuranceDevis.optional(),
  notes: z.string().max(2000).optional(),
  /**
   * Copie du modèle et du cabinet prise à la finalisation : le document remis
   * au patient reste identique même si le modèle ou le cabinet changent ensuite.
   */
  fige: z.object({ template: Template, cabinet: Cabinet }).optional(),
});
export type Devis = z.infer<typeof Devis>;
