import { beforeEach, describe, expect, it } from "vitest";
import { appliquerAction, appliquerActions, separerReponseIA, type Contexte } from ".";
import { creerDevis, dupliquerDevis, finaliserDevis } from "../devis";
import { ActionIA, type Action } from "../schemas/actions";
import type { Devis } from "../schemas/devis";
import { modelesInitiaux } from "../modeles";

const FIGE = {
  template: modelesInitiaux({ cabinetId: "c", maintenant: "2026-12-06T10:00:00.000Z", genererId: () => "t" })[0]!,
  cabinet: {
    id: "c",
    cabinetId: "c",
    updatedAt: "2026-12-06T10:00:00.000Z",
    nom: "Cabinet",
    adresse: "",
    telephones: [],
    praticiens: [],
    modesPaiement: [],
    assurances: [],
    purgeJours: 90,
  },
};

let compteur = 0;
const ctx: Contexte = { genererId: () => `id-${++compteur}` };

function nouveauDevis(): Devis {
  return creerDevis({
    id: "devis-1",
    cabinetId: "cab-1",
    deviceId: "app-1",
    templateId: "tpl-1",
    validiteJours: 30,
    maintenant: "2026-12-06T10:00:00.000Z",
  });
}

function appliquer(devis: Devis, action: Action): Devis {
  const r = appliquerAction(devis, action, ctx);
  if (!r.ok) throw new Error(r.erreur);
  return r.devis;
}

beforeEach(() => {
  compteur = 0;
});

describe("appliquerAction", () => {
  it("ne modifie jamais le devis d'origine", () => {
    const d = nouveauDevis();
    const copie = JSON.parse(JSON.stringify(d)) as Devis;
    appliquer(d, { type: "ajouter_ligne", designation: "Détartrage", prixUnitaire: 15000 });
    expect(d).toEqual(copie);
  });

  it("définit le patient par fusion", () => {
    let d = appliquer(nouveauDevis(), { type: "definir_patient", patient: { nom: "Mme Adjovi" } });
    d = appliquer(d, { type: "definir_patient", patient: { age: 42 } });
    expect(d.patient).toEqual({ nom: "Mme Adjovi", age: 42 });
  });

  it("ajoute une ligne avec valeurs par défaut", () => {
    const d = appliquer(nouveauDevis(), {
      type: "ajouter_ligne",
      designation: "Extraction",
      prixUnitaire: 25000,
      dents: [36],
    });
    expect(d.lignes).toEqual([
      { id: "id-1", dents: [36], designation: "Extraction", quantite: 1, prixUnitaire: 25000 },
    ]);
  });

  it("modifie, déplace et supprime une ligne", () => {
    let d = nouveauDevis();
    d = appliquer(d, { type: "ajouter_ligne", designation: "A", prixUnitaire: 1000 });
    d = appliquer(d, { type: "ajouter_ligne", designation: "B", prixUnitaire: 2000 });
    d = appliquer(d, { type: "modifier_ligne", ligneId: "id-1", modifications: { prixUnitaire: 3000 } });
    expect(d.lignes[0]!.prixUnitaire).toBe(3000);

    d = appliquer(d, { type: "deplacer_ligne", ligneId: "id-2", position: 0 });
    expect(d.lignes.map((l) => l.designation)).toEqual(["B", "A"]);

    d = appliquer(d, { type: "supprimer_ligne", ligneId: "id-1" });
    expect(d.lignes.map((l) => l.designation)).toEqual(["B"]);
  });

  it("une modification ne remplace pas les champs absents", () => {
    let d = appliquer(nouveauDevis(), { type: "ajouter_ligne", designation: "A", prixUnitaire: 1000, dents: [11] });
    d = appliquer(d, { type: "modifier_ligne", ligneId: "id-1", modifications: { quantite: 2 } });
    expect(d.lignes[0]).toMatchObject({ designation: "A", prixUnitaire: 1000, dents: [11], quantite: 2 });
  });

  it("refuse une ligne inexistante", () => {
    const r = appliquerAction(nouveauDevis(), { type: "supprimer_ligne", ligneId: "inconnue" }, ctx);
    expect(r).toEqual({ ok: false, erreur: "Ligne introuvable." });
  });

  it("définit puis retire remise et assurance", () => {
    let d = nouveauDevis();
    d = appliquer(d, { type: "definir_remise", remise: { type: "pourcentage", valeur: 10 } });
    d = appliquer(d, { type: "definir_assurance", assurance: { nom: "NSIA", taux: 80 } });
    expect(d.remise).toEqual({ type: "pourcentage", valeur: 10 });
    expect(d.assurance).toEqual({ nom: "NSIA", taux: 80 });
    d = appliquer(d, { type: "retirer_remise" });
    d = appliquer(d, { type: "retirer_assurance" });
    expect("remise" in d).toBe(false);
    expect("assurance" in d).toBe(false);
  });

  it("ajoute des notes à la suite", () => {
    let d = appliquer(nouveauDevis(), { type: "ajouter_note", texte: "Paiement en 3 fois" });
    d = appliquer(d, { type: "ajouter_note", texte: "Acompte de 50 %" });
    expect(d.notes).toBe("Paiement en 3 fois\nAcompte de 50 %");
  });

  it("refuse toute modification d'un devis finalisé", () => {
    let d = appliquer(nouveauDevis(), { type: "definir_patient", patient: { nom: "M. Houngbo" } });
    d = appliquer(d, { type: "ajouter_ligne", designation: "Couronne", prixUnitaire: 120000 });
    const f = finaliserDevis(d, { numero: "DEV-2026-A-0001", maintenant: "2026-12-06T11:00:00.000Z", ...FIGE });
    expect(f.ok).toBe(true);
    if (!f.ok) return;
    const r = appliquerAction(f.devis, { type: "retirer_remise" }, ctx);
    expect(r.ok).toBe(false);
  });
});

