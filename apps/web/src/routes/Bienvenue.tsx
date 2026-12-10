import { NOM_CABINET_PAR_DEFAUT } from "@/lib/cabinet";
import type { Cabinet, Template } from "@dental-quote/core";
import { useNavigate } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ChampPastilles } from "@/components/ui/champ-pastilles";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { definirTemplateParDefaut, listerTemplates, terminerAccueil } from "@/db";
import { ChampLogo } from "@/features/cabinet/ChampLogo";
import { useEditionCabinet } from "@/features/cabinet/edition";
import { MESSAGE_REVOCATION } from "@/features/sync/compte";
import { GalerieModeles } from "@/features/modeles/GalerieModeles";
import { useMiniature } from "@/features/modeles/useMiniature";
import { ImageDevis, Presentation } from "@/features/presentation/Presentation";
import { Champ, EtatSauvegarde, useCabinetCourant } from "./reglages/Cabinet";

type Etape = "presentation" | "cabinet" | "praticien" | "modele";
const ETAPES_CONFIG: Etape[] = ["cabinet", "praticien", "modele"];

function Miniature({ template, cabinet, className }: { template: Template; cabinet: Cabinet; className?: string }) {
  return <ImageDevis image={useMiniature(template, cabinet)} className={className} />;
}

export function Bienvenue() {
  const navigate = useNavigate();
  const cabinet = useCabinetCourant();
  const templates = useLiveQuery(() => (cabinet ? listerTemplates(cabinet.id) : []), [cabinet?.id]);
  const [etape, setEtape] = useState<Etape>("presentation");
  // Message posé avant l'effacement des données d'un appareil retiré (lu une seule fois).
  const [revoque] = useState(() => {
    const present = sessionStorage.getItem(MESSAGE_REVOCATION) === "1";
    sessionStorage.removeItem(MESSAGE_REVOCATION);
    return present;
  });

  if (!cabinet || !templates) return <p className="p-6 text-muted-foreground">Chargement…</p>;
  const parDefaut = templates.find((t) => t.parDefaut) ?? templates[0];

  async function terminer() {
    await terminerAccueil();
    await navigate({ to: "/", replace: true });
  }

  if (etape === "presentation") {
    return (
      <Presentation
        mode="accueil"
        revoque={revoque}
        template={parDefaut}
        onConfigurer={() => setEtape("cabinet")}
        onEssayer={terminer}
        onRejoindre={async () => {
          await terminerAccueil();
          await navigate({ to: "/reglages/compte" });
        }}
      />
    );
  }

  const n = ETAPES_CONFIG.indexOf(etape);
  const precedent = () => setEtape(n === 0 ? "presentation" : ETAPES_CONFIG[n - 1]!);
  const suivant = () => (n === ETAPES_CONFIG.length - 1 ? void terminer() : setEtape(ETAPES_CONFIG[n + 1]!));

  return (
    <div className="mx-auto flex min-h-full max-w-5xl flex-col p-4 sm:p-6">
      <header className="mb-6 flex items-center gap-3">
        <Button variant="ghost" size="icon" aria-label="Étape précédente" onClick={precedent}>
          <ArrowLeft />
        </Button>
        <div className="mr-auto">
          <p className="text-sm text-muted-foreground">
            Étape {n + 1} sur {ETAPES_CONFIG.length}
          </p>
          <div className="mt-1 flex gap-1.5" aria-hidden>
            {ETAPES_CONFIG.map((e, i) => (
              <span key={e} className={`h-1.5 w-10 rounded-full ${i <= n ? "bg-primary" : "bg-muted"}`} />
            ))}
          </div>
        </div>
        <Button variant="ghost" onClick={terminer}>
          Passer
        </Button>
      </header>

      {etape === "cabinet" ? (
        <EtapeCabinet initial={cabinet} apercu={parDefaut ? <Miniature template={parDefaut} cabinet={cabinet} /> : null} />
      ) : null}
      {etape === "praticien" ? <EtapePraticien initial={cabinet} /> : null}
      {etape === "modele" ? (
        <section className="space-y-4">
          <div>
            <h1 className="text-2xl font-semibold">Choisissez votre modèle</h1>
            <p className="mt-1 text-muted-foreground">Il servira pour chaque nouveau devis. « Voir en grand » pour le détail ; vous pourrez en changer à tout moment.</p>
          </div>
          <GalerieModeles
            grand
            templates={templates}
            cabinet={cabinet}
            choisiId={parDefaut?.id}
            onChoisir={(t) => void definirTemplateParDefaut(t)}
            action={{ libelle: "Choisir ce modèle", onClick: (t) => void definirTemplateParDefaut(t) }}
          />
        </section>
      ) : null}

      <div className="sticky bottom-0 mt-auto flex justify-end gap-2 border-t bg-background/90 py-4 backdrop-blur">
        <Button size="lg" onClick={suivant}>
          {n === ETAPES_CONFIG.length - 1 ? "Terminer" : "Continuer"} <ArrowRight />
        </Button>
      </div>
    </div>
  );
}

