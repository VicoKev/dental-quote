/**
 * Numérotation des devis : DEV-AAAA-X-NNNN
 * X = lettre de l'appareil (A, B, … Z, AA, AB, …), NNNN = compteur annuel de l'appareil.
 */

/** 0 → « A », 25 → « Z », 26 → « AA », 27 → « AB »… */
export function lettreAppareil(index: number): string {
  if (!Number.isInteger(index) || index < 0) throw new RangeError(`Index invalide : ${index}`);
  let n = index + 1;
  let lettre = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    lettre = String.fromCharCode(65 + r) + lettre;
    n = Math.floor((n - 1) / 26);
  }
  return lettre;
}

export function formaterNumero(p: { annee: number; lettre: string; compteur: number }): string {
  return `DEV-${p.annee}-${p.lettre}-${String(p.compteur).padStart(4, "0")}`;
}

const MOTIF_NUMERO = /^DEV-(\d{4})-([A-Z]+)-(\d{4,})$/;

export function analyserNumero(
  numero: string,
): { annee: number; lettre: string; compteur: number } | null {
  const m = MOTIF_NUMERO.exec(numero);
  if (!m) return null;
  return { annee: Number(m[1]), lettre: m[2]!, compteur: Number(m[3]) };
}
