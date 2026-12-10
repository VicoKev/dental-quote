import type { Template } from "@dental-quote/core";
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  Check,
  FileText,
  LayoutTemplate,
  Mic,
  PenLine,
  Printer,
  ShieldCheck,
  Smartphone,
  Stamp,
  WifiOff,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cabinetDeDemonstration } from "@/features/modeles/demonstration";
import { useMiniature } from "@/features/modeles/useMiniature";
import { cn } from "@/lib/utils";

const ETAPES_USAGE = [
  { icone: PenLine, titre: "Saisissez ou dictez", texte: "Le patient, puis chaque acte : dents, désignation, prix. Ou dites-le simplement à l'assistant." },
  { icone: Calculator, titre: "Vérifiez", texte: "Total, remise, part de l'assurance et montant en lettres sont calculés. L'aperçu suit chaque modification." },
  { icone: Printer, titre: "Remettez", texte: "Finalisez : le devis est numéroté et porte votre signature et votre cachet. Imprimez-le ou envoyez le PDF par WhatsApp ou e-mail." },
];

const ATOUTS = [
  { icone: WifiOff, titre: "Sans Internet", texte: "Créer, imprimer et envoyer un devis fonctionne hors connexion, au cabinet comme en déplacement." },
  { icone: LayoutTemplate, titre: "Modèles professionnels", texte: "Quatre mises en page, à vos couleurs et avec votre logo." },
  { icone: FileText, titre: "Conforme aux usages", texte: "Numérotation, date de validité, « Arrêté le présent devis à la somme de… »." },
  { icone: ShieldCheck, titre: "Assurance et remise", texte: "Part de l'assurance et reste à charge du patient calculés, sans erreur de calcul." },
  { icone: Stamp, titre: "Signature et cachet", texte: "Enregistrés une fois, apposés automatiquement sur chaque devis finalisé." },
  { icone: Smartphone, titre: "Plusieurs appareils", texte: "Avec un compte (facultatif), l'accueil, le fauteuil et le téléphone partagent les mêmes devis." },
];

const QUESTIONS = [
  {
    q: "Où sont enregistrés mes devis ?",
    r: "Sur votre appareil. Si vous créez un compte, ils sont aussi copiés sur le serveur de l'application pour être partagés entre les appareils du cabinet, protégés par le mot de passe du cabinet. Exportez de temps en temps une sauvegarde (Réglages › Données).",
  },
  {
    q: "Faut-il une connexion Internet ?",
    r: "Non pour créer, imprimer ou télécharger un devis. Oui pour l'assistant vocal et pour synchroniser plusieurs appareils.",
  },
  {
    q: "Que fait l'assistant de ce que je dicte ?",
    r: "Votre dictée et le contenu du devis en cours (patient, actes, prix) sont envoyés à Gemini, l'intelligence artificielle de Google, avec la clé de votre cabinet (Réglages › Assistant) pour être interprétés. Ni la signature ni le cachet ne sont envoyés. Avec l'offre gratuite de Google, ces données peuvent servir à améliorer ses services : activez la facturation pour l'éviter. L'assistant est facultatif : tout se saisit aussi à la main.",
  },
  {
    q: "Puis-je modifier un devis finalisé ?",
    r: "Non : une fois numéroté, il ne change plus, comme un document papier remis au patient. Pour une nouvelle version, dupliquez-le : la copie est un brouillon modifiable.",
  },
  {
    q: "Comment utiliser l'application sur un autre appareil ?",
    r: "Dans Réglages › Compte, créez le compte du cabinet, puis générez un code d'invitation. Sur l'autre appareil, choisissez « Rejoindre le cabinet » et saisissez ce code.",
  },
];

/**
 * Page de devis d'exemple. « recadre » : seul le haut de la page (en-tête, patient,
 * premiers actes), en fondu vers le bas : assez pour montrer le résultat sans pousser
 * les boutons hors de l'écran sur mobile. Taille fixe : rien ne saute au chargement.
 */
export function ImageDevis({ image, recadre = false, className }: { image: string | undefined; recadre?: boolean; className?: string }) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-lg border bg-white shadow-xl",
        recadre ? "h-56 rounded-b-none border-b-0 shadow-none [mask-image:linear-gradient(to_bottom,black_55%,transparent)]" : "aspect-[210/297]",
        className,
      )}
    >
      {image ? (
        <img src={image} alt="Exemple de devis produit par l'application" className={recadre ? "w-full" : "size-full object-cover object-top"} />
      ) : (
        <div className="size-full animate-pulse bg-muted" />
      )}
    </div>
  );
}

