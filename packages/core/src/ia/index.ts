import { z } from "zod";
import { calculerTotaux } from "../calculs";
import { formaterMontant } from "../format";
import { type Action, ActionIA, type DemanderPrecision } from "../schemas/actions";
import type { Cabinet } from "../schemas/cabinet";
import type { Devis } from "../schemas/devis";
import type { Template } from "../schemas/template";

/* ------------------------------------------------------------------ */
/* État du devis envoyé à l'IA                                          */
/* ------------------------------------------------------------------ */

/**
 * Ce que l'IA voit du devis : le strict nécessaire pour comprendre la demande.
 * Les lignes et les modèles sont désignés par des références courtes (L1, M1…) :
 * l'IA se trompe moins qu'avec des identifiants longs, et ceux-ci restent côté appli.
 */
export const EtatDevisIA = z.object({
  patient: z.object({ nom: z.string(), telephone: z.string().optional(), age: z.number().optional() }),
  lignes: z.array(
    z.object({
      ref: z.string(),
      dents: z.array(z.number()),
      designation: z.string(),
      quantite: z.number(),
      prixUnitaire: z.number(),
    }),
  ),
  remise: z.object({ type: z.enum(["montant", "pourcentage"]), valeur: z.number() }).optional(),
  assurance: z.object({ nom: z.string(), taux: z.number() }).optional(),
  assurancesCabinet: z.array(z.object({ nom: z.string(), taux: z.number() })),
  modeles: z.array(z.object({ ref: z.string(), nom: z.string() })),
  total: z.number(),
});
export type EtatDevisIA = z.infer<typeof EtatDevisIA>;

/** Correspondance référence courte → identifiant réel, gardée par l'appli. */
export type Correspondances = { lignes: Record<string, string>; modeles: Record<string, string> };

export function etatPourIA(
  devis: Devis,
  cabinet: Pick<Cabinet, "assurances">,
  templates: Pick<Template, "id" | "nom">[],
): { etat: EtatDevisIA; correspondances: Correspondances } {
  const correspondances: Correspondances = { lignes: {}, modeles: {} };
  const lignes = devis.lignes.map((l, i) => {
    const ref = `L${i + 1}`;
    correspondances.lignes[ref] = l.id;
    return { ref, dents: l.dents, designation: l.designation, quantite: l.quantite, prixUnitaire: l.prixUnitaire };
  });
  const modeles = templates.map((t, i) => {
    const ref = `M${i + 1}`;
    correspondances.modeles[ref] = t.id;
    return { ref, nom: t.nom };
  });
  return {
    etat: {
      patient: devis.patient,
      lignes,
      remise: devis.remise,
      assurance: devis.assurance ? { nom: devis.assurance.nom, taux: devis.assurance.taux } : undefined,
      assurancesCabinet: cabinet.assurances.map((a) => ({ nom: a.nom, taux: a.tauxDefaut })),
      modeles,
      total: calculerTotaux(devis).total,
    },
    correspondances,
  };
}

/* ------------------------------------------------------------------ */
/* Réponse de l'IA                                                      */
/* ------------------------------------------------------------------ */

/** Forme attendue de la réponse brute du modèle (les actions sont validées une par une ensuite). */
export const ReponseBruteIA = z.object({
  transcription: z.string().default(""),
  message: z.string().default(""),
  actions: z.array(z.unknown()).default([]),
});

export type ActionRejetee = { action: unknown; erreur: string };

/**
 * Remplace les références courtes par les identifiants réels, puis valide chaque
 * action avec le schéma strict de l'IA. Une action invalide est écartée et
 * signalée ; les autres sont gardées.
 */
export function validerActionsIA(
  brutes: unknown[],
  correspondances: Correspondances,
): { actions: ActionIA[]; rejetees: ActionRejetee[] } {
  const actions: ActionIA[] = [];
  const rejetees: ActionRejetee[] = [];
  for (const brute of brutes) {
    const resolue = resoudreReferences(brute, correspondances);
    if (typeof resolue === "string") {
      rejetees.push({ action: brute, erreur: resolue });
      continue;
    }
    const analyse = ActionIA.safeParse(resolue);
    if (analyse.success) actions.push(analyse.data);
    else rejetees.push({ action: brute, erreur: analyse.error.issues.map((i) => `${i.path.join(".")} : ${i.message}`).join(" ; ") });
  }
  return { actions, rejetees };
}

