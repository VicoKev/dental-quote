import { describe, expect, it } from "vitest";
import { analyserConsigne, fournisseurSimulation } from "./simulation";

describe("fournisseur de simulation", () => {
  it("comprend un acte avec dent et montant", () => {
    expect(analyserConsigne("Extraction de la 36 à 25 000 francs").actions).toEqual([
      { type: "ajouter_ligne", designation: "Extraction", prixUnitaire: 25000, dents: [36] },
    ]);
  });

  it("comprend plusieurs consignes et les milliers en lettres", () => {
    const r = analyserConsigne("Patient Kossi Fictif ; deux composites sur la 11 et la 21 à 20 mille ; remise de 10 %");
    expect(r.actions).toEqual([
      { type: "definir_patient", patient: { nom: "Kossi Fictif" } },
      { type: "ajouter_ligne", designation: "Composite", prixUnitaire: 20000, dents: [11, 21], quantite: 2 },
      { type: "definir_remise", remise: { type: "pourcentage", valeur: 10 } },
    ]);
  });

  it("demande le prix plutôt que de l'inventer", () => {
    expect(analyserConsigne("Détartrage complet").actions).toEqual([
      { type: "demander_precision", question: "Quel est le prix de « Détartrage complet » ?" },
    ]);
  });

  it("répond à sa propre question de prix au tour suivant", async () => {
    const etat = { patient: { nom: "" }, lignes: [], assurancesCabinet: [], modeles: [], total: 0 };
    const r = await fournisseurSimulation.interpreter(
      { texte: "45 000", question: "Quel est le prix de « Couronne » ?", etat },
      AbortSignal.timeout(1000),
    );
    expect(r.actions).toEqual([{ type: "ajouter_ligne", designation: "Couronne", prixUnitaire: 45000 }]);
  });
});
