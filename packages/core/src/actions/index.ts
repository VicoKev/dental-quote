import { Action } from "../schemas/actions";
import type { ActionIA, DemanderPrecision } from "../schemas/actions";
import type { Devis, Ligne } from "../schemas/devis";

export type Contexte = {
  /** Génère un identifiant unique (UUID v7 en production, déterministe en test). */
  genererId: () => string;
};

export type Resultat = { ok: true; devis: Devis } | { ok: false; erreur: string };

const echec = (erreur: string): Resultat => ({ ok: false, erreur });
const succes = (devis: Devis): Resultat => ({ ok: true, devis });

function trouverLigne(devis: Devis, ligneId: string): number {
  return devis.lignes.findIndex((l) => l.id === ligneId);
}

/**
 * Applique une action à un devis et renvoie un nouveau devis (fonction pure,
 * le devis d'origine n'est jamais modifié).
 * `updatedAt` n'est pas touché : c'est à l'appelant de l'horodater.
 */
export function appliquerAction(devis: Devis, action: Action, ctx: Contexte): Resultat {
  if (devis.statut === "finalise") {
    return echec("Ce devis est finalisé : dupliquez-le pour le modifier.");
  }

  switch (action.type) {
    case "definir_patient": {
      const patient = { ...devis.patient };
      for (const [cle, valeur] of Object.entries(action.patient)) {
        if (valeur !== undefined) Object.assign(patient, { [cle]: valeur });
      }
      return succes({ ...devis, patient });
    }

    case "ajouter_ligne": {
      const ligne: Ligne = {
        id: ctx.genererId(),
        dents: action.dents ?? [],
        designation: action.designation,
        quantite: action.quantite ?? 1,
        prixUnitaire: action.prixUnitaire,
      };
      return succes({ ...devis, lignes: [...devis.lignes, ligne] });
    }

    case "modifier_ligne": {
      const i = trouverLigne(devis, action.ligneId);
      if (i < 0) return echec("Ligne introuvable.");
      const lignes = [...devis.lignes];
      const modifs = Object.fromEntries(
        Object.entries(action.modifications).filter(([, v]) => v !== undefined),
      );
      lignes[i] = { ...lignes[i]!, ...modifs };
      return succes({ ...devis, lignes });
    }

    case "supprimer_ligne": {
      if (trouverLigne(devis, action.ligneId) < 0) return echec("Ligne introuvable.");
      return succes({ ...devis, lignes: devis.lignes.filter((l) => l.id !== action.ligneId) });
    }

    case "deplacer_ligne": {
      const i = trouverLigne(devis, action.ligneId);
      if (i < 0) return echec("Ligne introuvable.");
      const lignes = [...devis.lignes];
      const [ligne] = lignes.splice(i, 1);
      lignes.splice(Math.min(action.position, lignes.length), 0, ligne!);
      return succes({ ...devis, lignes });
    }

    case "definir_remise":
      return succes({ ...devis, remise: action.remise });

    case "retirer_remise": {
      const { remise: _, ...reste } = devis;
      return succes(reste);
    }

    case "definir_assurance":
      return succes({ ...devis, assurance: action.assurance });

    case "retirer_assurance": {
      const { assurance: _, ...reste } = devis;
      return succes(reste);
    }

    case "ajouter_note": {
      const notes = devis.notes ? `${devis.notes}\n${action.texte}` : action.texte;
      return succes({ ...devis, notes });
    }

    case "definir_notes":
      return succes({ ...devis, notes: action.notes });

    case "changer_template":
      return succes({ ...devis, templateId: action.templateId });

    case "definir_praticien": {
      if (action.praticienId === null) {
        const { praticienId: _, ...reste } = devis;
        return succes(reste);
      }
      return succes({ ...devis, praticienId: action.praticienId });
    }

    case "definir_validite":
      return succes({ ...devis, validiteJours: action.jours });
  }
}

export type BilanActions = {
  devis: Devis;
  appliquees: Action[];
  rejetees: { action: unknown; erreur: string }[];
};

/**
 * Valide puis applique une liste d'actions de provenance inconnue (ex. IA).
 * Une action invalide est rejetée ; les suivantes sont tout de même appliquées.
 */
export function appliquerActions(devis: Devis, actions: unknown[], ctx: Contexte): BilanActions {
  const bilan: BilanActions = { devis, appliquees: [], rejetees: [] };

  for (const brute of actions) {
    const analyse = Action.safeParse(brute);
    if (!analyse.success) {
      bilan.rejetees.push({
        action: brute,
        erreur: analyse.error.issues.map((i) => i.message).join(" ; "),
      });
      continue;
    }
    const resultat = appliquerAction(bilan.devis, analyse.data, ctx);
    if (resultat.ok) {
      bilan.devis = resultat.devis;
      bilan.appliquees.push(analyse.data);
    } else {
      bilan.rejetees.push({ action: brute, erreur: resultat.erreur });
    }
  }
  return bilan;
}

/** Sépare les questions de l'IA des actions à appliquer au devis. */
export function separerReponseIA(actions: ActionIA[]): {
  actions: Action[];
  questions: DemanderPrecision[];
} {
  const questions: DemanderPrecision[] = [];
  const modifs: Action[] = [];
  for (const a of actions) {
    if (a.type === "demander_precision") questions.push(a);
    else modifs.push(a);
  }
  return { actions: modifs, questions };
}
