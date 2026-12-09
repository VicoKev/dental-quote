import type { AppareilListe } from "@dental-quote/core";
import { useLiveQuery } from "dexie-react-hooks";
import { CloudOff, KeyRound, Laptop, Loader2, LogOut, Plus, RefreshCw, Smartphone, Tablet } from "lucide-react";
import { useEffect, useState } from "react";
import { confirmer } from "@/components/confirmation";
import { notifier } from "@/components/notifications";
import { Button } from "@/components/ui/button";
import { ChoixSegmente } from "@/components/ui/choix-segmente";
import { Input } from "@/components/ui/input";
import { db, lireAppareil } from "@/db";
import { ErreurSync } from "@/features/sync/api";
import {
  creerCompte,
  creerInvitation,
  listerAppareils,
  nomAppareilParDefaut,
  retirerAppareil,
  seConnecter,
  seDeconnecter,
  utiliserInvitation,
} from "@/features/sync/compte";
import { synchroniser, useSync } from "@/features/sync/moteur";
import { lireSession } from "@/features/sync/session";
import { dateRelative, momentRelatif } from "@/lib/dates";
import { useEnLigne } from "@/lib/useEnLigne";
import { useTic } from "@/lib/useTic";
import { CadreReglages, SectionReglages } from "./Cadre";
import { Champ } from "./Cabinet";

export function ReglagesCompte() {
  // null (et non undefined) sans session : undefined signifie « lecture en cours ».
  const session = useLiveQuery(async () => (await lireSession()) ?? null, []);
  return (
    <CadreReglages description="Retrouvez vos devis sur plusieurs appareils (ordinateur, tablette, téléphone), et ne perdez rien si l'un d'eux tombe en panne.">
      {session === undefined ? null : session ? <Connecte email={session.email} nomAppareil={session.nomAppareil} /> : <NonConnecte />}
    </CadreReglages>
  );
}

/* ------------------------------------------------------------------ */
/* Appareil non connecté                                               */
/* ------------------------------------------------------------------ */

type Mode = "creer" | "connexion" | "code";
const MODES = [
  { valeur: "creer", libelle: "Créer le compte" },
  { valeur: "connexion", libelle: "Se connecter" },
  { valeur: "code", libelle: "Code d'invitation" },
] as const;

const message = (e: unknown) => (e instanceof ErreurSync ? e.message : "Une erreur inattendue est survenue. Réessayez.");

