import { describe, expect, it } from "vitest";
import { montantEnLettres, nombreEnLettres } from ".";

describe("nombreEnLettres", () => {
  it.each([
    [0, "zéro"],
    [1, "un"],
    [16, "seize"],
    [17, "dix-sept"],
    [20, "vingt"],
    [21, "vingt et un"],
    [22, "vingt-deux"],
    [31, "trente et un"],
    [61, "soixante et un"],
    [70, "soixante-dix"],
    [71, "soixante et onze"],
    [72, "soixante-douze"],
    [77, "soixante-dix-sept"],
    [80, "quatre-vingts"],
    [81, "quatre-vingt-un"],
    [90, "quatre-vingt-dix"],
    [91, "quatre-vingt-onze"],
    [99, "quatre-vingt-dix-neuf"],
    [100, "cent"],
    [101, "cent un"],
    [180, "cent quatre-vingts"],
    [200, "deux cents"],
    [201, "deux cent un"],
    [280, "deux cent quatre-vingts"],
    [1000, "mille"],
    [1001, "mille un"],
    [2000, "deux mille"],
    [15000, "quinze mille"],
    [21000, "vingt et un mille"],
    [25000, "vingt-cinq mille"],
    [40000, "quarante mille"],
    [80000, "quatre-vingt mille"],
    [81000, "quatre-vingt-un mille"],
    [100000, "cent mille"],
    [200000, "deux cent mille"],
    [280000, "deux cent quatre-vingt mille"],
    [350500, "trois cent cinquante mille cinq cents"],
    [1000000, "un million"],
    [1200000, "un million deux cent mille"],
    [2000000, "deux millions"],
    [80000000, "quatre-vingts millions"],
    [200000000, "deux cents millions"],
    [1000000000, "un milliard"],
    [999999, "neuf cent quatre-vingt-dix-neuf mille neuf cent quatre-vingt-dix-neuf"],
  ])("%i → %s", (n, attendu) => {
    expect(nombreEnLettres(n)).toBe(attendu);
  });

  it("refuse les nombres négatifs ou décimaux", () => {
    expect(() => nombreEnLettres(-1)).toThrow(RangeError);
    expect(() => nombreEnLettres(1.5)).toThrow(RangeError);
  });
});

describe("montantEnLettres", () => {
  it("accorde « franc »", () => {
    expect(montantEnLettres(1)).toBe("un franc CFA");
    expect(montantEnLettres(40000)).toBe("quarante mille francs CFA");
  });
});
