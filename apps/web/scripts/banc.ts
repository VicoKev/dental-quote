/**
 * Banc d'essai de l'assistant : envoie des consignes dentaires types à chaque
 * fournisseur configuré et vérifie les actions obtenues.
 *
 *   pnpm --filter web banc              → toutes les phrases, tous les fournisseurs ayant une clé
 *   pnpm --filter web banc --modeles    → liste les modèles disponibles pour vos clés
 *   pnpm --filter web banc gemini 5     → Gemini seulement, 5 premières phrases
 *
 * Les noms de patients sont fictifs. Les clés sont lues dans .env et ne sont jamais affichées.
 * Une pause sépare les requêtes pour rester sous les limites des offres gratuites.
 */
import { fileURLToPath } from "node:url";
import { loadEnv, runnerImport } from "vite";

type Attendu = { types: string[]; prix?: number[]; dents?: number[] };
type Cas = { phrase: string; attendu: Attendu };

const CAS: Cas[] = [
  { phrase: "Extraction de la 36 à 25 000 francs", attendu: { types: ["ajouter_ligne"], prix: [25000], dents: [36] } },
  { phrase: "Détartrage complet, 15 000", attendu: { types: ["ajouter_ligne"], prix: [15000] } },
  { phrase: "Deux composites sur la 11 et la 21 à 20 mille chacun", attendu: { types: ["ajouter_ligne"], prix: [20000], dents: [11, 21] } },
  { phrase: "Couronne céramique sur la 46 à cent cinquante mille", attendu: { types: ["ajouter_ligne"], prix: [150000], dents: [46] } },
  { phrase: "Dévitalisation de la 26 pour 60 000 et une couronne sur la même dent à 120 000", attendu: { types: ["ajouter_ligne", "ajouter_ligne"], prix: [60000, 120000], dents: [26] } },
  { phrase: "Patient Kossi Fictif, 42 ans", attendu: { types: ["definir_patient"] } },
  { phrase: "Pour Madame Afi Exemple : consultation 5 000 et radio panoramique 15 000", attendu: { types: ["definir_patient", "ajouter_ligne", "ajouter_ligne"], prix: [5000, 15000] } },
  { phrase: "Faites une remise de 10 pour cent", attendu: { types: ["definir_remise"] } },
  { phrase: "Remise de 5 000 francs", attendu: { types: ["definir_remise"] } },
  { phrase: "Le patient est couvert par l'assurance ARC à 80 %", attendu: { types: ["definir_assurance"] } },
  { phrase: "Retire l'acte 1", attendu: { types: ["supprimer_ligne"] } },
  { phrase: "Le prix de l'extraction passe à 30 000", attendu: { types: ["modifier_ligne"], prix: [30000] } },
  { phrase: "Ajoute la 37 à l'extraction", attendu: { types: ["modifier_ligne"], dents: [36, 37] } },
  { phrase: "Implant sur la 36", attendu: { types: ["demander_precision"] } },
  { phrase: "Blanchiment des dents, quatre-vingt-dix mille", attendu: { types: ["ajouter_ligne"], prix: [90000] } },
  { phrase: "Trois séances de surfaçage à 12 500", attendu: { types: ["ajouter_ligne"], prix: [12500] } },
  { phrase: "Extraction des dents de sagesse 18, 28, 38 et 48, 35 000 chacune", attendu: { types: ["ajouter_ligne"], prix: [35000], dents: [18, 28, 38, 48] } },
  { phrase: "Pulpotomie sur la 75 à 20 000", attendu: { types: ["ajouter_ligne"], prix: [20000], dents: [75] } },
  { phrase: "Ajoute une note : prévoir deux rendez-vous", attendu: { types: ["ajouter_note"] } },
  { phrase: "Euh… donc… on va mettre un bridge de la 14 à la 16, trois éléments, 300 000 le tout", attendu: { types: ["ajouter_ligne"], prix: [300000] } },
];

/** État du devis de départ : une extraction déjà saisie (pour les consignes de modification). */
const ETAT = {
  patient: { nom: "" },
  lignes: [{ ref: "L1", dents: [36], designation: "Extraction", quantite: 1, prixUnitaire: 25000 }],
  assurancesCabinet: [{ nom: "ARC", taux: 80 }],
  modeles: [{ ref: "M1", nom: "Classique" }],
  total: 25000,
};

