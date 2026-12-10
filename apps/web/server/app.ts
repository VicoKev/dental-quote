import { ActionIA, type ActionRejetee, EtatDevisIA } from "@dental-quote/core";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { creerCacheFournisseurs, ENTETE_CLE, formatCleValide, verifierCleGemini } from "./clePersonnelle";
import type { ConfigIA } from "./config";
import { ErreurFournisseur, justifieBascule } from "./erreurs";
import type { AudioIA, Fetch, FournisseurIA, SortieIA } from "./fournisseurs/types";
import type { BaseDonnees } from "./sync/base";
import { type OptionsSync, purgerServeur, routesSync } from "./sync/routes";

export type OptionsServeur = {
  /** Base de la synchronisation (absente : routes de synchronisation indisponibles). */
  base?: () => Promise<BaseDonnees> | undefined;
  /** Secret des tâches planifiées Vercel (en-tête Authorization: Bearer …). */
  secretCron?: string;
  sync?: OptionsSync;
  /** Appels vers Google avec la clé d'un cabinet (remplacé dans les tests). */
  fetchGemini?: Fetch;
};

/** 30 s de WAV mono 16 kHz ≈ 1 Mo : marge confortable, sous la limite de Vercel (4,5 Mo). */
const TAILLE_MAX_AUDIO = 2.5 * 1024 * 1024;
const DELAI_MAX_MS = 25_000;

const Requete = z.object({
  texte: z.string().trim().min(1).max(1000).optional(),
  etat: EtatDevisIA,
  question: z.string().max(300).optional(),
});

export type ReponseCommande = SortieIA & { rejetees: ActionRejetee[]; fournisseur: string };
export type ErreurApi = { erreur: string; message: string };

