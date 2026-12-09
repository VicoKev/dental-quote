import { useEffect, useState } from "react";

/** Re-rendu périodique, pour les libellés relatifs (« il y a 5 min ») qui doivent vieillir. */
export function useTic(periodeMs = 30_000): number {
  const [tic, setTic] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTic((t) => t + 1), periodeMs);
    return () => clearInterval(id);
  }, [periodeMs]);
  return tic;
}
