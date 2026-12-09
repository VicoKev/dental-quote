/**
 * Notation dentaire FDI (ISO 3950).
 * Permanentes : quadrants 1 à 4, dents 1 à 8 (11–18, 21–28, 31–38, 41–48).
 * Lait : quadrants 5 à 8, dents 1 à 5 (51–55, 61–65, 71–75, 81–85).
 */

export function estDentPermanente(code: number): boolean {
  const quadrant = Math.floor(code / 10);
  const dent = code % 10;
  return Number.isInteger(code) && quadrant >= 1 && quadrant <= 4 && dent >= 1 && dent <= 8;
}

export function estDentDeLait(code: number): boolean {
  const quadrant = Math.floor(code / 10);
  const dent = code % 10;
  return Number.isInteger(code) && quadrant >= 5 && quadrant <= 8 && dent >= 1 && dent <= 5;
}

export function estDentValide(code: number): boolean {
  return estDentPermanente(code) || estDentDeLait(code);
}

function genererCodes(quadrants: number[], nbDents: number): number[] {
  return quadrants.flatMap((q) => Array.from({ length: nbDents }, (_, i) => q * 10 + i + 1));
}

export const DENTS_PERMANENTES: readonly number[] = genererCodes([1, 2, 3, 4], 8);
export const DENTS_DE_LAIT: readonly number[] = genererCodes([5, 6, 7, 8], 5);
