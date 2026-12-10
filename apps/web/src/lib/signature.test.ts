import { describe, expect, it } from "vitest";
import { boiteEncre, detourerEncre, seuilOtsu } from "./signature";

/** Image RGBA de test : fond d'une couleur, quelques pixels d'une autre. */
function image(largeur: number, hauteur: number, fond: number, points: [number, number, number][] = []) {
  const d = new Uint8ClampedArray(largeur * hauteur * 4);
  for (let i = 0; i < largeur * hauteur; i++) d.set([fond, fond, fond, 255], i * 4);
  for (const [x, y, v] of points) d.set([v, v, v, 255], (y * largeur + x) * 4);
  return d;
}

describe("seuil d'Otsu", () => {
  it("sépare l'encre sombre du papier clair", () => {
    const h = Array.from({ length: 256 }, () => 0);
    h[30] = 50; // encre
    h[230] = 950; // papier
    const s = seuilOtsu(h);
    expect(s).toBeGreaterThan(30);
    expect(s).toBeLessThan(230);
  });
});

describe("détourage d'une photo de signature", () => {
  it("rend le papier transparent et garde le trait opaque", () => {
    const d = image(10, 10, 235, [
      [2, 5, 20],
      [3, 5, 20],
      [4, 5, 25],
    ]);
    const part = detourerEncre(d);
    expect(part).toBeCloseTo(0.03);
    expect(d[(5 * 10 + 2) * 4 + 3]).toBe(255);
    expect(d[3]).toBe(0); // coin : papier
  });

  it("garde des bords doux pour les gris intermédiaires", () => {
    const d = image(20, 20, 240, [
      [1, 1, 10],
      [2, 1, 10],
      [3, 1, 100],
    ]);
    detourerEncre(d);
    const alphaGris = d[(1 * 20 + 3) * 4 + 3]!;
    expect(alphaGris).toBeGreaterThan(0);
    expect(alphaGris).toBeLessThan(255);
  });
});

describe("boîte de l'encre", () => {
  it("encadre les pixels visibles", () => {
    const d = new Uint8ClampedArray(8 * 6 * 4);
    d[(2 * 8 + 1) * 4 + 3] = 255;
    d[(4 * 8 + 5) * 4 + 3] = 255;
    expect(boiteEncre(d, 8, 6)).toEqual({ x: 1, y: 2, largeur: 5, hauteur: 3 });
  });

  it("renvoie null sans trait", () => {
    expect(boiteEncre(new Uint8ClampedArray(4 * 4 * 4), 4, 4)).toBeNull();
  });
});
