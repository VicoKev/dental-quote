import { type Action, appliquerAction, type Devis } from "@dental-quote/core";
import { create } from "zustand";
import { db } from "@/db";
import { genererId, maintenant } from "@/lib/ids";

const LIMITE_HISTORIQUE = 100;
const DELAI_FUSION_MS = 1200;
const DELAI_SAUVEGARDE_MS = 400;

export type EtatSauvegarde = "enregistre" | "en_attente" | "erreur";

type EtatEditeur = {
  devis: Devis | null;
  /** Indiqué dans l'en-tête de l'éditeur : l'utilisateur sait que rien n'est perdu. */
  sauvegarde: EtatSauvegarde;
  passe: Devis[];
  futur: Devis[];
  erreur: string | null;
  /** Clé de la dernière modification, pour regrouper les frappes successives dans une seule étape d'annulation. */
  derniereCle: { cle: string; instant: number } | null;

  charger: (devis: Devis) => void;
  remplacer: (devis: Devis) => void;
  /**
   * Applique une action. `cleFusion` regroupe les modifications rapides d'un même champ
   * (ex. frappe dans un champ texte) en une seule étape d'annulation.
   */
  dispatch: (action: Action, cleFusion?: string) => boolean;
  /**
   * Applique un lot d'actions (réponse de l'assistant) en une seule étape d'annulation.
   * Les actions refusées par le devis sont renvoyées avec leur motif ; les autres sont gardées.
   */
  appliquerLot: (actions: Action[]) => LotApplique;
  /** Lignes à mettre en évidence après une dictée (ajoutées ou modifiées). */
  surbrillance: string[];
  annuler: () => void;
  retablir: () => void;
};

export type LotApplique = {
  avant: Devis | null;
  appliquees: { action: Action; avant: Devis }[];
  refusees: { action: Action; erreur: string }[];
};

const DUREE_SURBRILLANCE_MS = 2500;
let minuterieSurbrillance: ReturnType<typeof setTimeout> | undefined;

let minuterieSauvegarde: ReturnType<typeof setTimeout> | undefined;
let enAttenteDeSauvegarde: Devis | null = null;

function planifierSauvegarde(devis: Devis) {
  enAttenteDeSauvegarde = devis;
  useEditeur.setState({ sauvegarde: "en_attente" });
  clearTimeout(minuterieSauvegarde);
  minuterieSauvegarde = setTimeout(() => void sauvegarderMaintenant(), DELAI_SAUVEGARDE_MS);
}

/** Enregistre immédiatement la dernière modification en attente (en quittant l'éditeur ou la page). */
export async function sauvegarderMaintenant(): Promise<void> {
  clearTimeout(minuterieSauvegarde);
  const devis = enAttenteDeSauvegarde;
  enAttenteDeSauvegarde = null;
  if (!devis) return;
  try {
    await db.devis.put({ ...devis, updatedAt: maintenant() });
    if (!enAttenteDeSauvegarde) useEditeur.setState({ sauvegarde: "enregistre" });
  } catch {
    // On regarde la modification comme toujours en attente : elle repartira à la prochaine frappe.
    enAttenteDeSauvegarde ??= devis;
    useEditeur.setState({ sauvegarde: "erreur" });
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => void sauvegarderMaintenant());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void sauvegarderMaintenant();
  });
}

export const useEditeur = create<EtatEditeur>((set, get) => ({
  devis: null,
  sauvegarde: "enregistre",
  passe: [],
  futur: [],
  erreur: null,
  derniereCle: null,
  surbrillance: [],

  charger: (devis) =>
    set({ devis, sauvegarde: "enregistre", passe: [], futur: [], erreur: null, derniereCle: null, surbrillance: [] }),

  remplacer: (devis) => {
    set({ devis, passe: [], futur: [], derniereCle: null });
    planifierSauvegarde(devis);
  },

  dispatch: (action, cleFusion) => {
    const { devis, passe, derniereCle } = get();
    if (!devis) return false;

    const resultat = appliquerAction(devis, action, { genererId });
    if (!resultat.ok) {
      set({ erreur: resultat.erreur });
      return false;
    }

    const instant = Date.now();
    const fusionner =
      cleFusion !== undefined &&
      derniereCle?.cle === cleFusion &&
      instant - derniereCle.instant < DELAI_FUSION_MS;

    set({
      devis: resultat.devis,
      passe: fusionner ? passe : [...passe, devis].slice(-LIMITE_HISTORIQUE),
      futur: [],
      erreur: null,
      derniereCle: cleFusion ? { cle: cleFusion, instant } : null,
    });
    planifierSauvegarde(resultat.devis);
    return true;
  },

  appliquerLot: (actions) => {
    const { devis: depart, passe } = get();
    const lot: LotApplique = { avant: depart, appliquees: [], refusees: [] };
    if (!depart) return lot;

    let courant = depart;
    for (const action of actions) {
      const resultat = appliquerAction(courant, action, { genererId });
      if (resultat.ok) {
        lot.appliquees.push({ action, avant: courant });
        courant = resultat.devis;
      } else {
        lot.refusees.push({ action, erreur: resultat.erreur });
      }
    }
    if (lot.appliquees.length === 0) return lot;

    const anciennes = new Map(depart.lignes.map((l) => [l.id, l]));
    const touchees = courant.lignes.filter((l) => anciennes.get(l.id) !== l).map((l) => l.id);
    set({
      devis: courant,
      passe: [...passe, depart].slice(-LIMITE_HISTORIQUE),
      futur: [],
      erreur: null,
      derniereCle: null,
      surbrillance: touchees,
    });
    clearTimeout(minuterieSurbrillance);
    minuterieSurbrillance = setTimeout(() => set({ surbrillance: [] }), DUREE_SURBRILLANCE_MS);
    planifierSauvegarde(courant);
    return lot;
  },

  annuler: () => {
    const { devis, passe, futur } = get();
    const precedent = passe.at(-1);
    if (!devis || !precedent) return;
    set({ devis: precedent, passe: passe.slice(0, -1), futur: [devis, ...futur], derniereCle: null });
    planifierSauvegarde(precedent);
  },

  retablir: () => {
    const { devis, passe, futur } = get();
    const suivant = futur[0];
    if (!devis || !suivant) return;
    set({ devis: suivant, passe: [...passe, devis], futur: futur.slice(1), derniereCle: null });
    planifierSauvegarde(suivant);
  },
}));