function EtapeCabinet({ initial, apercu }: { initial: Cabinet; apercu: React.ReactNode }) {
  const { cabinet: c, maj, etat } = useEditionCabinet(initial);
  return (
    <section className="grid gap-8 pb-6 lg:grid-cols-[1fr_18rem]">
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-semibold">Votre cabinet</h1>
          <p className="mt-1 text-muted-foreground">Ces informations forment l'en-tête de vos devis.</p>
        </div>
        <Champ id="b-nom" libelle="Nom du cabinet">
          <Input id="b-nom" autoFocus placeholder="Ex. Cabinet dentaire Le Sourire" value={c.nom === NOM_CABINET_PAR_DEFAUT ? "" : c.nom} onChange={(e) => maj({ nom: e.target.value })} />
        </Champ>
        <Champ id="b-tel" libelle="Téléphones" aide="Entrée ou virgule pour ajouter un numéro.">
          <ChampPastilles id="b-tel" type="tel" max={5} placeholder="Ex. 01 97 00 00 00" valeurs={c.telephones} onChange={(telephones) => maj({ telephones })} />
        </Champ>
        <Champ id="b-adresse" libelle="Adresse">
          <Textarea id="b-adresse" rows={2} placeholder="Quartier, rue, ville" value={c.adresse} onChange={(e) => maj({ adresse: e.target.value })} />
        </Champ>
        <div className="space-y-1.5">
          <p className="text-sm font-medium">
            Logo <span className="font-normal text-muted-foreground">(facultatif)</span>
          </p>
          <ChampLogo logo={c.logo} onChange={(logo) => maj({ logo })} />
        </div>
        <p className="text-xs text-muted-foreground">
          <EtatSauvegarde etat={etat} /> · IFU, RCCM et e-mail se complètent plus tard dans les Réglages.
        </p>
      </div>
      <aside className="hidden lg:block" aria-label="Aperçu de l'en-tête">
        <p className="mb-2 text-sm font-medium">Aperçu</p>
        {apercu}
      </aside>
    </section>
  );
}

function EtapePraticien({ initial }: { initial: Cabinet }) {
  const { cabinet: c, maj } = useEditionCabinet(
    initial.praticiens.length > 0 ? initial : { ...initial, praticiens: [{ id: crypto.randomUUID(), titre: "Dr", nom: "" }] },
  );
  const p = c.praticiens[0]!;
  const majPraticien = (changements: Partial<typeof p>) =>
    maj({ praticiens: c.praticiens.map((x, i) => (i === 0 ? { ...x, ...changements } : x)) });
  return (
    <section className="max-w-xl space-y-5 pb-6">
      <div>
        <h1 className="text-2xl font-semibold">Le praticien</h1>
        <p className="mt-1 text-muted-foreground">
          Son nom apparaît au-dessus de la signature. Facultatif : d'autres praticiens s'ajoutent dans les Réglages.
        </p>
      </div>
      <div className="grid grid-cols-[6rem_1fr] gap-3">
        <Champ id="b-titre" libelle="Titre">
          <Input id="b-titre" placeholder="Dr" value={p.titre ?? ""} onChange={(e) => majPraticien({ titre: e.target.value })} />
        </Champ>
        <Champ id="b-praticien" libelle="Nom et prénom">
          <Input id="b-praticien" autoFocus placeholder="Ex. Afi Houngbo" value={p.nom} onChange={(e) => majPraticien({ nom: e.target.value })} />
        </Champ>
      </div>
    </section>
  );
}
