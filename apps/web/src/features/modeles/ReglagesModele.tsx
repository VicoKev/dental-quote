import { DISPOSITIONS, type SectionsTemplate, type Template } from "@dental-quote/core";
import { Check, Copy, Star, Trash2 } from "lucide-react";
import { useState } from "react";
import { confirmer } from "@/components/confirmation";
import { Button } from "@/components/ui/button";
import { ChoixSegmente } from "@/components/ui/choix-segmente";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { db, definirTemplateParDefaut, dupliquerTemplate, supprimerTemplate } from "@/db";
import { maintenant } from "@/lib/ids";
import { cn } from "@/lib/utils";

const SECTIONS: { cle: keyof SectionsTemplate; libelle: string }[] = [
  { cle: "assurance", libelle: "Bloc assurance (part assurance, reste à charge)" },
  { cle: "montantEnLettres", libelle: "Montant total en lettres" },
  { cle: "conditionsPaiement", libelle: "Conditions et modes de paiement" },
  { cle: "signature", libelle: "Zone de signature" },
];

const COULEURS = ["#0e7490", "#0f766e", "#15803d", "#1d4ed8", "#4338ca", "#9f1239", "#c2410c", "#334155"];

const POSITIONS = [
  { valeur: "gauche", libelle: "Gauche" },
  { valeur: "centre", libelle: "Centre" },
  { valeur: "droite", libelle: "Droite" },
] as const;

/**
 * Réglages d'un modèle (enregistrés au fil de la saisie).
 * `onSelection` indique le modèle à afficher après une duplication ou une suppression.
 */
export function ReglagesModele({
  template,
  templates,
  onSelection,
}: {
  template: Template;
  templates: Template[];
  onSelection: (id: string) => void;
}) {
  const [nom, setNom] = useState(template.nom);
  const [message, setMessage] = useState<string | null>(null);

  const maj = (changements: Partial<Template>) =>
    void db.templates.put({ ...template, ...changements, updatedAt: maintenant() });

  async function dupliquer() {
    const copie = await dupliquerTemplate(template);
    onSelection(copie.id);
  }

  async function supprimer() {
    const ok = await confirmer({
      titre: `Supprimer le modèle « ${template.nom} » ?`,
      message:
        "Les brouillons qui l'utilisent passeront sur le modèle par défaut. Les devis finalisés gardent leur mise en page.",
      libelleConfirmer: "Supprimer le modèle",
      destructif: true,
    });
    if (!ok) return;
    const r = await supprimerTemplate(template);
    if (!r.ok) return setMessage(r.raison ?? null);
    const remplacant =
      templates.find((t) => t.id !== template.id && t.parDefaut) ?? templates.find((t) => t.id !== template.id);
    if (remplacant) onSelection(remplacant.id);
  }

  return (
    <section className="space-y-6 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-semibold">Modifier « {template.nom} »</h2>
        <Button variant="outline" size="sm" onClick={dupliquer}>
          <Copy /> Dupliquer
        </Button>
        {!template.parDefaut ? (
          <>
            <Button variant="ghost" size="sm" onClick={() => definirTemplateParDefaut(template)}>
              <Star /> Par défaut
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-label="Supprimer le modèle"
              className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              onClick={supprimer}
            >
              <Trash2 />
            </Button>
          </>
        ) : null}
      </div>
      {message ? <p className="text-sm text-destructive">{message}</p> : null}
      <p className="-mt-3 text-sm text-muted-foreground">
        S'applique aux nouveaux devis et aux brouillons qui utilisent ce modèle ; les devis finalisés ne changent pas.
        Pour une variante, dupliquez-le.
      </p>

      <div className="space-y-1.5">
        <Label htmlFor="nom-modele">Nom</Label>
        <Input
          id="nom-modele"
          value={nom}
          maxLength={80}
          onChange={(e) => {
            setNom(e.target.value);
            if (e.target.value.trim()) maj({ nom: e.target.value.trim() });
          }}
        />
      </div>

      <div className="space-y-2">
        <Label className="block">Mise en page</Label>
        <ChoixSegmente
          libelle="Mise en page"
          options={DISPOSITIONS.map((d) => ({ valeur: d.disposition, libelle: d.nom }))}
          valeur={template.disposition}
          onChange={(disposition) => maj({ disposition })}
        />
        <p className="text-xs text-muted-foreground">
          {DISPOSITIONS.find((d) => d.disposition === template.disposition)?.description}
        </p>
      </div>

      <div className="space-y-2">
        <Label className="block">Couleur</Label>
        <div role="radiogroup" aria-label="Couleur" className="flex flex-wrap items-center gap-2">
          {COULEURS.map((c) => {
            const active = c.toLowerCase() === template.couleur.toLowerCase();
            return (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={c}
                onClick={() => maj({ couleur: c })}
                style={{ backgroundColor: c }}
                className={cn(
                  "flex size-8 items-center justify-center rounded-full text-white transition-transform duration-150 hover:scale-110",
                  "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none",
                  active && "ring-2 ring-foreground/70 ring-offset-2 ring-offset-card",
                )}
              >
                {active ? <Check className="size-4" /> : null}
              </button>
            );
          })}
          <label className="ml-1 flex items-center gap-2 text-sm text-muted-foreground">
            <input
              type="color"
              aria-label="Couleur personnalisée"
              className="h-8 w-10 cursor-pointer rounded border border-input bg-card"
              value={template.couleur}
              onChange={(e) => maj({ couleur: e.target.value })}
            />
            Autre
          </label>
        </div>
      </div>

      <div className="space-y-2">
        <Label className="block">Position du logo</Label>
        <ChoixSegmente
          libelle="Position du logo"
          options={POSITIONS}
          valeur={template.positionLogo}
          onChange={(positionLogo) => maj({ positionLogo })}
        />
      </div>

      <fieldset className="space-y-2.5">
        <legend className="mb-2 text-sm font-medium">Sections affichées</legend>
        {SECTIONS.map(({ cle, libelle }) => (
          <label key={cle} className="flex cursor-pointer items-center gap-3 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={template.sections[cle]}
              onChange={(e) => maj({ sections: { ...template.sections, [cle]: e.target.checked } })}
            />
            {libelle}
          </label>
        ))}
      </fieldset>

      <div className="flex items-center gap-3">
        <Label htmlFor="validite-defaut">Validité des nouveaux devis</Label>
        <Input
          id="validite-defaut"
          inputMode="numeric"
          className="w-20"
          value={template.validiteJours}
          onChange={(e) => {
            const j = Number(e.target.value.replace(/\D/g, ""));
            if (j >= 1 && j <= 365) maj({ validiteJours: j });
          }}
        />
        <span className="text-sm text-muted-foreground">jours</span>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="pied">Pied de page</Label>
        <Textarea
          id="pied"
          placeholder="Ex. Merci de votre confiance"
          value={template.piedDePage ?? ""}
          onChange={(e) => maj({ piedDePage: e.target.value })}
        />
      </div>
    </section>
  );
}
