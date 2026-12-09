/** « 25 000 », « 25000 F » → 25000. Chaîne vide → 0. */
export function lireMontant(texte: string): number {
  const chiffres = texte.replace(/\D/g, "");
  return chiffres ? Math.min(Number(chiffres), 50_000_000) : 0;
}

/** « 36, 46 » ou « 36 46 » → [36, 46] ; ignore ce qui n'est pas un nombre. */
export function lireDents(texte: string): number[] {
  return texte
    .split(/[\s,;/]+/)
    .map((t) => Number(t))
    .filter((n) => Number.isInteger(n) && n > 0);
}
