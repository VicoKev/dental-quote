import type { Cabinet, Template } from "@dental-quote/core";
import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { cn } from "@/lib/utils";
import { useMiniature } from "./useMiniature";

function Vignette({ template, cabinet, choisi, onChoisir }: { template: Template; cabinet: Cabinet; choisi: boolean; onChoisir: () => void }) {
  const image = useMiniature(template, cabinet);
  const ref = useRef<HTMLButtonElement>(null);
  // Le modèle actif reste visible quand la bande défile (modèles personnalisés en plus).
  // (Défilement horizontal de la bande seulement : la page, elle, ne bouge pas.)
  useEffect(() => {
    const el = ref.current;
    const bande = el?.parentElement;
    if (!choisi || !el || !bande) return;
    const decalage = el.getBoundingClientRect().left - bande.getBoundingClientRect().left;
    if (decalage < 0 || decalage + el.offsetWidth > bande.clientWidth) bande.scrollLeft += decalage - 12;
  }, [choisi]);
  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={choisi}
      onClick={onChoisir}
      className="group w-20 shrink-0 snap-start rounded-md text-left focus-visible:outline-none"
    >
      <span
        className={cn(
          "relative block aspect-[210/297] overflow-hidden rounded-md border bg-white transition-shadow duration-150 group-focus-visible:ring-2 group-focus-visible:ring-ring",
          choisi && "border-primary ring-2 ring-primary",
        )}
      >
        {image ? <img src={image} alt="" className="size-full object-cover object-top" /> : <span className="block size-full animate-pulse bg-muted" />}
        {choisi ? (
          <span className="absolute right-1 bottom-1 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow">
            <Check className="size-3.5" />
          </span>
        ) : null}
      </span>
      <span className="mt-1.5 flex items-center gap-1 px-0.5">
        <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: template.couleur }} aria-hidden />
        <span className={cn("truncate text-xs", choisi ? "font-semibold" : "text-muted-foreground")}>{template.nom}</span>
      </span>
    </button>
  );
}

/**
 * Choix du modèle sur mobile, au-dessus de l'aperçu : un toucher change la mise en
 * page et l'aperçu du vrai devis se met à jour juste en dessous (annulable).
 */
export function BandeModeles({
  templates,
  cabinet,
  choisiId,
  onChoisir,
}: {
  templates: Template[];
  cabinet: Cabinet;
  choisiId: string;
  onChoisir: (t: Template) => void;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="rounded-lg border bg-card p-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id={id} className="text-sm font-semibold">
          Modèle du devis
        </h2>
        <Link to="/reglages/modeles" className="text-xs font-medium text-primary underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none">
          Gérer les modèles
        </Link>
      </div>
      <div role="group" aria-labelledby={id} className="-mx-3 mt-2.5 flex snap-x gap-3 overflow-x-auto px-3 pt-0.5 pb-1 [scrollbar-width:none]">
        {templates.map((t) => (
          <Vignette key={t.id} template={t} cabinet={cabinet} choisi={t.id === choisiId} onChoisir={() => onChoisir(t)} />
        ))}
      </div>
    </section>
  );
}
