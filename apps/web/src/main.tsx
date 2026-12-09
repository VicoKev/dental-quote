import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import { initialiserBase, purger } from "./db";
import { effacerApresRevocation } from "./features/sync/compte";
import { demarrerSync, quandRevoque } from "./features/sync/moteur";
import { router } from "./router";
import "./index.css";

const racine = document.getElementById("root");
if (!racine) throw new Error("Élément #root introuvable");

registerSW({ immediate: true });
await initialiserBase();
await purger();
quandRevoque(effacerApresRevocation);
demarrerSync();

createRoot(racine).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
