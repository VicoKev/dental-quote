import { expect, test } from "@playwright/test";
import { interdireFenetresNatives, nouveauDevis, ouvrirAppli } from "./outils";

// Le serveur de test répond par le simulateur (IA_FOURNISSEUR=simulation) : aucun appel aux vraies IA.

test.beforeEach(async ({ page }) => {
  interdireFenetresNatives(page);
  await ouvrirAppli(page);
  await nouveauDevis(page);
  await expect(page.getByRole("region", { name: "Assistant" })).toBeVisible();
});

test("consigne écrite : remplit le devis, récapitule et s'annule en une fois", async ({ page, isMobile }) => {
  const assistant = page.getByRole("region", { name: "Assistant" });
  await expect(assistant).toContainText("Démo");
  await assistant.getByRole("button", { name: "Écrire" }).click();
  const champ = assistant.getByLabel("Consigne pour l'assistant");
  await expect(champ).toBeFocused();
  await champ.fill("Patient Kossi Fictif ; deux composites sur la 11 et la 21 à 20 mille ; remise de 10 %");
  await champ.press("Enter");

  const recap = assistant.getByRole("list", { name: "Modifications appliquées" });
  await expect(recap).toContainText("Patient : nom « Kossi Fictif »");
  await expect(recap).toContainText(/Ajout : Composite — dents 11, 21 — 2 × 20\s000\sFCFA/);
  await expect(recap).toContainText("Remise de 10 %");
  await expect(page.getByLabel("Nom", { exact: true })).toHaveValue("Kossi Fictif");
  await expect(page.getByLabel("Désignation")).toHaveValue("Composite");
  await expect(page.locator("li[data-surbrillance]")).toHaveCount(1);
  await expect(page.getByRole("contentinfo")).toContainText("36 000 FCFA");
  await page.screenshot({ path: `test-results/assistant-${isMobile ? "mobile" : "ordinateur"}.png` });

  await assistant.getByRole("button", { name: "Annuler ces modifications" }).click();
  await expect(page.getByText("Modifications de l'assistant annulées.")).toBeVisible();
  await expect(page.getByLabel("Désignation")).toHaveCount(0);
  await expect(page.getByLabel("Nom", { exact: true })).toHaveValue("");
});

test("dictée au micro : enregistre, analyse et ajoute l'acte", async ({ page }) => {
  const assistant = page.getByRole("region", { name: "Assistant" });
  await assistant.getByRole("button", { name: "Dicter" }).click();
  await expect(assistant).toContainText("Écoute…");
  await page.waitForTimeout(1500);
  await assistant.getByRole("button", { name: "Terminer" }).click();

  await expect(assistant).toContainText("Vous avez dit : « Extraction de la 36 à 25 000 francs »", { timeout: 15_000 });
  await expect(assistant.getByRole("list", { name: "Modifications appliquées" })).toContainText("Ajout : Extraction — dent 36");
  await expect(page.getByRole("contentinfo")).toContainText("25 000 FCFA");
  // Une seule étape d'annulation pour toute la dictée.
  await page.getByRole("button", { name: "Annuler la dernière modification" }).click();
  await expect(page.getByLabel("Désignation")).toHaveCount(0);
});

test("pose une question quand le prix manque, puis comprend la réponse", async ({ page }) => {
  const assistant = page.getByRole("region", { name: "Assistant" });
  await assistant.getByRole("button", { name: "Écrire" }).click();
  await assistant.getByLabel("Consigne pour l'assistant").fill("Couronne sur la 46");
  await assistant.getByRole("button", { name: "Envoyer à l'assistant" }).click();

  await expect(assistant).toContainText("Quel est le prix de « Couronne » ?");
  await expect(assistant.getByRole("button", { name: "Répondre" })).toBeVisible();
  await expect(page.getByLabel("Désignation")).toHaveCount(0);

  const reponse = assistant.getByLabel("Votre réponse à l'assistant");
  await reponse.fill("45 000");
  await reponse.press("Enter");
  await expect(assistant.getByRole("list", { name: "Modifications appliquées" })).toContainText("Ajout : Couronne");
  await expect(page.getByRole("contentinfo")).toContainText("45 000 FCFA");
});

test("hors ligne : l'assistant se met en retrait, la saisie manuelle reste", async ({ page, context }) => {
  await context.setOffline(true);
  const assistant = page.getByRole("region", { name: "Assistant" });
  await expect(assistant).toContainText("Hors ligne");
  await expect(assistant.getByRole("button", { name: "Dicter" })).toBeDisabled();
  await page.getByRole("button", { name: "Ajouter un acte" }).click();
  await expect(page.getByLabel("Désignation")).toHaveCount(1);
  await context.setOffline(false);
  await expect(assistant.getByRole("button", { name: "Dicter" })).toBeEnabled();
});
