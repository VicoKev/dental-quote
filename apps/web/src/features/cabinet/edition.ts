import type { Cabinet } from "@dental-quote/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { db } from "@/db";
import { NOM_CABINET_PAR_DEFAUT } from "@/lib/cabinet";
import { maintenant } from "@/lib/ids";

const DELAI_MS = 500;

/**
 * Version enregistrable d'un cabinet en cours de saisie : on ignore les lignes
 * vides (praticien sans nom…) sans les retirer de l'écran.
 */
export function nettoyerCabinet(c: Cabinet, horodatage = maintenant()): Cabinet {
  return {
    ...c,
    nom: c.nom.trim() || NOM_CABINET_PAR_DEFAUT,
    telephones: c.telephones.map((t) => t.trim()).filter(Boolean),
    modesPaiement: c.modesPaiement.map((m) => m.trim()).filter(Boolean),
    praticiens: c.praticiens.filter((p) => p.nom.trim()).map((p) => ({ ...p, nom: p.nom.trim() })),
    assurances: c.assurances.filter((a) => a.nom.trim()).map((a) => ({ ...a, nom: a.nom.trim() })),
    purgeJours: Math.min(3650, Math.max(7, c.purgeJours)),
    updatedAt: horodatage,
  };
}

/**
 * Édition du cabinet avec enregistrement automatique (différé, et forcé en quittant).
 * Seuls les champs modifiés sont écrits, par-dessus la version la plus récente en base :
 * deux écrans qui éditent le cabinet l'un après l'autre ne s'écrasent pas.
 */
export function useEditionCabinet(initial: Cabinet) {
  const [cabinet, setCabinet] = useState(initial);
  const [etat, setEtat] = useState<"enregistre" | "en_attente">("enregistre");
  const attente = useRef<Partial<Cabinet> | null>(null);
  const minuterie = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Identifiant et valeur de secours : la première valeur suffit. */
  const origine = useRef(initial);

  const enregistrer = useCallback(async () => {
    clearTimeout(minuterie.current);
    const modifications = attente.current;
    attente.current = null;
    if (!modifications) return;
    await db.transaction("rw", db.cabinets, async () => {
      const actuel = await db.cabinets.get(origine.current.id);
      await db.cabinets.put(nettoyerCabinet({ ...(actuel ?? origine.current), ...modifications }));
    });
    if (!attente.current) setEtat("enregistre");
  }, []);

  useEffect(() => {
    const quitter = () => void enregistrer();
    window.addEventListener("pagehide", quitter);
    return () => {
      window.removeEventListener("pagehide", quitter);
      void enregistrer();
    };
  }, [enregistrer]);

  const maj = useCallback(
    (changements: Partial<Cabinet>) => {
      setCabinet((precedent) => ({ ...precedent, ...changements }));
      attente.current = { ...attente.current, ...changements };
      setEtat("en_attente");
      clearTimeout(minuterie.current);
      minuterie.current = setTimeout(() => void enregistrer(), DELAI_MS);
    },
    [enregistrer],
  );

  return { cabinet, maj, etat, enregistrer };
}
