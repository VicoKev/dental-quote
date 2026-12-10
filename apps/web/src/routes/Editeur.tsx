import { calculerTotaux, dupliquerDevis, finaliserDevis, formaterDate, formaterMontant, verifierFinalisable } from "@dental-quote/core";
import { Link, useNavigate } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CircleCheck,
  CircleDashed,
  Copy,
  Download,
  Ellipsis,
  FileCheck2,
  LayoutTemplate,
  Loader2,
  Printer,
  Redo2,
  Share2,
  Trash2,
  Undo2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { BadgeHorsLigne } from "@/components/BadgeHorsLigne";
import { confirmer } from "@/components/confirmation";
import { Button } from "@/components/ui/button";
import { ChoixSegmente } from "@/components/ui/choix-segmente";
import { Dialogue } from "@/components/ui/dialogue";
import { ElementMenu, Menu, SeparateurMenu } from "@/components/ui/menu";
import { db, lireAppareil, listerTemplates, prochainNumero, reserverNumero } from "@/db";
import { FormulaireManuel } from "@/features/editor/FormulaireManuel";
import { sauvegarderMaintenant, useEditeur } from "@/features/editor/store";
import { BandeModeles } from "@/features/modeles/BandeModeles";
import { GalerieModeles } from "@/features/modeles/GalerieModeles";
import { ApercuPdf } from "@/features/preview/ApercuPdf";
import { imprimerPdf, partageDisponible, partagerPdf, telechargerPdf } from "@/features/preview/exporter";
import { supprimerDevis } from "@/lib/devis";
import { genererId, maintenant } from "@/lib/ids";
import { cn } from "@/lib/utils";
import type { DonneesPdf } from "@/pdf/DevisPdf";

