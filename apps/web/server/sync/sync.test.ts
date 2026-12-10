import { formaterHlc, modelesInitiaux, type ReponsePull } from "@dental-quote/core";
import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { creerApp } from "../app";
import type { BaseDonnees } from "./base";
import { connecterLocal as connecter } from "./pilotes";
import type { AppareilListe, ReponseConnexion } from "./routes";
import { hacherMotDePasse, lettreAppareil, normaliserCode, verifierMotDePasse } from "./securite";

const HACHAGE = { N: 2 ** 10, r: 8, p: 1 }; // allégé pour la vitesse des tests

let base: BaseDonnees;
let app: ReturnType<typeof creerApp>;

beforeAll(async () => {
  base = await connecter({}); // PGlite en mémoire, partagée ; vidée avant chaque test
});

beforeEach(async () => {
  await base.execute(sql`TRUNCATE comptes, appareils, invitations, enregistrements`);
  app = creerApp(() => ({ fournisseurs: [], avertissements: [] }), { base: async () => base, sync: { hachage: HACHAGE } });
});

const json = (chemin: string, corps: unknown, jeton?: string, methode = "POST") =>
  app.request(`/api${chemin}`, {
    method: methode,
    headers: { "content-type": "application/json", ...(jeton ? { authorization: `Bearer ${jeton}` } : {}) },
    body: corps === undefined ? undefined : JSON.stringify(corps),
  });
const get = (chemin: string, jeton: string) => app.request(`/api${chemin}`, { headers: { authorization: `Bearer ${jeton}` } });

const CABINET = "cab-00000001";
async function inscrire(email = "dr.fictif@exemple.bj"): Promise<ReponseConnexion> {
  const r = await json("/auth/inscription", {
    email,
    motDePasse: "motdepasse-test",
    cabinetId: CABINET,
    appareil: { id: "appareil-A-0001", nom: "Ordinateur accueil", compteurs: { "2026": 3 } },
  });
  expect(r.status).toBe(200);
  return r.json();
}

function devis(id: string, hlc: string, patient = "Patient Fictif", cabinetId = CABINET) {
  return {
    id, cabinetId, hlc, updatedAt: "2026-12-08T10:00:00.000Z", deviceId: "appareil-A-0001", templateId: "t1",
    statut: "brouillon", creeLe: "2026-12-08T10:00:00.000Z", validiteJours: 30, patient: { nom: patient }, lignes: [],
  };
}

const connexion = (motDePasse: string) =>
  json("/auth/connexion", { email: "dr.fictif@exemple.bj", motDePasse, appareil: { id: "appareil-A-0001", nom: "Ordinateur accueil" } });

describe("sécurité", () => {
  it("hache et vérifie un mot de passe", async () => {
    const h = await hacherMotDePasse("secret-long", HACHAGE);
    expect(h).toMatch(/^scrypt\$/);
    expect(await verifierMotDePasse("secret-long", h)).toBe(true);
    expect(await verifierMotDePasse("secret-lonG", h)).toBe(false);
  });

  it("attribue les lettres A…Z puis AA", () => {
    expect([0, 1, 25, 26, 27, 51, 52].map(lettreAppareil)).toEqual(["A", "B", "Z", "AA", "AB", "AZ", "BA"]);
  });

  it("normalise la saisie d'un code", () => expect(normaliserCode("ab3d-ef7h ")).toBe("AB3DEF7H"));
});

