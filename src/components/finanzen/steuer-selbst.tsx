// Teil „Selbst genutzt“ des Steuer-Reports (Pakete „Häuser“ und „steuer“): § 35a EStG je selbst genutzter Einheit.
// Aus steuer-report-ansicht.tsx herausgelöst (Paket „steuer“), unverändert.

import { FileText } from "lucide-react";
import Link from "next/link";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { cn } from "@/lib/cn";
import { formatiereDatum } from "@/lib/datum";
import { KATEGORIE_BEZEICHNUNG } from "@/lib/finanzen";
import { formatiereEuro } from "@/lib/geld";
import { STEUERERMAESSIGUNG_TEXT, type SteuerReport } from "@/lib/steuer-report";

const euro = (cent: number) => formatiereEuro(cent);

function Betrag({ cent, className }: { cent: number; className?: string }) {
  return (
    <span className={cn("tabular-nums whitespace-nowrap", cent < 0 && "text-fehler", className)}>
      {cent < 0 ? "−" : ""}
      {euro(Math.abs(cent))}
    </span>
  );
}

/**
 * Selbst genutzte Einheiten des Jahres (Pakete „Häuser“ und „steuer“): Posten der Hausgeldabrechnungen und
 * Ausgabe-Buchungen mit Kennzeichen nach § 35a EStG. Nur eine Liste der Beträge, keine Berechnung der Steuerermäßigung.
 */
export function SelbstGenutzt({ report }: { report: SteuerReport }) {
  if (report.selbstgenutzt.length === 0) return null;
  return (
    <section aria-labelledby="report-selbst">
      <h2 id="report-selbst" className="mb-1 text-base font-semibold tracking-tight">
        Selbst genutzt: haushaltsnahe Dienstleistungen und Handwerkerleistungen (§ 35a EStG)
      </h2>
      <p className="lesebreite mb-3 text-sm text-gedaempft">
        Posten der Hausgeldabrechnungen {report.jahr} und Ausgabe-Buchungen aus {report.jahr}, die als haushaltsnahe
        Dienstleistung oder Handwerkerleistung gekennzeichnet sind – gleich ob „steuerrelevant“. Die Beträge stehen voll da; bei gemischter Nutzung im Jahr ist der Anteil für die
        Steuererklärung selbst zu bestimmen. Keine Berechnung der Steuerermäßigung.
      </p>
      <div className="raster-karte items-stretch [--luecke:1rem]">
        {report.selbstgenutzt.map((s) => (
          <Karte key={s.id}>
            <KarteKopf
              titel={s.titel}
              beschreibung={`selbst genutzt an ${s.anteil.selbstTage} von ${s.anteil.jahrestage} Tagen`}
            />
            <KarteInhalt className="text-sm">
              {s.posten.length === 0 && s.buchungen.length === 0 ? (
                <p className="text-gedaempft">
                  Nichts gekennzeichnet. Kennzeichnen Sie Posten der Hausgeldabrechnung {report.jahr} oder Ausgabe-Buchungen
                  (z. B. Handwerkerrechnungen) mit „§ 35a“.
                </p>
              ) : (
                <dl className="divide-y divide-rand/60">
                  {s.posten.map((p) => (
                    <div key={p.id} className="flex items-baseline justify-between gap-3 py-1.5">
                      <dt className="min-w-0">
                        <Link href={`/abrechnungen/${p.abrechnungId}`} className="underline-offset-4 hover:underline">
                          {p.bezeichnung}
                        </Link>
                        <span className="block text-xs text-gedaempft">
                          {STEUERERMAESSIGUNG_TEXT[p.steuerermaessigung]}
                          {p.lohnanteilCent !== null && ` · Lohnanteil ${euro(p.lohnanteilCent)}`}
                        </span>
                      </dt>
                      <dd>
                        <Betrag cent={p.betragCent} />
                      </dd>
                    </div>
                  ))}
                  {s.buchungen.map((b) => (
                    <div key={b.id} className="flex items-baseline justify-between gap-3 py-1.5">
                      <dt className="min-w-0">
                        <span className="break-words">{b.beschreibung ?? KATEGORIE_BEZEICHNUNG[b.kategorie]}</span>
                        <span className="block text-xs text-gedaempft">
                          Buchung {formatiereDatum(b.datum)}
                          {b.amObjekt && " (am Objekt)"} · {STEUERERMAESSIGUNG_TEXT[b.steuerermaessigung]}
                          {b.lohnanteilCent !== null && ` · Lohnanteil ${euro(b.lohnanteilCent)}`}
                        </span>
                        {b.beleg && (
                          <Link
                            href={`/dokumente/${b.beleg.id}`}
                            className="mt-0.5 inline-flex max-w-full items-center gap-1 text-xs text-akzent underline-offset-4 hover:underline"
                          >
                            <FileText className="size-3.5 shrink-0" aria-hidden />
                            <span className="truncate">{b.beleg.titel}</span>
                          </Link>
                        )}
                      </dt>
                      <dd>
                        <Betrag cent={b.betragCent} />
                      </dd>
                    </div>
                  ))}
                  {s.summen.map((z) => (
                    <div key={z.steuerermaessigung} className="flex items-baseline justify-between gap-3 pt-2 font-semibold">
                      <dt>
                        Summe {STEUERERMAESSIGUNG_TEXT[z.steuerermaessigung]}
                        <span className="block text-xs font-normal text-gedaempft">davon Lohnanteil {euro(z.lohnanteilCent)}</span>
                      </dt>
                      <dd>
                        <Betrag cent={z.betragCent} />
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </KarteInhalt>
          </Karte>
        ))}
      </div>
    </section>
  );
}
