import { expect, type Page } from "@playwright/test";

/** Ouvre l'appli ; au premier lancement, passe la présentation. */
export async function ouvrirAppli(page: Page) {
  await page.goto("/");
  // La redirection vers /bienvenue est asynchrone : on attend l'un des deux écrans.
  const essayer = page.getByRole("button", { name: "Essayer tout de suite" });
  await expect(essayer.or(page.getByRole("button", { name: "Nouveau devis" }))).toBeVisible();
  if (await essayer.isVisible()) await essayer.click();
  await expect(page.getByRole("button", { name: "Nouveau devis" })).toBeVisible();
}

/** Crée un brouillon depuis l'accueil (modèle par défaut) et ouvre l'éditeur. */
export async function nouveauDevis(page: Page) {
  await page.getByRole("button", { name: "Nouveau devis" }).click();
  await expect(page).toHaveURL(/\/devis\//);
}

/** Saisit le patient et des actes dans l'éditeur. */
export async function remplir(page: Page, patient: string, actes: [string, string][]) {
  await page.getByLabel("Nom", { exact: true }).fill(patient);
  for (const [designation, prix] of actes) {
    await page.getByRole("button", { name: "Ajouter un acte" }).click();
    await page.getByLabel("Désignation").last().fill(designation);
    await page.getByLabel("Prix unitaire (FCFA)").last().fill(prix);
  }
}

/** Ouvre le choix du modèle de ce devis (bouton sur grand écran, menu « ⋯ » sur mobile). */
export async function ouvrirChoixModele(page: Page, isMobile: boolean) {
  if (isMobile) {
    await page.getByRole("button", { name: "Plus d'actions" }).click();
    await page.getByRole("menuitem", { name: "Changer de modèle" }).click();
  } else {
    await page.getByRole("button", { name: /^Modèle : / }).click();
  }
  const fenetre = page.getByRole("dialog", { name: "Modèle de ce devis" });
  await expect(fenetre).toBeVisible();
  return fenetre;
}

/** Échoue si une fenêtre native du navigateur (alert, confirm, prompt) apparaît. */
export function interdireFenetresNatives(page: Page) {
  page.on("dialog", (d) => {
    throw new Error(`Fenêtre native inattendue : ${d.type()} « ${d.message()} »`);
  });
}
