import { type Cabinet, infoDisposition, type Template } from "@dental-quote/core";
import { Check, Maximize2 } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { ApercuModele } from "./ApercuModele";
import { useMiniature } from "./useMiniature";

function CarteModele({
  template,
  cabinet,
  choisi,
  onChoisir,
  onApercu,
}: {
  template: Template;
  cabinet: Cabinet;
  choisi: boolean;
  onChoisir: () => void;
  onApercu: () => void;
}) {
  const image = useMiniature(template, cabinet);
  const info = infoDisposition(template.disposition);
  return (
    <div
      className={cn(
        "group relative flex flex-col rounded-xl border bg-card p-2 transition-[border-color,box-shadow,translate] duration-200 ease-out",
        "hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg motion-reduce:transition-none motion-reduce:hover:translate-y-0",
        choisi && "border-primary ring-2 ring-primary/25",
      )}
    >
      {/* Le bouton principal couvre toute la carte (choisir) ; « Voir en grand » est un bouton à part. */}
      <button
        type="button"
        aria-pressed={choisi}
        onClick={onChoisir}
        onDoubleClick={onApercu}
        className="absolute inset-0 z-0 rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <span className="sr-only">
          {template.nom}, {info.nom}
          {template.parDefaut ? ", par défaut" : ""}
        </span>
      </button>

      <div className="pointer-events-none relative aspect-[210/297] overflow-hidden rounded-lg border bg-white">
        {image ? (
          <img
            src={image}
            alt=""
            className="size-full object-cover object-top transition-transform duration-300 ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
          />
        ) : (
          <div className="size-full animate-pulse bg-muted" />
        )}
        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-slate-950/35 to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100 pointer-coarse:hidden" />
        {choisi ? (
          <span className="absolute bottom-2 left-2 flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground shadow">
            <Check className="size-4" />
          </span>
        ) : null}
      </div>

      <button
        type="button"
        onClick={onApercu}
        aria-label={`Voir le modèle ${template.nom} en grand`}
        className={cn(
          "absolute top-4 right-4 z-10 flex items-center gap-1.5 rounded-full bg-card/95 px-2.5 py-1.5 text-xs font-medium shadow-md ring-1 ring-border backdrop-blur",
          "transition-[opacity,background-color] duration-150 hover:bg-card focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          "pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:focus-visible:opacity-100 pointer-fine:group-has-[:focus-visible]:opacity-100",
        )}
      >
        <Maximize2 className="size-3.5" /> <span className="pointer-coarse:sr-only">Voir en grand</span>
      </button>

      <div className="pointer-events-none mt-2.5 px-1 pb-0.5">
        <p className="flex items-center gap-1.5">
          <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: template.couleur }} />
          <span className="truncate text-sm font-medium">{template.nom}</span>
          {template.parDefaut ? (
            <span className="ml-auto shrink-0 rounded bg-secondary px-1.5 py-px text-[10px] font-medium text-secondary-foreground">
              Par défaut
            </span>
          ) : null}
        </p>
        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
          {template.nom === info.nom ? info.description : `Mise en page ${info.nom.toLowerCase()}`}
        </p>
      </div>
    </div>
  );
}

/**
 * Grille de modèles avec miniatures réelles : un clic choisit le modèle,
 * « Voir en grand » (ou double-clic) ouvre la prévisualisation pleine taille.
 */
export function GalerieModeles({
  templates,
  cabinet,
  choisiId,
  onChoisir,
  action,
  grand,
}: {
  templates: Template[];
  cabinet: Cabinet;
  choisiId?: string;
  onChoisir: (t: Template) => void;
  /** Action principale proposée dans la prévisualisation (par défaut : choisir). */
  action?: { libelle: string; onClick: (t: Template) => void };
  /** Cartes plus larges (écran dédié au choix du modèle). */
  grand?: boolean;
}) {
  const [apercu, setApercu] = useState<number | null>(null);
  return (
    <>
      <div
        role="group"
        aria-label="Modèles de devis"
        className={cn(
          "grid gap-4",
          grand
            ? "grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))]"
            : "grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))]",
        )}
      >
        {templates.map((t, i) => (
          <CarteModele
            key={t.id}
            template={t}
            cabinet={cabinet}
            choisi={t.id === choisiId}
            onChoisir={() => onChoisir(t)}
            onApercu={() => setApercu(i)}
          />
        ))}
      </div>
      <ApercuModele
        templates={templates}
        cabinet={cabinet}
        index={apercu}
        onIndex={setApercu}
        onFermer={() => setApercu(null)}
        action={action ?? { libelle: "Utiliser ce modèle", onClick: onChoisir }}
        actuelId={action ? undefined : choisiId}
      />
    </>
  );
}
