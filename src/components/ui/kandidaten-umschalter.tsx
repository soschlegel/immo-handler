import Link from "next/link";
import { cn } from "@/lib/cn";
import { FORMULAR_PARAM } from "@/lib/formular/adresse";

type Suche = Record<string, string | string[] | undefined>;

/** Liest den Umschalter „auch Kandidaten“ (`?kandidaten=1`) aus den Suchparametern einer Seite. */
export function auchKandidaten(suche: Suche): boolean {
  const w = suche.kandidaten;
  return (Array.isArray(w) ? w[0] : w) === "1";
}

/** Verstecktes Feld, damit ein GET-Formular den Umschalter „auch Kaufkandidaten“ behält. */
export function KandidatenFeld({ aktiv }: { aktiv: boolean }) {
  return aktiv ? <input type="hidden" name="kandidaten" value="1" /> : null;
}

/**
 * Umschalter für Auswahllisten beim Zuordnen (Paket „kaufrechner“): Vorgabe nur Bestand, „auch Kaufkandidaten“
 * nimmt die Kandidaten in die Auswahl auf. Als Link, damit die Seite die Auswahl serverseitig neu lädt.
 */
export function KandidatenUmschalter({ pfad, suche, text = "Auswahl auch mit Kaufkandidaten", className }: { pfad: string; suche: Suche; /** was der Schalter hier bewirkt */ text?: string; className?: string }) {
  const aktiv = auchKandidaten(suche);
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(suche)) {
    if (k === "kandidaten" || k === "seite" || k === FORMULAR_PARAM || v === undefined) continue;
    p.set(k, Array.isArray(v) ? (v[0] ?? "") : v);
  }
  if (!aktiv) p.set("kandidaten", "1");
  const q = p.toString();
  return (
    <>
      {aktiv && <div data-druck-text="mit Kaufkandidaten" />}
      <Link
        href={q ? `${pfad}?${q}` : pfad}
        role="switch"
        aria-checked={aktiv}
        className={cn("inline-flex min-h-11 items-center gap-2 text-sm text-gedaempft hover:text-text", className)}
      >
        <span
          aria-hidden
          className={cn(
            "inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 ring-1 ring-inset ring-rand transition-colors",
            aktiv ? "bg-akzent" : "bg-flaeche-2",
          )}
        >
          <span className={cn("size-4 rounded-full bg-white shadow transition-transform", aktiv && "translate-x-4")} />
        </span>
        {text}
      </Link>
    </>
  );
}
