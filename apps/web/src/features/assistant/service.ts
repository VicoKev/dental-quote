import { useEffect, useState } from "react";
import { lireEtatService, type EtatServiceIA } from "./client";

export type DisponibiliteIA =
  | { statut: "chargement" }
  | { statut: "absent" }
  /** Serveur injoignable (hors ligne au démarrage) : on montre l'assistant, désactivé. */
  | { statut: "inconnu" }
  | ({ statut: "pret" } & EtatServiceIA);

let enCours: Promise<DisponibiliteIA> | null = null;

function interroger(enLigne: boolean): Promise<DisponibiliteIA> {
  if (!enLigne && !enCours) return Promise.resolve({ statut: "inconnu" });
  enCours ??= lireEtatService()
    // Même sans clé sur le serveur, l'assistant reste utilisable avec la clé du cabinet.
    .then((e): DisponibiliteIA => ({ statut: "pret", ...e }))
    .catch((): DisponibiliteIA => {
      enCours = null; // on retentera plus tard (retour du réseau)
      return navigator.onLine ? { statut: "absent" } : { statut: "inconnu" };
    });
  return enCours;
}

/** État de l'assistant côté serveur (une seule requête par session). */
export function useDisponibiliteIA(enLigne: boolean): DisponibiliteIA {
  const [etat, setEtat] = useState<DisponibiliteIA>({ statut: "chargement" });
  useEffect(() => {
    let actif = true;
    void interroger(enLigne).then((e) => actif && setEtat(e));
    return () => {
      actif = false;
    };
  }, [enLigne]);
  return etat;
}
