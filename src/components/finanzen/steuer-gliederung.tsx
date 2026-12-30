// Gliederung eines Bereichs in Anlehnung an die Anlage V (Paket „steuer“): Seiten Einnahmen und Werbungskosten, je
// Rubrik aufklappbar bis zur einzelnen Buchung mit Beleg-Verweis und „So gerechnet“. Server-Komponente.

import { ChevronRight, FileText } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatiereDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { nachDatum, type Gliederung, type GliederungPosten, type RubrikBlock } from "@/lib/steuer/gliederung";
import { SEITE_TEXT, type Seite } from "@/lib/steuer/rubriken";
import { Verweis } from "@/components/ui/verweis";

function Betrag({ cent, className }: { cent: number; className?: string }) {
  return <span className={cn("tabular-nums whitespace-nowrap", cent < 0 && "text-fehler", className)}>{euroText(cent)}</span>;
}

function verweisHref(p: GliederungPosten): string | null {
  if (!p.verweis) return null;
  if (p.verweis.art === "abrechnung") return `/abrechnungen/${p.verweis.id}`;
  return null;
}

function Posten({ p }: { p: GliederungPosten }) {
  const href = verweisHref(p);
  return (
    <li className="gliederung-posten flex items-baseline justify-between gap-3 py-1.5" data-testid="gliederung-posten">
      <div className="min-w-0">
        <span className="break-words">
          {p.datum && <span className="text-gedaempft tabular-nums">{formatiereDatum(p.datum)} · </span>}
          {href ? (
            <Verweis href={href}>{p.text}</Verweis>
          ) : (
            p.text
          )}
          {p.vorlaeufig && <span className="ml-1 rounded bg-warnung-weich px-1 text-xs text-warnung">vorläufig</span>}
        </span>
        {p.soGerechnet && <span className="block text-xs text-gedaempft">So gerechnet: {p.soGerechnet}</span>}
        {p.beleg ? (
          <Verweis symbol={FileText} kurz href={`/dokumente/${p.beleg.id}`} className="mt-0.5 text-xs">{p.beleg.titel}</Verweis>
        ) : (
          !p.buchungId && <span className="block text-xs text-gedaempft">ohne Beleg (gerechnet)</span>
        )}
      </div>
      <Betrag cent={p.cent} />
    </li>
  );
}

function Rubrik({ r, nurSummeDrucken }: { r: RubrikBlock; nurSummeDrucken: boolean }) {
  const nichtDrucken = nurSummeDrucken ? "" : undefined;
  return (
    // `open` setzt der Browser beim Aufklappen; geschieht das vor der Hydrierung, ist das kein Fehler.
    <details className="group border-b border-rand/60 last:border-b-0" data-testid={`rubrik-${r.rubrik}`} suppressHydrationWarning>
      <summary className="gliederung-rubrik flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 py-1.5 [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 items-center gap-1.5">
          <ChevronRight className="size-4 shrink-0 text-gedaempft transition-transform group-open:rotate-90" aria-hidden />
          <span className="min-w-0">{r.text}</span>
          <span className="text-xs text-gedaempft">({r.posten.length})</span>
        </span>
        <Betrag cent={r.cent} />
      </summary>
      {r.posten.length === 0 ? (
        <p data-nicht-drucken={nichtDrucken} className="pb-2 pl-6 text-xs text-gedaempft">Nichts in diesem Jahr.</p>
      ) : (
        <ul data-nicht-drucken={nichtDrucken} className="divide-y divide-rand/40 pb-2 pl-6 text-sm">
          {nachDatum(r.posten).map((p) => (
            <Posten key={p.schluessel} p={p} />
          ))}
        </ul>
      )}
    </details>
  );
}

function SeitenBlock({ g, seite, alle }: { g: Gliederung; seite: Seite; alle: boolean }) {
  // Bereiche zeigen nur Rubriken mit Posten (kürzer); „Gesamt“ alle Rubriken der Anlage V
  const rubriken = g.rubriken.filter((r) => r.seite === seite && (alle || r.posten.length > 0));
  return (
    <div>
      <h4 className="text-xs font-semibold tracking-wide text-gedaempft uppercase">{SEITE_TEXT[seite]}</h4>
      <div className="text-sm">
        {rubriken.map((r) => (
          <Rubrik key={r.rubrik} r={r} nurSummeDrucken={alle} />
        ))}
      </div>
      <p className="flex justify-between border-t border-rand pt-1.5 text-sm font-semibold">
        <span>Summe {SEITE_TEXT[seite]}</span>
        <Betrag cent={seite === "einnahmen" ? g.einnahmenCent : g.werbungskostenCent} />
      </p>
    </div>
  );
}

/**
 * Gliederung eines Bereichs: Einnahmen, Werbungskosten, Überschuss. `alle` („Gesamt“): alle Rubriken der Anlage V; im Ausdruck nur ihre Summen,
 * die Buchungen stehen dort je Bereich.
 */
export function GliederungAnsicht({ g, alle = false }: { g: Gliederung; alle?: boolean }) {
  return (
    <div className="flex flex-col gap-4">
      <SeitenBlock g={g} seite="einnahmen" alle={alle} />
      <SeitenBlock g={g} seite="werbungskosten" alle={alle} />
      <p className="flex justify-between rounded-lg bg-flaeche-2/60 px-2 py-1.5 text-sm font-semibold">
        <span>Überschuss</span>
        <Betrag cent={g.ueberschussCent} />
      </p>
    </div>
  );
}
