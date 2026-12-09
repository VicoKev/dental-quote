import { useCallback, useEffect, useRef, useState } from "react";
import { versWav } from "./wav";

export const DUREE_MAX_S = 30;

export type EtatEnregistreur = "inactif" | "autorisation" | "enregistrement" | "conversion";

type Session = {
  flux: MediaStream;
  enregistreur: MediaRecorder;
  contexte: AudioContext;
  morceaux: Blob[];
  debut: number;
  minuterie: ReturnType<typeof setInterval>;
  /** Faux si l'enregistrement a été abandonné : on jette l'audio. */
  garder: boolean;
};

function messageErreurMicro(e: unknown): string {
  const nom = e instanceof DOMException ? e.name : "";
  if (nom === "NotAllowedError" || nom === "SecurityError") {
    return "L'accès au micro a été refusé. Autorisez-le dans les réglages du navigateur (icône à gauche de l'adresse), ou écrivez la consigne.";
  }
  if (nom === "NotFoundError" || nom === "OverconstrainedError") return "Aucun micro n'a été trouvé sur cet appareil.";
  if (nom === "NotReadableError") return "Le micro est utilisé par une autre application.";
  return "Impossible de démarrer l'enregistrement.";
}

export function micDisponible(): boolean {
  return typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
}

/**
 * Enregistre une dictée au micro (30 s au maximum) et la rend en WAV mono 16 kHz.
 * Expose la durée et le niveau sonore pour l'interface.
 */
export function useEnregistreur(onTermine: (audio: Blob) => void, onErreur: (message: string) => void) {
  const [etat, setEtat] = useState<EtatEnregistreur>("inactif");
  const [duree, setDuree] = useState(0);
  const [niveau, setNiveau] = useState(0);
  const session = useRef<Session | null>(null);
  const rappels = useRef({ onTermine, onErreur });
  useEffect(() => {
    rappels.current = { onTermine, onErreur };
  });

  const liberer = useCallback(() => {
    const s = session.current;
    if (!s) return;
    clearInterval(s.minuterie);
    for (const piste of s.flux.getTracks()) piste.stop();
    void s.contexte.close();
    session.current = null;
    setNiveau(0);
  }, []);

  const arreter = useCallback(() => {
    const s = session.current;
    if (s?.enregistreur.state === "recording") s.enregistreur.stop();
  }, []);

  const abandonner = useCallback(() => {
    const s = session.current;
    if (!s) return;
    s.garder = false;
    if (s.enregistreur.state === "recording") s.enregistreur.stop();
    else liberer();
    setEtat("inactif");
  }, [liberer]);

  const demarrer = useCallback(async () => {
    if (session.current) return;
    setEtat("autorisation");
    let flux: MediaStream;
    try {
      flux = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
      });
    } catch (e) {
      setEtat("inactif");
      rappels.current.onErreur(messageErreurMicro(e));
      return;
    }

    const contexte = new AudioContext();
    const analyseur = contexte.createAnalyser();
    analyseur.fftSize = 512;
    contexte.createMediaStreamSource(flux).connect(analyseur);
    const mesures = new Uint8Array(analyseur.fftSize);

    const enregistreur = new MediaRecorder(flux);
    const s: Session = {
      flux,
      enregistreur,
      contexte,
      morceaux: [],
      debut: performance.now(),
      garder: true,
      minuterie: setInterval(() => {
        const ecoule = (performance.now() - s.debut) / 1000;
        setDuree(ecoule);
        analyseur.getByteTimeDomainData(mesures);
        let somme = 0;
        for (const m of mesures) somme += ((m - 128) / 128) ** 2;
        setNiveau(Math.min(1, Math.sqrt(somme / mesures.length) * 4));
        if (ecoule >= DUREE_MAX_S) arreter();
      }, 100),
    };
    session.current = s;

    enregistreur.ondataavailable = (e) => {
      if (e.data.size > 0) s.morceaux.push(e.data);
    };
    enregistreur.onstop = async () => {
      liberer();
      if (!s.garder) return;
      if ((performance.now() - s.debut) / 1000 < 0.6) {
        setEtat("inactif");
        rappels.current.onErreur("Enregistrement trop court : maintenez la dictée au moins une seconde.");
        return;
      }
      setEtat("conversion");
      try {
        const wav = await versWav(new Blob(s.morceaux, { type: enregistreur.mimeType }));
        setEtat("inactif");
        rappels.current.onTermine(wav);
      } catch {
        setEtat("inactif");
        rappels.current.onErreur("L'enregistrement n'a pas pu être lu. Réessayez, ou écrivez la consigne.");
      }
    };
    enregistreur.start();
    setDuree(0);
    setEtat("enregistrement");
  }, [arreter, liberer]);

  // Quitter l'éditeur coupe le micro.
  useEffect(
    () => () => {
      const s = session.current;
      if (!s) return;
      s.garder = false;
      if (s.enregistreur.state === "recording") s.enregistreur.stop();
      else liberer();
    },
    [liberer],
  );

  return { etat, duree, niveau, demarrer, arreter, abandonner };
}
