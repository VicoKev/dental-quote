import type { Cabinet } from "@dental-quote/core";

export const NOM_CABINET_PAR_DEFAUT = "Mon cabinet dentaire";

/** Ce qui manque pour qu'un devis soit présentable (en-tête du document). */
export function elementsManquants(c: Cabinet): string[] {
  const manquants: string[] = [];
  if (!c.nom.trim() || c.nom === NOM_CABINET_PAR_DEFAUT) manquants.push("le nom du cabinet");
  if (c.telephones.length === 0) manquants.push("un téléphone");
  if (!c.adresse.trim()) manquants.push("l'adresse");
  return manquants;
}
