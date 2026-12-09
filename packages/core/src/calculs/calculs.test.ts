import { describe, expect, it } from "vitest";
import { calculerTotaux } from ".";
import type { Ligne } from "../schemas/devis";

const ligne = (id: string, prixUnitaire: number, quantite = 1): Ligne => ({
  id,
  dents: [],
  designation: "Acte",
  quantite,
  prixUnitaire,
});

describe("calculerTotaux", () => {
  it("devis vide", () => {
    expect(calculerTotaux({ lignes: [] })).toEqual({
      lignes: [],
      sousTotal: 0,
      remise: 0,
      total: 0,
      partAssurance: 0,
      resteACharge: 0,
    });
  });

  it("additionne quantité × prix unitaire", () => {
    const t = calculerTotaux({ lignes: [ligne("a", 25000), ligne("b", 15000, 2)] });
    expect(t.lignes).toEqual([
      { id: "a", montant: 25000 },
      { id: "b", montant: 30000 },
    ]);
    expect(t.sousTotal).toBe(55000);
    expect(t.total).toBe(55000);
    expect(t.resteACharge).toBe(55000);
  });

  it("remise en montant", () => {
    const t = calculerTotaux({ lignes: [ligne("a", 40000)], remise: { type: "montant", valeur: 5000 } });
    expect(t.remise).toBe(5000);
    expect(t.total).toBe(35000);
  });

  it("remise en pourcentage, arrondie au franc", () => {
    const t = calculerTotaux({ lignes: [ligne("a", 33333)], remise: { type: "pourcentage", valeur: 10 } });
    expect(t.remise).toBe(3333);
    expect(t.total).toBe(30000);
  });

  it("la remise ne dépasse jamais le sous-total", () => {
    const t = calculerTotaux({ lignes: [ligne("a", 10000)], remise: { type: "montant", valeur: 50000 } });
    expect(t.remise).toBe(10000);
    expect(t.total).toBe(0);
  });

  it("assurance calculée après remise", () => {
    const t = calculerTotaux({
      lignes: [ligne("a", 100000)],
      remise: { type: "pourcentage", valeur: 10 },
      assurance: { nom: "NSIA", taux: 80 },
    });
    expect(t.total).toBe(90000);
    expect(t.partAssurance).toBe(72000);
    expect(t.resteACharge).toBe(18000);
  });

  it("part assurance arrondie, reste à charge cohérent", () => {
    const t = calculerTotaux({ lignes: [ligne("a", 25001)], assurance: { nom: "X", taux: 50 } });
    expect(t.partAssurance + t.resteACharge).toBe(t.total);
  });
});
