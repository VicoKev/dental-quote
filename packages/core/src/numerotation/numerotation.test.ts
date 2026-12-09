import { describe, expect, it } from "vitest";
import { analyserNumero, formaterNumero, lettreAppareil } from ".";

describe("numérotation", () => {
  it.each([
    [0, "A"],
    [1, "B"],
    [25, "Z"],
    [26, "AA"],
    [27, "AB"],
    [51, "AZ"],
    [52, "BA"],
    [701, "ZZ"],
    [702, "AAA"],
  ])("lettre de l'appareil %i → %s", (i, attendu) => {
    expect(lettreAppareil(i)).toBe(attendu);
  });

  it("formate et relit un numéro", () => {
    const numero = formaterNumero({ annee: 2026, lettre: "B", compteur: 7 });
    expect(numero).toBe("DEV-2026-B-0007");
    expect(analyserNumero(numero)).toEqual({ annee: 2026, lettre: "B", compteur: 7 });
    expect(analyserNumero("FACT-2026-B-0007")).toBeNull();
  });
});
