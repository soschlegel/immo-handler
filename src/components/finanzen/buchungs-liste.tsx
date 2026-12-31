import { Wallet } from "lucide-react";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { cn } from "@/lib/cn";
import { formatiereEuro } from "@/lib/geld";
import { BuchungsTabelle } from "./buchungs-tabelle";
import { tabellenBuchung, type BuchungsZeile, type Sperre } from "./buchungs-zeile";
import type { BuchungsOptionen } from "./felder";

export interface Summen {
  einnahmenCent: number;
  ausgabenCent: number;
  saldoCent: number;
}

/** Summen eines Filters: Einnahmen, Ausgaben, Saldo. */
export function SummenLeiste({ summen, className }: { summen: Summen; className?: string }) {
  const eintraege = [
    { titel: "Einnahmen", wert: summen.einnahmenCent, klasse: "text-erfolg" },
    { titel: "Ausgaben", wert: summen.ausgabenCent, klasse: "text-fehler" },
    { titel: "Saldo", wert: summen.saldoCent, klasse: summen.saldoCent < 0 ? "text-fehler" : "text-text" },
  ];
  return (
    <dl className={cn("grid grid-cols-3 gap-2 rounded-xl border border-rand bg-flaeche p-3 shadow-karte sm:gap-4 sm:p-4", className)}>
      {eintraege.map((e) => (
        <div key={e.titel} className="min-w-0">
          <dt className="text-xs font-medium tracking-wide text-gedaempft uppercase">{e.titel}</dt>
          <dd className={cn("mt-0.5 truncate text-sm font-semibold tabular-nums sm:text-lg", e.klasse)}>
            {(e.titel === "Ausgaben" && e.wert > 0) || e.wert < 0 ? "−" : ""}
            {formatiereEuro(Math.abs(e.wert))}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Buchungen als Tabelle; auf schmalen Bildschirmen gestapelt. `mitOrt` zeigt den Ort (Listen über alle Orte).
 * In breiten Tabellen haben Beschreibung, Mieter, Beleg und Steuer eigene Spalten (Paket „breitbild2“).
 * `sperren` (Paket „sperre“, gebündelt je Seite über `buchungsSperrenFuer`): statt „Löschen“ ein Schloss mit Grund, im
 * Bearbeiten-Dialog sind die gesperrten Felder ausgegraut. `hinweise` (Paket „sperre2“, `herkunftHinweiseFuer`): Satz für
 * die Rückfrage beim Löschen, welche Posten ihre Herkunft verlieren. `grenze` (Paket „breitbild2“): nur die ersten Zeilen
 * offen, der Rest klappt auf.
 */
export function BuchungsListe({
  buchungen,
  optionen,
  schreiben,
  loeschen,
  sperren = {},
  hinweise = {},
  kontoStand,
  mitOrt = false,
  grenze,
}: {
  buchungen: BuchungsZeile[];
  optionen: BuchungsOptionen | null;
  schreiben: boolean;
  loeschen: boolean;
  sperren?: Record<string, Sperre>;
  hinweise?: Record<string, string>;
  /** Paket „abgleich“: Rest je Buchung im Kontoabgleich (`kontoStandZuBuchungen`) */
  kontoStand?: ReadonlyMap<string, { restCent: number }>;
  mitOrt?: boolean;
  grenze?: number;
}) {
  if (buchungen.length === 0) {
    return (
      <LeererZustand kompakt icon={Wallet} titel="Keine Buchungen." />
    );
  }
  return (
    <BuchungsTabelle
      buchungen={buchungen.map((b) => tabellenBuchung(b, sperren[b.id], hinweise[b.id], kontoStand?.get(b.id)?.restCent))}
      optionen={schreiben ? optionen : null}
      loeschen={loeschen}
      mitAktionen={schreiben || loeschen}
      mitOrt={mitOrt}
      grenze={grenze}
    />
  );
}
