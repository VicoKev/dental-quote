import { describe, expect, it } from "vitest";
import { preparerReponse } from "./traitement";

const correspondances = { lignes: { L1: "ligne-a" }, modeles: { M1: "modele-x" } };

describe("preparerReponse", () => {
  it("résout les références, garde les questions à part et cumule les rejets", () => {
    const r = preparerReponse(
      {
        transcription: "",
        message: "",
        fournisseur: "simulation",
        rejetees: [{ action: { type: "inconnu" }, erreur: "serveur" }],
        actions: [
          { type: "modifier_ligne", ligneId: "l1", modifications: { prixUnitaire: 30000 } },
          { type: "supprimer_ligne", ligneId: "L9" },
          { type: "changer_template", templateId: "M1" },
          { type: "demander_precision", question: "Quel prix pour la couronne ?" },
        ],
      },
      correspondances,
    );
    expect(r.actions).toEqual([
      { type: "modifier_ligne", ligneId: "ligne-a", modifications: { prixUnitaire: 30000 } },
      { type: "changer_template", templateId: "modele-x" },
    ]);
    expect(r.questions).toEqual(["Quel prix pour la couronne ?"]);
    expect(r.rejetees.map((x) => x.erreur)).toEqual(["serveur", "Acte inconnu : L9"]);
  });
});
