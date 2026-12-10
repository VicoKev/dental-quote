import { cabinetDemonstration, type Devis, devisExemple, modelesInitiaux } from "@dental-quote/core";
import { pdf, type DocumentProps } from "@react-pdf/renderer";
import { createElement, type ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { DevisPdf, type DonneesPdf } from "./DevisPdf";

// PNG 1×1 : suffit pour vérifier que l'image est (ou n'est pas) intégrée au document.
const SIGNATURE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";
// Cachet : un autre PNG (2×1, bleu), sinon le moteur réutiliserait l'image de la signature.
const CACHET = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAADklEQVR4nGOQ01hwAoQBDLEDXRCNpt4AAAAASUVORK5CYII=";
const maintenant = "2026-01-01T00:00:00.000Z";

let n = 0;
const [template] = modelesInitiaux({ cabinetId: "demonstration", maintenant, genererId: () => `t${++n}` });
// Cabinet sans logo : la seule image possible du document est la signature.
const cabinet = { ...cabinetDemonstration({ maintenant }), logo: undefined, praticiens: [{ id: "p1", titre: "Dr", nom: "Afi Fictif", signature: SIGNATURE }] };

async function images(devis: Devis, cab: typeof cabinet = cabinet): Promise<number> {
  const donnees: DonneesPdf = { devis: { ...devis, praticienId: "p1" }, cabinet: cab, template: template! };
  const element = createElement(DevisPdf, donnees) as unknown as ReactElement<DocumentProps>;
  const octets = Buffer.from(await (await pdf(element).toBlob()).arrayBuffer()).toString("latin1");
  return octets.match(/\/Subtype\s*\/Image/g)?.length ?? 0;
}

describe("signature et cachet sur le PDF", () => {
  const brouillon = devisExemple({ cabinetId: cabinet.id, templateId: template!.id, maintenant });

  it("n'est jamais apposée sur un brouillon", async () => {
    expect(await images(brouillon)).toBe(0);
  });

  it("ajoute le cachet du cabinet au devis finalisé, jamais au brouillon", async () => {
    const avecCachet = { ...cabinet, cachet: CACHET };
    const finalise = { ...brouillon, statut: "finalise" as const, numero: "2026-A-0001", finaliseLe: maintenant };
    expect(await images(brouillon, avecCachet)).toBe(0);
    expect(await images(finalise, avecCachet)).toBeGreaterThan(await images(finalise));
  });

  it("est apposée sur le devis finalisé", async () => {
    expect(await images({ ...brouillon, statut: "finalise", numero: "2026-A-0001", finaliseLe: maintenant })).toBeGreaterThan(0); // image + masque de transparence
  });
});
