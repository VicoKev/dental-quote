import { describe, expect, it } from "vitest";
import { Devis } from "../schemas/devis";
import { modelesInitiaux } from "../modeles";
import type { Cabinet } from "../schemas/cabinet";
import { Action, ActionIA } from "../schemas/actions";
import { creerDevis, dupliquerDevis, finaliserDevis, praticienParDefaut, verifierFinalisable } from ".";

const maintenant = "2026-12-07T10:00:00.000Z";
const [template] = modelesInitiaux({ cabinetId: "c1", maintenant, genererId: () => "t1" });
const cabinet: Cabinet = {
  id: "c1",
  cabinetId: "c1",
  updatedAt: maintenant,
  nom: "Cabinet test",
  adresse: "Cotonou",
  telephones: [],
  praticiens: [],
  modesPaiement: [],
  assurances: [],
  purgeJours: 90,
};

function brouillon(): Devis {
  const d = creerDevis({ id: "d1", cabinetId: "c1", deviceId: "a1", templateId: "t1", validiteJours: 30, maintenant });
  return {
    ...d,
    patient: { nom: "Patient Fictif" },
    lignes: [{ id: "l1", dents: [36], designation: "Extraction", quantite: 1, prixUnitaire: 15000 }],
  };
}

describe("finalisation", () => {
  it("fige le modèle et le cabinet utilisés", () => {
    const r = finaliserDevis(brouillon(), { numero: "DEV-2026-A-0001", maintenant, template: template!, cabinet });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.devis.fige?.template.couleur).toBe(template!.couleur);
    expect(r.devis.fige?.cabinet.nom).toBe("Cabinet test");
    expect(Devis.safeParse(r.devis).success).toBe(true);
  });

  it("la copie d'un devis finalisé redevient un brouillon non figé", () => {
    const r = finaliserDevis(brouillon(), { numero: "DEV-2026-A-0001", maintenant, template: template!, cabinet });
    if (!r.ok) throw new Error("finalisation attendue");
    let n = 0;
    const copie = dupliquerDevis(r.devis, { id: "d2", deviceId: "a1", maintenant, genererId: () => `x${++n}` });
    expect(copie.fige).toBeUndefined();
    expect(copie.numero).toBeUndefined();
    expect(copie.statut).toBe("brouillon");
  });
});

describe("assurance sans nom", () => {
  it("est permise pendant la saisie mais bloque la finalisation", () => {
    const d: Devis = { ...brouillon(), assurance: { nom: "", taux: 80 } };
    expect(Devis.safeParse(d).success).toBe(true);
    expect(verifierFinalisable(d)).toEqual(["Indiquez le nom de l'assurance."]);
  });

  it("est refusée quand elle vient de l'IA", () => {
    expect(ActionIA.safeParse({ type: "definir_assurance", assurance: { nom: " ", taux: 80 } }).success).toBe(false);
    expect(Action.safeParse({ type: "definir_assurance", assurance: { nom: "", taux: 80 } }).success).toBe(true);
  });
});

const dr = (id: string, nom: string) => ({ id, titre: "Dr", nom });

describe("praticien par défaut", () => {

  it("reprend le praticien quand il est seul", () => {
    expect(praticienParDefaut({ praticiens: [dr("p1", "Afi Fictif")] })).toBe("p1");
    // Une ligne laissée vide ne compte pas.
    expect(praticienParDefaut({ praticiens: [dr("p1", "Afi Fictif"), dr("p2", " ")] })).toBe("p1");
  });

  it("ne choisit pas à la place du cabinet s'il y en a plusieurs ou aucun", () => {
    expect(praticienParDefaut({ praticiens: [dr("p1", "A"), dr("p2", "B")] })).toBeUndefined();
    expect(praticienParDefaut({ praticiens: [] })).toBeUndefined();
  });

  it("est enregistré sur le brouillon créé", () => {
    const d = creerDevis({ id: "d", cabinetId: "c", deviceId: "a", templateId: "t", validiteJours: 30, maintenant: "2026-01-01T00:00:00.000Z", praticienId: "p1" });
    expect(Devis.parse(d).praticienId).toBe("p1");
  });
});

describe("instantané du cabinet à la finalisation", () => {
  it("ne garde que le praticien du devis (pas les signatures des autres)", () => {
    const aFinaliser = {
      ...creerDevis({ id: "d", cabinetId: "c", deviceId: "a", templateId: "t", validiteJours: 30, maintenant: "2026-01-01T00:00:00.000Z", praticienId: "p2" }),
      patient: { nom: "Patient Fictif" },
      lignes: [{ id: "l1", dents: [], designation: "Détartrage", quantite: 1, prixUnitaire: 15000 }],
    };
    const cabinetDeux = {
      id: "c", cabinetId: "c", updatedAt: "2026-01-01T00:00:00.000Z", nom: "Cabinet", adresse: "", telephones: [], modesPaiement: [], assurances: [], purgeJours: 90,
      praticiens: [{ id: "p1", nom: "Un" }, { id: "p2", nom: "Deux", signature: "data:image/png;base64,AAAA" }],
    } satisfies Cabinet;
    const r = finaliserDevis(aFinaliser, { numero: "2026-A-0001", maintenant: "2026-01-02T00:00:00.000Z", template: template!, cabinet: cabinetDeux });
    expect(r.ok && r.devis.fige?.cabinet.praticiens).toEqual([{ id: "p2", nom: "Deux", signature: "data:image/png;base64,AAAA" }]);
  });
});
