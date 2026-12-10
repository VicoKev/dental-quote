import { createRootRoute, createRoute, createRouter, Outlet, redirect } from "@tanstack/react-router";
import { HoteConfirmation } from "./components/confirmation";
import { HoteNotifications } from "./components/notifications";
import { accueilTermine } from "./db";
import { Accueil } from "./routes/Accueil";
import { Bienvenue } from "./routes/Bienvenue";
import { Editeur } from "./routes/Editeur";
import { Guide } from "./routes/Guide";
import { ReglagesAssistant } from "./routes/reglages/Assistant";
import { ReglagesCabinet } from "./routes/reglages/Cabinet";
import { ReglagesCompte } from "./routes/reglages/Compte";
import { ReglagesDonnees } from "./routes/reglages/Donnees";
import { ReglagesModeles } from "./routes/reglages/Modeles";

const racine = createRootRoute({
  component: () => (
    <>
      <Outlet />
      <HoteNotifications />
      <HoteConfirmation />
    </>
  ),
});

const accueil = createRoute({
  getParentRoute: () => racine,
  path: "/",
  // Au tout premier lancement, on présente l'application avant la liste (vide) des devis.
  beforeLoad: async () => {
    if (!(await accueilTermine())) throw redirect({ to: "/bienvenue", replace: true });
  },
  component: Accueil,
});
const bienvenue = createRoute({
  getParentRoute: () => racine,
  path: "/bienvenue",
  // Réservée au premier lancement (ou à un appareil réinitialisé) : ensuite, on va droit aux devis.
  beforeLoad: async () => {
    if (await accueilTermine()) throw redirect({ to: "/", replace: true });
  },
  component: Bienvenue,
});
const guide = createRoute({ getParentRoute: () => racine, path: "/guide", component: Guide });
const reglages = createRoute({ getParentRoute: () => racine, path: "/reglages", component: ReglagesCabinet });
const reglagesModeles = createRoute({ getParentRoute: () => racine, path: "/reglages/modeles", component: ReglagesModeles });
const reglagesAssistant = createRoute({ getParentRoute: () => racine, path: "/reglages/assistant", component: ReglagesAssistant });
const reglagesDonnees = createRoute({ getParentRoute: () => racine, path: "/reglages/donnees", component: ReglagesDonnees });
const reglagesCompte = createRoute({ getParentRoute: () => racine, path: "/reglages/compte", component: ReglagesCompte });
const editeur = createRoute({
  getParentRoute: () => racine,
  path: "/devis/$id",
  component: function RouteEditeur() {
    const { id } = editeur.useParams();
    return <Editeur devisId={id} />;
  },
});

export const router = createRouter({
  routeTree: racine.addChildren([accueil, bienvenue, guide, reglages, reglagesModeles, reglagesAssistant, reglagesDonnees, reglagesCompte, editeur]),
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
