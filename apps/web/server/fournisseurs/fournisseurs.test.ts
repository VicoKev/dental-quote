import type { EtatDevisIA } from "@dental-quote/core";
import { describe, expect, it, vi } from "vitest";
import { ErreurFournisseur } from "../erreurs";
import { creerGemini } from "./gemini";
import { creerGroq } from "./groq";

const etat: EtatDevisIA = { patient: { nom: "" }, lignes: [], assurancesCabinet: [], modeles: [], total: 0 };
const reponseModele = JSON.stringify({ transcription: "Extraction de la 36", message: "Ajouté.", actions: [{ type: "retirer_remise" }] });
const json = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status, headers: { "content-type": "application/json" } });

describe("Gemini", () => {
  it("envoie l'audio en ligne et la consigne système, en mode JSON", async () => {
    const fetch = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => json({ candidates: [{ content: { parts: [{ text: reponseModele }] } }] }));
    const g = creerGemini({ cle: "cle-test", modele: "gemini-flash-latest", fetch });
    const r = await g.interpreter({ etat, audio: { donnees: new Uint8Array([1, 2, 3]), type: "audio/wav" } });

    expect(r.actions).toEqual([{ type: "retirer_remise" }]);
    const [url, init] = fetch.mock.calls[0]!;
    expect(String(url)).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent");
    expect((init!.headers as Record<string, string>)["x-goog-api-key"]).toBe("cle-test");
    const corps = JSON.parse(String(init!.body));
    expect(corps.generationConfig.responseMimeType).toBe("application/json");
    expect(corps.systemInstruction.parts[0].text).toContain("FDI");
    expect(corps.contents[0].parts[1].inlineData).toEqual({ mimeType: "audio/wav", data: "AQID" });
  });

  it("classe les erreurs HTTP pour la bascule", async () => {
    const limite = creerGemini({ cle: "k", modele: "m", fetch: async () => json({}, 429) });
    await expect(limite.interpreter({ etat, texte: "x" })).rejects.toMatchObject({ code: "limite" });
    const refus = creerGemini({ cle: "k", modele: "m", fetch: async () => json({ error: "clé invalide" }, 400) });
    await expect(refus.interpreter({ etat, texte: "x" })).rejects.toMatchObject({ code: "configuration" });
    const illisible = creerGemini({ cle: "k", modele: "m", fetch: async () => json({ candidates: [{ content: { parts: [{ text: "pas du json" }] } }] }) });
    await expect(illisible.interpreter({ etat, texte: "x" })).rejects.toBeInstanceOf(ErreurFournisseur);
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
