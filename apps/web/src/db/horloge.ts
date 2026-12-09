import { creerHorloge, type Hlc, type Horloge } from "@dental-quote/core";
import type { Table, Transaction } from "dexie";

/**
 * Horodatage de synchronisation de chaque écriture locale.
 *
 * Des « hooks » Dexie tamponnent automatiquement toute création ou modification
 * (formulaire, assistant, réglages, import…) avec l'horloge hybride de l'appareil :
 * aucun code d'écriture n'a besoin d'y penser. Les écritures venant du serveur
 * passent par une transaction marquée « distante » et gardent leur horodatage.
 */
let horloge: Horloge | null = null;
let noeudCourant: string | null = null;
let auChangement: (() => void) | null = null;

const MARQUE_DISTANTE = "__distante";

/** Démarre l'horloge de cet appareil (recréée si l'identité de l'appareil change, après un effacement). */
export function demarrerHorloge(noeud: string) {
  if (horloge && noeudCourant === noeud) return;
  horloge = creerHorloge(noeud);
  noeudCourant = noeud;
}

/** Horodatage pour une écriture locale faite dans une transaction marquée distante. */
export function nouvelHlc(): Hlc {
  if (!horloge) throw new Error("Horloge non démarrée");
  return horloge.tick();
}

export function recevoirHlc(hlc: Hlc) {
  horloge?.recevoir(hlc);
}

/** Appelé (sans attendre) après chaque modification locale : déclenche la synchronisation. */
export function surChangementLocal(rappel: (() => void) | null) {
  auChangement = rappel;
}

export function marquerDistante(tx: Transaction) {
  (tx as unknown as Record<string, boolean>)[MARQUE_DISTANTE] = true;
}
const estDistante = (tx: Transaction | undefined) => !!(tx as unknown as Record<string, boolean> | undefined)?.[MARQUE_DISTANTE];

function signaler() {
  if (auChangement) queueMicrotask(auChangement);
}

export function tamponner<T extends { hlc?: string }>(table: Table<T, string>) {
  table.hook("creating", (_cle, objet, tx) => {
    if (estDistante(tx) || !horloge) return;
    objet.hlc = horloge.tick();
    signaler();
  });
  table.hook("updating", (_modifs, _cle, _objet, tx) => {
    if (estDistante(tx) || !horloge) return;
    signaler();
    return { hlc: horloge.tick() };
  });
}
