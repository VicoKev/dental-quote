import { describe, expect, it } from "vitest";
import { selectionnerPurge } from "./purge";

const instant = Date.parse("2026-12-07T12:00:00.000Z");
const ilYa = (jours: number) => new Date(instant - jours * 86_400_000).toISOString();

describe("purge", () => {
  it("supprime les devis inactifs depuis plus de purgeJours", () => {
    const r = selectionnerPurge(
      [
        { id: "recent", updatedAt: ilYa(10) },
        { id: "limite", updatedAt: ilYa(89) },
        { id: "ancien", updatedAt: ilYa(91) },
      ],
      90,
      instant,
    );
    expect(r.aSupprimer).toEqual(["ancien"]);
  });

  it("efface définitivement les devis supprimés depuis plus de 30 jours", () => {
    const r = selectionnerPurge(
      [
        { id: "supprime-recemment", updatedAt: ilYa(5), deletedAt: ilYa(5) },
        { id: "supprime-ancien", updatedAt: ilYa(40), deletedAt: ilYa(40) },
      ],
      90,
      instant,
    );
    expect(r.aSupprimer).toEqual([]);
    expect(r.aEffacer).toEqual(["supprime-ancien"]);
  });
});