describe("appliquerActions (provenance inconnue)", () => {
  it("rejette les actions invalides et applique les autres", () => {
    const bilan = appliquerActions(
      nouveauDevis(),
      [
        { type: "ajouter_ligne", designation: "Extraction", prixUnitaire: 25000, dents: [36] },
        { type: "ajouter_ligne", designation: "Mauvaise dent", prixUnitaire: 1000, dents: [19] },
        { type: "action_inconnue" },
        { type: "supprimer_ligne", ligneId: "absente" },
        { type: "ajouter_ligne", designation: "Détartrage", prixUnitaire: 15000 },
      ],
      ctx,
    );
    expect(bilan.devis.lignes.map((l) => l.designation)).toEqual(["Extraction", "Détartrage"]);
    expect(bilan.appliquees).toHaveLength(2);
    expect(bilan.rejetees).toHaveLength(3);
  });
});

describe("actions IA", () => {
  it("l'IA ne peut pas ajouter une ligne sans montant ni désignation", () => {
    expect(ActionIA.safeParse({ type: "ajouter_ligne", designation: "Extraction", prixUnitaire: 0 }).success).toBe(false);
    expect(ActionIA.safeParse({ type: "ajouter_ligne", designation: " ", prixUnitaire: 1000 }).success).toBe(false);
    expect(ActionIA.safeParse({ type: "ajouter_ligne", designation: "Extraction", prixUnitaire: 25000.5 }).success).toBe(false);
    expect(ActionIA.safeParse({ type: "ajouter_ligne", designation: "Extraction", prixUnitaire: 25000 }).success).toBe(true);
  });

  it("sépare les questions des actions", () => {
    const { actions, questions } = separerReponseIA([
      { type: "ajouter_ligne", designation: "Détartrage", prixUnitaire: 15000 },
      { type: "demander_precision", question: "La 36 ou la 46 ?" },
    ]);
    expect(actions).toHaveLength(1);
    expect(questions).toEqual([{ type: "demander_precision", question: "La 36 ou la 46 ?" }]);
  });
});

describe("cycle de vie du devis", () => {
  it("refuse de finaliser un devis incomplet", () => {
    const f = finaliserDevis(nouveauDevis(), { numero: "DEV-2026-A-0001", maintenant: "x", ...FIGE });
    expect(f).toEqual({
      ok: false,
      problemes: ["Le nom du patient est requis.", "Le devis doit contenir au moins un acte."],
    });
  });

  it("duplique un devis finalisé en brouillon modifiable", () => {
    let d = appliquer(nouveauDevis(), { type: "definir_patient", patient: { nom: "M. Houngbo" } });
    d = appliquer(d, { type: "ajouter_ligne", designation: "Couronne", prixUnitaire: 120000 });
    const f = finaliserDevis(d, { numero: "DEV-2026-A-0001", maintenant: "2026-12-06T11:00:00.000Z", ...FIGE });
    if (!f.ok) throw new Error("devrait être finalisable");

    const copie = dupliquerDevis(f.devis, {
      id: "devis-2",
      deviceId: "app-1",
      maintenant: "2026-12-07T09:00:00.000Z",
      genererId: ctx.genererId,
    });
    expect(copie).toMatchObject({ id: "devis-2", statut: "brouillon", patient: { nom: "M. Houngbo" } });
    expect(copie.numero).toBeUndefined();
    expect(copie.finaliseLe).toBeUndefined();
    expect(copie.lignes[0]!.id).not.toBe(d.lignes[0]!.id);
    expect(appliquerAction(copie, { type: "retirer_remise" }, ctx).ok).toBe(true);
  });
});
