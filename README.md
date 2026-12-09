# Dental Quote

Application de création de devis dentaires : saisie manuelle ou dictée (assistant IA), aperçu en direct, export PDF, synchronisation entre appareils. PWA utilisable hors ligne.

## Structure

```
apps/web          Application (React + Vite, PWA)
apps/web/server   API (Hono) : assistant IA, comptes, synchronisation
packages/core     Logique métier partagée : schémas, actions, calculs, horloge de synchronisation
```

## Démarrage

Prérequis : Node.js 24+, pnpm.

```bash
pnpm install
cp .env.example .env   # facultatif : clés d'IA (sans clé, l'assistant fonctionne en mode démo)
pnpm dev               # application + API sur http://localhost:5173
pnpm test              # tests unitaires
pnpm typecheck         # vérification des types
pnpm e2e               # tests de bout en bout (Playwright)
```

En local, la synchronisation utilise une base PostgreSQL embarquée (`apps/web/.donnees/`) : rien à installer.

Banc d'essai de l'assistant : `pnpm --filter web banc` (`--modeles` pour lister les modèles disponibles).

## Déploiement (Vercel)

- Projet Vercel : dossier racine `apps/web`. La commande de construction (`pnpm build:vercel`, définie dans `apps/web/vercel.json`) produit `.vercel/output` (format Build Output API v3) : l'appli statique et l'API en un seul fichier.
- Variables d'environnement : voir `.env.example`. `DATABASE_URL` (PostgreSQL Neon) active la synchronisation ; `CRON_SECRET` protège la purge quotidienne.
