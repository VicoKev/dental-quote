import { expect, type Page, test } from "@playwright/test";
import { interdireFenetresNatives, nouveauDevis, ouvrirAppli } from "./outils";

// Valeur factice, volontairement sans le format des vraies clés Google (aucune alerte des scanners
// de secrets). Google n'est jamais appelé : l'API est interceptée.
const CLE = "cle-factice-pour-les-tests-e2e";

/** Serveur sans clé d'IA : seule la clé du cabinet rend l'assistant utilisable. */
async function serveurSansCle(page: Page, commande: Parameters<Page["route"]>[1]) {
  await page.route("/api/ia/etat", (route) =>
    route.fulfill({ json: { disponible: false, fournisseurs: [], simulation: false, codeRequis: false } }),
  );
  await page.route("/api/ia/cle", (route) => route.fulfill({ json: { valide: route.request().headers()["x-cle-gemini"] === CLE } }));
  await page.route("/api/ia/commande", commande);
}

async function enregistrerCle(page: Page) {
  await page.getByLabel("Clé Gemini", { exact: true }).fill(CLE);
  await page.getByRole("button", { name: "Vérifier et enregistrer" }).click();
  await expect(page.getByText("Clé enregistrée sur cet appareil")).toBeVisible();
}

test("clé du cabinet : de l'éditeur aux réglages, puis dictée avec la clé", async ({ page, isMobile }) => {
  interdireFenetresNatives(page);
  const entetes: Record<string, string>[] = [];
  await serveurSansCle(page, (route) => {
    entetes.push(route.request().headers());
    return route.fulfill({
      json: {
        transcription: "",
        message: "",
        actions: [{ type: "ajouter_ligne", designation: "Détartrage complet", prixUnitaire: 15000 }],
        rejetees: [],
        fournisseur: "gemini",
      },
    });
  });
  await ouvrirAppli(page);
  await nouveauDevis(page);

  const assistant = page.getByRole("region", { name: "Assistant" });
  await expect(assistant).toContainText("ajoutez la clé Gemini de votre cabinet");
  await expect(assistant.getByRole("button", { name: "J'ai un code d'accès" })).toHaveCount(0);
  await page.screenshot({ path: `test-results/assistant-activer-${isMobile ? "mobile" : "ordinateur"}.png` });
  await assistant.getByRole("link", { name: "Ajouter une clé Gemini" }).click();

  await expect(page).toHaveURL(/\/reglages\/assistant$/);
  await expect(page.getByRole("link", { name: /Google AI Studio/ })).toHaveAttribute("href", "https://aistudio.google.com/apikey");
  await page.screenshot({ path: `test-results/reglages-assistant-${isMobile ? "mobile" : "ordinateur"}.png`, fullPage: true });

  await page.getByLabel("Clé Gemini", { exact: true }).fill("cle-factice-refusee-par-google");
  await page.getByRole("button", { name: "Vérifier et enregistrer" }).click();
  await expect(page.getByText("Google refuse cette clé")).toBeVisible();

  await enregistrerCle(page);
  await expect(page.getByLabel("Clé masquée")).toHaveText("cle-fa••••••-e2e");
  await expect(page.locator("body")).not.toContainText(CLE);
  await page.screenshot({ path: `test-results/reglages-assistant-cle-${isMobile ? "mobile" : "ordinateur"}.png` });

  await page.goBack();
  await expect(assistant).not.toContainText("ajoutez la clé Gemini");
  await assistant.getByRole("button", { name: "Écrire" }).click();
  await assistant.getByLabel("Consigne pour l'assistant").fill("Détartrage complet à 15 000");
  await assistant.getByLabel("Consigne pour l'assistant").press("Enter");
  await expect(assistant.getByRole("list", { name: "Modifications appliquées" })).toContainText("Détartrage");
  expect(entetes[0]?.["x-cle-gemini"]).toBe(CLE);
  expect(entetes[0]?.["x-code-acces"]).toBeUndefined();
});

test("clé refusée par Google pendant une dictée : lien vers les réglages", async ({ page }) => {
  interdireFenetresNatives(page);
  await serveurSansCle(page, (route) =>
    route.fulfill({
      status: 403,
      json: { erreur: "cle", message: "Google refuse la clé Gemini enregistrée sur cet appareil. Vérifiez-la dans Réglages › Assistant." },
    }),
  );
  await ouvrirAppli(page);
  await page.goto("/reglages/assistant");
  await enregistrerCle(page);
  await page.goto("/");
  await nouveauDevis(page);

  const assistant = page.getByRole("region", { name: "Assistant" });
  await assistant.getByRole("button", { name: "Écrire" }).click();
  await assistant.getByLabel("Consigne pour l'assistant").fill("Extraction de la 36");
  await assistant.getByLabel("Consigne pour l'assistant").press("Enter");
  const alerte = assistant.getByRole("alert");
  await expect(alerte).toContainText("Google refuse la clé Gemini");
  await alerte.getByRole("link", { name: "Ouvrir les réglages de l'assistant" }).click();
  await expect(page).toHaveURL(/\/reglages\/assistant$/);
});

test("retirer la clé, puis annuler", async ({ page }) => {
  interdireFenetresNatives(page);
  await serveurSansCle(page, (route) => route.abort());
  await ouvrirAppli(page);
  await page.goto("/reglages/assistant");
  await enregistrerCle(page);

  await page.getByRole("button", { name: "Retirer" }).click();
  await expect(page.getByLabel("Clé Gemini", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(page.getByText("Clé enregistrée sur cet appareil")).toBeVisible();

  await page.getByRole("button", { name: "Remplacer" }).click();
  await expect(page.getByLabel("Nouvelle clé Gemini")).toBeVisible();
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(page.getByLabel("Clé masquée")).toBeVisible();
});
