import { type Cabinet, devisExemple, infoDisposition, type Template } from "@dental-quote/core";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Dialogue } from "@/components/ui/dialogue";
import { ApercuPdf } from "@/features/preview/ApercuPdf";
import { cn } from "@/lib/utils";

/**
 * Prévisualisation en grand d'un modèle, sur un devis d'exemple.
 * Flèches ← → (ou boutons) pour passer d'un modèle à l'autre.
 */
export function ApercuModele({
  templates,
  cabinet,
  index,
  onIndex,
  onFermer,
  action,
  actuelId,
}: {
  templates: Template[];
  cabinet: Cabinet;
  index: number | null;
  onIndex: (i: number) => void;
  onFermer: () => void;
  action: { libelle: string; onClick: (t: Template) => void };
  /** Modèle déjà utilisé par le devis : son bouton d'action est inactif. */
  actuelId?: string;
}) {
  const template = index === null ? undefined : templates[index];
  const n = templates.length;
  const aller = (pas: number) => index !== null && onIndex((index + pas + n) % n);

  const donnees = useMemo(
    () =>
      template
        ? {
            template,
            cabinet,
            devis: devisExemple({ cabinetId: cabinet.id, templateId: template.id, maintenant: template.updatedAt }),
          }
        : null,
    [template, cabinet],
  );
  const info = template ? infoDisposition(template.disposition) : undefined;

  return (
    <Dialogue
      ouvert={index !== null}
      onFermer={onFermer}
      titre={template ? `Aperçu du modèle ${template.nom}` : "Aperçu du modèle"}
      titreMasque
      className="h-[calc(100dvh-2rem)] max-w-5xl"
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") aller(1);
        if (e.key === "ArrowLeft") aller(-1);
      }}
    >
      {template && donnees && info ? (
        <div className="grid h-full grid-rows-[1fr_auto] md:grid-cols-[1fr_18rem] md:grid-rows-1">
          <div className="relative min-h-0 overflow-y-auto bg-muted p-4 sm:p-6">
            <div className="mx-auto max-w-[620px]">
              <ApercuPdf donnees={donnees} />
            </div>
          </div>

          <aside className="flex flex-col gap-4 border-t p-4 md:border-t-0 md:border-l md:p-5">
            <div className="flex items-start gap-2">
              <div className="mr-auto min-w-0">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Modèle {index! + 1} sur {n}
                </p>
                <h3 className="truncate text-lg font-semibold">{template.nom}</h3>
              </div>
              <Button variant="ghost" size="icon" aria-label="Fermer l'aperçu" onClick={onFermer}>
                <X />
              </Button>
            </div>
            <p className="hidden text-sm text-muted-foreground md:block">
              {template.nom === info.nom ? "" : `Mise en page ${info.nom.toLowerCase()}. `}
              {info.description}
            </p>
            <p className="hidden text-xs text-muted-foreground md:block">
              Contenu fictif, pour juger la mise en page. Les coordonnées et le logo sont ceux de votre cabinet.
            </p>

            <ul className="hidden flex-col gap-1 md:flex" aria-label="Autres modèles">
              {templates.map((t, i) => (
                <li key={t.id}>
                  <button
                    type="button"
                    aria-current={i === index}
                    onClick={() => onIndex(i)}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors",
                      "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      i === index ? "bg-secondary font-medium text-secondary-foreground" : "hover:bg-muted",
                    )}
                  >
                    <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: t.couleur }} />
                    <span className="truncate">{t.nom}</span>
                  </button>
                </li>
              ))}
            </ul>

            <div className="mt-auto flex items-center gap-2">
              <Button variant="outline" size="icon" aria-label="Modèle précédent" onClick={() => aller(-1)}>
                <ChevronLeft />
              </Button>
              <Button
                className="flex-1"
                disabled={template.id === actuelId}
                onClick={() => {
                  action.onClick(template);
                  onFermer();
                }}
              >
                {template.id === actuelId ? "Modèle actuel" : action.libelle}
              </Button>
              <Button variant="outline" size="icon" aria-label="Modèle suivant" onClick={() => aller(1)}>
                <ChevronRight />
              </Button>
            </div>
          </aside>
        </div>
      ) : null}
    </Dialogue>
  );
}
