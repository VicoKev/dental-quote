import { z } from "zod";
import { Dent, Id, MontantPositif, Montant } from "./commun";
import { AssuranceDevis, Patient, Remise } from "./devis";

/**
 * Actions de modification d'un devis.
 * Le mode manuel et l'assistant IA produisent tous deux ces actions,
 * appliquées par `appliquerAction`.
 */

const ChampsLigne = {
  designation: z.string().max(200),
  prixUnitaire: Montant,
  dents: z.array(Dent).max(32),
  quantite: z.number().int().min(1).max(99),
};

export const DefinirPatient = z.object({
  type: z.literal("definir_patient"),
  patient: Patient.partial().refine((p) => Object.keys(p).length > 0, {
    message: "Au moins un champ du patient est requis",
  }),
});

export const AjouterLigne = z.object({
  type: z.literal("ajouter_ligne"),
  designation: ChampsLigne.designation,
  prixUnitaire: ChampsLigne.prixUnitaire,
  dents: ChampsLigne.dents.optional(),
  quantite: ChampsLigne.quantite.optional(),
});

export const ModifierLigne = z.object({
  type: z.literal("modifier_ligne"),
  ligneId: Id,
  modifications: z
    .object({
      designation: ChampsLigne.designation.optional(),
      prixUnitaire: ChampsLigne.prixUnitaire.optional(),
      dents: ChampsLigne.dents.optional(),
      quantite: ChampsLigne.quantite.optional(),
    })
    .refine((m) => Object.values(m).some((v) => v !== undefined), {
      message: "Au moins une modification est requise",
    }),
});

export const SupprimerLigne = z.object({ type: z.literal("supprimer_ligne"), ligneId: Id });

export const DeplacerLigne = z.object({
  type: z.literal("deplacer_ligne"),
  ligneId: Id,
  position: z.number().int().min(0),
});

export const DefinirRemise = z.object({ type: z.literal("definir_remise"), remise: Remise });
export const RetirerRemise = z.object({ type: z.literal("retirer_remise") });

export const DefinirAssurance = z.object({
  type: z.literal("definir_assurance"),
  assurance: AssuranceDevis,
});
export const RetirerAssurance = z.object({ type: z.literal("retirer_assurance") });

export const AjouterNote = z.object({
  type: z.literal("ajouter_note"),
  texte: z.string().trim().min(1).max(500),
});
export const DefinirNotes = z.object({ type: z.literal("definir_notes"), notes: z.string().max(2000) });

export const ChangerTemplate = z.object({ type: z.literal("changer_template"), templateId: Id });
export const DefinirPraticien = z.object({
  type: z.literal("definir_praticien"),
  praticienId: Id.nullable(),
});
export const DefinirValidite = z.object({
  type: z.literal("definir_validite"),
  jours: z.number().int().min(1).max(365),
});

export const Action = z.discriminatedUnion("type", [
  DefinirPatient,
  AjouterLigne,
  ModifierLigne,
  SupprimerLigne,
  DeplacerLigne,
  DefinirRemise,
  RetirerRemise,
  DefinirAssurance,
  RetirerAssurance,
  AjouterNote,
  DefinirNotes,
  ChangerTemplate,
  DefinirPraticien,
  DefinirValidite,
]);
export type Action = z.infer<typeof Action>;
export type TypeAction = Action["type"];

/* ------------------------------------------------------------------ */
/* Actions autorisées pour l'assistant IA (règles plus strictes)       */
/* ------------------------------------------------------------------ */

const DesignationIA = z.string().trim().min(1).max(200);

export const AjouterLigneIA = AjouterLigne.extend({
  designation: DesignationIA,
  prixUnitaire: MontantPositif,
});

export const ModifierLigneIA = ModifierLigne.extend({
  modifications: z
    .object({
      designation: DesignationIA.optional(),
      prixUnitaire: MontantPositif.optional(),
      dents: ChampsLigne.dents.optional(),
      quantite: ChampsLigne.quantite.optional(),
    })
    .refine((m) => Object.values(m).some((v) => v !== undefined), {
      message: "Au moins une modification est requise",
    }),
});

/** L'IA ne peut pas modifier un devis : elle pose une question à l'utilisateur. */
export const DemanderPrecision = z.object({
  type: z.literal("demander_precision"),
  question: z.string().trim().min(1).max(300),
});
export type DemanderPrecision = z.infer<typeof DemanderPrecision>;

/** L'IA doit toujours nommer l'assurance. */
export const DefinirAssuranceIA = DefinirAssurance.extend({
  assurance: AssuranceDevis.extend({ nom: z.string().trim().min(1).max(100) }),
});

export const ActionIA = z.discriminatedUnion("type", [
  DefinirPatient,
  AjouterLigneIA,
  ModifierLigneIA,
  SupprimerLigne,
  DefinirRemise,
  RetirerRemise,
  DefinirAssuranceIA,
  RetirerAssurance,
  AjouterNote,
  ChangerTemplate,
  DemanderPrecision,
]);
export type ActionIA = z.infer<typeof ActionIA>;
