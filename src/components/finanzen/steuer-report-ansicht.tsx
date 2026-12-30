import { ChevronRight, FileText, ReceiptText } from "lucide-react";
import { formatiereAnteil } from "@/lib/eigentum";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Klapptext } from "@/components/ui/klapptext";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { Verweis } from "@/components/ui/verweis";
import { cn } from "@/lib/cn";
import { formatiereDatum } from "@/lib/datum";
import { einheitReiterHref } from "@/lib/einheit-reiter";
import { ART_BEZEICHNUNG, KATEGORIE_BEZEICHNUNG } from "@/lib/finanzen";
import { formatiereEuro } from "@/lib/geld";
import { RUBRIK_TEXT } from "@/lib/steuer/rubriken";
import type { Bereich, SteuerReport } from "@/lib/steuer-report";
import { GliederungAnsicht } from "./steuer-gliederung";
import { BittePruefen } from "./steuer-pruefen";
import { SelbstGenutzt } from "./steuer-selbst";

const euro = (cent: number) => formatiereEuro(cent);

function Betrag({ cent, className }: { cent: number; className?: string }) {
  return (
    <span className={cn("tabular-nums whitespace-nowrap", cent < 0 && "text-fehler", className)}>
      {cent < 0 ? "−" : ""}
      {euro(Math.abs(cent))}
    </span>
  );
}

function BelegLink({ beleg, className }: { beleg: { id: string; titel: string }; className?: string }) {
  return (
    <Verweis symbol={FileText} kurz href={`/dokumente/${beleg.id}`} className={cn("mt-0.5 text-xs", className)}>{beleg.titel}</Verweis>
  );
}

/** Hinweise eines Bereichs (Selbstnutzung, Buchungen am Objekt, Grundsteuer nicht doppelt). */
function BereichHinweise({ s }: { s: Partial<Pick<Bereich, "grundsteuer" | "selbstnutzung" | "mitSelbstnutzung" | "einheitTitel">> }) {
  return (
    <>
      {s.selbstnutzung && s.einheitTitel && (
        <p className="lesebreite mt-3 text-xs text-gedaempft">
          Buchungen am Objekt gelten für die einzige Einheit „{s.einheitTitel}“, selbst genutzt an {s.selbstnutzung.selbstTage} von{" "}
          {s.selbstnutzung.jahrestage} Tagen: Ausgaben zählen anteilig für {s.selbstnutzung.tage}/{s.selbstnutzung.jahrestage} Tage, Einnahmen voll.
        </p>
      )}
      {s.selbstnutzung && !s.einheitTitel && (
        <p className="lesebreite mt-3 text-xs text-gedaempft">
          Selbst genutzt an {s.selbstnutzung.selbstTage} von {s.selbstnutzung.jahrestage} Tagen: Ausgaben
          {s.grundsteuer?.gezaehlt ? ", Grundsteuer" : ""} und Abschreibung zählen anteilig für {s.selbstnutzung.tage}/{s.selbstnutzung.jahrestage} Tage,
          Einnahmen voll.
        </p>
      )}
      {s.mitSelbstnutzung && (
        <p className="lesebreite mt-3 text-xs text-gedaempft">
          Eine Einheit dieses Objekts wurde im Jahr selbst genutzt. Buchungen und Abschreibung am Objekt sind nicht aufgeteilt – bitte den Anteil für die
          Steuererklärung selbst prüfen.
        </p>
      )}
      {s.grundsteuer && !s.grundsteuer.gezaehlt && (
        <p className="lesebreite mt-3 text-xs text-gedaempft">
          Erfasste Grundsteuer {euro(s.grundsteuer.betragCent)} zählt nicht zusätzlich: Sie ist bereits als Buchung (Kategorie Grundsteuer) erfasst.
        </p>
      )}
    </>
  );
}