function NonConnecte() {
  const [mode, setMode] = useState<Mode>("creer");
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [code, setCode] = useState("");
  const [nomAppareil, setNomAppareil] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const enLigne = useEnLigne();
  const nbDevis = useLiveQuery(() => db.devis.filter((d) => !d.deletedAt).count(), []) ?? 0;
  const nomParDefaut = nomAppareilParDefaut();

  async function soumettre(e: React.FormEvent) {
    e.preventDefault();
    setErreur(null);
    if (mode === "creer" && motDePasse !== confirmation) return setErreur("Les deux mots de passe ne correspondent pas.");
    setEnvoi(true);
    const nom = nomAppareil.trim() || nomParDefaut;
    try {
      if (mode === "creer") await creerCompte({ email, motDePasse, nomAppareil: nom });
      else if (mode === "connexion") await seConnecter({ email, motDePasse, nomAppareil: nom });
      else await utiliserInvitation(code, nom);
      notifier(mode === "creer" ? "Compte créé : cet appareil est synchronisé." : "Appareil connecté au cabinet.");
    } catch (err) {
      setErreur(message(err));
      setEnvoi(false);
    }
  }

  return (
    <SectionReglages
      titre="Compte du cabinet"
      description="Un seul compte pour tout le cabinet. Chaque appareil connecté garde une copie complète des devis et fonctionne aussi sans Internet."
    >
      <ChoixSegmente
        libelle="Que voulez-vous faire ?"
        options={MODES}
        valeur={mode}
        onChange={(m) => {
          setMode(m);
          setErreur(null);
        }}
      />
      <form onSubmit={soumettre} className="max-w-md space-y-4" noValidate={false}>
        {mode === "creer" ? (
          <p className="text-sm text-muted-foreground">
            Premier appareil du cabinet : ses devis, son profil et ses modèles deviennent ceux du compte.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            {mode === "code"
              ? "Sur un appareil déjà connecté : Réglages › Compte › « Ajouter un appareil » affiche un code valable 10 minutes."
              : "Pour un appareil supplémentaire, ou après une réinstallation."}{" "}
            Cet appareil prendra le profil et les modèles du cabinet
            {nbDevis > 0 ? ` ; ses ${nbDevis} devis y seront ajoutés.` : "."}
          </p>
        )}

        {mode === "code" ? (
          <Champ id="compte-code" libelle="Code d'invitation">
            <Input
              id="compte-code"
              required
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="Ex. ABCD-EFGH"
              className="font-mono tracking-widest uppercase"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </Champ>
        ) : (
          <>
            <Champ id="compte-email" libelle="Adresse e-mail du cabinet">
              <Input
                id="compte-email"
                type="email"
                required
                autoComplete="email"
                placeholder="Ex. contact@cabinet.bj"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Champ>
            <Champ id="compte-mdp" libelle="Mot de passe" aide={mode === "creer" ? "8 caractères au minimum. Notez-le : il servira à connecter les autres appareils." : undefined}>
              <Input
                id="compte-mdp"
                type="password"
                required
                minLength={mode === "creer" ? 8 : undefined}
                autoComplete={mode === "creer" ? "new-password" : "current-password"}
                value={motDePasse}
                onChange={(e) => setMotDePasse(e.target.value)}
              />
            </Champ>
            {mode === "creer" ? (
              <Champ id="compte-mdp2" libelle="Confirmer le mot de passe">
                <Input
                  id="compte-mdp2"
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirmation}
                  onChange={(e) => setConfirmation(e.target.value)}
                />
              </Champ>
            ) : null}
          </>
        )}
        <Champ id="compte-appareil" libelle="Nom de cet appareil" aide="Pour le reconnaître dans la liste des appareils.">
          <Input
            id="compte-appareil"
            maxLength={60}
            placeholder={`Ex. ${nomParDefaut} de l'accueil`}
            value={nomAppareil}
            onChange={(e) => setNomAppareil(e.target.value)}
          />
        </Champ>

        {erreur ? (
          <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            {erreur}
          </p>
        ) : null}
        {!enLigne ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <CloudOff className="size-4" /> Une connexion Internet est nécessaire pour cette étape.
          </p>
        ) : null}
        <Button type="submit" disabled={envoi || !enLigne}>
          {envoi ? <Loader2 className="animate-spin" /> : <KeyRound />}
          {mode === "creer" ? "Créer le compte" : mode === "connexion" ? "Se connecter" : "Rejoindre le cabinet"}
        </Button>
      </form>
    </SectionReglages>
  );
}

/* ------------------------------------------------------------------ */
/* Appareil connecté                                                   */
/* ------------------------------------------------------------------ */

function EtatSynchro() {
  const { statut, derniere, message: detail } = useSync();
  useTic();
  const libelle =
    statut === "en_cours"
      ? "Synchronisation…"
      : statut === "hors_ligne"
        ? "Hors ligne : les modifications partiront au retour du réseau."
        : statut === "erreur"
          ? detail
          : statut === "session_expiree"
            ? "Session expirée : déconnectez puis reconnectez cet appareil."
            : derniere
              ? `Synchronisé ${momentRelatif(derniere)}`
              : "Jamais synchronisé";
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p role="status" className={statut === "erreur" || statut === "session_expiree" ? "text-sm text-destructive" : "text-sm"}>
        {libelle}
      </p>
      <Button variant="outline" size="sm" className="ml-auto" disabled={statut === "en_cours"} onClick={() => void synchroniser()}>
        <RefreshCw className={statut === "en_cours" ? "animate-spin" : undefined} /> Synchroniser maintenant
      </Button>
    </div>
  );
}

async function deconnecter() {
  const ok = await confirmer({
    titre: "Déconnecter cet appareil ?",
    message: "Les devis restent sur cet appareil, mais ils ne seront plus synchronisés. Vous pourrez vous reconnecter plus tard.",
    libelleConfirmer: "Se déconnecter",
  });
  if (!ok) return;
  await seDeconnecter();
  notifier("Appareil déconnecté.");
}

function IconeAppareil({ nom }: { nom: string }) {
  if (/t[ée]l[ée]phone|mobile|portable/i.test(nom)) return <Smartphone className="size-4" />;
  if (/tablette|ipad/i.test(nom)) return <Tablet className="size-4" />;
  return <Laptop className="size-4" />;
}

