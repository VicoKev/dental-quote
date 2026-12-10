import { type Cabinet, DENTS_DE_LAIT, DENTS_PERMANENTES, type Devis } from "@dental-quote/core";
import { ArrowDown, ArrowUp, Percent, Plus, ShieldCheck, StickyNote, Trash2, X } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { ChoixSegmente } from "@/components/ui/choix-segmente";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { lireDents, lireMontant } from "@/lib/saisie";
import { Assistant } from "@/features/assistant/Assistant";
import { cn } from "@/lib/utils";
import { useEditeur } from "./store";
import { useDesignations } from "./useDesignations";

const DENTS_VALIDES = new Set([...DENTS_PERMANENTES, ...DENTS_DE_LAIT]);

function Section({ titre, aide, children }: { titre: string; aide?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">{titre}</h2>
        {aide ? <span className="text-xs text-muted-foreground">{aide}</span> : null}
      </div>
      {children}
    </section>
  );
}

/** Bloc d'option dépliée (remise, assurance, note), avec bouton de retrait. */
function BlocOption({
  titre,
  onRetirer,
  libelleRetirer,
  children,
}: {
  titre: string;
  onRetirer: () => void;
  libelleRetirer: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border bg-card p-3">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-medium">{titre}</h3>
        <Button variant="ghost" size="icon" className="size-8" aria-label={libelleRetirer} onClick={onRetirer}>
          <X />
        </Button>
      </div>
      {children}
    </div>
  );
}

const SELECT = "h-10 rounded-md border border-input bg-card px-3 text-sm";

function focaliserDernier(prefixe: string) {
  requestAnimationFrame(() => {
    const champs = document.querySelectorAll<HTMLInputElement>(`input[id^="${prefixe}"]`);
    champs[champs.length - 1]?.focus();
  });
}

/** Champ texte des dents : on garde la saisie brute tant que l'utilisateur tape. */
function ChampDents({ dents, onChange, id }: { dents: number[]; onChange: (d: number[]) => void; id: string }) {
  const [texte, setTexte] = useState(dents.join(", "));
  // Resynchronise si les dents changent de l'extérieur (Annuler, IA…).
  const saisies = lireDents(texte).filter((d) => DENTS_VALIDES.has(d));
  if (saisies.join(",") !== dents.join(",")) setTexte(dents.join(", "));
  const invalides = lireDents(texte).filter((d) => !DENTS_VALIDES.has(d));
  return (
    <div>
      <Input
        id={id}
        inputMode="numeric"
        placeholder="ex. 36, 46"
        value={texte}
        aria-invalid={invalides.length > 0}
        className={invalides.length > 0 ? "border-destructive" : ""}
        onChange={(e) => {
          setTexte(e.target.value);
          const valides = lireDents(e.target.value).filter((d) => DENTS_VALIDES.has(d));
          onChange(valides);
        }}
      />
      {invalides.length > 0 ? (
        <p className="mt-1 text-xs text-destructive">Dent(s) invalide(s) : {invalides.join(", ")}</p>
      ) : null}
    </div>
  );
}