describe("compte et appareils", () => {
  it("inscrit le cabinet : le premier appareil reçoit la lettre A et garde ses compteurs", async () => {
    const r = await inscrire();
    expect(r).toMatchObject({ cabinetId: CABINET, appareil: { lettre: "A", compteurs: { "2026": 3 } } });
    expect(r.jeton.length).toBeGreaterThan(30);
    const doublon = await json("/auth/inscription", {
      email: "DR.FICTIF@exemple.bj", motDePasse: "autre-mdp-123", cabinetId: "cab-00000002",
      appareil: { id: "appareil-X-0001", nom: "Autre" },
    });
    expect(doublon.status).toBe(409);
  });

  it("refuse un mot de passe trop court", async () => {
    const r = await json("/auth/inscription", { email: "a@b.bj", motDePasse: "court", cabinetId: CABINET, appareil: { id: "appareil-A-0001", nom: "x" } });
    expect(r.status).toBe(400);
    expect((await r.json()).message).toMatch(/8 caractères/);
  });

  it("ajoute un appareil par code d'invitation, à usage unique", async () => {
    const a = await inscrire();
    const { code } = await (await json("/auth/invitation", {}, a.jeton)).json();
    expect(code).toMatch(/^[A-Z2-9]{8}$/);
    const b = await json("/auth/invitation/utiliser", { code: code.toLowerCase(), appareil: { id: "appareil-B-0001", nom: "Tablette" } });
    expect(b.status).toBe(200);
    expect(await b.json()).toMatchObject({ cabinetId: CABINET, appareil: { lettre: "B" } });
    const reutilise = await json("/auth/invitation/utiliser", { code, appareil: { id: "appareil-C-0001", nom: "Téléphone" } });
    expect(reutilise.status).toBe(404);
  });

  it("reconnecte un appareil connu avec sa lettre et ses compteurs ; bloque après 5 échecs", async () => {
    await inscrire();
    const ok = await connexion("motdepasse-test");
    expect(await ok.json()).toMatchObject({ appareil: { lettre: "A", compteurs: { "2026": 3 } } });

    for (let i = 0; i < 5; i++) expect((await connexion("mauvais")).status).toBe(401);
    expect((await connexion("motdepasse-test")).status).toBe(429);
  });

  it("ne révèle pas si un compte existe", async () => {
    const r = await json("/auth/connexion", { email: "inconnu@exemple.bj", motDePasse: "x", appareil: { id: "appareil-Z-0001", nom: "z" } });
    expect(r.status).toBe(401);
    expect((await r.json()).message).toBe("Adresse e-mail ou mot de passe incorrect.");
  });

  it("liste et retire un appareil ; l'appareil retiré est refusé", async () => {
    const a = await inscrire();
    const { code } = await (await json("/auth/invitation", {}, a.jeton)).json();
    const b: ReponseConnexion = await (await json("/auth/invitation/utiliser", { code, appareil: { id: "appareil-B-0001", nom: "Tablette" } })).json();

    const liste: AppareilListe[] = await (await get("/appareils", a.jeton)).json();
    expect(liste.map((x) => [x.lettre, x.nom, x.actuel])).toEqual([["A", "Ordinateur accueil", true], ["B", "Tablette", false]]);

    expect((await json("/appareils/appareil-B-0001", undefined, a.jeton, "DELETE")).status).toBe(200);
    const refus = await get("/sync/pull?since=0", b.jeton);
    expect(refus.status).toBe(403);
    expect((await refus.json()).erreur).toBe("revoque");
    const reconnexion = await json("/auth/connexion", { email: "dr.fictif@exemple.bj", motDePasse: "motdepasse-test", appareil: { id: "appareil-B-0001", nom: "Tablette" } });
    expect(reconnexion.status).toBe(403);
  });

  it("exige une connexion pour synchroniser", async () => {
    expect((await app.request("/api/sync/pull")).status).toBe(401);
    expect((await get("/sync/pull", "faux-jeton")).status).toBe(401);
  });

  it("n'intercepte pas les routes de l'assistant", async () => {
    const r = await app.request("/api/ia/etat");
    expect(r.status).toBe(200);
  });
});

