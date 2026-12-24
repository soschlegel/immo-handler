import { cn } from "@/lib/cn";

/**
 * „Wohnobjekt · Einheit“ in einer Zeile (Paket „optik“): Reicht der Platz nicht, wird der Name des Wohnobjekts gekürzt,
 * die Einheit bleibt lesbar. Der volle Text steht im `title`. Braucht eine Hülle mit begrenzter Breite.
 */
export function OrtName({ objekt, einheit, className }: { objekt: string; /** z. B. „WE 2514“ oder „(am Objekt)“ */ einheit?: string | null; className?: string }) {
  return (
    <span className={cn("flex min-w-0", className)} title={einheit ? `${objekt} · ${einheit}` : objekt}>
      <span className="truncate">{objekt}</span>
      {einheit && <span className="max-w-[75%] shrink-0 truncate whitespace-pre"> · {einheit}</span>}
    </span>
  );
}