function EtatEnregistrement() {
  const etat = useEditeur((s) => s.sauvegarde);
  if (etat === "erreur") {
    return (
      <span role="alert" className="inline-flex items-center gap-1 text-destructive">
        <AlertTriangle className="size-3" /> Échec de l'enregistrement
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1" aria-live="polite">
      {etat === "en_attente" ? <Loader2 className="size-3 animate-spin" /> : <Check className="size-3" />}
      {etat === "en_attente" ? "Enregistrement…" : "Enregistré"}
    </span>
  );
}

export function Editeur({ devisId }: { devisId: string }) {
  const navigate = useNavigate();
  const { devis, passe, futur, erreur, charger, remplacer, annuler, retablir } = useEditeur();
  const [vueMobile, setVueMobile] = useState<"edition" | "apercu">("edition");
  const [problemes, setProblemes] = useState<string[]>([]);
  const [occupe, setOccupe] = useState(false);
  const [choixModele, setChoixModele] = useState(false);
  const [succes, setSucces] = useState(false);
  const bandeModeles = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let actif = true;
    void db.devis.get(devisId).then((d) => {
      if (actif && d) charger(d);
    });
    return () => {
      actif = false;
      void sauvegarderMaintenant();
    };
  }, [devisId, charger]);

  const cabinet = useLiveQuery(() => (devis ? db.cabinets.get(devis.cabinetId) : undefined), [devis?.cabinetId]);
  const template = useLiveQuery(() => (devis ? db.templates.get(devis.templateId) : undefined), [devis?.templateId]);
  const templates = useLiveQuery(() => (devis ? listerTemplates(devis.cabinetId) : []), [devis?.cabinetId]) ?? [];

  const donnees = useMemo((): DonneesPdf | null => {
    if (!devis || devis.id !== devisId) return null;
    // Un devis finalisé s'affiche avec le modèle et le cabinet figés à la finalisation.
    if (devis.fige) return { devis, ...devis.fige };
    return cabinet && template ? { devis, cabinet, template } : null;
  }, [devis, cabinet, template, devisId]);

  const aCompleter = devis && devis.statut === "brouillon" ? verifierFinalisable(devis) : [];
  // Les problèmes signalés au clic sur « Finaliser » disparaissent dès qu'ils sont corrigés.
  const problemesRestants = problemes.filter((p) => aCompleter.includes(p));

  if (!donnees) {
    return <p className="p-6 text-muted-foreground">Chargement…</p>;
  }

  const d = donnees.devis;
  const finalise = d.statut === "finalise";

  function choisirModele(t: { id: string }) {
    if (t.id !== donnees?.template.id) useEditeur.getState().dispatch({ type: "changer_template", templateId: t.id });
  }

  /** Mobile : le choix du modèle vit au-dessus de l'aperçu, où l'on juge le rendu. */
  function allerAuxModeles() {
    setVueMobile("apercu");
    requestAnimationFrame(() => bandeModeles.current?.scrollIntoView({ block: "start" }));
  }
  const totaux = calculerTotaux(d);

  async function finaliser() {
    if (!devis || !donnees) return;
    const p = verifierFinalisable(devis);
    setProblemes(p);
    if (p.length > 0) {
      if (!devis.patient.nom.trim()) document.getElementById("patient-nom")?.focus();
      else if (devis.assurance && !devis.assurance.nom.trim()) document.getElementById("assurance-nom")?.focus();
      return;
    }
    const numero = await prochainNumero();
    const ok = await confirmer({
      titre: "Finaliser ce devis ?",
      message: `Il recevra le numéro ${numero} et ne pourra plus être modifié. Pour le corriger ensuite, vous le dupliquerez en nouvelle version.`,
      libelleConfirmer: "Finaliser",
    });
    if (!ok) return;
    const r = finaliserDevis(devis, {
      numero: await reserverNumero(),
      maintenant: maintenant(),
      template: donnees.template,
      cabinet: donnees.cabinet,
    });
    if (r.ok) {
      remplacer(r.devis);
      await sauvegarderMaintenant();
      setSucces(true);
    }
  }

  async function dupliquer() {
    if (!devis) return;
    const appareil = await lireAppareil();
    const copie = dupliquerDevis(devis, {
      id: genererId(),
      deviceId: appareil?.deviceId ?? devis.deviceId,
      maintenant: maintenant(),
      genererId,
    });
    await db.devis.add(copie);
    await navigate({ to: "/devis/$id", params: { id: copie.id } });
  }

  async function supprimer() {
    await sauvegarderMaintenant();
    await supprimerDevis(d.id);
    await navigate({ to: "/" });
  }

  async function avecAttente(f: () => Promise<unknown>) {
    setOccupe(true);
    try {
      await f();
    } finally {
      setOccupe(false);
    }
  }
  const telecharger = () => avecAttente(() => telechargerPdf(donnees));
  const partager = () => avecAttente(() => partagerPdf(donnees));
  const peutPartager = partageDisponible();
  // L'impression ouvre l'onglet avant tout await (sinon le navigateur le bloque) : à appeler depuis un clic.
  const imprimer = () => avecAttente(() => imprimerPdf(donnees));

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-1 border-b bg-card px-2 py-2 sm:gap-2 sm:px-3">
        <Button variant="ghost" size="icon" aria-label="Retour aux devis" onClick={() => navigate({ to: "/" })}>
          <ArrowLeft />
        </Button>
        <div className="mr-auto min-w-0">
          <h1 className="truncate font-semibold">{d.patient.nom || "Nouveau devis"}</h1>
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            <span
              className={cn(
                "rounded px-1.5 py-px font-medium",
                finalise ? "bg-secondary text-secondary-foreground" : "bg-muted text-muted-foreground",
              )}
            >
              {finalise ? d.numero : "Brouillon"}
            </span>
            {finalise ? null : <EtatEnregistrement />}
            <BadgeHorsLigne />
          </p>
        </div>

        {!finalise ? (
          <>
            <Button variant="ghost" size="icon" aria-label="Annuler la dernière modification" disabled={passe.length === 0} onClick={annuler}>
              <Undo2 />
            </Button>
            <Button variant="ghost" size="icon" aria-label="Rétablir" disabled={futur.length === 0} onClick={retablir} className="max-sm:hidden">
              <Redo2 />
            </Button>
            <Button
              variant="outline"
              aria-label={`Modèle : ${donnees.template.nom}`}
              className="max-md:hidden"
              onClick={() => setChoixModele(true)}
            >
              <LayoutTemplate /> {donnees.template.nom}
            </Button>
            <Button onClick={finaliser}>
              <FileCheck2 /> Finaliser
            </Button>
            <Menu libelle="Plus d'actions" declencheur={<Ellipsis />}>
              <ElementMenu className="md:hidden" icone={<LayoutTemplate />} onSelect={allerAuxModeles}>
                Changer de modèle
              </ElementMenu>
              {peutPartager ? (
                <ElementMenu icone={<Share2 />} description="Non numéroté, marqué « BROUILLON »" onSelect={partager} disabled={occupe}>
                  Partager le brouillon
                </ElementMenu>
              ) : null}
              <ElementMenu icone={<Download />} description="Non numéroté, marqué « BROUILLON »" onSelect={telecharger} disabled={occupe}>
                Télécharger le brouillon
              </ElementMenu>
              <ElementMenu icone={<Printer />} description="Non numéroté, marqué « BROUILLON »" onSelect={imprimer} disabled={occupe}>
                Imprimer le brouillon
              </ElementMenu>
              <SeparateurMenu />
              <ElementMenu icone={<Trash2 />} destructif onSelect={supprimer}>
                Supprimer le devis
              </ElementMenu>
            </Menu>
          </>
        ) : (
          <>
            <Button variant="outline" aria-label="Imprimer" disabled={occupe} onClick={imprimer}>
              <Printer /> <span className="max-sm:hidden">Imprimer</span>
            </Button>
            {peutPartager ? (
              <Button disabled={occupe} onClick={partager}>
                <Share2 /> Partager
              </Button>
            ) : (
              <Button disabled={occupe} onClick={telecharger}>
                <Download /> <span className="max-sm:hidden">Télécharger le PDF</span>
                <span className="sm:hidden">PDF</span>
              </Button>
            )}
            <Menu libelle="Plus d'actions" declencheur={<Ellipsis />}>
              {peutPartager ? (
                <ElementMenu icone={<Download />} onSelect={telecharger} disabled={occupe}>
                  Télécharger le PDF
                </ElementMenu>
              ) : null}
              <ElementMenu icone={<Copy />} description="Brouillon modifiable, nouveau numéro à la finalisation" onSelect={dupliquer}>
                Dupliquer (nouvelle version)
              </ElementMenu>
              <SeparateurMenu />
              <ElementMenu icone={<Trash2 />} destructif onSelect={supprimer}>
                Supprimer le devis
              </ElementMenu>
            </Menu>
          </>
        )}
      </header>

      {problemesRestants.length > 0 ? (
        <div role="alert" className="border-b bg-destructive/10 px-4 py-2 text-sm text-destructive">
          <p className="font-medium">Pour finaliser, complétez :</p>
          <ul className="list-inside list-disc">
            {problemesRestants.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {erreur ? (
        <p role="alert" className="border-b bg-destructive/10 px-4 py-2 text-sm text-destructive">
          {erreur}
        </p>
      ) : null}

      <div className="grid min-h-0 flex-1 lg:grid-cols-2">
        <div className={cn("min-h-0 overflow-y-auto border-r", vueMobile === "apercu" && "hidden lg:block")}>
          <div className="mx-auto max-w-2xl p-4 pb-8 sm:p-6">
            <FormulaireManuel
              devis={d}
              cabinet={donnees.cabinet}
              modele={{ nom: donnees.template.nom, couleur: donnees.template.couleur, onChanger: allerAuxModeles }}
            />
          </div>
        </div>
        <div className={cn("min-h-0 overflow-y-auto bg-muted p-4", vueMobile === "edition" && "hidden lg:block")}>
          <div className="mx-auto max-w-[680px]">
            {!finalise ? (
              <div ref={bandeModeles} className="mb-4 scroll-mt-4 lg:hidden">
                <BandeModeles templates={templates} cabinet={donnees.cabinet} choisiId={donnees.template.id} onChoisir={choisirModele} />
              </div>
            ) : null}
            <ApercuPdf donnees={donnees} />
          </div>
        </div>
      </div>

      {/* Barre de synthèse : total toujours visible, état de préparation, bascule mobile. */}
      <footer className="flex items-center gap-3 border-t bg-card px-4 py-2.5">
        <div className="min-w-0">
          <p className="text-base font-semibold tabular-nums">
            <span className="mr-1.5 text-sm font-normal text-muted-foreground">Total</span>
            {formaterMontant(totaux.total)}
          </p>
          {d.assurance ? (
            <p className="text-xs text-muted-foreground tabular-nums">
              Reste à charge du patient : {formaterMontant(totaux.resteACharge)}
            </p>
          ) : totaux.remise > 0 ? (
            <p className="text-xs text-muted-foreground tabular-nums">Remise incluse : {formaterMontant(totaux.remise)}</p>
          ) : null}
        </div>
        <p className="mr-auto ml-2 hidden min-w-0 items-center gap-1.5 truncate text-sm sm:flex">
          {finalise ? (
            <span className="truncate text-muted-foreground">
              Finalisé le {formaterDate(d.finaliseLe ?? d.updatedAt)} · non modifiable
            </span>
          ) : aCompleter.length === 0 ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-primary">
              <CircleCheck className="size-4" /> Prêt à finaliser
            </span>
          ) : (
            <span className="inline-flex min-w-0 items-center gap-1.5 text-muted-foreground">
              <CircleDashed className="size-4 shrink-0" />
              <span className="truncate">À compléter : {aCompleter[0]}</span>
            </span>
          )}
        </p>
        <ChoixSegmente
          libelle="Affichage"
          className="ml-auto lg:hidden"
          options={[
            { valeur: "edition", libelle: "Édition" },
            { valeur: "apercu", libelle: "Aperçu" },
          ]}
          valeur={vueMobile}
          onChange={setVueMobile}
        />
      </footer>

      <Dialogue
        ouvert={choixModele}
        onFermer={() => setChoixModele(false)}
        titre="Modèle de ce devis"
        description="Le choix ne concerne que ce devis. « Voir en grand » pour le détail."
        className="max-w-3xl"
      >
        <div className="max-h-[65dvh] overflow-y-auto p-5">
          <GalerieModeles
            templates={templates}
            cabinet={donnees.cabinet}
            choisiId={donnees.template.id}
            onChoisir={(t) => {
              choisirModele(t);
              setChoixModele(false);
            }}
          />
        </div>
        <div className="flex items-center justify-between gap-2 border-t px-5 py-3">
          <Link to="/reglages/modeles" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
            Gérer les modèles
          </Link>
          <Button variant="outline" onClick={() => setChoixModele(false)}>
            Fermer
          </Button>
        </div>
      </Dialogue>

      <Dialogue
        ouvert={succes}
        onFermer={() => setSucces(false)}
        titre={`Devis ${d.numero ?? ""} finalisé`}
        description={
          <>
            {d.patient.nom} · {formaterMontant(totaux.total)}
            <br />
            {peutPartager
              ? "Le document est prêt : partagez-le (WhatsApp, e-mail…), téléchargez-le ou imprimez-le."
              : "Le document est prêt : téléchargez-le ou imprimez-le pour le remettre au patient."}
          </>
        }
      >
        <div className="flex flex-col gap-2 p-5 pt-6">
          {peutPartager ? (
            <Button size="lg" autoFocus disabled={occupe} onClick={partager}>
              <Share2 /> Partager
            </Button>
          ) : null}
          <Button size="lg" variant={peutPartager ? "outline" : "default"} autoFocus={!peutPartager} disabled={occupe} onClick={telecharger}>
            <Download /> Télécharger le PDF
          </Button>
          <Button size="lg" variant="outline" disabled={occupe} onClick={imprimer}>
            <Printer /> Imprimer
          </Button>
          <Button variant="ghost" onClick={() => setSucces(false)}>
            Fermer
          </Button>
        </div>
      </Dialogue>
    </div>
  );
}
