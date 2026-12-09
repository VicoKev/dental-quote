import { ImageUp, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { compresserImage } from "@/lib/image";

/** Choix du logo : bouton en français, aperçu, retrait. L'image est réduite à 256 px. */
export function ChampLogo({ logo, onChange }: { logo?: string; onChange: (logo: string | undefined) => void }) {
  const id = useId();
  const [erreur, setErreur] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-4">
      <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white">
        {logo ? (
          <img src={logo} alt="Logo du cabinet" className="size-full object-contain" />
        ) : (
          <ImageUp className="size-6 text-muted-foreground" aria-hidden />
        )}
      </div>
      <div className="space-y-1.5">
        <div className="flex flex-wrap gap-2">
          <label
            htmlFor={id}
            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium transition-colors hover:bg-muted has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
          >
            {logo ? "Changer le logo" : "Choisir un logo"}
            <input
              id={id}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                try {
                  onChange(await compresserImage(f));
                  setErreur(null);
                } catch {
                  setErreur("Cette image n'a pas pu être lue. Essayez un fichier PNG ou JPG.");
                }
              }}
            />
          </label>
          {logo ? (
            <Button variant="ghost" size="sm" className="h-9" onClick={() => onChange(undefined)}>
              <Trash2 /> Retirer
            </Button>
          ) : null}
        </div>
        <p className={erreur ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
          {erreur ?? "PNG ou JPG. L'image est réduite automatiquement."}
        </p>
      </div>
    </div>
  );
}
