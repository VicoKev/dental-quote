// oxlint-disable-next-line import/no-unassigned-import -- installe IndexedDB en mémoire pour Dexie
import "fake-indexeddb/auto";
import { creerDevis, noeudDe } from "@dental-quote/core";
import { beforeAll, describe, expect, it } from "vitest";
import { creerApp } from "../../../server/app";
import { type BaseDonnees, enregistrements } from "../../../server/sync/base";
import { connecterLocal as connecter } from "../../../server/sync/pilotes";
import { db, initialiserBase, lireAppareil, reserverNumero } from "@/db";
import { genererId, maintenant } from "@/lib/ids";
import { utiliserFetch } from "./api";
import { creerCompte, creerInvitation, utiliserInvitation } from "./compte";
import { synchroniser, useSync } from "./moteur";
import { lireSession } from "./session";

// Deux « appareils » successifs dans le même processus : le serveur réel (PGlite en mémoire),
// et la base IndexedDB simulée, effacée entre les deux pour représenter un nouvel appareil.

let base: BaseDonnees;
Object.defineProperty(globalThis.navigator, "onLine", { configurable: true, get: () => true });

beforeAll(async () => {
  base = await connecter({});
  const app = creerApp(() => ({ fournisseurs: [], avertissements: [] }), { base: async () => base, sync: { hachage: { N: 1024, r: 8, p: 1 } } });
  utiliserFetch(async (entree, init) => app.request(String(entree), init));
});

async function nouveauDevis(patient: string) {
  const appareil = (await lireAppareil())!;
  const templates = await db.templates.where("cabinetId").equals(appareil.cabinetId).toArray();
  const d = creerDevis({
    id: genererId(),
    cabinetId: appareil.cabinetId,
    deviceId: appareil.deviceId,
    templateId: templates[0]!.id,
    validiteJours: 30,
    maintenant: maintenant(),
  });
  await db.devis.add({ ...d, patient: { nom: patient } });
  return d.id;
}

const surServeur = async () => (await base.select().from(enregistrements)).map((e) => ({ table: e.table, donnees: e.donnees }));

describe("synchronisation de bout en bout (appli ↔ serveur)", () => {
  let cabinetA = "";
  let devisA = "";
  let code = "";

  it("appareil A : crée le compte et envoie tout ce qu'il a", async () => {
    const appareil = await initialiserBase();
    cabinetA = appareil.cabinetId;
    devisA = await nouveauDevis("Patient Fictif A");
    await reserverNumero();

    const d = await db.devis.get(devisA);
    expect(noeudDe(d!.hlc!)).toBe(appareil.deviceId); // tamponné automatiquement

    await creerCompte({ email: "dr.a@exemple.bj", motDePasse: "motdepasse-test", nomAppareil: "Ordinateur" });
    expect(useSync.getState().statut).toBe("inactif");
    const serveur = await surServeur();
    expect(serveur.filter((e) => e.table === "cabinets")).toHaveLength(1);
    expect(serveur.filter((e) => e.table === "templates")).toHaveLength(4);
    expect(serveur.find((e) => e.table === "devis")?.donnees).toMatchObject({ patient: { nom: "Patient Fictif A" } });

    // Rien à renvoyer au cycle suivant.
    const avant = await surServeur();
    await synchroniser();
    expect(await surServeur()).toEqual(avant);

    ({ code } = await creerInvitation());
  });

  it("appareil B : rejoint le cabinet, prend son profil et ses modèles, y apporte ses devis", async () => {
    db.close();
    await db.delete();
    await db.open();
    const appareilB = await initialiserBase();
    expect(appareilB.cabinetId).not.toBe(cabinetA);
    const devisB = await nouveauDevis("Patient Fictif B");

    await utiliserInvitation(code, "Tablette");

    const apres = (await lireAppareil())!;
    expect(apres).toMatchObject({ cabinetId: cabinetA, lettre: "B", compteurs: {} });
    expect((await lireSession())?.cabinetId).toBe(cabinetA);
    expect(await db.cabinets.toArray()).toHaveLength(1);
    expect((await db.cabinets.toArray())[0]!.id).toBe(cabinetA);
    const modeles = await db.templates.toArray();
    expect(modeles).toHaveLength(4);
    expect(modeles.every((t) => t.cabinetId === cabinetA)).toBe(true);

    const devis = await db.devis.toArray();
    expect(devis.map((d) => d.patient.nom).toSorted()).toEqual(["Patient Fictif A", "Patient Fictif B"]);
    const b = devis.find((d) => d.id === devisB)!;
    expect(b.cabinetId).toBe(cabinetA);
    expect(modeles.some((t) => t.id === b.templateId)).toBe(true); // brouillon rattaché à un modèle du cabinet

    // Le devis de B est arrivé sur le serveur.
    expect((await surServeur()).some((e) => e.table === "devis" && (e.donnees as { id: string }).id === devisB)).toBe(true);
  });

  it("une modification locale part au cycle suivant ; la plus récente l'emporte", async () => {
    const d = (await db.devis.get(devisA))!;
    await db.devis.put({ ...d, patient: { nom: "Patient Fictif A (modifié sur B)" }, updatedAt: maintenant() });
    await synchroniser();
    const serveur = (await surServeur()).find((e) => (e.donnees as { id: string }).id === devisA)!;
    expect(serveur.donnees).toMatchObject({ patient: { nom: "Patient Fictif A (modifié sur B)" } });
  });
});
