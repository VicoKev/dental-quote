import { describe, expect, it } from "vitest";
import { aEcrire, fusionnerCompteurs, lireSauvegarde } from "./sauvegarde";

describe("sauvegarde", () => {
  it("n'écrit que les enregistrements nouveaux ou plus récents", () => {
    const locaux = [
      { id: "a", updatedAt: "2026-12-01" },
      { id: "b", updatedAt: "2026-12-05" },
    ];
    const importes = [
      { id: "a", updatedAt: "2026-12-03" },
      { id: "b", updatedAt: "2026-12-04" },
      { id: "c", updatedAt: "2026-12-02" },
    ];
    expect(aEcrire(locaux, importes).map((e) => e.id)).toEqual(["a", "c"]);
  });

  it("garde le plus grand compteur par année", () => {
    expect(fusionnerCompteurs({ "2026": 12, "2025": 40 }, { "2026": 7, "2027": 1 })).toEqual({
      "2025": 40,
      "2026": 12,
      "2027": 1,
    });
  });

  it("rejette un fichier invalide avec un message clair", () => {
    expect(lireSauvegarde("pas du json")).toEqual({ ok: false, erreur: "Ce fichier n'est pas un fichier JSON valide." });
    const r = lireSauvegarde(JSON.stringify({ format: "autre" }));
    expect(r.ok).toBe(false);
  });

  it("accepte une sauvegarde vide valide", () => {
    const r = lireSauvegarde(
      JSON.stringify({ format: "dental-quote", version: 1, exporteLe: "x", compteurs: {}, cabinets: [], templates: [], devis: [] }),
    );
    expect(r.ok).toBe(true);
  });
});
