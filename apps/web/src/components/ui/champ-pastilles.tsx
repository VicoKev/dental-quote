import { X } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Liste de valeurs courtes saisies une par une (téléphones, modes de paiement) :
 * Entrée, virgule ou sortie du champ ajoutent la valeur ; la croix la retire.
 */
export function ChampPastilles({
  id,
  valeurs,
  onChange,
  placeholder,
  type = "text",
  suggestions = [],
  max = 20,
}: {
  id: string;
  valeurs: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
  type?: "text" | "tel";
  suggestions?: string[];
  max?: number;
}) {
  const [saisie, setSaisie] = useState("");
  const ajouter = (brut: string) => {
    const v = brut.trim();
    setSaisie("");
    if (v && !valeurs.includes(v) && valeurs.length < max) onChange([...valeurs, v]);
  };
  const proposees = suggestions.filter((s) => !valeurs.includes(s));

  return (
    <div className="space-y-2">
      <div
        className={cn(
          "flex min-h-10 flex-wrap items-center gap-1.5 rounded-md border border-input bg-card px-2 py-1.5",
          "focus-within:ring-2 focus-within:ring-ring",
        )}
      >
        {valeurs.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 rounded-md bg-secondary py-0.5 pr-0.5 pl-2 text-sm text-secondary-foreground">
            {v}
            <button
              type="button"
              aria-label={`Retirer ${v}`}
              className="rounded p-0.5 hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              onClick={() => onChange(valeurs.filter((x) => x !== v))}
            >
              <X className="size-3.5" />
            </button>
          </span>
        ))}
        <input
          id={id}
          type={type}
          value={saisie}
          placeholder={valeurs.length === 0 ? placeholder : "Ajouter…"}
          className="h-7 min-w-32 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground"
          onChange={(e) => {
            if (e.target.value.endsWith(",")) ajouter(e.target.value.slice(0, -1));
            else setSaisie(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              ajouter(saisie);
            } else if (e.key === "Backspace" && !saisie && valeurs.length > 0) {
              onChange(valeurs.slice(0, -1));
            }
          }}
          onBlur={() => ajouter(saisie)}
        />
      </div>
      {proposees.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          Suggestions :
          {proposees.map((s) => (
            <button
              key={s}
              type="button"
              className="rounded-full border px-2 py-0.5 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              onClick={() => ajouter(s)}
            >
              + {s}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
