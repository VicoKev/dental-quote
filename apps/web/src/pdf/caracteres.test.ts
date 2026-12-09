import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Les polices standard du PDF (Helvetica) n'ont que le jeu WinAnsi : un caractère
 * hors de ce jeu (ex. le signe moins « − ») disparaît et décale le texte.
 */
const HORS_LATIN1_AUTORISES = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");

function horsWinAnsi(texte: string): string[] {
  return [...new Set([...texte].filter((c) => c.charCodeAt(0) > 0xff && !HORS_LATIN1_AUTORISES.has(c)))];
}

const fichiers = [
  "./DevisPdf.tsx",
  "../../../../packages/core/src/format/index.ts",
  "../../../../packages/core/src/lettres/index.ts",
  "../../../../packages/core/src/modeles/index.ts",
];

describe("texte du PDF", () => {
  it.each(fichiers)("%s n'utilise que des caractères de la police", (chemin) => {
    const source = readFileSync(fileURLToPath(new URL(chemin, import.meta.url)), "utf8")
      // Seul le code compte : les commentaires ne sont jamais imprimés.
      .replaceAll(/\/\*[\s\S]*?\*\//g, "")
      .replaceAll(/^\s*\/\/.*$/gm, "");
    expect(horsWinAnsi(source)).toEqual([]);
  });
});