/** Comparaison en temps constant, pour ne pas laisser deviner le code caractère par caractère. */
function memeCode(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const MESSAGES: Record<string, string> = {
  limite: "L'assistant a atteint sa limite d'utilisation pour le moment. Réessayez dans une minute, ou saisissez à la main.",
  indisponible: "Le service d'IA ne répond pas. Réessayez dans un instant, ou saisissez à la main.",
  configuration: "L'assistant est mal configuré sur le serveur (clé ou modèle). La saisie manuelle reste disponible.",
  cle_limite:
    "Le quota gratuit de votre clé Gemini est atteint pour le moment (environ 60 dictées par jour). Réessayez plus tard, ou saisissez à la main.",
  cle_refusee: "Google refuse la clé Gemini enregistrée sur cet appareil. Vérifiez-la dans Réglages › Assistant.",
  reponse_invalide: "La réponse de l'IA était inexploitable. Reformulez la consigne, ou saisissez à la main.",
  audio_illisible: "Aucune parole n'a été reconnue. Parlez plus près du micro et réessayez.",
};

/**
 * API de l'assistant. `config` est lue à chaque requête : utile en développement
 * (le fichier .env peut changer) et sans coût en production.
 */
export function creerApp(config: () => ConfigIA, serveur: OptionsServeur = {}) {
  const app = new Hono();
  const base = serveur.base ?? (() => undefined);
  const fournisseurPersonnel = creerCacheFournisseurs(serveur.fetchGemini);

  app.route("/api", routesSync(base, serveur.sync));

  app.get("/api/cron/purge", async (c) => {
    if (!serveur.secretCron || !memeCode(c.req.header("authorization") ?? "", `Bearer ${serveur.secretCron}`)) {
      return c.json<ErreurApi>({ erreur: "interdit", message: "Accès refusé." }, 401);
    }
    const b = await base();
    if (!b) return c.json<ErreurApi>({ erreur: "non_configure", message: "Base non configurée." }, 503);
    return c.json({ supprimes: await purgerServeur(b) });
  });

  app.get("/api/ia/etat", (c) => {
    const { fournisseurs, codeAcces } = config();
    return c.json({
      disponible: fournisseurs.length > 0,
      fournisseurs: fournisseurs.map((f) => f.nom),
      simulation: fournisseurs[0]?.nom === "simulation",
      codeRequis: !!codeAcces,
    });
  });

  /** Vérifie une clé Gemini avant de l'enregistrer sur l'appareil (sans consommer de quota). */
  app.post("/api/ia/cle", async (c) => {
    const cle = c.req.header(ENTETE_CLE)?.trim() ?? "";
    if (!formatCleValide(cle)) return c.json({ valide: false });
    const verification = await verifierCleGemini(cle, serveur.fetchGemini);
    if (verification === "indisponible") {
      return c.json<ErreurApi>({ erreur: "indisponible", message: "Google ne répond pas. Réessayez dans un instant." }, 503);
    }
    return c.json({ valide: verification === "valide" });
  });

  app.post(
    "/api/ia/commande",
    bodyLimit({
      maxSize: TAILLE_MAX_AUDIO + 200 * 1024,
      onError: (c) => c.json<ErreurApi>({ erreur: "trop_lourd", message: "Enregistrement trop long (30 secondes au maximum)." }, 413),
    }),
    async (c) => {
      // Clé du cabinet : son propre quota, sans code d'accès ni repli sur la clé du serveur.
      const cle = c.req.header(ENTETE_CLE)?.trim();
      let fournisseurs: FournisseurIA[];
      if (cle) {
        if (!formatCleValide(cle)) return c.json<ErreurApi>({ erreur: "cle", message: MESSAGES.cle_refusee! }, 403);
        fournisseurs = [fournisseurPersonnel(cle)];
      } else {
        const { fournisseurs: duServeur, codeAcces } = config();
        if (codeAcces && !memeCode(c.req.header("x-code-acces") ?? "", codeAcces)) {
          return c.json<ErreurApi>({ erreur: "code", message: "Code d'accès à l'assistant manquant ou incorrect." }, 401);
        }
        fournisseurs = duServeur;
      }
      if (fournisseurs.length === 0) {
        return c.json<ErreurApi>({ erreur: "non_configure", message: "L'assistant n'est pas configuré sur le serveur." }, 503);
      }

      // Corps : multipart (champ « requete » en JSON + fichier « audio ») ou JSON simple.
      let brut: unknown;
      let audio: AudioIA | undefined;
      try {
        if (c.req.header("content-type")?.includes("multipart/form-data")) {
          const formulaire = await c.req.formData();
          brut = JSON.parse(String(formulaire.get("requete") ?? "{}"));
          const fichier = formulaire.get("audio");
          if (fichier instanceof Blob && fichier.size > 0) {
            if (!fichier.type.startsWith("audio/")) {
              return c.json<ErreurApi>({ erreur: "requete", message: "Format audio non reconnu." }, 400);
            }
            if (fichier.size > TAILLE_MAX_AUDIO) {
              return c.json<ErreurApi>({ erreur: "trop_lourd", message: "Enregistrement trop long (30 secondes au maximum)." }, 413);
            }
            audio = { donnees: new Uint8Array(await fichier.arrayBuffer()), type: fichier.type };
          }
        } else {
          brut = await c.req.json();
        }
      } catch {
        return c.json<ErreurApi>({ erreur: "requete", message: "Requête illisible." }, 400);
      }
      const requete = Requete.safeParse(brut);
      if (!requete.success || (!audio && !requete.data.texte)) {
        return c.json<ErreurApi>({ erreur: "requete", message: "Requête incomplète : une dictée ou une consigne écrite est nécessaire." }, 400);
      }

      let derniere: ErreurFournisseur | undefined;
      for (const fournisseur of fournisseurs) {
        try {
          const sortie = await fournisseur.interpreter({ ...requete.data, audio }, AbortSignal.timeout(DELAI_MAX_MS));
          // Premier filtre côté serveur (montants, dents, actions autorisées) ;
          // l'appli revalide après avoir résolu les références L1, M1…
          const actions: unknown[] = [];
          const rejetees: ActionRejetee[] = [];
          for (const a of sortie.actions) {
            const r = ActionIA.safeParse(a);
            if (r.success) actions.push(r.data);
            else rejetees.push({ action: a, erreur: r.error.issues.map((i) => i.message).join(" ; ") });
          }
          return c.json<ReponseCommande>({ ...sortie, actions, rejetees, fournisseur: fournisseur.nom });
        } catch (e) {
          const erreur =
            e instanceof ErreurFournisseur
              ? e
              : new ErreurFournisseur(
                  e instanceof Error && e.name === "TimeoutError" ? "indisponible" : "reponse_invalide",
                  String(e),
                  fournisseur.nom,
                );
          // Journal technique, sans contenu du devis ni de la dictée.
          console.error(`[ia] ${fournisseur.nom} : ${erreur.code} — ${erreur.message}`);
          derniere = erreur;
          if (!justifieBascule(erreur)) break;
        }
      }
      const code = derniere?.code ?? "indisponible";
      if (cle && code === "configuration" && [400, 401, 403].includes(derniere?.statut ?? 0)) {
        return c.json<ErreurApi>({ erreur: "cle", message: MESSAGES.cle_refusee! }, 403);
      }
      if (cle && code === "limite") return c.json<ErreurApi>({ erreur: "limite", message: MESSAGES.cle_limite! }, 429);
      const statut = code === "limite" ? 429 : code === "audio_illisible" ? 422 : code === "reponse_invalide" ? 502 : 503;
      return c.json<ErreurApi>({ erreur: code, message: MESSAGES[code] ?? MESSAGES.indisponible! }, statut);
    },
  );

  return app;
}
