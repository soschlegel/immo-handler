import { FileText, ReceiptText } from "lucide-react";
import Link from "next/link";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { cn } from "@/lib/cn";
import { formatiereDatum } from "@/lib/datum";
import { ART_BEZEICHNUNG, KATEGORIE_BEZEICHNUNG } from "@/lib/finanzen";
import { formatiereEuro } from "@/lib/geld";
import type { Bereich, SteuerReport, Summen } from "@/lib/steuer-report";

const euro = (cent: number) => formatiereEuro(cent);

function Betrag({ cent, className }: { cent: number; className?: string }) {
  return (
    <span className={cn("tabular-nums whitespace-nowrap", cent < 0 && "text-fehler", className)}>
      {cent < 0 ? "−" : ""}
      {euro(Math.abs(cent))}
    </span>
  );
}

function Posten({ titel, s }: { titel: string; s: Summen & { grundsteuer?: Bereich["grundsteuer"] } }) {
  const zeilen = [
    ...s.einnahmen.map((k) => ({ text: KATEGORIE_BEZEICHNUNG[k.kategorie], cent: k.cent, art: "EINNAHME" as const })),
    ...s.ausgaben.map((k) => ({ text: KATEGORIE_BEZEICHNUNG[k.kategorie], cent: -k.cent, art: "AUSGABE" as const })),
    ...(s.grundsteuerCent > 0 ? [{ text: "Grundsteuer (erfasst)", cent: -s.grundsteuerCent, art: "AUSGABE" as const }] : []),
  ];
  return (
    <Karte>
      <KarteKopf titel={titel} />
      <KarteInhalt className="text-sm">
        {zeilen.length === 0 ? (
          <p className="text-gedaempft">Keine steuerrelevanten Beträge.</p>
        ) : (
          <dl className="divide-y divide-rand/60">
            {zeilen.map((z) => (
              <div key={`${z.art}-${z.text}`} className="flex items-baseline justify-between gap-3 py-1.5">
                <dt className="min-w-0">
                  {z.text}
                  <span className="sr-only"> ({ART_BEZEICHNUNG[z.art]})</span>
                </dt>
                <dd>
                  <Betrag cent={z.cent} />
                </dd>
              </div>
            ))}
            <div className="flex items-baseline justify-between gap-3 pt-2 font-semibold">
              <dt>Überschuss</dt>
              <dd>
                <Betrag cent={s.ueberschussCent} />
              </dd>
            </div>
          </dl>
        )}
        {s.grundsteuer && !s.grundsteuer.gezaehlt && (
          <p className="mt-3 text-xs text-gedaempft">
            Erfasste Grundsteuer {euro(s.grundsteuer.betragCent)} zählt nicht zusätzlich: Sie ist bereits als Buchung
            (Kategorie Grundsteuer) erfasst.
          </p>
        )}
      </KarteInhalt>
    </Karte>
  );
}

