import type { EtatDevisIA } from "@dental-quote/core";
import { describe, expect, it, vi } from "vitest";
import { ErreurFournisseur } from "../erreurs";
import { creerGemini, lireModelesGemini, MODELES_GEMINI_PAR_DEFAUT } from "./gemini";
import { creerGroq } from "./groq";

const etat: EtatDevisIA = { patient: { nom: "" }, lignes: [], assurancesCabinet: [], modeles: [], total: 0 };
const reponseModele = JSON.stringify({ transcription: "Extraction de la 36", message: "Ajouté.", actions: [{ type: "retirer_remise" }] });
const json = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status, headers: { "content-type": "application/json" } });

describe("Gemini", () => {
  it("envoie l'audio en ligne et la consigne système, en mode JSON", async () => {
    const fetch = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => json({ candidates: [{ content: { parts: [{ text: reponseModele }] } }] }));
    const g = creerGemini({ cle: "cle-test", modeles: ["gemini-3.5-flash-lite"], fetch });
    const r = await g.interpreter({ etat, audio: { donnees: new Uint8Array([1, 2, 3]), type: "audio/wav" } });

    expect(r.actions).toEqual([{ type: "retirer_remise" }]);
    const [url, init] = fetch.mock.calls[0]!;
    expect(String(url)).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
    expect((init!.headers as Record<string, string>)["x-goog-api-key"]).toBe("cle-test");
    const corps = JSON.parse(String(init!.body));
    expect(corps.generationConfig.responseMimeType).toBe("application/json");
    expect(corps.systemInstruction.parts[0].text).toContain("FDI");
    expect(corps.contents[0].parts[1].inlineData).toEqual({ mimeType: "audio/wav", data: "AQID" });
  });

  it("classe les erreurs HTTP pour la bascule", async () => {
    const limite = creerGemini({ cle: "k", modeles: ["m"], fetch: async () => json({}, 429) });
    await expect(limite.interpreter({ etat, texte: "x" })).rejects.toMatchObject({ code: "limite" });
    const refus = creerGemini({ cle: "k", modeles: ["m"], fetch: async () => json({ error: "clé invalide" }, 400) });
    await expect(refus.interpreter({ etat, texte: "x" })).rejects.toMatchObject({ code: "configuration" });
    const illisible = creerGemini({ cle: "k", modeles: ["m"], fetch: async () => json({ candidates: [{ content: { parts: [{ text: "pas du json" }] } }] }) });
    await expect(illisible.interpreter({ etat, texte: "x" })).rejects.toBeInstanceOf(ErreurFournisseur);
  });

  it("passe au modèle suivant quand le quota du premier est épuisé, et l'écarte un moment", async () => {
    let t = 0;
    const appels: string[] = [];
    const fetch = vi.fn(async (url: string | URL | Request) => {
      const modele = /models\/([^:]+):/.exec(String(url))![1]!;
      appels.push(modele);
      if (modele === "a") return json({ error: { message: "Quota exceeded for metric: x/generate_content_free_tier_requests, limit: 20" } }, 429);
      if (modele === "b") return json({}, 404);
      return json({ candidates: [{ content: { parts: [{ text: reponseModele }] } }] });
    });
    const g = creerGemini({ cle: "k", modeles: ["a", "b", "c"], fetch, maintenant: () => t });

    await expect(g.interpreter({ etat, texte: "x" })).resolves.toMatchObject({ message: "Ajouté." });
    expect(appels).toEqual(["a", "b", "c"]);
    // a et b sont écartés : l'appel suivant va droit à c.
    await g.interpreter({ etat, texte: "x" });
    expect(appels.slice(3)).toEqual(["c"]);
    // Passé le délai, a est réessayé.
    t = 16 * 60_000;
    await g.interpreter({ etat, texte: "x" });
    expect(appels.slice(4)).toEqual(["a", "b", "c"]);
  });

  it("remonte la limite si tous les modèles sont épuisés, et ne saute pas sur une erreur de configuration", async () => {
    const epuise = creerGemini({ cle: "k", modeles: ["a", "b"], fetch: async () => json({}, 429) });
    await expect(epuise.interpreter({ etat, texte: "x" })).rejects.toMatchObject({ code: "limite" });
    const fetch = vi.fn(async () => json({ error: "clé invalide" }, 400));
    const refus = creerGemini({ cle: "k", modeles: ["a", "b"], fetch });
    await expect(refus.interpreter({ etat, texte: "x" })).rejects.toMatchObject({ code: "configuration" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("lit la liste de modèles depuis la variable d'environnement", () => {
    expect(lireModelesGemini(" a , b,,c ")).toEqual(["a", "b", "c"]);
    expect(lireModelesGemini("")).toEqual(MODELES_GEMINI_PAR_DEFAUT);
    expect(lireModelesGemini(undefined)).toEqual(MODELES_GEMINI_PAR_DEFAUT);
  });
});

describe("Groq", () => {
  it("transcrit avec Whisper puis interprète, et garde la transcription de Whisper", async () => {
    const fetch = vi.fn(async (url: string | URL | Request, _init?: RequestInit) =>
      String(url).endsWith("/audio/transcriptions")
        ? json({ text: "Extraction de la trente-six à vingt-cinq mille" })
        : json({ choices: [{ message: { content: "```json\n" + reponseModele + "\n```" } }] }),
    );
    const g = creerGroq({ cle: "k", modele: "modele-test", modeleTranscription: "whisper-large-v3-turbo", fetch });
    const r = await g.interpreter({ etat, audio: { donnees: new Uint8Array([1]), type: "audio/wav" } });

    expect(r.transcription).toBe("Extraction de la trente-six à vingt-cinq mille");
    const transcription = fetch.mock.calls[0]![1]!.body as FormData;
    expect(transcription.get("model")).toBe("whisper-large-v3-turbo");
    expect(transcription.get("language")).toBe("fr");
    const chat = JSON.parse(String(fetch.mock.calls[1]![1]!.body));
    expect(chat.response_format).toEqual({ type: "json_object" });
    expect(chat.messages[1].content).toContain("trente-six");
  });

  it("signale une dictée sans parole", async () => {
    const g = creerGroq({ cle: "k", modele: "m", modeleTranscription: "w", fetch: async () => json({ text: "  " }) });
    await expect(g.interpreter({ etat, audio: { donnees: new Uint8Array([1]), type: "audio/wav" } })).rejects.toMatchObject({ code: "audio_illisible" });
  });
});

describe("reprises sur erreur passagère", () => {
  it("réessaie après un 503 puis réussit ; ne réessaie pas un 429", async () => {
    const { fetchAvecReprises } = await import("../erreurs");
    const statuts = [503, 200];
    const f503 = vi.fn(async () => new Response("{}", { status: statuts.shift() }));
    const r = await fetchAvecReprises(f503 as unknown as typeof fetch, "https://x", {}, "test", [1, 1]);
    expect(r.status).toBe(200);
    expect(f503).toHaveBeenCalledTimes(2);

    const f429 = vi.fn(async () => new Response("{}", { status: 429 }));
    expect((await fetchAvecReprises(f429 as unknown as typeof fetch, "https://x", {}, "test", [1, 1])).status).toBe(429);
    expect(f429).toHaveBeenCalledTimes(1);
  });

  it("signale un service injoignable après les reprises", async () => {
    const { fetchAvecReprises } = await import("../erreurs");
    const panne = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(fetchAvecReprises(panne as unknown as typeof fetch, "https://x", {}, "test", [1, 1])).rejects.toThrow("injoignable");
    expect(panne).toHaveBeenCalledTimes(3);
  });
});
