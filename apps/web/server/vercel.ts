import { getRequestListener } from "@hono/node-server";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { creerApp } from "./app";
import { configDepuisEnv } from "./config";
import { type BaseDonnees, migrer } from "./sync/base";

/**
 * Fonction Vercel (/api/*). Assemblée en un seul fichier par scripts/construire-vercel.mjs
 * (format « Build Output » de Vercel) : le code partagé du dépôt y est déjà compilé.
 */
const config = configDepuisEnv(process.env);
for (const a of config.avertissements) console.warn(`[ia] ${a}`);

// Connexion à Neon préparée à la première requête qui en a besoin, puis réutilisée.
const url = process.env.DATABASE_URL;
let base: Promise<BaseDonnees> | undefined;
function connecter(adresse: string): Promise<BaseDonnees> {
  base ??= (async () => {
    const b: BaseDonnees = drizzle(neon(adresse));
    await migrer(b);
    return b;
  })().catch((e: unknown) => {
    base = undefined; // nouvel essai à la requête suivante
    throw e;
  });
  return base;
}

const app = creerApp(() => config, {
  base: url ? () => connecter(url) : undefined,
  secretCron: process.env.CRON_SECRET,
});

export default getRequestListener(app.fetch);
