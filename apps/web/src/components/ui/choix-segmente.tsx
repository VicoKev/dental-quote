import { cn } from "@/lib/utils";

type Option<T extends string> = { valeur: T; libelle: string };

/** Groupe de boutons exclusifs (radio), pour les choix courts. */
export function ChoixSegmente<T extends string>({
  options,
  valeur,
  onChange,
  libelle,
  className,
}: {
  options: readonly Option<T>[];
  valeur: T;
  onChange: (v: T) => void;
  libelle: string;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={libelle} className={cn("inline-flex flex-wrap rounded-lg bg-muted p-1", className)}>
      {options.map((o) => (
        <button
          key={o.valeur}
          type="button"
          role="radio"
          aria-checked={o.valeur === valeur}
          onClick={() => onChange(o.valeur)}
          className={cn(
            "rounded-md px-3 py-1.5 text-sm font-medium transition-[background-color,color,box-shadow] duration-150",
            "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
            o.valeur === valeur
              ? "bg-card text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.libelle}
        </button>
      ))}
    </div>
  );
}
