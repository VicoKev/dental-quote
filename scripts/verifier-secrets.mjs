#!/usr/bin/env node
/**
 * Refuse tout ce qui ressemble à un secret dans le dépôt.
 *
 *   node scripts/verifier-secrets.mjs           fichiers suivis par git
 *   node scripts/verifier-secrets.mjs --indexe  fichiers prêts à être commités (crochet pre-commit)
 *
 * Dans les tests, utiliser des valeurs factices qui n'ont PAS le format d'un vrai secret
 * (ex. « cle-factice-pour-les-tests ») : les scanners comme celui de GitHub ne font pas la différence.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const MOTIFS = [
  { nom: "clé d'API Google (Gemini)", re: /AIza[0-9A-Za-z_-]{35}/ },
  { nom: "clé Groq", re: /gsk_[A-Za-z0-9]{20,}/ },
  { nom: "clé OpenAI / Anthropic", re: /\bsk-(?:ant-)?[A-Za-z0-9_-]{20,}/ },
  { nom: "clé d'API Neon", re: /napi_[A-Za-z0-9]{40,}/ },
  { nom: "jeton GitHub", re: /\bgh[pousr]_[A-Za-z0-9]{36,}/ },
  { nom: "jeton Vercel", re: /\bvc[pk]_[A-Za-z0-9]{24,}/ },
  { nom: "URL de base de données avec mot de passe", re: /postgres(?:ql)?:\/\/[^\s:/@"'`]+:[^\s@"'`]{6,}@[^\s"'`]+/ },
  { nom: "clé privée", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
];

/** Fichiers d'environnement : jamais dans le dépôt, sauf le modèle. */
const FICHIER_INTERDIT = /(^|\/)\.env(\.[^/]*)?$/;
const FICHIER_AUTORISE = /(^|\/)\.env\.example$/;

const indexe = process.argv.includes("--indexe");
const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

const fichiers = (indexe ? git("diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z") : git("ls-files", "-z"))
  .split("\0")
  .filter(Boolean);

const problemes = [];
for (const fichier of fichiers) {
  if (FICHIER_INTERDIT.test(fichier) && !FICHIER_AUTORISE.test(fichier)) {
    problemes.push(`${fichier} : fichier d'environnement (doit rester local)`);
    continue;
  }
  let contenu;
  try {
    // Version indexée (ce qui sera vraiment commité), sinon le fichier sur disque.
    contenu = indexe ? git("show", `:${fichier}`) : readFileSync(fichier, "utf8");
  } catch {
    continue;
  }
  if (contenu.includes("\0")) continue; // fichier binaire
  contenu.split("\n").forEach((ligne, i) => {
    for (const { nom, re } of MOTIFS) {
      if (re.test(ligne)) problemes.push(`${fichier}:${i + 1} : ${nom}`);
    }
  });
}

if (problemes.length > 0) {
  // La valeur n'est jamais affichée : seulement l'emplacement et le type.
  console.error("Secrets possibles détectés :\n" + problemes.map((p) => `  - ${p}`).join("\n"));
  console.error("\nRetirez-les (variables d'environnement dans .env), ou utilisez une valeur factice sans le format d'un vrai secret.");
  process.exit(1);
}
console.log(`Aucun secret détecté (${fichiers.length} fichier${fichiers.length > 1 ? "s" : ""}).`);
