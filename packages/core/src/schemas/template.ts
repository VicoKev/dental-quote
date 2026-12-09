import { z } from "zod";
import { Base } from "./commun";

export const SectionsTemplate = z.object({
  assurance: z.boolean(),
  conditionsPaiement: z.boolean(),
  signature: z.boolean(),
  montantEnLettres: z.boolean(),
});
export type SectionsTemplate = z.infer<typeof SectionsTemplate>;

/** Mise en page du PDF : chaque modèle repose sur l'une d'elles. */
export const Disposition = z.enum(["classique", "moderne", "epuree", "compacte"]);
export type Disposition = z.infer<typeof Disposition>;

export const Template = Base.extend({
  nom: z.string().trim().min(1).max(80),
  /** Absente des données antérieures à la galerie : « classique » par défaut. */
  disposition: Disposition.default("classique"),
  parDefaut: z.boolean(),
  sections: SectionsTemplate,
  validiteJours: z.number().int().min(1).max(365),
  couleur: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Couleur hexadécimale attendue (#RRGGBB)"),
  positionLogo: z.enum(["gauche", "centre", "droite"]),
  piedDePage: z.string().max(500).optional(),
});
export type Template = z.infer<typeof Template>;
