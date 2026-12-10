import {
  type Changement,
  hlcDe,
  LIMITE_PUSH,
  OCTETS_MAX_ECHANGE,
  prendreDansBudget,
  noeudDe,
  type ReponsePull,
  type ReponsePush,
  type TableSync,
} from "@dental-quote/core";
import type { Table } from "dexie";
import { create } from "zustand";
import { db, lireAppareil } from "@/db";
import { marquerDistante, recevoirHlc, surChangementLocal } from "@/db/horloge";
import { appelerApi, ErreurSync } from "./api";
import { ecrireEtatSync, type EtatSync, lireEtatSync, lireSession, type Session } from "./session";

export type StatutSync = "deconnecte" | "inactif" | "en_cours" | "erreur" | "hors_ligne" | "session_expiree";

type EtatMoteur = {
  statut: StatutSync;
  /** Date ISO de la dernière synchronisation réussie. */
  derniere?: string;
  message?: string;
};

export const useSync = create<EtatMoteur>(() => ({ statut: "deconnecte" }));

type Enregistrement = { id: string; cabinetId: string; hlc?: string; updatedAt: string };
const tables = (): Record<TableSync, Table<Enregistrement, string>> => ({
  cabinets: db.cabinets as unknown as Table<Enregistrement, string>,
  templates: db.templates as unknown as Table<Enregistrement, string>,
  devis: db.devis as unknown as Table<Enregistrement, string>,
});

/* ------------------------------------------------------------------ */
/* Envoi                                                               */
/* ------------------------------------------------------------------ */

/** Modifications faites sur cet appareil et pas encore envoyées, de la plus ancienne à la plus récente. */
async function aEnvoyer(deviceId: string, envoye: string): Promise<{ changements: Changement[]; reste: boolean }> {
  const lot: (Changement & { hlc: string })[] = [];
  for (const [table, t] of Object.entries(tables()) as [TableSync, Table<Enregistrement, string>][]) {
    const recents = await t.where("hlc").above(envoye).toArray();
    for (const r of recents) if (r.hlc && noeudDe(r.hlc) === deviceId) lot.push({ table, record: r, hlc: r.hlc });
  }
  const tries = lot.toSorted((a, b) => (a.hlc < b.hlc ? -1 : 1));
  const pris = prendreDansBudget(tries.slice(0, LIMITE_PUSH), OCTETS_MAX_ECHANGE, (c) => JSON.stringify(c.record).length);
  return { changements: pris.map(({ table, record }) => ({ table, record })), reste: pris.length < tries.length };
}

async function envoyer(session: Session, etat: EtatSync): Promise<EtatSync> {
  const appareil = await lireAppareil();
  if (!appareil) return etat;
  let courant = etat;
  for (;;) {
    const { changements, reste } = await aEnvoyer(appareil.deviceId, courant.envoye);
    const compteurs = JSON.stringify(appareil.compteurs);
    const compteursAJour = compteurs !== courant.compteursEnvoyes;
    if (changements.length === 0 && !compteursAJour) return courant;

    const r = await appelerApi<ReponsePush>("/sync/push", {
      methode: "POST",
      jeton: session.jeton,
      corps: { changements, compteurs: appareil.compteurs },
    });
    for (const refus of r.refuses) console.warn(`[sync] refusé par le serveur : ${refus.table}/${refus.id} — ${refus.erreur}`);
    const dernier = changements.at(-1)?.record.hlc;
    courant = { ...courant, envoye: typeof dernier === "string" ? dernier : courant.envoye, compteursEnvoyes: compteurs };
    await ecrireEtatSync(courant);
    if (!reste) return courant;
  }
}

/* ------------------------------------------------------------------ */
/* Réception                                                           */
/* ------------------------------------------------------------------ */

/**
 * Applique des enregistrements reçus : chacun remplace la version locale seulement
 * s'il est plus récent (une modification locale non encore envoyée est préservée).
 */
export async function appliquerRecus(changements: Changement[], cabinetId: string): Promise<number> {
  const t = tables();
  let appliques = 0;
  await db.transaction("rw", [db.cabinets, db.templates, db.devis], async (tx) => {
    marquerDistante(tx);
    for (const { table, record } of changements) {
      const r = record as Enregistrement;
      if (r.cabinetId !== cabinetId || typeof r.hlc !== "string") continue;
      recevoirHlc(r.hlc);
      const local = await t[table].get(r.id);
      if (!local || hlcDe(r) > hlcDe(local)) {
        await t[table].put(r);
        appliques++;
      }
    }
  });
  return appliques;
}

