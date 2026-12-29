import Link from "next/link";
import { cn } from "@/lib/cn";
import { FORMULAR_PARAM } from "@/lib/formular/adresse";
import { STATUS_BEZEICHNUNG, STATUS_FILTER, STATUS_FILTER_BEZEICHNUNG, istKandidat, type ObjektStatus, type StatusFilter } from "@/lib/objekt-status";
import { Abzeichen } from "./abzeichen";

type Suche = Record<string, string | string[] | undefined>;

/**
 * Filter „Bestand | Kandidaten | Verworfen | Alle“ der Listen Wohnobjekte, Einheiten und Mieter (Paket „kaufrechner“),
 * als Links mit `?status=`; Vorgabe Bestand. Übrige Suchparameter bleiben erhalten (ohne Seite).
 */
export function StatusFilterLeiste({
  pfad,
  suche,
  aktiv,
  name = "status",
  className,
}: {
  pfad: string;
  suche: Suche;
  aktiv: StatusFilter;
  /** Name des Suchparameters (Mieter: `objektstatus`, weil `status` dort der Mietstatus ist) */
  name?: string;
  className?: string;
}) {
  const link = (f: StatusFilter) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(suche)) {
      if (k === name || k === "seite" || k === FORMULAR_PARAM || v === undefined) continue;
      p.set(k, Array.isArray(v) ? (v[0] ?? "") : v);
    }
    if (f !== "bestand") p.set(name, f);
    const q = p.toString();
    return q ? `${pfad}?${q}` : pfad;
  };
  return (
    <nav aria-label="Bestand oder Kaufkandidaten" className={cn("mb-4 flex flex-wrap gap-1.5", className)}>
      {STATUS_FILTER.map((f) => (
        <Link
          key={f}
          href={link(f)}
          aria-current={f === aktiv ? "page" : undefined}
          className={cn(
            "inline-flex min-h-10 items-center sm:min-h-9 rounded-full px-3 text-sm ring-1 ring-inset ring-rand",
            f === aktiv ? "bg-akzent-weich font-medium text-akzent-weich-text ring-akzent/30" : "text-gedaempft hover:text-text",
          )}
        >
          {STATUS_FILTER_BEZEICHNUNG[f]}
        </Link>
      ))}
    </nav>
  );
}

/** Abzeichen für Kaufkandidaten und verworfene Objekte (Bestand ohne Abzeichen). */
export function StatusAbzeichen({ status, className }: { status: string; className?: string }) {
  if (status === "BESTAND") return null;
  const text = STATUS_BEZEICHNUNG[status as ObjektStatus] ?? status;
  return (
    <Abzeichen ton={istKandidat(status) ? "akzent" : "neutral"} className={className}>
      {istKandidat(status) ? `Kandidat · ${text}` : text}
    </Abzeichen>
  );
}

/** Verstecktes Feld, damit ein GET-Formular der Liste den Status-Filter behält. */
export function StatusFilterFeld({ aktiv, name = "status" }: { aktiv: StatusFilter; name?: string }) {
  return aktiv === "bestand" ? null : <input type="hidden" name={name} value={aktiv} />;
}
