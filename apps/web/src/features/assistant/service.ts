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
    .then((e): DisponibiliteIA => (e.disponible ? { statut: "pret", ...e } : { statut: "absent" }))
    .catch((): DisponibiliteIA => {
      enCours = null; // on retentera plus tard (retour du réseau)
      return navigator.onLine ? { statut: "absent" } : { statut: "inconnu" };
    });
  return enCours;
}

/** L'assistant est-il proposé par le serveur ? (Une seule requête par session.) */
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
