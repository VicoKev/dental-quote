import { expect, type Page, test } from "@playwright/test";
import { interdireFenetresNatives, nouveauDevis, ouvrirAppli } from "./outils";

// Le serveur de test n'exige pas de code : on simule un assistant protégé en interceptant l'API.
async function protegerAssistant(page: Page, codeValide: () => string) {
  await page.route("/api/ia/etat", (route) =>
    route.fulfill({ json: { disponible: true, fournisseurs: ["simulation"], simulation: true, codeRequis: true } }),
  );
  await page.route("/api/ia/commande", (route) =>
    route.request().headers()["x-code-acces"] === codeValide()
      ? route.continue()
      : route.fulfill({ status: 401, json: { erreur: "code", message: "Code d'accès à l'assistant manquant ou incorrect." } }),
  );
}

test("assistant protégé : le code se saisit dans l'éditeur, sans passer par les réglages", async ({ page, isMobile }) => {
  interdireFenetresNatives(page);
  await protegerAssistant(page, () => "1234");
  await ouvrirAppli(page);
  await nouveauDevis(page);

  const assistant = page.getByRole("region", { name: "Assistant" });
  await expect(assistant).toContainText("ajoutez la clé Gemini de votre cabinet");
  await expect(assistant.getByRole("button", { name: "Dicter" })).toHaveCount(0);
  await assistant.getByRole("button", { name: "J'ai un code d'accès" }).click();
  await page.screenshot({ path: `test-results/assistant-code-${isMobile ? "mobile" : "ordinateur"}.png` });

  const champ = assistant.getByLabel("Code d'accès à l'assistant");
  await champ.fill("0000");
  await champ.press("Enter");
  await expect(assistant).toContainText("Code incorrect.");
  await expect(champ).toHaveAttribute("aria-invalid", "true");

  await champ.fill("1234");
  await assistant.getByRole("button", { name: "Valider" }).click();
  await expect(assistant.getByRole("button", { name: "Dicter" })).toBeVisible();
  await expect(champ).toHaveCount(0);

  // Le code est retenu : il reste modifiable dans les réglages.
  await page.goto("/reglages/assistant");
  await expect(page.getByRole("heading", { name: "Code d'accès" })).toBeVisible();
  await expect(page.getByLabel("Code d'accès")).toHaveValue("1234");
});

test("code changé sur le serveur : la demande est renvoyée après le nouveau code", async ({ page }) => {
  interdireFenetresNatives(page);
  let code = "1234";
  await protegerAssistant(page, () => code);
  await ouvrirAppli(page);
  await nouveauDevis(page);
  const assistant = page.getByRole("region", { name: "Assistant" });
  await assistant.getByRole("button", { name: "J'ai un code d'accès" }).click();
  await assistant.getByLabel("Code d'accès à l'assistant").fill("1234");
  await assistant.getByRole("button", { name: "Valider" }).click();

  code = "5678";
  await assistant.getByRole("button", { name: "Écrire" }).click();
  await assistant.getByLabel("Consigne pour l'assistant").fill("Détartrage complet à 15 000");
  await assistant.getByLabel("Consigne pour l'assistant").press("Enter");
  await expect(assistant).toContainText("Le code enregistré n'est plus valable");

  await assistant.getByLabel("Code d'accès à l'assistant").fill("5678");
  await assistant.getByRole("button", { name: "Valider" }).click();
  await expect(assistant.getByRole("list", { name: "Modifications appliquées" })).toContainText("Détartrage");
  await expect(page.getByLabel("Désignation")).toHaveValue(/détartrage/i);
});