/** Récupère tous les changements depuis un curseur (plusieurs pages si besoin), sans les appliquer. */
export async function telechargerChangements(jeton: string, depuis: number): Promise<{ changements: Changement[]; curseur: number }> {
  const changements: Changement[] = [];
  let curseur = depuis;
  for (;;) {
    const page = await appelerApi<ReponsePull>(`/sync/pull?since=${curseur}`, { jeton });
    changements.push(...page.changements);
    curseur = page.curseur;
    if (!page.encore) return { changements, curseur };
  }
}

async function recevoir(session: Session, etat: EtatSync): Promise<EtatSync> {
  let courant = etat;
  for (;;) {
    const page = await appelerApi<ReponsePull>(`/sync/pull?since=${courant.curseur}`, { jeton: session.jeton });
    if (page.changements.length > 0) await appliquerRecus(page.changements, session.cabinetId);
    courant = { ...courant, curseur: page.curseur };
    await ecrireEtatSync(courant);
    if (!page.encore) return courant;
  }
}

/* ------------------------------------------------------------------ */
/* Cycle de synchronisation                                            */
/* ------------------------------------------------------------------ */

let enCours: Promise<void> | null = null;
let relancer = false;

/** Rappel en cas de retrait de l'appareil (effacement des données locales), fourni par l'appli. */
let surRevocation: (() => Promise<void>) | null = null;
export function quandRevoque(rappel: () => Promise<void>) {
  surRevocation = rappel;
}

/** Envoie puis reçoit. Un seul cycle à la fois ; une demande pendant un cycle en relance un juste après. */
export function synchroniser(): Promise<void> {
  if (enCours) {
    relancer = true;
    return enCours;
  }
  enCours = (async () => {
    try {
      do {
        relancer = false;
        await cycle();
      } while (relancer);
    } finally {
      enCours = null;
    }
  })();
  return enCours;
}

async function cycle() {
  const session = await lireSession();
  if (!session) return useSync.setState({ statut: "deconnecte", message: undefined });
  if (!navigator.onLine) return useSync.setState({ statut: "hors_ligne", message: undefined });

  useSync.setState({ statut: "en_cours", message: undefined });
  try {
    let etat = await lireEtatSync();
    etat = await envoyer(session, etat);
    etat = await recevoir(session, etat);
    const derniere = new Date().toISOString();
    await ecrireEtatSync({ ...etat, derniere });
    useSync.setState({ statut: "inactif", derniere, message: undefined });
  } catch (e) {
    if (e instanceof ErreurSync && e.code === "revoque") {
      useSync.setState({ statut: "deconnecte" });
      await surRevocation?.();
      return;
    }
    if (e instanceof ErreurSync && e.code === "non_connecte") {
      return useSync.setState({ statut: "session_expiree", message: e.message });
    }
    if (e instanceof ErreurSync && e.code === "hors_ligne") return useSync.setState({ statut: "hors_ligne" });
    useSync.setState({ statut: "erreur", message: e instanceof ErreurSync ? e.message : "La synchronisation a échoué." });
  }
}

/* ------------------------------------------------------------------ */
/* Déclencheurs                                                        */
/* ------------------------------------------------------------------ */

const DELAI_APRES_MODIFICATION_MS = 2000;
const PERIODE_MS = 60_000;
let demarre = false;

/**
 * Synchronise 2 s après une modification, au retour du réseau, au retour sur l'appli
 * et toutes les minutes quand elle est ouverte.
 */
export function demarrerSync() {
  if (demarre) return;
  demarre = true;
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  surChangementLocal(() => {
    clearTimeout(minuterie);
    minuterie = setTimeout(() => void synchroniser(), DELAI_APRES_MODIFICATION_MS);
  });
  window.addEventListener("online", () => void synchroniser());
  window.addEventListener("offline", () => {
    if (useSync.getState().statut !== "deconnecte") useSync.setState({ statut: "hors_ligne" });
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void synchroniser();
  });
  setInterval(() => {
    if (document.visibilityState === "visible") void synchroniser();
  }, PERIODE_MS);
  void lireEtatSync().then((e) => useSync.setState({ derniere: e.derniere }));
  void synchroniser();
}
