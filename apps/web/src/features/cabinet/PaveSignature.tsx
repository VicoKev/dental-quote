import { Eraser, Undo2 } from "lucide-react";
import { useEffect, useImperativeHandle, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialogue } from "@/components/ui/dialogue";
import { exporterSignature } from "@/lib/signature";

/** Encre bleu nuit : se lit comme un stylo sur le devis imprimé. */
const ENCRE = "#1e2a5a";

type Point = { x: number; y: number; p: number };

/** Ce que le pavé expose à la fenêtre : l'export du tracé, recadré. */
export type PaveRef = { exporter: () => string | null };

/** Position dans le canvas ; souris et doigt n'ont pas de pression utile : valeur moyenne. */
function lirePoint(ev: PointerEvent, cadre: DOMRect): Point {
  const p = ev.pointerType === "pen" && ev.pressure > 0 ? ev.pressure : 0.5;
  return { x: ev.clientX - cadre.left, y: ev.clientY - cadre.top, p };
}

function dessinerTrait(ctx: CanvasRenderingContext2D, points: Point[], echelle: number) {
  ctx.strokeStyle = ENCRE;
  ctx.fillStyle = ENCRE;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (points.length === 1) {
    const [p] = points;
    ctx.beginPath();
    ctx.arc(p!.x * echelle, p!.y * echelle, 1.4 * echelle, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const avant = points[i - 2] ?? a;
    ctx.lineWidth = (1.6 + 1.8 * ((a.p + b.p) / 2)) * echelle;
    ctx.beginPath();
    ctx.moveTo(((avant.x + a.x) / 2) * echelle, ((avant.y + a.y) / 2) * echelle);
    ctx.quadraticCurveTo(a.x * echelle, a.y * echelle, ((a.x + b.x) / 2) * echelle, ((a.y + b.y) / 2) * echelle);
    ctx.stroke();
  }
}

function redessiner(c: HTMLCanvasElement | null, traits: Point[][]) {
  const ctx = c?.getContext("2d");
  if (!c || !ctx) return;
  const echelle = c.width / c.getBoundingClientRect().width || 1;
  ctx.clearRect(0, 0, c.width, c.height);
  for (const t of traits) dessinerTrait(ctx, t, echelle);
}

/**
 * Pavé de signature : doigt, stylet ou souris. Tracé lissé (courbes entre les
 * milieux des points), épaisseur modulée par la pression du stylet quand elle existe.
 */
function Pave({ ref, onChange }: { ref: React.Ref<PaveRef>; onChange: (vide: boolean) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const traits = useRef<Point[][]>([]);
  const enCours = useRef<Point[] | null>(null);

  useImperativeHandle(ref, () => ({ exporter: () => (canvas.current ? exporterSignature(canvas.current) : null) }), []);

  // Résolution du canvas = taille affichée × densité de l'écran (trait net), recalculée au redimensionnement.
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ajuster = () => {
      const { width, height } = c.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      c.width = Math.round(width * dpr);
      c.height = Math.round(height * dpr);
      redessiner(c, traits.current);
    };
    ajuster();
    const obs = new ResizeObserver(ajuster);
    obs.observe(c);
    return () => obs.disconnect();
  }, []);

  function modifier(nouveaux: Point[][]) {
    traits.current = nouveaux;
    redessiner(canvas.current, nouveaux);
    onChange(nouveaux.length === 0);
  }

  return (
    <div className="space-y-2">
      <div className="relative">
        <canvas
          ref={canvas}
          aria-label="Zone de signature"
          role="img"
          className="block aspect-[5/2] w-full touch-none rounded-lg border bg-white select-none"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            enCours.current = [lirePoint(e.nativeEvent, e.currentTarget.getBoundingClientRect())];
            traits.current = [...traits.current, enCours.current];
            redessiner(canvas.current, traits.current);
          }}
          onPointerMove={(e) => {
            if (!enCours.current) return;
            // Événements regroupés par le navigateur : on garde tous les points pour un trait fluide.
            const evenements = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent];
            const cadre = e.currentTarget.getBoundingClientRect();
            for (const ev of evenements) enCours.current.push(lirePoint(ev, cadre));
            redessiner(canvas.current, traits.current);
          }}
          onPointerUp={() => {
            enCours.current = null;
            onChange(traits.current.length === 0);
          }}
          onPointerCancel={() => {
            enCours.current = null;
            onChange(traits.current.length === 0);
          }}
        />
        {/* Ligne de base, comme sur un formulaire papier. */}
        <div aria-hidden className="pointer-events-none absolute inset-x-6 bottom-[22%] border-b border-dashed border-slate-300" />
      </div>
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => modifier(traits.current.slice(0, -1))}
        >
          <Undo2 /> Annuler le dernier trait
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => modifier([])}
        >
          <Eraser /> Effacer
        </Button>
      </div>
    </div>
  );
}

/** Fenêtre « Signer à l'écran » : renvoie un PNG transparent recadré. */
export function DialogueSignature({
  ouvert,
  nom,
  onFermer,
  onValider,
}: {
  ouvert: boolean;
  nom: string;
  onFermer: () => void;
  onValider: (png: string) => void;
}) {
  const [vide, setVide] = useState(true);
  const pave = useRef<PaveRef>(null);
  // Le pavé est remonté à chaque ouverture : l'état « vide » repart avec lui.
  const fermer = () => {
    setVide(true);
    onFermer();
  };
  return (
    <Dialogue
      ouvert={ouvert}
      onFermer={fermer}
      titre={`Signature de ${nom}`}
      description="Signez avec le doigt, un stylet ou la souris. Sur téléphone, tournez l'écran pour plus de place."
      className="max-w-2xl"
    >
      {/* Remonté à chaque ouverture : on repart d'une page blanche. */}
      {ouvert ? (
        <div className="p-5">
          <Pave ref={pave} onChange={setVide} />
        </div>
      ) : null}
      <div className="flex justify-end gap-2 border-t px-5 py-3">
        <Button variant="outline" onClick={fermer}>
          Annuler
        </Button>
        <Button
          disabled={vide}
          onClick={() => {
            const png = pave.current?.exporter() ?? null;
            if (!png) return;
            setVide(true);
            onValider(png);
          }}
        >
          Enregistrer la signature
        </Button>
      </div>
    </Dialogue>
  );
}
