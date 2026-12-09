import { formaterDate } from "@dental-quote/core";

/** « aujourd'hui », « hier », sinon JJ/MM/AAAA (dates locales de l'appareil). */
const jour = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export function dateRelative(iso: string, maintenant = new Date()): string {
  const ecart = Math.round((jour(maintenant) - jour(new Date(iso))) / 86_400_000);
  if (ecart === 0) return "aujourd'hui";
  if (ecart === 1) return "hier";
  return formaterDate(iso);
}

/** Nombre de jours entiers écoulés depuis une date ISO. */
export function joursDepuis(iso: string, maintenant = Date.now()): number {
  return Math.floor((maintenant - new Date(iso).getTime()) / 86_400_000);
}

/** Moment précis pour un état récent : « à l'instant », « il y a 5 min », « à 14:05 », sinon la date relative. */
export function momentRelatif(iso: string, maintenant = new Date()): string {
  const minutes = Math.floor((maintenant.getTime() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  if (dateRelative(iso, maintenant) === "aujourd'hui") {
    return `à ${new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
  }
  return dateRelative(iso, maintenant);
}