/** Steuer-Report eines Jahres: Zusammenfassung je Bereich, Posten nach Kategorie, einzelne Buchungen mit Beleg. */
export function SteuerReportAnsicht({ report }: { report: SteuerReport }) {
  const bereiche = [...report.wohnungen, ...report.objekte];
  const ohneBeleg = report.buchungen.filter((b) => !b.beleg).length;
  if (bereiche.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-rand-stark px-5 py-6 text-sm text-gedaempft">
        Für {report.jahr} gibt es keine steuerrelevanten Buchungen und keine erfasste Grundsteuer.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="report-zusammenfassung">
        <h2 id="report-zusammenfassung" className="mb-3 text-base font-semibold tracking-tight">
          Zusammenfassung {report.jahr}
        </h2>
        <Tabelle>
          <TabellenKopf>
            <tr>
              <KopfZelle>Bereich</KopfZelle>
              <KopfZelle rechts className="hidden sm:table-cell">
                Einnahmen
              </KopfZelle>
              <KopfZelle rechts className="hidden sm:table-cell">
                Ausgaben
              </KopfZelle>
              <KopfZelle rechts>Überschuss</KopfZelle>
            </tr>
          </TabellenKopf>
          <TabellenRumpf>
            {bereiche.map((b) => (
              <Zeile key={b.id}>
                <Zelle>
                  {b.art === "wohnung" ? (
                    <Link href={`/wohnungen/${b.id}?reiter=finanzen`} className="font-medium underline-offset-4 hover:underline">
                      {b.titel}
                    </Link>
                  ) : (
                    <span className="font-medium">
                      {b.titel}
                      <span className="block text-xs font-normal text-gedaempft">nicht einer Wohnung zugeordnet</span>
                    </span>
                  )}
                  <span className="block text-xs text-gedaempft tabular-nums sm:hidden">
                    {euro(b.einnahmenCent)} Einnahmen · {euro(b.ausgabenCent)} Ausgaben
                  </span>
                </Zelle>
                <Zelle rechts className="hidden sm:table-cell">
                  {euro(b.einnahmenCent)}
                </Zelle>
                <Zelle rechts className="hidden sm:table-cell">
                  {euro(b.ausgabenCent)}
                </Zelle>
                <Zelle rechts>
                  <Betrag cent={b.ueberschussCent} className="font-medium" />
                </Zelle>
              </Zeile>
            ))}
            <Zeile className="bg-flaeche-2/60 font-semibold">
              <Zelle>
                Gesamt
                <span className="block text-xs font-normal text-gedaempft tabular-nums sm:hidden">
                  {euro(report.gesamt.einnahmenCent)} Einnahmen · {euro(report.gesamt.ausgabenCent)} Ausgaben
                </span>
              </Zelle>
              <Zelle rechts className="hidden sm:table-cell">
                {euro(report.gesamt.einnahmenCent)}
              </Zelle>
              <Zelle rechts className="hidden sm:table-cell">
                {euro(report.gesamt.ausgabenCent)}
              </Zelle>
              <Zelle rechts>
                <Betrag cent={report.gesamt.ueberschussCent} />
              </Zelle>
            </Zeile>
          </TabellenRumpf>
        </Tabelle>
        <p className="mt-2 text-xs text-gedaempft">
          Nur steuerrelevante Buchungen. Ausgaben enthalten die erfasste Grundsteuer, sofern sie nicht schon als Buchung
          erfasst ist. Keine Steuerberechnung (z. B. AfA) – die Zahlen sind eine Zusammenstellung für die Steuererklärung.
        </p>
      </section>

      <section aria-labelledby="report-posten">
        <h2 id="report-posten" className="mb-3 text-base font-semibold tracking-tight">
          Nach Kategorie
        </h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {bereiche.map((b) => (
            <Posten key={b.id} titel={b.titel} s={b} />
          ))}
          <Posten titel="Gesamt" s={report.gesamt} />
        </div>
      </section>

      <section aria-labelledby="report-buchungen">
        <h2 id="report-buchungen" className="mb-3 text-base font-semibold tracking-tight">
          Buchungen ({report.buchungen.length})
          {ohneBeleg > 0 && (
            <span className="ml-2 text-sm font-normal text-gedaempft">
              {ohneBeleg === report.buchungen.length ? "alle" : `${ohneBeleg} davon`} ohne Beleg
            </span>
          )}
        </h2>
        {report.buchungen.length === 0 ? (
          <LeererZustand
            icon={ReceiptText}
            titel={`Keine steuerrelevanten Buchungen in ${report.jahr}`}
            text="Buchungen mit dem Haken „steuerrelevant“ aus diesem Jahr erscheinen hier."
            className="py-10"
          />
        ) : (
        <Tabelle>
          <TabellenKopf>
            <tr>
              <KopfZelle className="hidden w-28 sm:table-cell">Datum</KopfZelle>
              <KopfZelle>Buchung</KopfZelle>
              <KopfZelle className="hidden md:table-cell">Bereich</KopfZelle>
              <KopfZelle rechts>Betrag</KopfZelle>
            </tr>
          </TabellenKopf>
          <TabellenRumpf>
            {report.buchungen.map((b) => (
              <Zeile key={b.id}>
                <Zelle className="hidden align-top text-gedaempft tabular-nums sm:table-cell">{formatiereDatum(b.datum)}</Zelle>
                <Zelle className="align-top">
                  <span className="block font-medium">{KATEGORIE_BEZEICHNUNG[b.kategorie]}</span>
                  {b.beschreibung && <span className="block break-words text-gedaempft">{b.beschreibung}</span>}
                  <span className="block text-xs text-gedaempft md:hidden">
                    <span className="sm:hidden">{formatiereDatum(b.datum)} · </span>
                    {b.bereichTitel}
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
                </Zelle>
                <Zelle className="hidden align-top text-gedaempft md:table-cell">{b.bereichTitel}</Zelle>
                <Zelle rechts className={cn("align-top whitespace-nowrap", b.art === "EINNAHME" && "text-erfolg")}>
                  <span className="sr-only">{ART_BEZEICHNUNG[b.art]}: </span>
                  {b.art === "AUSGABE" ? "−" : "+"}
                  {euro(b.betragCent)}
                </Zelle>
              </Zeile>
            ))}
          </TabellenRumpf>
        </Tabelle>
        )}
      </section>
    </div>
  );
}
