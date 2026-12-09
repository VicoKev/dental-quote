import { WifiOff } from "lucide-react";
import { useEnLigne } from "@/lib/useEnLigne";

export function BadgeHorsLigne() {
  const enLigne = useEnLigne();
  if (enLigne) return null;
  return (
    <span
      role="status"
      className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
    >
      <WifiOff className="size-3" /> Hors ligne
    </span>
  );
}
