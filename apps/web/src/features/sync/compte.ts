import type { AppareilListe, Changement, Devis, ReponseConnexion, Template } from "@dental-quote/core";
import { type Appareil, db, lireAppareil, terminerAccueil } from "@/db";
import { marquerDistante, nouvelHlc, recevoirHlc } from "@/db/horloge";
import { appelerApi } from "./api";
import { synchroniser, telechargerChangements, useSync } from "./moteur";
import { ecrireEtatSync, ecrireSession, effacerSession, ETAT_INITIAL, lireSession } from "./session";

export type Identifiants = { email: string; motDePasse: string; nomAppareil: string };

/** Nom proposé pour cet appareil (modifiable), d'après le navigateur. */
export function nomAppareilParDefaut(): string {
  const ua = navigator.userAgent;
  if (/iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return "Tablette";
  if (/Mobi|iPhone|Android/i.test(ua)) return "Téléphone";
  return "Ordinateur";
}

const fusionner = (a: Record<string, number>, b: Record<string, number>) => {
  const r = { ...a };
  for (const [annee, n] of Object.entries(b)) r[annee] = Math.max(r[annee] ?? 0, n);
  return r;
};

async function appareilCourant(): Promise<Appareil> {
  const a = await lireAppareil();
  if (!a) throw new Error("Appareil non initialisé");
  return a;
}

/** Crée le compte du cabinet avec les données de cet appareil, qui devient l'appareil A. */
export async function creerCompte({ email, motDePasse, nomAppareil }: Identifiants): Promise<void> {
  const appareil = await appareilCourant();
  const r = await appelerApi<ReponseConnexion>("/auth/inscription", {
    methode: "POST",
    corps: { email, motDePasse, cabinetId: appareil.cabinetId, appareil: { id: appareil.deviceId, nom: nomAppareil } },
  });
  await ouvrirSession(r, email);
}

/** Connecte cet appareil au compte d'un cabinet (e-mail et mot de passe). */
export async function seConnecter({ email, motDePasse, nomAppareil }: Identifiants): Promise<void> {
  const appareil = await appareilCourant();
  const r = await appelerApi<ReponseConnexion>("/auth/connexion", {
    methode: "POST",
    corps: { email, motDePasse, appareil: { id: appareil.deviceId, nom: nomAppareil } },
  });
  await ouvrirSession(r, email);
}

/** Ajoute cet appareil à un cabinet avec un code d'invitation affiché sur un appareil déjà connecté. */
export async function utiliserInvitation(code: string, nomAppareil: string): Promise<void> {
  const appareil = await appareilCourant();
  const r = await appelerApi<ReponseConnexion>("/auth/invitation/utiliser", {
    methode: "POST",
    corps: { code, appareil: { id: appareil.deviceId, nom: nomAppareil } },
  });
  await ouvrirSession(r, "");
}

async function ouvrirSession(r: ReponseConnexion, email: string) {
  const appareil = await appareilCourant();
  const session = { jeton: r.jeton, cabinetId: r.cabinetId, email, nomAppareil: r.appareil.nom };
  if (r.cabinetId === appareil.cabinetId) {
    // Même cabinet (création du compte, ou reconnexion) : on garde tout et on envoie ce qui manque.
    await db.transaction("rw", db.meta, async () => {
      await db.meta.put({
        cle: "appareil",
        valeur: { ...appareil, lettre: r.appareil.lettre, compteurs: fusionner(appareil.compteurs, r.appareil.compteurs) } satisfies Appareil,
      });
      await ecrireSession(session);
      await ecrireEtatSync(ETAT_INITIAL);
    });
  } else {
    await adopterCabinet(r, session, appareil);
  }
  await terminerAccueil();
  useSync.setState({ statut: "inactif" });
  await synchroniser();
}

/**
 * Cet appareil rejoint un autre cabinet : il prend le profil et les modèles du cabinet,
 * et y apporte ses propres devis (les brouillons passent sur un modèle du cabinet si besoin).
 * Les données du cabinet sont téléchargées avant toute modification locale : en cas d'échec
 * réseau, l'appareil reste tel quel.
 */
async function adopterCabinet(r: ReponseConnexion, session: Parameters<typeof ecrireSession>[0], appareil: Appareil) {
  const { changements, curseur } = await telechargerChangements(r.jeton, 0);
  const deTable = <T,>(t: Changement["table"]) => changements.filter((c) => c.table === t).map((c) => c.record as T);
  const modeles = deTable<Template>("templates").filter((t) => !t.deletedAt);
  const parDefaut = modeles.find((t) => t.parDefaut) ?? modeles[0];

  await db.transaction("rw", [db.cabinets, db.templates, db.devis, db.meta], async (tx) => {
    marquerDistante(tx); // les enregistrements reçus gardent leur horodatage ; les devis locaux sont tamponnés à la main
    await db.cabinets.clear();
    await db.templates.clear();
    for (const c of changements) recevoirHlc(String(c.record.hlc));
    await db.cabinets.bulkPut(deTable("cabinets"));
    await db.templates.bulkPut(deTable("templates"));

    const ids = new Set(modeles.map((t) => t.id));
    const locaux = (await db.devis.toArray()).filter((d) => d.cabinetId !== r.cabinetId);
    const recus = deTable<Devis>("devis");
    await db.devis.bulkPut(recus);
    await db.devis.bulkPut(
      locaux.map((d) => ({
        ...d,
        cabinetId: r.cabinetId,
        templateId: d.statut === "brouillon" && !ids.has(d.templateId) && parDefaut ? parDefaut.id : d.templateId,
        hlc: nouvelHlc(),
      })),
    );
    await db.meta.put({
      cle: "appareil",
      valeur: { deviceId: appareil.deviceId, cabinetId: r.cabinetId, lettre: r.appareil.lettre, compteurs: r.appareil.compteurs } satisfies Appareil,
    });
    await ecrireSession(session);
    await ecrireEtatSync({ ...ETAT_INITIAL, curseur });
  });
}

/** Déconnecte cet appareil : ses devis restent, la synchronisation s'arrête. */
export async function seDeconnecter(): Promise<void> {
  const session = await lireSession();
  if (session) await appelerApi("/auth/deconnexion", { methode: "POST", jeton: session.jeton }).catch(() => undefined);
  await effacerSession();
  useSync.setState({ statut: "deconnecte", derniere: undefined, message: undefined });
}

export async function listerAppareils(): Promise<AppareilListe[]> {
  const session = await lireSession();
  if (!session) return [];
  return appelerApi<AppareilListe[]>("/appareils", { jeton: session.jeton });
}

export async function retirerAppareil(id: string): Promise<void> {
  const session = await lireSession();
  if (session) await appelerApi(`/appareils/${encodeURIComponent(id)}`, { methode: "DELETE", jeton: session.jeton });
}

export async function creerInvitation(): Promise<{ code: string; expireLe: string }> {
  const session = await lireSession();
  if (!session) throw new Error("Appareil non connecté");
  return appelerApi("/auth/invitation", { methode: "POST", jeton: session.jeton });
}

export const MESSAGE_REVOCATION = "revocation";

/**
 * Appareil retiré du cabinet (perdu, volé, remplacé) : ses données locales sont effacées,
 * puis l'appli redémarre comme au premier lancement.
 */
export async function effacerApresRevocation(): Promise<void> {
  db.close();
  await db.delete();
  sessionStorage.setItem(MESSAGE_REVOCATION, "1");
  window.location.assign("/bienvenue");
}
