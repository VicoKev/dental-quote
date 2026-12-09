import { describe, expect, it } from "vitest";
import { DENTS_DE_LAIT, DENTS_PERMANENTES, estDentValide } from ".";
import { Dent } from "../schemas/commun";

describe("dents FDI", () => {
  it("32 dents permanentes, 20 dents de lait", () => {
    expect(DENTS_PERMANENTES).toHaveLength(32);
    expect(DENTS_DE_LAIT).toHaveLength(20);
  });

  it.each([11, 18, 21, 36, 48, 51, 65, 85])("%i est valide", (d) => {
    expect(estDentValide(d)).toBe(true);
  });

  it.each([0, 10, 19, 49, 56, 86, 90, 9, 36.5])("%d est invalide", (d) => {
    expect(estDentValide(d)).toBe(false);
  });

  it("le schéma Zod rejette une dent invalide", () => {
    expect(Dent.safeParse(36).success).toBe(true);
    expect(Dent.safeParse(19).success).toBe(false);
  });
});
