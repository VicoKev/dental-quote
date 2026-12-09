import type { EtatDevisIA } from "@dental-quote/core";
import { describe, expect, it, vi } from "vitest";
import { creerApp } from "./app";
import { configDepuisEnv } from "./config";
import { ErreurFournisseur } from "./erreurs";
import type { FournisseurIA } from "./fournisseurs/types";

const etat: EtatDevisIA = { patient: { nom: "" }, lignes: [], assurancesCabinet: [], modeles: [], total: 0 };

function fournisseur(nom: string, comportement: FournisseurIA["interpreter"]): FournisseurIA {
  return { nom, interpreter: vi.fn(comportement) };
}
const ok = (actions: unknown[]) => async () => ({ transcription: "t", message: "m", actions });

function requete(app: ReturnType<typeof creerApp>, corps: unknown, entetes: Record<string, string> = {}) {
  return app.request("/api/ia/commande", {
    method: "POST",
    headers: { "content-type": "application/json", ...entetes },
    body: JSON.stringify(corps),
  });
}

describe("API de l'assistant", () => {
  it("bascule sur le secours quand le principal atteint sa limite", async () => {
    const principal = fournisseur("gemini", async () => {
      throw new ErreurFournisseur("limite", "429", "gemini");
    });
    const secours = fournisseur("groq", ok([{ type: "ajouter_ligne", designation: "Extraction", prixUnitaire: 25000 }]));
    const app = creerApp(() => ({ fournisseurs: [principal, secours], avertissements: [] }));
    const r = await requete(app, { texte: "Extraction 25000", etat });
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ fournisseur: "groq", actions: [{ designation: "Extraction" }] });
  });

  it("ne bascule pas quand l'audio est inaudible", async () => {
    const principal = fournisseur("groq", async () => {
      throw new ErreurFournisseur("audio_illisible", "vide", "groq");
    });
    const secours = fournisseur("gemini", ok([]));
    const app = creerApp(() => ({ fournisseurs: [principal, secours], avertissements: [] }));
    const r = await requete(app, { texte: "x", etat });
    expect(r.status).toBe(422);
    expect(secours.interpreter).not.toHaveBeenCalled();
  });

  it("écarte les actions invalides proposées par le modèle", async () => {
    const app = creerApp(() => ({
      fournisseurs: [
        fournisseur("gemini", ok([
          { type: "ajouter_ligne", designation: "Couronne", prixUnitaire: 0 },
          { type: "definir_validite", jours: 10 },
          { type: "retirer_remise" },
        ])),
      ],
      avertissements: [],
    }));
    const corps = (await (await requete(app, { texte: "x", etat })).json()) as { actions: unknown[]; rejetees: unknown[] };
    expect(corps.actions).toEqual([{ type: "retirer_remise" }]);
    expect(corps.rejetees).toHaveLength(2);
  });

  it("exige le code d'accès quand il est configuré", async () => {
    const app = creerApp(() => ({ fournisseurs: [fournisseur("simulation", ok([]))], codeAcces: "secret", avertissements: [] }));
    expect((await requete(app, { texte: "x", etat })).status).toBe(401);
    expect((await requete(app, { texte: "x", etat }, { "x-code-acces": "mauvais" })).status).toBe(401);
    expect((await requete(app, { texte: "x", etat }, { "x-code-acces": "secret" })).status).toBe(200);
  });

  it("refuse une requête sans consigne ni audio, ou un audio trop lourd", async () => {
    const app = creerApp(() => ({ fournisseurs: [fournisseur("simulation", ok([]))], avertissements: [] }));
    expect((await requete(app, { etat })).status).toBe(400);

    const formulaire = new FormData();
    formulaire.append("requete", JSON.stringify({ etat }));
    formulaire.append("audio", new Blob([new Uint8Array(3 * 1024 * 1024)], { type: "audio/wav" }), "a.wav");
    const r = await app.request("/api/ia/commande", { method: "POST", body: formulaire });
    expect(r.status).toBe(413);
  });

  it("accepte une dictée envoyée en multipart", async () => {
    const simu = fournisseur("simulation", ok([]));
    const app = creerApp(() => ({ fournisseurs: [simu], avertissements: [] }));
    const formulaire = new FormData();
    formulaire.append("requete", JSON.stringify({ etat }));
    formulaire.append("audio", new Blob([new Uint8Array(1000)], { type: "audio/wav" }), "a.wav");
    const r = await app.request("/api/ia/commande", { method: "POST", body: formulaire });
    expect(r.status).toBe(200);
    expect(vi.mocked(simu.interpreter).mock.calls[0]?.[0].audio?.type).toBe("audio/wav");
  });

  it("indique son état sans révéler de secret", async () => {
    const app = creerApp(() => configDepuisEnv({ IA_FOURNISSEUR: "simulation", IA_CODE_ACCES: "secret" }));
    const corps = await (await app.request("/api/ia/etat")).json();
    expect(corps).toEqual({ disponible: true, fournisseurs: ["simulation"], simulation: true, codeRequis: true });
    expect(JSON.stringify(corps)).not.toContain("secret");
  });
});

describe("configuration", () => {
  it("prend Gemini en principal et Groq en secours quand les deux clés existent", () => {
    const c = configDepuisEnv({ GEMINI_API_KEY: "g", GROQ_API_KEY: "q", GROQ_MODELE: "m" });
    expect(c.fournisseurs.map((f) => f.nom)).toEqual(["gemini", "groq"]);
  });
  it("respecte IA_FOURNISSEUR", () => {
    const c = configDepuisEnv({ IA_FOURNISSEUR: "groq", GEMINI_API_KEY: "g", GROQ_API_KEY: "q", GROQ_MODELE: "m" });
    expect(c.fournisseurs.map((f) => f.nom)).toEqual(["groq", "gemini"]);
  });
  it("signale Groq sans modèle et n'active rien sans clé", () => {
    const c = configDepuisEnv({ GROQ_API_KEY: "q" });
    expect(c.fournisseurs).toEqual([]);
    expect(c.avertissements[0]).toContain("GROQ_MODELE");
  });
});