export function FormulaireManuel({
  devis,
  cabinet,
  modele,
}: {
  devis: Devis;
  cabinet: Cabinet;
  /** Modèle en cours, rappelé dans les options sur mobile (le bouton de l'en-tête n'y a pas la place). */
  modele?: { nom: string; couleur: string; onChanger: () => void };
}) {
  const dispatch = useEditeur((s) => s.dispatch);
  const surbrillance = useEditeur((s) => s.surbrillance);
  const designations = useDesignations();
  const idListe = useId();
  const lecture = devis.statut === "finalise";
  const [noteOuverte, setNoteOuverte] = useState(false);
  const afficherNote = noteOuverte || !!devis.notes;

  function ajouterActe() {
    dispatch({ type: "ajouter_ligne", designation: "", prixUnitaire: 0 });
    focaliserDernier("dents-");
  }

  return (
    <fieldset disabled={lecture} className="min-w-0 space-y-8">
      {!lecture ? <Assistant devis={devis} cabinet={cabinet} /> : null}
      <Section titre="Patient">
        <div className="grid gap-3 sm:grid-cols-[1fr_10rem_5.5rem]">
          <div className="space-y-1.5">
            <Label htmlFor="patient-nom">Nom</Label>
            <Input
              id="patient-nom"
              aria-required
              autoComplete="off"
              placeholder="Nom et prénom du patient"
              value={devis.patient.nom}
              onChange={(e) => dispatch({ type: "definir_patient", patient: { nom: e.target.value } }, "patient-nom")}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="patient-tel">
              Téléphone <span className="font-normal text-muted-foreground">(facultatif)</span>
            </Label>
            <Input
              id="patient-tel"
              type="tel"
              autoComplete="off"
              placeholder="Ex. 01 97 00 00 00"
              value={devis.patient.telephone ?? ""}
              onChange={(e) =>
                dispatch({ type: "definir_patient", patient: { telephone: e.target.value } }, "patient-tel")
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="patient-age">Âge</Label>
            <Input
              id="patient-age"
              inputMode="numeric"
              placeholder="Ex. 34"
              value={devis.patient.age ?? ""}
              onChange={(e) => {
                const age = Number(e.target.value.replace(/\D/g, ""));
                if (e.target.value === "" || (age >= 0 && age <= 130)) {
                  dispatch({ type: "definir_patient", patient: { age: e.target.value === "" ? undefined : age } }, "patient-age");
                }
              }}
            />
          </div>
        </div>
        {cabinet.praticiens.length > 0 ? (
          <div className="space-y-1.5">
            <Label htmlFor="praticien">Praticien</Label>
            <select
              id="praticien"
              className={`${SELECT} w-full`}
              value={devis.praticienId ?? ""}
              onChange={(e) => dispatch({ type: "definir_praticien", praticienId: e.target.value || null })}
            >
              <option value="">Non précisé</option>
              {cabinet.praticiens.map((p) => (
                <option key={p.id} value={p.id}>
                  {[p.titre, p.nom].filter(Boolean).join(" ")}
                </option>
              ))}
            </select>
          </div>
        ) : lecture ? null : (
          // Sans praticien enregistré, la signature du devis reste anonyme : on le signale au bon endroit.
          <p className="text-sm text-muted-foreground">
            Aucun praticien renseigné : la signature du devis restera sans nom.{" "}
            <Link to="/reglages" className="font-medium text-primary underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none">
              Ajouter un praticien
            </Link>
          </p>
        )}
      </Section>

      <Section
        titre="Actes"
        aide={devis.lignes.length > 0 ? `${devis.lignes.length} acte${devis.lignes.length > 1 ? "s" : ""}` : undefined}
      >
        <datalist id={idListe}>
          {designations.map((d) => (
            <option key={d} value={d} />
          ))}
        </datalist>
        {devis.lignes.length === 0 ? (
          <div className="rounded-lg border border-dashed p-6 text-center">
            <p className="text-sm font-medium">Aucun acte pour l'instant</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Pour chaque acte : la ou les dents, la désignation et le prix. Le total se calcule tout seul.
            </p>
          </div>
        ) : null}
        <ol className="space-y-3">
          {devis.lignes.map((ligne, index) => (
            <li
              key={ligne.id}
              data-surbrillance={surbrillance.includes(ligne.id) || undefined}
              className={cn(
                "rounded-lg border bg-card p-3 transition-[background-color,box-shadow] duration-700",
                surbrillance.includes(ligne.id) && "bg-primary/[0.06] ring-2 ring-primary/40 duration-150",
              )}
            >
              <div className="grid gap-3 sm:grid-cols-[7rem_1fr]">
                <div className="space-y-1.5">
                  <Label htmlFor={`dents-${ligne.id}`}>Dent(s)</Label>
                  <ChampDents
                    id={`dents-${ligne.id}`}
                    dents={ligne.dents}
                    onChange={(dents) =>
                      dispatch({ type: "modifier_ligne", ligneId: ligne.id, modifications: { dents } }, `dents-${ligne.id}`)
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`designation-${ligne.id}`}>Désignation</Label>
                  <Input
                    id={`designation-${ligne.id}`}
                    list={idListe}
                    placeholder="Extraction, détartrage…"
                    value={ligne.designation}
                    onChange={(e) =>
                      dispatch(
                        { type: "modifier_ligne", ligneId: ligne.id, modifications: { designation: e.target.value } },
                        `designation-${ligne.id}`,
                      )
                    }
                  />
                </div>
              </div>
              <div className="mt-3 grid grid-cols-[4.5rem_1fr_auto] items-end gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor={`qte-${ligne.id}`}>Qté</Label>
                  <Input
                    id={`qte-${ligne.id}`}
                    inputMode="numeric"
                    value={ligne.quantite}
                    onChange={(e) => {
                      const q = Math.min(99, Math.max(1, Number(e.target.value.replace(/\D/g, "")) || 1));
                      dispatch({ type: "modifier_ligne", ligneId: ligne.id, modifications: { quantite: q } }, `qte-${ligne.id}`);
                    }}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`prix-${ligne.id}`}>Prix unitaire (FCFA)</Label>
                  <Input
                    id={`prix-${ligne.id}`}
                    inputMode="numeric"
                    enterKeyHint={index === devis.lignes.length - 1 ? "next" : undefined}
                    placeholder="0"
                    value={ligne.prixUnitaire ? ligne.prixUnitaire.toLocaleString("fr-FR") : ""}
                    onChange={(e) =>
                      dispatch(
                        { type: "modifier_ligne", ligneId: ligne.id, modifications: { prixUnitaire: lireMontant(e.target.value) } },
                        `prix-${ligne.id}`,
                      )
                    }
                    onKeyDown={(e) => {
                      // Entrée sur le prix du dernier acte : on enchaîne avec l'acte suivant.
                      if (e.key === "Enter" && index === devis.lignes.length - 1) {
                        e.preventDefault();
                        ajouterActe();
                      }
                    }}
                  />
                </div>
                <div className="flex">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Monter l'acte ${index + 1}`}
                    disabled={index === 0}
                    onClick={() => dispatch({ type: "deplacer_ligne", ligneId: ligne.id, position: index - 1 })}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Descendre l'acte ${index + 1}`}
                    disabled={index === devis.lignes.length - 1}
                    onClick={() => dispatch({ type: "deplacer_ligne", ligneId: ligne.id, position: index + 1 })}
                  >
                    <ArrowDown />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Supprimer l'acte ${index + 1}`}
                    className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => dispatch({ type: "supprimer_ligne", ligneId: ligne.id })}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ol>
        {!lecture ? (
          <Button variant="outline" className="w-full border-dashed" onClick={ajouterActe}>
            <Plus /> Ajouter un acte
          </Button>
        ) : null}
      </Section>

      <Section titre="Options">
        {!lecture && (!devis.remise || !devis.assurance || !afficherNote) ? (
          <div className="flex flex-wrap gap-2">
            {!devis.remise ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  dispatch({ type: "definir_remise", remise: { type: "pourcentage", valeur: 0 } });
                  focaliserDernier("remise-valeur");
                }}
              >
                <Percent /> Remise
              </Button>
            ) : null}
            {!devis.assurance ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const a = cabinet.assurances[0];
                  dispatch({
                    type: "definir_assurance",
                    assurance: a ? { assuranceId: a.id, nom: a.nom, taux: a.tauxDefaut } : { nom: "", taux: 80 },
                  });
                }}
              >
                <ShieldCheck /> Assurance
              </Button>
            ) : null}
            {!afficherNote ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setNoteOuverte(true);
                  requestAnimationFrame(() => document.getElementById("notes")?.focus());
                }}
              >
                <StickyNote /> Note pour le patient
              </Button>
            ) : null}
          </div>
        ) : null}

        {devis.remise ? (
          <BlocOption titre="Remise" libelleRetirer="Retirer la remise" onRetirer={() => dispatch({ type: "retirer_remise" })}>
            <div className="flex flex-wrap items-center gap-3">
              <ChoixSegmente
                libelle="Type de remise"
                options={[
                  { valeur: "pourcentage", libelle: "En %" },
                  { valeur: "montant", libelle: "En FCFA" },
                ]}
                valeur={devis.remise.type}
                onChange={(type) => dispatch({ type: "definir_remise", remise: { type, valeur: 0 } })}
              />
              <div className="flex items-center gap-2">
                <Input
                  id="remise-valeur"
                  aria-label="Valeur de la remise"
                  inputMode="numeric"
                  className="w-32"
                  value={devis.remise.valeur ? devis.remise.valeur.toLocaleString("fr-FR") : ""}
                  placeholder="0"
                  onChange={(e) => {
                    const brut = lireMontant(e.target.value);
                    const valeur = devis.remise?.type === "pourcentage" ? Math.min(100, brut) : brut;
                    dispatch({ type: "definir_remise", remise: { type: devis.remise!.type, valeur } }, "remise");
                  }}
                />
                <span className="text-sm text-muted-foreground">{devis.remise.type === "pourcentage" ? "%" : "FCFA"}</span>
              </div>
            </div>
          </BlocOption>
        ) : null}

        {devis.assurance ? (
          <BlocOption
            titre="Assurance"
            libelleRetirer="Retirer l'assurance"
            onRetirer={() => dispatch({ type: "retirer_assurance" })}
          >
            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Assurance"
                className={`${SELECT} min-w-44`}
                value={devis.assurance.assuranceId ?? "autre"}
                onChange={(e) => {
                  const a = cabinet.assurances.find((x) => x.id === e.target.value);
                  dispatch({
                    type: "definir_assurance",
                    assurance: a
                      ? { assuranceId: a.id, nom: a.nom, taux: a.tauxDefaut }
                      : { nom: "", taux: devis.assurance?.taux ?? 80 },
                  });
                }}
              >
                {cabinet.assurances.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nom} ({a.tauxDefaut} %)
                  </option>
                ))}
                <option value="autre">Autre assurance…</option>
              </select>
              {!devis.assurance.assuranceId ? (
                <Input
                  id="assurance-nom"
                  aria-label="Nom de l'assurance"
                  placeholder="Nom de l'assurance"
                  className="w-44"
                  value={devis.assurance.nom}
                  onChange={(e) =>
                    dispatch({ type: "definir_assurance", assurance: { ...devis.assurance!, nom: e.target.value } }, "assurance-nom")
                  }
                />
              ) : null}
              <div className="flex items-center gap-2">
                <Input
                  aria-label="Taux de prise en charge"
                  inputMode="numeric"
                  className="w-20"
                  placeholder="0"
                  value={devis.assurance.taux || ""}
                  onChange={(e) =>
                    dispatch(
                      { type: "definir_assurance", assurance: { ...devis.assurance!, taux: Math.min(100, lireMontant(e.target.value)) } },
                      "assurance-taux",
                    )
                  }
                />
                <span className="text-sm text-muted-foreground">% pris en charge</span>
              </div>
            </div>
            {cabinet.assurances.length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">
                Astuce : enregistrez vos assurances partenaires dans les Réglages pour les retrouver ici.
              </p>
            ) : null}
          </BlocOption>
        ) : null}

        {afficherNote ? (
          <BlocOption
            titre="Note pour le patient"
            libelleRetirer="Retirer la note"
            onRetirer={() => {
              setNoteOuverte(false);
              dispatch({ type: "definir_notes", notes: "" });
            }}
          >
            <Textarea
              id="notes"
              aria-label="Note pour le patient"
              placeholder="Ex. paiement possible en trois fois"
              value={devis.notes ?? ""}
              onChange={(e) => dispatch({ type: "definir_notes", notes: e.target.value }, "notes")}
            />
          </BlocOption>
        ) : null}

        {modele && !lecture ? (
          <div className="flex items-center gap-2 text-sm md:hidden">
            <span className="text-muted-foreground">Modèle</span>
            <Button variant="outline" size="sm" onClick={modele.onChanger} aria-label={`Modèle : ${modele.nom}. Changer de modèle`}>
              <span className="size-2.5 rounded-full" style={{ backgroundColor: modele.couleur }} aria-hidden />
              {modele.nom}
              <span className="text-primary">Changer</span>
            </Button>
          </div>
        ) : null}

        <div className="flex items-center gap-2 text-sm">
          <Label htmlFor="validite" className="font-normal text-muted-foreground">
            Devis valable
          </Label>
          <Input
            id="validite"
            inputMode="numeric"
            className="h-8 w-16"
            value={devis.validiteJours}
            onChange={(e) => {
              const j = Number(e.target.value.replace(/\D/g, ""));
              if (j >= 1 && j <= 365) dispatch({ type: "definir_validite", jours: j }, "validite");
            }}
          />
          <span className="text-muted-foreground">jours</span>
        </div>
      </Section>
    </fieldset>
  );
}
