import {
  type Action,
  type ActionRejetee,
  type Correspondances,
  type Devis,
  decrireAction,
  separerReponseIA,
  validerActionsIA,
} from "@dental-quote/core";
import type { ReponseIA } from "./client";

export type ReponsePreparee = {
  actions: Action[];
  questions: string[];
  rejetees: ActionRejetee[];
};

/** Résout les références (L1, M1…), revalide, puis sépare les modifications des questions. */
export function preparerReponse(reponse: ReponseIA, correspondances: Correspondances): ReponsePreparee {
  const { actions, rejetees } = validerActionsIA(reponse.actions, correspondances);
  const separees = separerReponseIA(actions);
  return {
    actions: separees.actions,
    questions: separees.questions.map((q) => q.question),
    rejetees: [...reponse.rejetees, ...rejetees],
  };
}

/** Récapitulatif lisible des modifications appliquées, chacune décrite dans l'état où elle s'est appliquée. */
export function recapituler(appliquees: { action: Action; avant: Devis }[], nomsModeles: Record<string, string>): string[] {
  return appliquees.map(({ action, avant }) => decrireAction(action, avant, nomsModeles));
}
