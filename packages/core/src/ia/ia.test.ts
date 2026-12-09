import { describe, expect, it } from "vitest";
import { creerDevis } from "../devis";
import type { Devis } from "../schemas/devis";
import { decrireAction, etatPourIA, ReponseBruteIA, validerActionsIA } from ".";

const maintenant = "2026-12-08T10:00:00.000Z";
const devis: Devis = {
  ...creerDevis({ id: "d", cabinetId: "c", deviceId: "a", templateId: "t1", validiteJours: 30, maintenant }),
  patient: { nom: "Patient Fictif" },
  lignes: [
    { id: "id-ligne-1", dents: [36], designation: "Extraction", quantite: 1, prixUnitaire: 15000 },
    { id: "id-ligne-2", dents: [], designation: "Détartrage", quantite: 1, prixUnitaire: 25000 },
  ],
};
const cabinet = { assurances: [{ id: "a1", nom: "NSIA", tauxDefaut: 80 }] };
const templates = [{ id: "t1", nom: "Classique" }, { id: "t2", nom: "Moderne" }];

describe("état envoyé à l'IA", () => {
  it("désigne lignes et modèles par des références courtes", () => {
    const { etat, correspondances } = etatPourIA(devis, cabinet, templates);
    expect(etat.lignes.map((l) => l.ref)).toEqual(["L1", "L2"]);
    expect(etat.modeles).toEqual([{ ref: "M1", nom: "Classique" }, { ref: "M2", nom: "Moderne" }]);
    expect(etat.total).toBe(40000);
    expect(etat.assurancesCabinet).toEqual([{ nom: "NSIA", taux: 80 }]);
    expect(correspondances.lignes.L2).toBe("id-ligne-2");
    expect(JSON.stringify(etat)).not.toContain("id-ligne");
  });
});

describe("validation des actions de l'IA", () => {
  const { correspondances } = etatPourIA(devis, cabinet, templates);

  it("résout les références et garde les actions valides", () => {
    const r = validerActionsIA(
      [
        { type: "modifier_ligne", ligneId: "l1", modifications: { prixUnitaire: 20000 } },
        { type: "changer_template", templateId: "M2" },
        { type: "ajouter_ligne", designation: "Couronne", prixUnitaire: 150000, dents: [46] },
      ],
      correspondances,
    );
    expect(r.rejetees).toEqual([]);
    expect(r.actions[0]).toMatchObject({ ligneId: "id-ligne-1" });
    expect(r.actions[1]).toMatchObject({ templateId: "t2" });
  });

  it("écarte ce qui est invalide sans perdre le reste", () => {
    const r = validerActionsIA(
      [
        { type: "ajouter_ligne", designation: "Extraction", prixUnitaire: 0 }, // montant inventé interdit
        { type: "ajouter_ligne", designation: "Extraction", prixUnitaire: 15000, dents: [19] }, // dent invalide
        { type: "supprimer_ligne", ligneId: "L9" }, // acte inconnu
        { type: "deplacer_ligne", ligneId: "L1", position: 0 }, // réservé au mode manuel
        { type: "demander_precision", question: "Quel est le prix de la couronne ?" },
      ],
      correspondances,
    );
    expect(r.actions).toEqual([{ type: "demander_precision", question: "Quel est le prix de la couronne ?" }]);
    expect(r.rejetees).toHaveLength(4);
    expect(r.rejetees[2]?.erreur).toBe("Acte inconnu : L9");
  });

  it("tolère une réponse brute incomplète", () => {
    expect(ReponseBruteIA.parse({ actions: [] })).toEqual({ transcription: "", message: "", actions: [] });
  });
});

// Les montants utilisent l'espace insécable : on la normalise pour la lisibilité des tests.
const d = (...args: Parameters<typeof decrireAction>) => decrireAction(...args).replaceAll("\u00a0", " ");

describe("description des actions", () => {
  it("décrit en français ce qui a été compris", () => {
    expect(d({ type: "ajouter_ligne", designation: "Composite", prixUnitaire: 20000, dents: [11, 21], quantite: 2 }, devis)).toBe(
      "Ajout : Composite — dents 11, 21 — 2 × 20 000 FCFA",
    );
    expect(d({ type: "modifier_ligne", ligneId: "id-ligne-1", modifications: { prixUnitaire: 20000 } }, devis)).toBe(
      "Modification de l'acte 1 (Extraction) : prix 20 000 FCFA",
    );
    expect(d({ type: "definir_remise", remise: { type: "pourcentage", valeur: 10 } }, devis)).toBe("Remise de 10 %");
  });
});
