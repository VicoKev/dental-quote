import type { IncomingMessage, ServerResponse } from "node:http";
import { fileURLToPath } from "node:url";
import { getRequestListener } from "@hono/node-server";
import { loadEnv, type Plugin, runnerImport } from "vite";

/**
 * Sert l'API de l'assistant (/api/…) dans `vite dev` et `vite preview`,
 * comme le fera Vercel en production. Les clés sont lues dans .env (racine du
 * dépôt ou apps/web) côté serveur uniquement : rien n'est exposé à l'appli.
 */
export function serveurIA(mode: string): Plugin {
  const dossierWeb = fileURLToPath(new URL("..", import.meta.url));
  const env = () => ({ ...loadEnv(mode, `${dossierWeb}/../..`, ""), ...loadEnv(mode, dossierWeb, ""), ...process.env });

  let ecouteur: Promise<ReturnType<typeof getRequestListener>> | undefined;
  const charger = () =>
    (ecouteur ??= (async () => {
      const [{ module: app }, { module: config }, { module: baseSync }] = await Promise.all([
        runnerImport<typeof import("./app")>(fileURLToPath(new URL("./app.ts", import.meta.url)), { configFile: false }),
        runnerImport<typeof import("./config")>(fileURLToPath(new URL("./config.ts", import.meta.url)), { configFile: false }),
        runnerImport<typeof import("./sync/pilotes")>(fileURLToPath(new URL("./sync/pilotes.ts", import.meta.url)), { configFile: false }),
      ]);
      const variables = env();
      const lue = config.configDepuisEnv(variables);
      for (const a of lue.avertissements) console.warn(`[ia] ${a}`);
      console.info(`[ia] fournisseurs : ${lue.fournisseurs.map((f) => f.nom).join(" → ") || "aucun"}`);

      // Synchronisation : Neon si DATABASE_URL, sinon PostgreSQL embarqué (PGlite) dans .donnees/
      // (SYNC_BASE=memoire : base éphémère, pour les tests de bout en bout).
      const url = variables.DATABASE_URL;
      const memoire = variables.SYNC_BASE === "memoire";
      const base = baseSync.connecterLocal({ url, dossier: url || memoire ? undefined : `${dossierWeb}/.donnees/pglite` });
      base.catch((e: unknown) => console.error("[sync] base indisponible :", e));
      console.info(`[sync] base : ${url ? "Neon (DATABASE_URL)" : memoire ? "PGlite en mémoire" : "PGlite (.donnees/pglite)"}`);
      return getRequestListener(app.creerApp(() => lue, { base: () => base, secretCron: variables.CRON_SECRET }).fetch);
    })());

  const intermediaire = (req: IncomingMessage, res: ServerResponse, suite: () => void) => {
    if (!req.url?.startsWith("/api/")) return suite();
    charger()
      .then((ecoute) => ecoute(req, res))
      .catch((e: unknown) => {
        console.error("[ia] démarrage impossible :", e);
        res.statusCode = 500;
        res.end();
      });
  };

  return {
    name: "dental-quote:serveur-ia",
    // Chargement de l'API dès le démarrage (et non à la première requête, qui serait lente).
    configureServer: (serveur) => {
      serveur.middlewares.use(intermediaire);
      void charger().catch(() => undefined);
    },
    configurePreviewServer: (serveur) => {
      serveur.middlewares.use(intermediaire);
      void charger().catch(() => undefined);
    },
  };
}
