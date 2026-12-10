import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const ONGLETS = [
  { to: "/reglages", libelle: "Cabinet" },
  { to: "/reglages/modeles", libelle: "Modèles" },
  { to: "/reglages/assistant", libelle: "Assistant" },
  { to: "/reglages/donnees", libelle: "Données" },
  { to: "/reglages/compte", libelle: "Compte" },
] as const;

/** Mise en page commune des réglages : retour, titre, navigation entre sections. */
export function CadreReglages({
  description,
  etat,
  large,
  children,
}: {
  description: string;
  /** Indicateur d'enregistrement affiché à droite du titre. */
  etat?: ReactNode;
  large?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cn("mx-auto space-y-6 p-4 pb-16 sm:p-6", large ? "max-w-6xl" : "max-w-2xl")}>
      <header className="space-y-4">
        <div className="flex items-center gap-2">
          <Link
            to="/"
            aria-label="Retour aux devis"
            className="inline-flex size-10 items-center justify-center rounded-md hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <ArrowLeft className="size-5" />
          </Link>
          <h1 className="mr-auto text-xl font-semibold">Réglages</h1>
          {etat ? <span className="text-xs text-muted-foreground">{etat}</span> : null}
        </div>
        <nav aria-label="Sections des réglages" className="-mx-4 flex overflow-x-auto border-b px-2 [scrollbar-width:none] sm:mx-0 sm:gap-1 sm:px-0">
          {ONGLETS.map((o) => (
            <Link
              key={o.to}
              to={o.to}
              activeOptions={{ exact: true }}
              className={cn(
                "-mb-px shrink-0 border-b-2 border-transparent px-2.5 py-2 sm:px-3 text-sm font-medium text-muted-foreground transition-colors",
                "hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                "data-[status=active]:border-primary data-[status=active]:text-foreground",
              )}
            >
              {o.libelle}
            </Link>
          ))}
        </nav>
        <p className="text-sm text-muted-foreground">{description}</p>
      </header>
      {children}
    </div>
  );
}

export function SectionReglages({ titre, description, children }: { titre: string; description?: string; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
      <div>
        <h2 className="font-semibold">{titre}</h2>
        {description ? <p className="mt-0.5 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}
