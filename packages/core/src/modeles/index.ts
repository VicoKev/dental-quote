import type { Cabinet } from "../schemas/cabinet";
import type { Devis } from "../schemas/devis";
import type { Disposition, Template } from "../schemas/template";

export type InfoDisposition = {
  disposition: Disposition;
  nom: string;
  description: string;
  /** Réglages proposés à la création du modèle livré avec l'application. */
  couleur: string;
  sections: Template["sections"];
};

/** Les mises en page disponibles, dans l'ordre d'affichage de la galerie. */
export const DISPOSITIONS: readonly InfoDisposition[] = [
  {
    disposition: "classique",
    nom: "Classique",
    description: "Sobre et familier, proche du devis papier traditionnel.",
    couleur: "#0e7490",
    sections: { assurance: true, conditionsPaiement: true, signature: true, montantEnLettres: true },
  },
  {
    disposition: "moderne",
    nom: "Moderne",
    description: "Bandeau de couleur, tableau contrasté, total mis en avant.",
    couleur: "#1d4ed8",
    sections: { assurance: true, conditionsPaiement: true, signature: true, montantEnLettres: true },
  },
  {
    disposition: "epuree",
    nom: "Épurée",
    description: "Beaucoup de blanc, filets fins, la couleur en simple accent.",
    couleur: "#0f766e",
    sections: { assurance: true, conditionsPaiement: false, signature: true, montantEnLettres: true },
  },
  {
    disposition: "compacte",
    nom: "Compacte",
    description: "Dense et quadrillée : idéale pour les plans de traitement longs.",
    couleur: "#334155",
    sections: { assurance: true, conditionsPaiement: true, signature: true, montantEnLettres: true },
  },
];

export function infoDisposition(d: Disposition): InfoDisposition {
  return DISPOSITIONS.find((x) => x.disposition === d) ?? DISPOSITIONS[0]!;
}

/** Les modèles livrés avec l'application : un par mise en page, « Classique » par défaut. */
export function modelesInitiaux(ctx: {
  cabinetId: string;
  maintenant: string;
  genererId: () => string;
}): Template[] {
  return DISPOSITIONS.map((d, i) => ({
    id: ctx.genererId(),
    cabinetId: ctx.cabinetId,
    updatedAt: ctx.maintenant,
    nom: d.nom,
    disposition: d.disposition,
    parDefaut: i === 0,
    sections: { ...d.sections },
    validiteJours: 30,
    couleur: d.couleur,
    positionLogo: "gauche",
  }));
}

/**
 * Devis fictif servant aux miniatures de la galerie : assez de contenu pour
 * montrer chaque bloc (remise, assurance, montant en lettres).
 */
export function devisExemple(ctx: { cabinetId: string; templateId: string; maintenant: string }): Devis {
  return {
    id: "exemple",
    cabinetId: ctx.cabinetId,
    updatedAt: ctx.maintenant,
    deviceId: "exemple",
    templateId: ctx.templateId,
    statut: "brouillon",
    creeLe: ctx.maintenant,
    validiteJours: 30,
    patient: { nom: "Patient Exemple", telephone: "01 00 00 00 00", age: 42 },
    lignes: [
      { id: "l1", dents: [], designation: "Consultation et bilan", quantite: 1, prixUnitaire: 5000 },
      { id: "l2", dents: [36], designation: "Extraction", quantite: 1, prixUnitaire: 15000 },
      { id: "l3", dents: [11, 21], designation: "Composite antérieur", quantite: 2, prixUnitaire: 20000 },
      { id: "l4", dents: [], designation: "Détartrage complet", quantite: 1, prixUnitaire: 25000 },
      { id: "l5", dents: [46], designation: "Couronne céramo-métallique", quantite: 1, prixUnitaire: 150000 },
    ],
    remise: { type: "pourcentage", valeur: 5 },
    assurance: { nom: "Mutuelle Exemple", taux: 70 },
  };
}

/**
 * Cabinet entièrement fictif pour la page de présentation : on n'y montre jamais
 * les données (ni le logo) du cabinet de l'utilisateur. `logo` est fourni par l'appli.
 */
export function cabinetDemonstration(ctx: { maintenant: string; logo?: string }): Cabinet {
  return {
    id: "demonstration",
    cabinetId: "demonstration",
    updatedAt: ctx.maintenant,
    nom: "Cabinet dentaire Exemple",
    logo: ctx.logo,
    adresse: "Quartier Exemple, Cotonou",
    telephones: ["01 00 00 00 00"],
    email: "contact@exemple.bj",
    praticiens: [{ id: "p1", nom: "A. Exemple", titre: "Dr" }],
    modesPaiement: ["Espèces", "Mobile Money"],
    assurances: [],
    conditionsDefaut: "Acompte de 50 % au début du traitement.",
    purgeJours: 90,
  };
}