describe("synchronisation", () => {
  it("envoie puis reçoit les changements sur un autre appareil, avec curseur", async () => {
    const a = await inscrire();
    const { code } = await (await json("/auth/invitation", {}, a.jeton)).json();
    const b: ReponseConnexion = await (await json("/auth/invitation/utiliser", { code, appareil: { id: "appareil-B-0001", nom: "Tablette" } })).json();

    const [modele] = modelesInitiaux({ cabinetId: CABINET, maintenant: "2026-12-08T10:00:00.000Z", genererId: () => "t1" });
    const push = await json("/sync/push", {
      changements: [
        { table: "devis", record: devis("d1", formaterHlc(1000, 0, "A")) },
        { table: "templates", record: { ...modele, hlc: formaterHlc(1000, 1, "A") } },
      ],
    }, a.jeton);
    expect(await push.json()).toEqual({ acceptes: 2, refuses: [] });

    const pull: ReponsePull = await (await get("/sync/pull?since=0", b.jeton)).json();
    expect(pull.changements.map((c) => c.table).toSorted()).toEqual(["devis", "templates"]);
    expect(pull.encore).toBe(false);
    const suivant: ReponsePull = await (await get(`/sync/pull?since=${pull.curseur}`, b.jeton)).json();
    expect(suivant.changements).toEqual([]);
  });

  it("découpe la réception en pages bornées en taille (devis finalisés lourds)", async () => {
    const a = await inscrire();
    const [modele] = modelesInitiaux({ cabinetId: CABINET, maintenant: "2026-12-08T10:00:00.000Z", genererId: () => "t1" });
    // Cabinet figé avec un logo d'environ 1,4 Mo : trois devis dépassent le budget d'un échange (3 Mo).
    const cabinet = {
      id: CABINET, cabinetId: CABINET, updatedAt: "2026-12-08T10:00:00.000Z", nom: "Cabinet Fictif", adresse: "", telephones: [],
      praticiens: [], modesPaiement: [], assurances: [], purgeJours: 90, logo: `data:image/png;base64,${"A".repeat(1_400_000)}`,
    };
    for (const [i, id] of ["d1", "d2", "d3"].entries()) {
      const record = { ...devis(id, formaterHlc(1000 + i, 0, "A")), fige: { template: modele, cabinet } };
      expect(await (await json("/sync/push", { changements: [{ table: "devis", record }] }, a.jeton)).json()).toEqual({ acceptes: 1, refuses: [] });
    }

    const recus: string[] = [];
    let curseur = 0;
    for (let page = 0; page < 5; page++) {
      const r = await get(`/sync/pull?since=${curseur}`, a.jeton);
      const texte = await r.text();
      expect(texte.length).toBeLessThan(4_000_000);
      const p: ReponsePull = JSON.parse(texte);
      recus.push(...p.changements.map((c) => String(c.record.id)));
      curseur = p.curseur;
      if (!p.encore) break;
    }
    expect(recus).toEqual(["d1", "d2", "d3"]);
  });

  it("garde la modification la plus récente (HLC), quel que soit l'ordre d'arrivée", async () => {
    const a = await inscrire();
    await json("/sync/push", { changements: [{ table: "devis", record: devis("d1", formaterHlc(2000, 0, "B"), "Récent") }] }, a.jeton);
    const ancien = await json("/sync/push", { changements: [{ table: "devis", record: devis("d1", formaterHlc(1000, 0, "A"), "Ancien") }] }, a.jeton);
    expect((await ancien.json()).acceptes).toBe(0);
    const pull: ReponsePull = await (await get("/sync/pull?since=0", a.jeton)).json();
    expect(pull.changements).toHaveLength(1);
    expect((pull.changements[0]!.record as { patient: { nom: string } }).patient.nom).toBe("Récent");
  });

  it("refuse les enregistrements non conformes ou d'un autre cabinet", async () => {
    const a = await inscrire();
    const r = await json("/sync/push", {
      changements: [
        { table: "devis", record: devis("d2", formaterHlc(1, 0, "A"), "x", "autre-cabinet") },
        { table: "devis", record: { id: "d3", cabinetId: CABINET, hlc: "h" } },
        { table: "devis", record: { ...devis("d4", "h"), hlc: undefined } },
      ],
    }, a.jeton);
    const corps = await r.json();
    expect(corps.acceptes).toBe(0);
    expect(corps.refuses.map((x: { id: string }) => x.id)).toEqual(["d2", "d3", "d4"]);
  });

  it("isole les cabinets : un autre cabinet ne voit ni n'écrase rien", async () => {
    const a = await inscrire();
    await json("/sync/push", { changements: [{ table: "devis", record: devis("d1", formaterHlc(1000, 0, "A")) }] }, a.jeton);
    const autre: ReponseConnexion = await (await json("/auth/inscription", {
      email: "autre@exemple.bj", motDePasse: "motdepasse-test", cabinetId: "cab-autre-01", appareil: { id: "appareil-Z-0001", nom: "Z" },
    })).json();
    const vol = await json("/sync/push", { changements: [{ table: "devis", record: devis("d1", formaterHlc(9000, 0, "Z"), "Pirate", "cab-autre-01") }] }, autre.jeton);
    expect((await vol.json()).acceptes).toBe(0);
    expect((await (await get("/sync/pull?since=0", autre.jeton)).json()).changements).toEqual([]);
    const chezA: ReponsePull = await (await get("/sync/pull?since=0", a.jeton)).json();
    expect((chezA.changements[0]!.record as { patient: { nom: string } }).patient.nom).toBe("Patient Fictif");
  });

  it("remonte les compteurs de numérotation (le plus grand l'emporte)", async () => {
    const a = await inscrire();
    await json("/sync/push", { changements: [], compteurs: { "2026": 7 } }, a.jeton);
    await json("/sync/push", { changements: [], compteurs: { "2026": 5, "2027": 1 } }, a.jeton);
    const r = await json("/auth/connexion", { email: "dr.fictif@exemple.bj", motDePasse: "motdepasse-test", appareil: { id: "appareil-A-0001", nom: "PC" } });
    expect((await r.json()).appareil.compteurs).toEqual({ "2026": 7, "2027": 1 });
  });
});
