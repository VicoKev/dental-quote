/**
 * Horloge hybride (HLC) : heure physique + compteur logique + identifiant de l'appareil.
 *
 * Sous forme de texte de longueur fixe, deux horodatages se comparent comme des chaînes :
 * la plus grande est la modification la plus récente (« la dernière modification l'emporte »).
 * L'horloge se recale sur les horodatages reçus : un appareil dont l'heure retarde
 * ne perd pas ses modifications suivantes, et un appareil qui avance ne gagne pas indéfiniment.
 *
 * Format : `mmmmmmmmm:cccc:noeud` (millisecondes et compteur en base 36, complétés par des zéros).
 */
const LARGEUR_MS = 9;
const LARGEUR_COMPTEUR = 4;
const COMPTEUR_MAX = 36 ** LARGEUR_COMPTEUR - 1;

export type Hlc = string;
type Etat = { ms: number; compteur: number };

export function formaterHlc(ms: number, compteur: number, noeud: string): Hlc {
  return `${ms.toString(36).padStart(LARGEUR_MS, "0")}:${compteur.toString(36).padStart(LARGEUR_COMPTEUR, "0")}:${noeud}`;
}

export function lireHlc(hlc: Hlc): { ms: number; compteur: number; noeud: string } | undefined {
  const m = /^([0-9a-z]{9}):([0-9a-z]{4}):(.+)$/.exec(hlc);
  if (!m) return undefined;
  return { ms: Number.parseInt(m[1]!, 36), compteur: Number.parseInt(m[2]!, 36), noeud: m[3]! };
}

/** Appareil auteur d'une modification. */
export const noeudDe = (hlc: Hlc): string | undefined => lireHlc(hlc)?.noeud;

/** HLC équivalent pour un enregistrement antérieur à la synchronisation (seulement `updatedAt`). */
export function hlcDepuisDate(iso: string, noeud: string): Hlc {
  const ms = Date.parse(iso);
  return formaterHlc(Number.isNaN(ms) ? 0 : ms, 0, noeud);
}

/** Horodatage de synchronisation d'un enregistrement (avec repli pour les anciens). */
export const hlcDe = (r: { hlc?: string; updatedAt: string }): Hlc => r.hlc ?? hlcDepuisDate(r.updatedAt, "0");

export type Horloge = {
  /** Nouvel horodatage pour une modification locale, toujours croissant. */
  tick: () => Hlc;
  /** Prend en compte un horodatage reçu d'un autre appareil. */
  recevoir: (hlc: Hlc) => void;
};

export function creerHorloge(noeud: string, maintenant: () => number = Date.now): Horloge {
  if (noeud.includes(":")) throw new Error("Identifiant d'appareil invalide pour l'horloge");
  const etat: Etat = { ms: 0, compteur: 0 };
  const avancer = (ms: number) => {
    if (ms > etat.ms) {
      etat.ms = ms;
      etat.compteur = 0;
    } else if (etat.compteur < COMPTEUR_MAX) {
      etat.compteur++;
    } else {
      // Compteur épuisé dans la même milliseconde (improbable) : on avance l'heure logique.
      etat.ms++;
      etat.compteur = 0;
    }
  };
  return {
    tick() {
      avancer(maintenant());
      return formaterHlc(etat.ms, etat.compteur, noeud);
    },
    recevoir(hlc) {
      const recu = lireHlc(hlc);
      if (!recu) return;
      const physique = maintenant();
      if (recu.ms > etat.ms && recu.ms > physique) {
        etat.ms = recu.ms;
        etat.compteur = recu.compteur;
      } else if (recu.ms === etat.ms && recu.compteur > etat.compteur) {
        etat.compteur = recu.compteur;
      }
    },
  };
}
