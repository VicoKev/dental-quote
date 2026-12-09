import { nombreEnLettres } from "../lettres";

/** Espace insécable : présente dans toutes les polices, contrairement à l'espace fine (U+202F). */
export const ESPACE_INSECABLE = " ";

/** 25000 → « 25 000 » (séparateur de milliers insécable). */
export function formaterNombre(n: number): string {
  const signe = n < 0 ? "-" : "";
  const chiffres = Math.abs(Math.trunc(n)).toString();
  return signe + chiffres.replace(/\B(?=(\d{3})+(?!\d))/g, ESPACE_INSECABLE);
}

/** 25000 → « 25 000 FCFA » */
export function formaterMontant(n: number): string {
  return `${formaterNombre(n)}${ESPACE_INSECABLE}FCFA`;
}

/** Date ISO → « JJ/MM/AAAA » (date locale de l'appareil). */
export function formaterDate(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) throw new RangeError(`Date invalide : ${String(iso)}`);
  const jj = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${jj}/${mm}/${d.getFullYear()}`;
}

/** Date de fin de validité : date de départ + nombre de jours. */
export function dateValidite(depuis: string | Date, jours: number): Date {
  const d = typeof depuis === "string" ? new Date(depuis) : new Date(depuis.getTime());
  d.setDate(d.getDate() + jours);
  return d;
}

/** « Arrêté le présent devis à la somme de quarante mille (40 000) francs CFA. » */
export function phraseArrete(total: number): string {
  const franc = `franc${total > 1 ? "s" : ""}`;
  return `Arrêté le présent devis à la somme de ${nombreEnLettres(total)} (${formaterNombre(total)}) ${franc} CFA.`;
}