const dossierWeb = fileURLToPath(new URL("..", import.meta.url));
const env: Record<string, string | undefined> = {
  ...loadEnv("development", `${dossierWeb}/../..`, ""),
  ...loadEnv("development", dossierWeb, ""),
  ...process.env,
};
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function listerModeles() {
  if (env.GEMINI_API_KEY) {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", {
      headers: { "x-goog-api-key": env.GEMINI_API_KEY },
    });
    const corps = (await r.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
    const noms = (corps.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes("generateContent") && /flash|lite/.test(m.name))
      .map((m) => m.name.replace("models/", ""));
    console.log(`Gemini (${r.status}) :\n  ${noms.join("\n  ") || "aucun"}`);
  } else console.log("Gemini : pas de clé GEMINI_API_KEY.");
  if (env.GROQ_API_KEY) {
    const r = await fetch("https://api.groq.com/openai/v1/models", { headers: { authorization: `Bearer ${env.GROQ_API_KEY}` } });
    const corps = (await r.json()) as { data?: { id: string }[] };
    console.log(`Groq (${r.status}) :\n  ${(corps.data ?? []).map((m) => m.id).toSorted().join("\n  ") || "aucun"}`);
  } else console.log("Groq : pas de clé GROQ_API_KEY.");
}

function verifier(actions: unknown[], attendu: Attendu): string[] {
  const liste = actions as { type?: string; prixUnitaire?: number; quantite?: number; dents?: number[]; modifications?: { prixUnitaire?: number; dents?: number[] } }[];
  const ecarts: string[] = [];
  const types = liste.map((a) => a.type ?? "?");
  if (types.toSorted().join() !== attendu.types.toSorted().join()) ecarts.push(`types ${types.join("+") || "aucun"}`);
  // Un prix « le tout » peut être exprimé en quantité × prix unitaire : on accepte les deux formes.
  const prix = new Set(
    liste
      .flatMap((a) => [a.prixUnitaire, a.modifications?.prixUnitaire, a.prixUnitaire !== undefined ? a.prixUnitaire * (a.quantite ?? 1) : undefined])
      .filter((p) => p !== undefined),
  );
  for (const p of attendu.prix ?? []) if (!prix.has(p)) ecarts.push(`prix ${p} absent`);
  const dents = new Set(liste.flatMap((a) => [...(a.dents ?? []), ...(a.modifications?.dents ?? [])]));
  for (const d of attendu.dents ?? []) if (!dents.has(d)) ecarts.push(`dent ${d} absente`);
  return ecarts;
}

const charger = <T>(f: string) =>
  runnerImport<T>(fileURLToPath(new URL(f, import.meta.url)), { configFile: false }).then((r) => r.module);

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--modeles")) return listerModeles();

  const { creerGemini, lireModelesGemini } = await charger<typeof import("../server/fournisseurs/gemini")>("../server/fournisseurs/gemini.ts");
  const { creerGroq } = await charger<typeof import("../server/fournisseurs/groq")>("../server/fournisseurs/groq.ts");
  const { fournisseurSimulation } = await charger<typeof import("../server/fournisseurs/simulation")>("../server/fournisseurs/simulation.ts");

  const tous = [
    env.GEMINI_API_KEY && creerGemini({ cle: env.GEMINI_API_KEY, modeles: lireModelesGemini(env.GEMINI_MODELE) }),
    env.GROQ_API_KEY && env.GROQ_MODELE && creerGroq({
      cle: env.GROQ_API_KEY,
      modele: env.GROQ_MODELE,
      modeleTranscription: env.GROQ_MODELE_TRANSCRIPTION || "whisper-large-v3-turbo",
    }),
    fournisseurSimulation,
  ].filter((f) => !!f);

  const filtre = args.find((a) => Number.isNaN(Number(a)));
  const nombre = Number(args.find((a) => !Number.isNaN(Number(a)))) || CAS.length;
  const fournisseurs = filtre ? tous.filter((f) => f.nom === filtre) : tous.filter((f) => f.nom !== "simulation" || tous.length === 1);
  if (fournisseurs.length === 0) return console.error(`Aucun fournisseur « ${filtre} » (clé absente ?).`);

  for (const f of fournisseurs) {
    console.log(`\n=== ${f.nom} ===`);
    let reussis = 0;
    let duree = 0;
    for (const cas of CAS.slice(0, nombre)) {
      const debut = performance.now();
      try {
        const sortie = await f.interpreter({ texte: cas.phrase, etat: ETAT }, AbortSignal.timeout(25_000));
        const ms = Math.round(performance.now() - debut);
        duree += ms;
        const ecarts = verifier(sortie.actions, cas.attendu);
        if (ecarts.length === 0) reussis++;
        console.log(`${ecarts.length === 0 ? "✓" : "✗"} ${String(ms).padStart(5)} ms  ${cas.phrase}${ecarts.length ? `\n      → ${ecarts.join(", ")}\n      ${JSON.stringify(sortie.actions)}` : ""}`);
      } catch (e) {
        console.log(`! ${cas.phrase}\n      → ${e instanceof Error ? e.message : String(e)}`);
      }
      if (f.nom !== "simulation") await pause(7000);
    }
    const n = Math.min(nombre, CAS.length);
    console.log(`→ ${reussis}/${n} conformes, ${Math.round(duree / n)} ms en moyenne`);
  }
}

await main();
