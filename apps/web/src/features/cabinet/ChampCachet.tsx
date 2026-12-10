import { ImageUp, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { ErreurSignature, FORMAT_CACHET, signatureDepuisImage } from "@/lib/signature";

/** Cachet du cabinet : photo du tampon sur papier blanc, fond retiré, couleur d'encre conservée. */
export function ChampCachet({ cachet, onChange }: { cachet?: string; onChange: (cachet: string | undefined) => void }) {
  const id = useId();
  const [message, setMessage] = useState<{ type: "info" | "erreur"; texte: string } | null>(null);
  const [traitement, setTraitement] = useState(false);
  return (
    <div className="grid gap-3 sm:grid-cols-[7rem_1fr] sm:items-center">
      <div className="flex size-28 items-center justify-center overflow-hidden rounded-md border bg-white p-2">
        {cachet ? <img src={cachet} alt="Cachet du cabinet" className="max-h-full max-w-full object-contain" /> : <span className="text-center text-xs text-muted-foreground">Aucun cachet</span>}
      </div>
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <label
            htmlFor={id}
            aria-disabled={traitement}
            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-input bg-card px-3 text-sm font-medium transition-colors hover:bg-muted has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring aria-disabled:pointer-events-none aria-disabled:opacity-50 [&_svg]:size-4"
          >
            <ImageUp /> {traitement ? "Traitement…" : cachet ? "Changer le cachet" : "Importer une photo du cachet"}
            <input
              id={id}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              disabled={traitement}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                setTraitement(true);
                try {
                  onChange(await signatureDepuisImage(f, FORMAT_CACHET));
                  setMessage({ type: "info", texte: "Fond retiré automatiquement. Vérifiez le rendu ci-contre." });
                } catch (err) {
                  setMessage({ type: "erreur", texte: err instanceof ErreurSignature ? err.message : "Cette image n'a pas pu être traitée." });
                } finally {
                  setTraitement(false);
                }
              }}
            />
          </label>
          {cachet ? (
            <button
              type="button"
              className="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&_svg]:size-4"
              onClick={() => {
                onChange(undefined);
                setMessage(null);
              }}
            >
              <Trash2 /> Retirer
            </button>
          ) : null}
        </div>
        <p role="status" className={message?.type === "erreur" ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
          {message?.texte ?? "Tamponnez une feuille blanche, puis photographiez-la bien à plat et éclairée. Apposé uniquement sur les devis finalisés, à côté de la signature."}
        </p>
      </div>
    </div>
  );
}
