import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { serveurIA } from "./server/vite";

export default defineConfig(({ mode }) => ({
  plugins: [
    // Pas d'API sous Vitest : les tests unitaires ne doivent jamais toucher à une vraie base (DATABASE_URL).
    ...(process.env.VITEST ? [] : [serveurIA(mode)]),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "Dental Quote — Devis dentaires",
        short_name: "Dental Quote",
        description: "Création de devis dentaires, même hors ligne.",
        lang: "fr",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: "#f8fafc",
        theme_color: "#0e7490",
        icons: [
          { src: "pwa-192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512.png", sizes: "512x512", type: "image/png" },
          { src: "maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Toute l'appli (y compris le moteur PDF) est mise en cache pour fonctionner hors ligne.
        globPatterns: ["**/*.{js,mjs,css,html,svg,png,woff2}"],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: "/index.html",
        // L'API de l'assistant ne doit jamais être servie par le cache hors ligne.
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  worker: {
    format: "es",
  },
  build: {
    // Le moteur PDF (~1,3 Mo) est chargé à part et mis en cache par la PWA.
    chunkSizeWarningLimit: 1500,
  },
}));