function Connecte({ email, nomAppareil }: { email: string; nomAppareil: string }) {
  const [appareils, setAppareils] = useState<AppareilListe[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [invitation, setInvitation] = useState<{ code: string; expireLe: string } | null>(null);
  const lettre = useLiveQuery(async () => (await lireAppareil())?.lettre, []);

  // Liste chargée à l'ouverture ; un retrait la met à jour sur place.
  useEffect(() => {
    let actif = true;
    listerAppareils()
      .then((liste) => {
        if (!actif) return;
        setAppareils(liste);
        setErreur(null);
      })
      .catch((e: unknown) => actif && setErreur(message(e)));
    return () => {
      actif = false;
    };
  }, []);

  async function retirer(a: AppareilListe) {
    const ok = await confirmer({
      titre: `Retirer « ${a.nom} » ?`,
      message:
        "L'appareil ne pourra plus synchroniser. À sa prochaine connexion à Internet, ses données seront effacées. Utile en cas de perte ou de vol.",
      libelleConfirmer: "Retirer l'appareil",
      destructif: true,
    });
    if (!ok) return;
    try {
      await retirerAppareil(a.id);
      notifier(`« ${a.nom} » a été retiré du cabinet.`);
      setAppareils((liste) => liste?.filter((x) => x.id !== a.id) ?? null);
    } catch (e) {
      notifier(message(e));
    }
  }

  async function inviter() {
    try {
      setInvitation(await creerInvitation());
    } catch (e) {
      notifier(message(e));
    }
  }

  return (
    <>
      <SectionReglages titre="Synchronisation" description={email ? `Compte : ${email}` : undefined}>
        <EtatSynchro />
      </SectionReglages>

      <SectionReglages titre="Appareils du cabinet" description="Chaque appareil numérote ses devis avec sa propre lettre : jamais deux fois le même numéro.">
        {erreur ? <p className="text-sm text-destructive">{erreur}</p> : null}
        {appareils === null && !erreur ? <p className="text-sm text-muted-foreground">Chargement…</p> : null}
        <ul className="divide-y rounded-lg border">
          {(appareils ?? [])
            .filter((a) => !a.revoque)
            .map((a) => (
              <li key={a.id} className="flex items-center gap-3 p-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <IconeAppareil nom={a.nom} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {a.nom} <span className="font-normal text-muted-foreground">· lettre {a.lettre}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">{a.actuel ? "Cet appareil" : `Vu ${dateRelative(a.vuLe)}`}</p>
                </div>
                {!a.actuel ? (
                  <Button variant="ghost" size="sm" onClick={() => void retirer(a)} aria-label={`Retirer ${a.nom}`}>
                    Retirer
                  </Button>
                ) : null}
              </li>
            ))}
        </ul>
        {invitation ? (
          <CodeInvitation invitation={invitation} onFermer={() => setInvitation(null)} />
        ) : (
          <Button variant="outline" className="w-fit" onClick={() => void inviter()}>
            <Plus /> Ajouter un appareil
          </Button>
        )}
      </SectionReglages>

      <SectionReglages titre="Cet appareil" description={`${nomAppareil}${lettre ? ` · devis numérotés avec la lettre ${lettre}` : ""}`}>
        <Button variant="outline" className="w-fit" onClick={() => void deconnecter()}>
          <LogOut /> Se déconnecter
        </Button>
      </SectionReglages>
    </>
  );
}

function CodeInvitation({ invitation, onFermer }: { invitation: { code: string; expireLe: string }; onFermer: () => void }) {
  const [restant, setRestant] = useState(() => Date.parse(invitation.expireLe) - Date.now());
  useEffect(() => {
    const id = setInterval(() => setRestant(Date.parse(invitation.expireLe) - Date.now()), 1000);
    return () => clearInterval(id);
  }, [invitation.expireLe]);
  const expire = restant <= 0;
  const min = Math.max(0, Math.floor(restant / 60_000));
  const sec = Math.max(0, Math.floor((restant % 60_000) / 1000));
  const code = `${invitation.code.slice(0, 4)}-${invitation.code.slice(4)}`;

  return (
    <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/[0.04] p-4">
      <p className="text-sm">
        Sur le nouvel appareil, ouvrez <span className="font-medium">Réglages › Compte › Code d'invitation</span> et saisissez :
      </p>
      <p aria-label={`Code d'invitation : ${invitation.code.split("").join(" ")}`} className={expire ? "font-mono text-3xl tracking-[0.2em] text-muted-foreground line-through" : "font-mono text-3xl font-semibold tracking-[0.2em]"}>
        {code}
      </p>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {expire ? "Code expiré." : `Valable encore ${min} min ${String(sec).padStart(2, "0")} s, une seule fois.`}
      </p>
      <Button variant="ghost" size="sm" onClick={onFermer}>
        Fermer
      </Button>
    </div>
  );
}
