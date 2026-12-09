/**
 * Prépare le déploiement Vercel au format « Build Output API v3 » :
 *   .vercel/output/static/                → l'appli (dist/, déjà construite par `vite build`)
 *   .vercel/output/functions/api.func/    → l'API, en un seul fichier JavaScript
 *   .vercel/output/config.json            → routes, en-têtes, tâche planifiée
 * Vercel utilise ce dossier tel quel : ce qui est testé ici est exactement ce qui sera en ligne.
 */
import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const racine = fileURLToPath(new URL("..", import.meta.url));
const sortie = `${racine}.vercel/output`;
const fonction = `${sortie}/functions/api.func`;

await rm(sortie, { recursive: true, force: true });
await mkdir(fonction, { recursive: true });
await cp(`${racine}dist`, `${sortie}/static`, { recursive: true });

await build({
  entryPoints: [`${racine}server/vercel.ts`],
  outfile: `${fonction}/index.mjs`,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  minify: false,
  sourcemap: "inline",
  legalComments: "none",
  // Certaines dépendances utilisent require() : on le fournit au module ESM.
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  logLevel: "warning",
});

await writeFile(
  `${fonction}/.vc-config.json`,
  // Francfort : région Vercel la plus proche du Bénin ; créer la base Neon dans la même région.
  JSON.stringify({ runtime: "nodejs22.x", handler: "index.mjs", launcherType: "Nodejs", maxDuration: 30, regions: ["fra1"] }, null, 2),
);

const securite = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "microphone=(self), camera=(), geolocation=()",
};

await writeFile(
  `${sortie}/config.json`,
  JSON.stringify(
    {
      version: 3,
      routes: [
        { src: "/(.*)", headers: securite, continue: true },
        { src: "/assets/(.*)", headers: { "Cache-Control": "public, max-age=31536000, immutable" }, continue: true },
        { src: "/(sw\\.js|workbox-.*\\.js|manifest\\.webmanifest)", headers: { "Cache-Control": "no-cache" }, continue: true },
        { src: "/api/(.*)", dest: "/api" },
        { handle: "filesystem" },
        { src: "/(.*)", dest: "/index.html" },
      ],
      crons: [{ path: "/api/cron/purge", schedule: "0 3 * * *" }],
    },
    null,
    2,
  ),
);
console.log("Sortie Vercel prête : .vercel/output");
