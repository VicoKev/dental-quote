import { expect, type Page, test } from "@playwright/test";
import { interdireFenetresNatives, nouveauDevis, ouvrirAppli, remplir } from "./outils";

// Deux appareils = deux contextes de navigateur (bases locales séparées), même serveur
// (PGlite en mémoire : SYNC_BASE=memoire dans playwright.config.ts). Noms de patients fictifs.

async function ouvrirCompte(page: Page) {
  await page.goto("/reglages/compte");
  await expect(page.getByRole("heading", { name: /Compte du cabinet|Synchronisation/ })).toBeVisible();
}

async function synchroniserMaintenant(page: Page) {
  const bouton = page.getByRole("button", { name: "Synchroniser maintenant" });
  await bouton.click();
  await expect(bouton).toBeEnabled({ timeout: 15_000 }); // désactivé pendant la synchronisation
  await expect(page.getByRole("status").filter({ hasText: /Synchronisé/ })).toBeVisible();
}

test("deux appareils : création du compte, invitation, synchronisation, retrait", async ({ browser }, info) => {
  test.slow();
  const email = `dr-${info.project.name}-${Date.now()}@exemple.bj`;

  // --- Appareil A : un devis, puis création du compte.
  const contexteA = await browser.newContext();
  const a = await contexteA.newPage();
  interdireFenetresNatives(a);
  await ouvrirAppli(a);
  await nouveauDevis(a);
  await remplir(a, "Patient Sync A", [["Détartrage", "20000"]]);
  await expect(a.getByText("Enregistré")).toBeVisible();

  await ouvrirCompte(a);
  await a.getByLabel("Adresse e-mail du cabinet").fill(email);
  await a.getByLabel("Mot de passe", { exact: true }).fill("motdepasse-test");
  await a.getByLabel("Confirmer le mot de passe").fill("motdepasse-test");
  await a.getByLabel("Nom de cet appareil").fill("Ordinateur accueil");
  await a.getByRole("button", { name: "Créer le compte" }).click();
  await expect(a.getByRole("status").filter({ hasText: /Synchronisé/ })).toBeVisible({ timeout: 15_000 });
  await expect(a.getByRole("listitem").filter({ hasText: "Ordinateur accueil" })).toContainText("Cet appareil");
  await expect(a.getByText(`Compte : ${email}`)).toBeVisible();

  await a.getByRole("button", { name: "Ajouter un appareil" }).click();
  const code = (await a.getByText(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/).textContent())!;
  await a.screenshot({ path: `test-results/compte-${info.project.name}.png`, fullPage: true });

  // --- Appareil B : rejoint le cabinet depuis la présentation.
  const contexteB = await browser.newContext();
  const b = await contexteB.newPage();
  interdireFenetresNatives(b);
  await b.goto("/");
  await b.getByRole("button", { name: "Rejoindre le cabinet" }).click();
  await b.getByRole("radio", { name: "Code d'invitation" }).click();
  await b.getByLabel("Code d'invitation").fill(code.toLowerCase());
  await b.getByLabel("Nom de cet appareil").fill("Tablette fauteuil");
  await b.getByRole("button", { name: "Rejoindre le cabinet" }).click();
  await expect(b.getByRole("status").filter({ hasText: /Synchronisé/ })).toBeVisible({ timeout: 15_000 });
  await expect(b.getByText(/Tablette fauteuil · devis numérotés avec la lettre B/)).toBeVisible();

  await b.getByRole("link", { name: "Retour aux devis" }).click();
  await expect(b.getByRole("link", { name: /Patient Sync A/ })).toBeVisible({ timeout: 15_000 });
  await expect(b.getByRole("link", { name: /Synchronisé/ })).toBeVisible();

  // --- Modification sur B, visible sur A après synchronisation.
  await b.getByRole("link", { name: /Patient Sync A/ }).click();
  await b.getByLabel("Nom", { exact: true }).fill("Patient Sync A modifié");
  await b.getByRole("button", { name: "Retour aux devis" }).click();
  await expect(b.getByRole("link", { name: /Patient Sync A modifié/ })).toBeVisible();
  // La modification part 2 s après la saisie ; on force et on attend la fin de l'envoi.
  await ouvrirCompte(b);
  await synchroniserMaintenant(b);

  await synchroniserMaintenant(a);
  await a.getByRole("link", { name: "Retour aux devis" }).click();
  await expect(a.getByRole("link", { name: /Patient Sync A modifié/ })).toBeVisible({ timeout: 15_000 });

  // --- A retire B : B efface ses données à sa prochaine synchronisation.
  await ouvrirCompte(a);
  await expect(a.getByText("Tablette fauteuil")).toBeVisible();
  await a.getByRole("button", { name: "Retirer Tablette fauteuil" }).click();
  await a.getByRole("dialog").getByRole("button", { name: "Retirer l'appareil" }).click();
  await expect(a.getByText("« Tablette fauteuil » a été retiré du cabinet.")).toBeVisible();
  await expect(a.getByRole("button", { name: "Retirer Tablette fauteuil" })).toHaveCount(0);

  await b.reload(); // le retour sur l'appli déclenche une synchronisation
  await expect(b.getByText("Cet appareil a été retiré du cabinet")).toBeVisible({ timeout: 15_000 });
  await b.getByRole("button", { name: "Essayer tout de suite" }).click();
  await expect(b.getByRole("link", { name: /Patient Sync A/ })).toHaveCount(0);

  await contexteA.close();
  await contexteB.close();
});

test("connexion refusée : message clair, sans fenêtre native", async ({ page }) => {
  interdireFenetresNatives(page);
  await ouvrirAppli(page);
  await ouvrirCompte(page);
  await page.getByRole("radio", { name: "Se connecter" }).click();
  await page.getByLabel("Adresse e-mail du cabinet").fill("inconnu@exemple.bj");
  await page.getByLabel("Mot de passe", { exact: true }).fill("faux-mot-de-passe");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("alert")).toHaveText("Adresse e-mail ou mot de passe incorrect.");
});
