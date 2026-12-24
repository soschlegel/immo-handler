import { cn } from "@/lib/cn";

/** Graue Platzhalter-Zeile; ruhig (ohne Bewegung, wenn der Nutzer weniger Bewegung wünscht). */
function Balken({ className }: { className?: string }) {
  return <div className={cn("rounded-md bg-flaeche-2 motion-safe:animate-pulse", className)} />;
}

/**
 * Ruhiger Platzhalter, solange eine Seite oder ein Reiter lädt: Karten in der Größe des üblichen Inhalts, damit
 * nichts springt. `art="reiter"` ohne Seitenkopf (der steht schon da).
 */
export function LadeSkelett({ art = "seite", className }: { art?: "seite" | "reiter"; className?: string }) {
  return (
    <div role="status" aria-live="polite" data-lade-skelett className={cn("flex flex-col gap-6", className)}>
      <span className="sr-only">Wird geladen …</span>
      {art === "seite" && (
        <div aria-hidden className="flex flex-col gap-3 pb-2">
          <Balken className="h-3 w-40" />
          <Balken className="h-7 w-64 max-w-full" />
          <Balken className="h-4 w-96 max-w-full" />
        </div>
      )}
      <div aria-hidden className="grid gap-6 lg:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="flex flex-col gap-3 rounded-xl border border-rand bg-flaeche p-5">
            <Balken className="h-4 w-32" />
            <Balken className="h-3 w-full" />
            <Balken className="h-3 w-5/6" />
            <Balken className="h-3 w-2/3" />
          </div>
        ))}
      </div>
    </div>
  );
}
