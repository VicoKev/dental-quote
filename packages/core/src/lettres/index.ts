/**
 * Conversion des nombres en lettres, orthographe traditionnelle française.
 * Règles : « vingt et un », « soixante et onze », « quatre-vingts » /
 * « quatre-vingt-un », « deux cents » / « deux cent un », « deux cent mille »,
 * « mille » invariable, « deux millions », « quatre-vingts millions ».
 */

const UNITES = [
  "zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf",
  "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize",
];
const DIZAINES = ["", "dix", "vingt", "trente", "quarante", "cinquante", "soixante"];

/**
 * @param pluriel vrai si « quatre-vingt » / « cent » termine le nombre
 *   (ou précède « million(s) »), et prend donc un « s ».
 */
function moinsDeCent(n: number, pluriel: boolean): string {
  if (n < 17) return UNITES[n]!;
  if (n < 20) return `dix-${UNITES[n - 10]}`;

  const d = Math.floor(n / 10);
  const u = n % 10;

  if (d === 7 || d === 9) {
    const base = d === 7 ? "soixante" : "quatre-vingt";
    const reste = n - (d === 7 ? 60 : 80);
    if (reste === 11 && d === 7) return "soixante et onze";
    return `${base}-${moinsDeCent(reste, false)}`;
  }
  if (d === 8) return u === 0 ? (pluriel ? "quatre-vingts" : "quatre-vingt") : `quatre-vingt-${UNITES[u]}`;

  const dizaine = DIZAINES[d]!;
  if (u === 0) return dizaine;
  if (u === 1) return `${dizaine} et un`;
  return `${dizaine}-${UNITES[u]}`;
}

function moinsDeMille(n: number, pluriel: boolean): string {
  const c = Math.floor(n / 100);
  const r = n % 100;
  const parties: string[] = [];

  if (c === 1) parties.push("cent");
  else if (c > 1) parties.push(`${UNITES[c]} cent${r === 0 && pluriel ? "s" : ""}`);

  if (r > 0 || c === 0) parties.push(moinsDeCent(r, pluriel));
  return parties.join(" ");
}

/** Convertit un entier de 0 à 999 999 999 999 en toutes lettres. */
export function nombreEnLettres(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 999_999_999_999) {
    throw new RangeError(`Nombre hors limites : ${n}`);
  }
  if (n === 0) return "zéro";

  const milliards = Math.floor(n / 1_000_000_000);
  const millions = Math.floor(n / 1_000_000) % 1000;
  const milliers = Math.floor(n / 1000) % 1000;
  const reste = n % 1000;
  const parties: string[] = [];

  if (milliards > 0) parties.push(`${moinsDeMille(milliards, true)} milliard${milliards > 1 ? "s" : ""}`);
  if (millions > 0) parties.push(`${moinsDeMille(millions, true)} million${millions > 1 ? "s" : ""}`);
  if (milliers > 0) parties.push(milliers === 1 ? "mille" : `${moinsDeMille(milliers, false)} mille`);
  if (reste > 0) parties.push(moinsDeMille(reste, true));

  return parties.join(" ");
}

/** « quarante mille francs CFA » */
export function montantEnLettres(montant: number): string {
  return `${nombreEnLettres(montant)} franc${montant > 1 ? "s" : ""} CFA`;
}
