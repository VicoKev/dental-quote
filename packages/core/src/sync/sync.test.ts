import { describe, expect, it } from "vitest";
import { creerHorloge, formaterHlc, hlcDe, hlcDepuisDate, lireHlc, noeudDe, prendreDansBudget, verifierEnregistrement } from ".";

describe("horloge hybride", () => {
  it("produit des horodatages strictement croissants, même dans la même milliseconde", () => {
    const h = creerHorloge("A", () => 1000);
    const a = h.tick();
    const b = h.tick();
    expect(b > a).toBe(true);
    expect(lireHlc(b)).toEqual({ ms: 1000, compteur: 1, noeud: "A" });
  });

  it("ne recule pas si l'horloge système recule", () => {
    let t = 5000;
    const h = creerHorloge("A", () => t);
    const a = h.tick();
    t = 1000;
    expect(h.tick() > a).toBe(true);
  });

  it("se recale sur un horodatage reçu plus récent (appareil en avance)", () => {
    const h = creerHorloge("A", () => 1000);
    const recu = formaterHlc(9000, 3, "B");
    h.recevoir(recu);
    const suivant = h.tick();
    expect(suivant > recu).toBe(true);
    expect(noeudDe(suivant)).toBe("A");
  });

  it("se compare comme du texte, à longueur fixe", () => {
    expect(formaterHlc(10, 0, "x") < formaterHlc(9 * 36 ** 3, 0, "x")).toBe(true);
    expect(formaterHlc(10, 2, "a") > formaterHlc(10, 1, "z")).toBe(true);
  });

  it("dérive un horodatage pour les enregistrements antérieurs à la synchronisation", () => {
    expect(hlcDe({ updatedAt: "2026-12-08T10:00:00.000Z" })).toBe(hlcDepuisDate("2026-12-08T10:00:00.000Z", "0"));
    expect(hlcDe({ updatedAt: "x", hlc: "h" })).toBe("h");
  });

  it("refuse un identifiant d'appareil contenant le séparateur", () => {
    expect(() => creerHorloge("a:b")).toThrow();
  });
});

describe("vérification des enregistrements synchronisés", () => {
  it("exige un hlc et un enregistrement conforme", () => {
    expect(verifierEnregistrement("devis", { id: "x" })).toMatch(/cabinetId/);
    const t = { id: "t", cabinetId: "c", updatedAt: "2026", nom: "M", parDefaut: true, disposition: "classique",
      sections: { assurance: true, conditionsPaiement: true, signature: true, montantEnLettres: true },
      validiteJours: 30, couleur: "#000000", positionLogo: "gauche" };
    expect(verifierEnregistrement("templates", t)).toMatch(/hlc/);
    expect(verifierEnregistrement("templates", { ...t, hlc: "h" })).toBeUndefined();
  });
});

describe("échanges bornés en taille", () => {
  it("prend les premiers éléments qui tiennent dans le budget", () => {
    expect(prendreDansBudget([3, 3, 3, 3], 7, (n) => n)).toEqual([3, 3]);
    expect(prendreDansBudget([], 7, (n: number) => n)).toEqual([]);
  });

  it("prend toujours au moins un élément, même trop lourd (sinon la synchronisation bloquerait)", () => {
    expect(prendreDansBudget([50, 1], 10, (n) => n)).toEqual([50]);
  });
});
