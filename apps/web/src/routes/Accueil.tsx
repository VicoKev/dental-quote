import { calculerTotaux, formaterMontant } from "@dental-quote/core";
import { Link, useNavigate } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { IndicateurSync } from "@/features/sync/IndicateurSync";
import { ArrowRight, Building2, CircleHelp, DatabaseBackup, FilePlus2, Search, Settings, Trash2 } from "lucide-react";
import { useState } from "react";
import { BadgeHorsLigne } from "@/components/BadgeHorsLigne";
import { Button } from "@/components/ui/button";
import { ChoixSegmente } from "@/components/ui/choix-segmente";
import { Input } from "@/components/ui/input";
import { creerBrouillon, db, lireAppareil, lireDerniereSauvegarde } from "@/db";
import { elementsManquants } from "@/lib/cabinet";
import { dateRelative, joursDepuis } from "@/lib/dates";
import { supprimerDevis } from "@/lib/devis";

type Filtre = "tous" | "brouillon" | "finalise";
const RAPPEL_SAUVEGARDE_JOURS = 7;
const RAPPEL_SAUVEGARDE_DEVIS = 5;

function Rappel({ icone, titre, texte, lien, action }: { icone: React.ReactNode; titre: string; texte: string; lien: "/reglages" | "/reglages/donnees"; action: string }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border bg-card p-4">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground [&_svg]:size-4">
        {icone}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{titre}</p>
        <p className="text-sm text-muted-foreground">{texte}</p>
      </div>
      <Link
        to={lien}
        className="inline-flex h-8 shrink-0 items-center gap-1 self-center rounded-md px-3 text-xs font-medium text-primary hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {action} <ArrowRight className="size-3.5" />
      </Link>
    </div>
  );
}

export function Accueil() {
  const navigate = useNavigate();
  const [recherche, setRecherche] = useState("");
  const [filtre, setFiltre] = useState<Filtre>("tous");
  const [creation, setCreation] = useState(false);
  const devis = useLiveQuery(
    () => db.devis.orderBy("updatedAt").reverse().filter((d) => !d.deletedAt).toArray(),
    [],
  );
  const contexte = useLiveQuery(async () => {
    const appareil = await lireAppareil();
    const cabinet = appareil ? await db.cabinets.get(appareil.cabinetId) : undefined;
    return { cabinet, derniereSauvegarde: await lireDerniereSauvegarde() };
  }, []);

  async function nouveauDevis() {
    if (creation) return;
    setCreation(true);
    try {
      const id = await creerBrouillon();
      await navigate({ to: "/devis/$id", params: { id } });
    } finally {
      setCreation(false);
    }
  }

  const cabinet = contexte?.cabinet;
  const manquants = cabinet ? elementsManquants(cabinet) : [];
  const nbDevis = devis?.length ?? 0;
  const rappelSauvegarde =
    nbDevis >= RAPPEL_SAUVEGARDE_DEVIS &&
    (!contexte?.derniereSauvegarde || joursDepuis(contexte.derniereSauvegarde) >= RAPPEL_SAUVEGARDE_JOURS);

  const terme = recherche.trim().toLowerCase();
  const filtres = (devis ?? []).filter(
    (d) =>
      (filtre === "tous" || d.statut === filtre) &&
      (!terme || d.patient.nom.toLowerCase().includes(terme) || d.numero?.toLowerCase().includes(terme)),
  );
  const compte = (f: Filtre) => (devis ?? []).filter((d) => f === "tous" || d.statut === f).length;

  return (
    <div className="mx-auto max-w-3xl p-4 sm:p-6">
      <header className="mb-6 flex items-center gap-3">
        <div className="mr-auto min-w-0">
          <h1 className="truncate text-xl font-semibold">{cabinet?.nom ?? "Dental Quote"}</h1>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            Vos devis <BadgeHorsLigne />
          </p>
        </div>
        <IndicateurSync />
        <Link
          to="/guide"
          aria-label="Guide de l'application"
          title="Guide de l'application"
          className="inline-flex size-10 items-center justify-center rounded-md hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <CircleHelp className="size-4" />
        </Link>
        <Link
          to="/reglages"
          className="inline-flex h-10 items-center gap-2 rounded-md px-3 text-sm font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <Settings className="size-4" /> <span className="max-sm:sr-only">Réglages</span>
        </Link>
      </header>

      <div className="mb-6 space-y-3">
        {manquants.length > 0 ? (
          <Rappel
            icone={<Building2 />}
            titre="Complétez votre cabinet"
            texte={`Pour des devis à votre nom, ajoutez ${manquants.join(", ")}.`}
            lien="/reglages"
            action="Compléter"
          />
        ) : null}
        {rappelSauvegarde ? (
          <Rappel
            icone={<DatabaseBackup />}
            titre="Pensez à sauvegarder"
            texte={
              contexte?.derniereSauvegarde
                ? `Dernière sauvegarde il y a ${joursDepuis(contexte.derniereSauvegarde)} jours. Vos devis ne sont que sur cet appareil.`
                : "Aucune sauvegarde pour l'instant. Vos devis ne sont que sur cet appareil."
            }
            lien="/reglages/donnees"
            action="Sauvegarder"
          />
        ) : null}
      </div>

      <Button size="lg" className="mb-8 w-full" disabled={creation} onClick={nouveauDevis}>
        <FilePlus2 /> Nouveau devis
      </Button>

      {devis && nbDevis === 0 ? (
        <div className="rounded-xl border border-dashed p-8 text-center">
          <p className="font-medium">Vous n'avez pas encore de devis</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
            Touchez « Nouveau devis », saisissez le patient et les actes : l'application calcule le total, met en page le
            document et le numérote à la finalisation.
          </p>
        </div>
      ) : null}

      {nbDevis > 0 ? (
        <>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                aria-label="Rechercher un devis"
                placeholder="Patient ou numéro"
                className="pl-9"
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
              />
            </div>
            <ChoixSegmente
              libelle="Filtrer les devis"
              options={[
                { valeur: "tous", libelle: `Tous (${compte("tous")})` },
                { valeur: "brouillon", libelle: `Brouillons (${compte("brouillon")})` },
                { valeur: "finalise", libelle: `Finalisés (${compte("finalise")})` },
              ]}
              valeur={filtre}
              onChange={setFiltre}
            />
          </div>

          {filtres.length === 0 ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
              Aucun devis ne correspond à cette recherche.
            </p>
          ) : null}

          <ul className="divide-y overflow-hidden rounded-xl border bg-card">
            {filtres.map((d) => (
              <li key={d.id} className="group relative flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/60">
                <Link
                  to="/devis/$id"
                  params={{ id: d.id }}
                  className="min-w-0 flex-1 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                >
                  <p className="truncate font-medium">{d.patient.nom || "Patient sans nom"}</p>
                  <p className="text-xs text-muted-foreground">
                    {d.numero ?? "Brouillon"} · modifié {dateRelative(d.updatedAt)}
                  </p>
                </Link>
                <span className="text-sm font-medium tabular-nums">{formaterMontant(calculerTotaux(d).total)}</span>
                <span
                  className={
                    d.statut === "finalise"
                      ? "rounded bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground max-sm:hidden"
                      : "rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground max-sm:hidden"
                  }
                >
                  {d.statut === "finalise" ? "Finalisé" : "Brouillon"}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Supprimer le devis ${d.patient.nom || "sans nom"}`}
                  className="relative z-10 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => supprimerDevis(d.id)}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