function resoudreReferences(brute: unknown, c: Correspondances): unknown {
  if (!brute || typeof brute !== "object") return brute;
  const a = { ...(brute as Record<string, unknown>) };
  if (typeof a.ligneId === "string") {
    const id = c.lignes[a.ligneId.trim().toUpperCase()];
    if (!id) return `Acte inconnu : ${a.ligneId}`;
    a.ligneId = id;
  }
  if (typeof a.templateId === "string") {
    const id = c.modeles[a.templateId.trim().toUpperCase()];
    if (!id) return `Modèle inconnu : ${a.templateId}`;
    a.templateId = id;
  }
  return a;
}

/* ------------------------------------------------------------------ */
/* Description en français (récapitulatif affiché après une dictée)    */
/* ------------------------------------------------------------------ */

function nomLigne(devis: Devis, ligneId: string): string {
  const i = devis.lignes.findIndex((l) => l.id === ligneId);
  const l = devis.lignes[i];
  if (!l) return "un acte";
  return `l'acte ${i + 1}${l.designation ? ` (${l.designation})` : ""}`;
}

const dentsTexte = (dents?: number[]) =>
  dents && dents.length > 0 ? ` — dent${dents.length > 1 ? "s" : ""} ${dents.join(", ")}` : "";

/** Phrase courte décrivant une action, pour le récapitulatif de l'assistant. */
export function decrireAction(action: Action | DemanderPrecision, avant: Devis, nomsModeles: Record<string, string> = {}): string {
  switch (action.type) {
    case "definir_patient": {
      const p = action.patient;
      const champs = [p.nom && `nom « ${p.nom} »`, p.telephone && `téléphone ${p.telephone}`, p.age !== undefined && `${p.age} ans`];
      return `Patient : ${champs.filter(Boolean).join(", ")}`;
    }
    case "ajouter_ligne": {
      const q = action.quantite && action.quantite > 1 ? `${action.quantite} × ` : "";
      return `Ajout : ${action.designation}${dentsTexte(action.dents)} — ${q}${formaterMontant(action.prixUnitaire)}`;
    }
    case "modifier_ligne": {
      const m = action.modifications;
      const changements = [
        m.designation !== undefined && `désignation « ${m.designation} »`,
        m.dents !== undefined && `dents ${m.dents.join(", ") || "aucune"}`,
        m.quantite !== undefined && `quantité ${m.quantite}`,
        m.prixUnitaire !== undefined && `prix ${formaterMontant(m.prixUnitaire)}`,
      ];
      return `Modification de ${nomLigne(avant, action.ligneId)} : ${changements.filter(Boolean).join(", ")}`;
    }
    case "supprimer_ligne":
      return `Suppression de ${nomLigne(avant, action.ligneId)}`;
    case "deplacer_ligne":
      return `Déplacement de ${nomLigne(avant, action.ligneId)}`;
    case "definir_remise":
      return `Remise de ${action.remise.type === "pourcentage" ? `${action.remise.valeur} %` : formaterMontant(action.remise.valeur)}`;
    case "retirer_remise":
      return "Remise retirée";
    case "definir_assurance":
      return `Assurance ${action.assurance.nom} — ${action.assurance.taux} % pris en charge`;
    case "retirer_assurance":
      return "Assurance retirée";
    case "ajouter_note":
      return `Note ajoutée : « ${action.texte} »`;
    case "definir_notes":
      return "Note modifiée";
    case "changer_template":
      return `Modèle : ${nomsModeles[action.templateId] ?? "changé"}`;
    case "definir_praticien":
      return "Praticien modifié";
    case "definir_validite":
      return `Validité : ${action.jours} jours`;
    case "demander_precision":
      return action.question;
  }
}
