import type { Cabinet } from "@dental-quote/core";
import { describe, expect, it } from "vitest";
import { elementsManquants } from "@/lib/cabinet";
import { nettoyerCabinet } from "./edition";

const base: Cabinet = {
  id: "c",
  cabinetId: "c",
  updatedAt: "2026-12-08T00:00:00.000Z",
  nom: "  ",
  adresse: "",
  telephones: [" 01 23 ", ""],
  praticiens: [{ id: "p1", nom: " " }, { id: "p2", nom: " Dr Test " }],
  modesPaiement: ["Espèces", " "],
  assurances: [{ id: "a", nom: "", tauxDefaut: 80 }],
  purgeJours: 2,
};

describe("cabinet", () => {
  it("nettoie les saisies incomplètes avant enregistrement", () => {
    const c = nettoyerCabinet(base, "t");
    expect(c.nom).toBe("Mon cabinet dentaire");
    expect(c.telephones).toEqual(["01 23"]);
    expect(c.praticiens.map((p) => p.nom)).toEqual(["Dr Test"]);
    expect(c.modesPaiement).toEqual(["Espèces"]);
    expect(c.assurances).toEqual([]);
    expect(c.purgeJours).toBe(7);
  });

  it("liste ce qui manque pour un en-tête présentable", () => {
    expect(elementsManquants(nettoyerCabinet(base))).toEqual(["le nom du cabinet", "l'adresse"]);
    expect(elementsManquants({ ...base, nom: "Cabinet Sourire", adresse: "Cotonou", telephones: ["01"] })).toEqual([]);
  });
});
