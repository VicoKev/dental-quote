import { pdf } from "@react-pdf/renderer";
import { createElement, type ReactElement } from "react";
import type { DocumentProps } from "@react-pdf/renderer";
import { type DonneesPdf, DevisPdf } from "./DevisPdf";

/** Génère le PDF du devis (fonctionne dans un worker comme sur le fil principal). */
export async function genererPdf(donnees: DonneesPdf): Promise<Blob> {
  const element = createElement(DevisPdf, donnees) as unknown as ReactElement<DocumentProps>;
  return pdf(element).toBlob();
}