/** Report je Eigentümer (Paket „eigentuemer“): Kopf mit Name, Rechenweg und Orten ohne Eigentümer. */
function EigentuemerKopf({ report }: { report: SteuerReport & { ohneEigentuemer?: string[] } }) {
  if (!report.eigentuemer) return null;
  return (
    <div className="rounded-xl border border-rand bg-flaeche-2/50 px-4 py-3 text-sm" data-testid="report-eigentuemer">
      <p>
        <span className="font-semibold">Eigentümer: {report.eigentuemer.name}</span> – Beträge mit seinem Anteil am jeweiligen Ort
        (ganze Cent; die Teile aller Eigentümer ergeben zusammen den Gesamtbetrag).
      </p>
      {report.ohneEigentuemer && report.ohneEigentuemer.length > 0 && (
        <p className="mt-1 text-gedaempft">Ohne zugeordnete Eigentümer (bei niemandem gezählt): {report.ohneEigentuemer.join(", ")}.</p>
      )}
    </div>
  );
}

function BereichTitel({ b }: { b: Bereich }) {
  return (
    <>
      {b.art === "wohnung" ? (
        <Verweis href={einheitReiterHref(b.id, "geld")}>{b.titel}</Verweis>
      ) : (
        <span className="font-medium">
          {b.titel}
          <span className="block text-xs font-normal text-gedaempft">
            {b.einheitTitel ? `gilt für die einzige Einheit „${b.einheitTitel}“` : "nicht einer Einheit zugeordnet"}
          </span>
        </span>
      )}
      {b.anteilBasispunkte !== undefined && <span className="block text-xs font-normal text-gedaempft">Anteil {formatiereAnteil(b.anteilBasispunkte)}</span>}
    </>
  );
}