/** Vrai tant que l'élément est (au moins en partie) à l'écran. */
function useVisible<T extends Element>() {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(([entree]) => setVisible(!!entree?.isIntersecting));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return [ref, visible] as const;
}

/** Illustration de l'assistant : une phrase dictée, les lignes qu'elle produit. */
function DemoAssistant() {
  const lignes = [
    ["36", "Extraction", "25 000"],
    ["11, 21", "Composite × 2", "40 000"],
  ];
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm sm:p-5" aria-hidden>
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Mic className="size-4" />
        </span>
        <p className="rounded-2xl rounded-tl-sm bg-muted px-4 py-2.5 text-sm italic">
          « Extraction de la 36 à 25 000, et deux composites sur la 11 et la 21 à 20 000 chacun. »
        </p>
      </div>
      <div className="mt-4 overflow-hidden rounded-lg border text-sm">
        {lignes.map(([dents, acte, prix]) => (
          <div key={acte} className="flex items-center gap-3 border-b px-3 py-2 last:border-b-0">
            <Check className="size-4 shrink-0 text-primary" />
            <span className="w-12 shrink-0 text-muted-foreground tabular-nums">{dents}</span>
            <span className="min-w-0 flex-1 truncate font-medium">{acte}</span>
            <span className="shrink-0 tabular-nums">{prix}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

type Actions =
  /** Premier lancement : configuration guidée, essai direct, ou rejoindre un cabinet existant. */
  | { mode: "accueil"; revoque: boolean; onConfigurer: () => void; onEssayer: () => void; onRejoindre: () => void }
  /** Guide rouvert depuis l'application : retour aux devis ou nouveau devis. */
  | { mode: "guide"; onRetour: () => void; onNouveauDevis: () => void };

/**
 * Présentation de l'application : écran de premier lancement, et guide qu'on peut
 * rouvrir à tout moment (même contenu, actions adaptées).
 */
export function Presentation({ template, ...actions }: { template: Template | undefined } & Actions) {
  // Cabinet fictif : la présentation ne montre jamais les données ni le logo de l'utilisateur.
  const image = useMiniature(template, cabinetDeDemonstration(template?.couleur ?? ""));
  const [refActions, actionsVisibles] = useVisible<HTMLDivElement>();
  const guide = actions.mode === "guide";
  const principale = guide ? { libelle: "Nouveau devis", onClick: actions.onNouveauDevis } : { libelle: "Configurer mon cabinet", onClick: actions.onConfigurer };
  // Guide : le retour est déjà en haut de page, pas de second bouton.
  const secondaire = guide ? null : { libelle: "Essayer tout de suite", onClick: actions.onEssayer };

  return (
    <div className="min-h-full bg-gradient-to-b from-secondary/60 to-background pb-24 lg:pb-0">
      {actions.mode === "accueil" && actions.revoque ? (
        <p role="alert" className="border-b bg-card px-4 py-3 text-center text-sm">
          Cet appareil a été retiré du cabinet : ses données ont été effacées. Pour l'utiliser à nouveau, rejoignez le cabinet avec un code d'invitation.
        </p>
      ) : null}
      {guide ? (
        <div className="mx-auto max-w-5xl px-2 pt-3 sm:px-4">
          <Button variant="ghost" onClick={actions.onRetour}>
            <ArrowLeft /> Retour aux devis
          </Button>
        </div>
      ) : null}
      <div className={cn("mx-auto max-w-5xl px-4 pb-10 sm:px-6 sm:pb-16", guide ? "pt-4 sm:pt-8" : "pt-8 sm:pt-16")}>
        <div className="grid items-center gap-10 lg:grid-cols-[1fr_20rem]">
          <div>
            <p className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-primary sm:mb-4">
              <img src="/icon.svg" alt="" className="size-6" /> Dental Quote{guide ? " · Guide" : ""}
            </p>
            <h1 className="text-[1.75rem] leading-tight font-semibold text-balance sm:text-4xl">Des devis dentaires nets et bien chiffrés, en une minute.</h1>
            <p className="mt-3 max-w-xl text-muted-foreground text-pretty sm:mt-4 sm:text-lg">
              Saisissez ou dictez les actes : l'application calcule tout et met en page un devis professionnel, signé, prêt à imprimer ou à envoyer en PDF.
            </p>

            {template ? <ImageDevis image={image} recadre className="mx-auto mt-6 max-w-sm lg:hidden" /> : null}

            <div ref={refActions} className="mt-4 flex flex-col gap-2 sm:flex-row sm:gap-3 lg:mt-8">
              <Button size="lg" onClick={principale.onClick}>
                {principale.libelle} <ArrowRight />
              </Button>
              {secondaire ? (
                <Button size="lg" variant="ghost" onClick={secondaire.onClick}>
                  {secondaire.libelle}
                </Button>
              ) : null}
            </div>
            {actions.mode === "accueil" ? (
              <>
                <p className="mt-3 text-center text-sm text-muted-foreground sm:text-left">3 étapes, environ 2 minutes. Tout reste modifiable.</p>
                <p className="mt-6 rounded-lg border bg-card/70 px-4 py-3 text-sm sm:mt-4 sm:border-0 sm:bg-transparent sm:p-0">
                  Votre cabinet utilise déjà l'application sur un autre appareil ?{" "}
                  <button
                    type="button"
                    className="font-medium text-primary underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
                    onClick={actions.onRejoindre}
                  >
                    Rejoindre le cabinet
                  </button>
                </p>
              </>
            ) : null}
          </div>
          {template ? <ImageDevis image={image} className="hidden w-full rotate-2 lg:block" /> : null}
        </div>

        <section aria-labelledby="comment" className="mt-12 sm:mt-16">
          <h2 id="comment" className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
            Comment ça marche
          </h2>
          <ol className="mt-4 grid gap-3 sm:grid-cols-3 sm:gap-4">
            {ETAPES_USAGE.map(({ icone: Icone, titre, texte }, i) => (
              <li key={titre} className="flex gap-4 rounded-xl border bg-card p-4 sm:block sm:p-5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <Icone className="size-4" />
                </span>
                <div>
                  <h3 className="font-semibold sm:mt-3">
                    <span className="text-muted-foreground tabular-nums">{i + 1}.</span> {titre}
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">{texte}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="assistant" className="mt-12 grid items-center gap-6 sm:mt-16 lg:grid-cols-2 lg:gap-10">
          <div>
            <h2 id="assistant" className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
              L'assistant vocal
            </h2>
            <p className="mt-3 text-xl font-semibold text-balance">Dites les actes comme vous les annonceriez au patient.</p>
            <p className="mt-2 text-muted-foreground text-pretty">
              Touchez « Dicter », parlez : dents, actes et prix s'ajoutent au devis. Si un prix manque, l'assistant vous le demande. Vous gardez la main : chaque
              modification est récapitulée et s'annule d'un geste.
            </p>
            <p className="mt-2 text-sm text-muted-foreground">Facultatif, nécessite Internet.</p>
          </div>
          <DemoAssistant />
        </section>

        <section aria-labelledby="atouts" className="mt-12 sm:mt-16">
          <h2 id="atouts" className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
            Pensé pour le cabinet
          </h2>
          <ul className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
            {ATOUTS.map(({ icone: Icone, titre, texte }) => (
              <li key={titre} className="flex gap-3">
                <Icone className="mt-0.5 size-5 shrink-0 text-primary" />
                <div>
                  <h3 className="font-medium">{titre}</h3>
                  <p className="text-sm text-muted-foreground">{texte}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="questions" className="mt-12 sm:mt-16">
          <h2 id="questions" className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
            Questions fréquentes
          </h2>
          <div className="mt-4 divide-y rounded-xl border bg-card">
            {QUESTIONS.map(({ q, r }) => (
              <details key={q} className="group px-4 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-3.5 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {q}
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-open:rotate-90 motion-reduce:transition-none" />
                </summary>
                <p className="pb-4 text-sm text-muted-foreground text-pretty">{r}</p>
              </details>
            ))}
          </div>
        </section>
      </div>

      {/* Mobile : l'action principale reste à portée de pouce une fois les boutons du haut dépassés. */}
      <div
        inert={actionsVisibles}
        aria-hidden={actionsVisibles}
        className={cn(
          "fixed inset-x-0 bottom-0 z-10 border-t bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur transition-transform duration-200 motion-reduce:transition-none lg:hidden",
          actionsVisibles ? "translate-y-full" : "translate-y-0",
        )}
      >
        <Button size="lg" className="w-full" onClick={principale.onClick}>
          {principale.libelle} <ArrowRight />
        </Button>
      </div>
    </div>
  );
}
