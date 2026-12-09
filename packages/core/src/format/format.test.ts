import { describe, expect, it } from "vitest";
import { dateValidite, formaterDate, formaterMontant, formaterNombre, phraseArrete } from ".";

const nbsp = " ";

describe("format", () => {
  it("sépare les milliers avec une espace insécable", () => {
    expect(formaterNombre(0)).toBe("0");
    expect(formaterNombre(999)).toBe("999");
    expect(formaterNombre(25000)).toBe(`25${nbsp}000`);
    expect(formaterNombre(1234567)).toBe(`1${nbsp}234${nbsp}567`);
  });

  it("formate un montant en FCFA", () => {
    expect(formaterMontant(40000)).toBe(`40${nbsp}000${nbsp}FCFA`);
  });

  it("formate une date JJ/MM/AAAA", () => {
    expect(formaterDate(new Date(2026, 11, 4))).toBe("04/12/2026");
  });

  it("calcule la date de validité", () => {
    expect(formaterDate(dateValidite(new Date(2026, 11, 4), 30))).toBe("03/01/2027");
  });

  it("rédige la phrase d'arrêté", () => {
    expect(phraseArrete(40000)).toBe(
      `Arrêté le présent devis à la somme de quarante mille (40${nbsp}000) francs CFA.`,
    );
  });
});