function Sprungverzeichnis({ ziele }: { ziele: (readonly [string, string])[] }) {
  return (
    <nav aria-label="Auf dieser Seite" className="print:hidden" data-testid="report-sprung">
      <ul className="flex flex-wrap gap-x-5 text-sm">
        {ziele.map(([id, text]) => (
          <li key={id}>
            <Verweis href={`#${id}`} className="inline-flex min-h-10 items-center">{text}</Verweis>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * Steuer-Report eines Jahres (Paket „steuer“; Reihenfolge und zugeklappte Einheiten: Paket „auswertungen“): Zusammenfassung je
 * Bereich, „Bitte prüfen“, Gliederung in Anlehnung an
 * die Anlage V je Bereich und gesamt (aufklappbar bis zur Buchung), einzelne Buchungen mit Beleg, § 35a-Teil.
 */
export function SteuerReportAnsicht({
  report,
  schreiben = false,
  vermietung = true,
  selbst = true,
  mitUeberleitung = false,
}: {
  report: SteuerReport;
  schreiben?: boolean;
  /** Paket „ansicht“: welche Teile zu sehen sind; CSV und PDF bleiben vollständig */
  vermietung?: boolean;
  selbst?: boolean;
  /** die Seite zeigt darunter die Überleitung (nur für das Sprungverzeichnis) */
  mitUeberleitung?: boolean;
}) {
  if (!vermietung) {
    return (
      <div className="flex flex-col gap-6">
        {report.selbstgenutzt.length === 0 && <LeererZustand kompakt titel={`Für ${report.jahr} ist keine Einheit als selbst genutzt eingetragen.`} text="Die Selbstnutzung tragen Sie an der Einheit im Reiter „Nutzung“ ein; danach stehen hier Beträge nach § 35a." />}
        <SelbstGenutzt report={report} />
      </div>
    );
  }
  const bereiche = [...report.wohnungen, ...report.objekte];
  const ohneBeleg = report.buchungen.filter((b) => !b.beleg).length;
  const hinweis = (
    <p className="lesebreite text-xs text-gedaempft">
      Gliederung in Anlehnung an die Anlage V (ohne Zeilennummern, sie wechseln jährlich). Zu- und Abfluss nach den Buchungen; Abschreibung, Rücklage
      und verteilte Erhaltungsaufwendungen gerechnet. Überschlag – keine Steuerberatung; die Zahlen sind eine Zusammenstellung für die Steuererklärung.
    </p>
  );
  if (bereiche.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <EigentuemerKopf report={report} />
        <BittePruefen punkte={report.pruefen} jahr={report.jahr} schreiben={schreiben} />
        <LeererZustand
          kompakt
          titel={`Für ${report.jahr} gibt es keine steuerrelevanten Buchungen, keine Abschreibung und keine erfasste Grundsteuer für vermietete Zeiträume.`}
        />
        {selbst && <SelbstGenutzt report={report} />}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <EigentuemerKopf report={report} />
      <Sprungverzeichnis
        ziele={[
          ["report-zusammenfassung", "Zusammenfassung"],
          ...(report.pruefen.length > 0 ? [["report-pruefen", "Bitte prüfen"] as const] : []),
          ["report-gliederung", "Gliederung je Einheit"],
          ["report-buchungen", "Buchungen"],
          ...(selbst && report.selbstgenutzt.length > 0 ? [["report-selbst", "Selbst genutzt (§ 35a)"] as const] : []),
          ...(mitUeberleitung ? [["report-ueberleitung", "Überleitung"] as const] : []),
        ]}
      />
      {/* Paket „auswertungen“: Zusammenfassung zuerst; auf breiten Monitoren steht „Bitte prüfen“ daneben. */}
      <div className="raster-liste items-start">
        <section aria-labelledby="report-zusammenfassung" className="tabellenbreite">
          <h2 id="report-zusammenfassung" className="mb-3 scroll-mt-20 text-base font-semibold tracking-tight">
            Zusammenfassung {report.jahr}
          </h2>
          <Tabelle karten>
            <TabellenKopf>
              <tr>
                <KopfZelle>Bereich</KopfZelle>
                <KopfZelle rechts className="hidden @lg:table-cell">
                  Einnahmen
                </KopfZelle>
                <KopfZelle rechts className="hidden @lg:table-cell">
                  Werbungskosten
                </KopfZelle>
                <KopfZelle rechts>Überschuss</KopfZelle>
              </tr>
            </TabellenKopf>
            <TabellenRumpf>
              {bereiche.map((b) => (
                <Zeile key={b.id}>
                  <Zelle>
                    <BereichTitel b={b} />
                    <span className="block text-xs text-gedaempft tabular-nums @lg:hidden">
                      {euro(b.gliederung.einnahmenCent)} Einnahmen · {euro(b.gliederung.werbungskostenCent)} Werbungskosten
                    </span>
                  </Zelle>
                  <Zelle rechts className="hidden @lg:table-cell">
                    <Betrag cent={b.gliederung.einnahmenCent} />
                  </Zelle>
                  <Zelle rechts className="hidden @lg:table-cell">
                    <Betrag cent={b.gliederung.werbungskostenCent} />
                  </Zelle>
                  <Zelle rechts>
                    <Betrag cent={b.ueberschussCent} className="font-medium" />
                  </Zelle>
                </Zeile>
              ))}
              <Zeile className="bg-flaeche-2/60 font-semibold">
                <Zelle>
                  Gesamt
                  <span className="block text-xs font-normal text-gedaempft tabular-nums @lg:hidden">
                    {euro(report.gesamt.gliederung.einnahmenCent)} Einnahmen · {euro(report.gesamt.gliederung.werbungskostenCent)} Werbungskosten
                  </span>
                </Zelle>
                <Zelle rechts className="hidden @lg:table-cell">
                  <Betrag cent={report.gesamt.gliederung.einnahmenCent} />
                </Zelle>
                <Zelle rechts className="hidden @lg:table-cell">
                  <Betrag cent={report.gesamt.gliederung.werbungskostenCent} />
                </Zelle>
                <Zelle rechts>
                  <Betrag cent={report.gesamt.ueberschussCent} />
                </Zelle>
              </Zeile>
            </TabellenRumpf>
          </Tabelle>
        </section>
        <div className="flex flex-col gap-4">
          <BittePruefen punkte={report.pruefen} jahr={report.jahr} schreiben={schreiben} />
          {hinweis}
          <p className="lesebreite text-xs text-gedaempft">
            Nur steuerrelevante Buchungen. Werbungskosten enthalten die erfasste Grundsteuer, sofern sie nicht schon als Buchung erfasst ist, die Abschreibung,
            Hausgeld ohne die Zuführung zur Erhaltungsrücklage und die aus der Rücklage bezahlte Erhaltung. Selbst genutzte Zeiträume zählen nicht: Kosten und
            Abschreibung einer Einheit zählen taggenau anteilig für die Tage ohne Selbstnutzung (Betrag × Tage / Tage des Jahres), Einnahmen voll; ebenso
            Buchungen am Objekt, wenn es nur eine Einheit hat. Erstattungen stehen als Minderung in ihrer Rubrik.
          </p>
        </div>
      </div>

      <section aria-labelledby="report-gliederung">
        <h2 id="report-gliederung" className="mb-1 scroll-mt-20 text-base font-semibold tracking-tight">
          Gliederung in Anlehnung an die Anlage V
        </h2>
        <div className="mb-3" data-druck-text={`„Gesamt“ mit den Summen je Rubrik, danach je Einheit und Objekt jede Buchung einmal, nach Datum${ohneBeleg > 0 ? `; ${ohneBeleg} von ${report.buchungen.length} Buchungen ohne Beleg` : ""}.`} />
        <p data-nicht-drucken className="lesebreite mb-3 text-sm text-gedaempft">Einheiten und Rubriken lassen sich aufklappen bis zur einzelnen Buchung; „So gerechnet“ nennt den Rechenweg. Je Bereich nur Rubriken mit Beträgen, „Gesamt“ mit allen Rubriken.</p>
        <div className="flex flex-col gap-4">
          <Karte className="tabellenbreite" data-testid="gliederung-gesamt">
            <KarteKopf titel="Gesamt" />
            <KarteInhalt>
              <GliederungAnsicht g={report.gesamt.gliederung} alle />
            </KarteInhalt>
          </Karte>
        <div className="gliederung-bereiche raster-karte items-start [--luecke:1rem]">
          {bereiche.map((b) => (
            <Karte key={b.id} data-testid="gliederung-bereich">
              {/* Aufklappen vor der Hydrierung setzt ein Attribut (Projektregel) */}
              <details className="group/bereich" suppressHydrationWarning>
                <summary className="flex min-h-11 cursor-pointer list-none items-start gap-2 px-5 py-4 [&::-webkit-details-marker]:hidden">
                  <ChevronRight className="mt-1 size-4 shrink-0 text-gedaempft transition-transform group-open/bereich:rotate-90" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <h3 className="text-base font-semibold tracking-tight">{b.titel}</h3>
                    {b.anteilBasispunkte !== undefined && <span className="block text-sm text-gedaempft">Anteil {formatiereAnteil(b.anteilBasispunkte)}</span>}
                  </span>
                  <span className="text-right text-sm">
                    <span className="block text-xs text-gedaempft">Überschuss</span>
                    <Betrag cent={b.ueberschussCent} className="font-medium" />
                  </span>
                </summary>
                <KarteInhalt className="border-t border-rand">
                  <GliederungAnsicht g={b.gliederung} />
                  <BereichHinweise s={b} />
                </KarteInhalt>
              </details>
            </Karte>
          ))}
        </div>
        </div>
      </section>

      {/* Im Ausdruck stehen die Buchungen schon je Bereich in der Gliederung (Paket „pflege“). */}
      <section aria-labelledby="report-buchungen" data-nicht-drucken={report.buchungen.length > 0 ? "" : undefined}>
        <h2 id="report-buchungen" className="mb-3 scroll-mt-20 text-base font-semibold tracking-tight">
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
          <details className="group/buchungen" data-testid="report-buchungen" suppressHydrationWarning>
          <summary className="mb-3 flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 rounded-lg border border-rand bg-flaeche px-4 text-sm font-medium [&::-webkit-details-marker]:hidden print:hidden">
            <ChevronRight className="size-4 shrink-0 text-gedaempft transition-transform group-open/buchungen:rotate-90" aria-hidden />
            <span className="group-open/buchungen:hidden">Buchungen zeigen</span>
            <span className="hidden group-open/buchungen:inline">Buchungen ausblenden</span>
          </summary>
          <Tabelle karten>
            <TabellenKopf>
              <tr>
                <KopfZelle className="hidden w-28 @lg:table-cell">Datum</KopfZelle>
                <KopfZelle>Buchung</KopfZelle>
                <KopfZelle className="hidden @7xl:table-cell">Beschreibung</KopfZelle>
                <KopfZelle className="hidden @2xl:table-cell">Bereich</KopfZelle>
                <KopfZelle className="hidden @7xl:table-cell">Beleg</KopfZelle>
                <KopfZelle rechts>Betrag</KopfZelle>
              </tr>
            </TabellenKopf>
            <TabellenRumpf>
              {report.buchungen.map((b) => (
                <Zeile key={b.id}>
                  <Zelle className="hidden align-top text-gedaempft tabular-nums @lg:table-cell">{formatiereDatum(b.datum)}</Zelle>
                  <Zelle className="align-top">
                    <span className="block font-medium">{KATEGORIE_BEZEICHNUNG[b.kategorie]}</span>
                    <span className="block text-xs text-gedaempft">{RUBRIK_TEXT[b.rubrik]}</span>
                    <div className="@7xl:hidden">
                      {b.beschreibung && <Klapptext text={b.beschreibung} className="text-gedaempft" />}
                      {b.verteilung && <span className="block text-xs text-gedaempft">So gerechnet: {b.soGerechnet}</span>}
                    </div>
                    <span className="block text-xs text-gedaempft @2xl:hidden">
                      <span className="@lg:hidden">{formatiereDatum(b.datum)} · </span>
                      {b.bereichTitel}
                    </span>
                    {b.beleg && <BelegLink beleg={b.beleg} className="@7xl:hidden" />}
                  </Zelle>
                  <Zelle className="hidden align-top @7xl:table-cell">
                    {b.beschreibung && <Klapptext text={b.beschreibung} className="max-w-[60ch] text-gedaempft" />}
                    {b.verteilung && <span className="block max-w-[60ch] text-xs text-gedaempft">So gerechnet: {b.soGerechnet}</span>}
                  </Zelle>
                  <Zelle className="hidden align-top text-gedaempft @2xl:table-cell">{b.bereichTitel}</Zelle>
                  <Zelle className="hidden align-top @7xl:table-cell">
                    {b.beleg ? <BelegLink beleg={b.beleg} className="max-w-72" /> : <span className="text-gedaempft">–</span>}
                  </Zelle>
                  <Zelle rechts className={cn("align-top whitespace-nowrap", b.art === "EINNAHME" && "text-erfolg")}>
                    <span className="sr-only">{ART_BEZEICHNUNG[b.art]}: </span>
                    {b.art === "AUSGABE" ? "−" : "+"}
                    {euro(b.betragCent)}
                    {b.betragVollCent !== b.betragCent && (
                      <span className="block text-xs font-normal text-gedaempft">
                        {b.anteilBasispunkte !== undefined ? `Anteil ${formatiereAnteil(b.anteilBasispunkte)} · ` : b.verteilung ? "Teil " : "anteilig "}von{" "}
                        {euro(b.betragVollCent)}
                      </span>
                    )}
                  </Zelle>
                </Zeile>
              ))}
            </TabellenRumpf>
          </Tabelle>
          </details>
        )}
      </section>

      {selbst && (
        <div id="report-selbst" className="scroll-mt-20">
          <SelbstGenutzt report={report} />
        </div>
      )}
    </div>
  );
}
