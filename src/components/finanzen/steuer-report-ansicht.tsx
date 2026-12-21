import { FileText, ReceiptText } from "lucide-react";
import Link from "next/link";
import { formatiereAnteil } from "@/lib/eigentum";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Klapptext } from "@/components/ui/klapptext";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { cn } from "@/lib/cn";
import { formatiereDatum } from "@/lib/datum";
import { ART_BEZEICHNUNG, KATEGORIE_BEZEICHNUNG } from "@/lib/finanzen";
import { formatiereEuro } from "@/lib/geld";
import { STEUERERMAESSIGUNG_TEXT, type Bereich, type SteuerReport, type Summen } from "@/lib/steuer-report";

const euro = (cent: number) => formatiereEuro(cent);

function Betrag({ cent, className }: { cent: number; className?: string }) {
  return (
    <span className={cn("tabular-nums whitespace-nowrap", cent < 0 && "text-fehler", className)}>
      {cent < 0 ? "−" : ""}
      {euro(Math.abs(cent))}
    </span>
  );
}

function Posten({
  titel,
  s,
}: {
  titel: string;
  s: Summen & Partial<Pick<Bereich, "grundsteuer" | "selbstnutzung" | "mitSelbstnutzung" | "einheitTitel">>;
}) {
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
        {s.selbstnutzung && s.einheitTitel && (
          <p className="mt-3 text-xs text-gedaempft">
            Buchungen am Objekt gelten für die einzige Einheit „{s.einheitTitel}“, selbst genutzt an{" "}
            {s.selbstnutzung.selbstTage} von {s.selbstnutzung.jahrestage} Tagen: Ausgaben zählen anteilig für{" "}
            {s.selbstnutzung.tage}/{s.selbstnutzung.jahrestage} Tage, Einnahmen voll.
          </p>
        )}
        {s.selbstnutzung && !s.einheitTitel && (
          <p className="mt-3 text-xs text-gedaempft">
            Selbst genutzt an {s.selbstnutzung.selbstTage} von {s.selbstnutzung.jahrestage} Tagen: Ausgaben
            {s.grundsteuer?.gezaehlt ? " und Grundsteuer" : ""} zählen anteilig für {s.selbstnutzung.tage}/
            {s.selbstnutzung.jahrestage} Tage, Einnahmen voll.
          </p>
        )}
        {s.mitSelbstnutzung && (
          <p className="mt-3 text-xs text-gedaempft">
            Eine Einheit dieses Objekts wurde im Jahr selbst genutzt. Buchungen am Objekt sind nicht aufgeteilt – bitte
            den Anteil für die Steuererklärung selbst prüfen.
          </p>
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

/** Steuer-Report eines Jahres: Zusammenfassung je Bereich, Posten nach Kategorie, einzelne Buchungen mit Beleg. */
export function SteuerReportAnsicht({ report }: { report: SteuerReport }) {
  const bereiche = [...report.wohnungen, ...report.objekte];
  const ohneBeleg = report.buchungen.filter((b) => !b.beleg).length;
  if (bereiche.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <EigentuemerKopf report={report} />
        <p className="rounded-xl border border-dashed border-rand-stark px-5 py-6 text-sm text-gedaempft">
          Für {report.jahr} gibt es keine steuerrelevanten Buchungen und keine erfasste Grundsteuer für vermietete Zeiträume.
        </p>
        <SelbstGenutzt report={report} />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <EigentuemerKopf report={report} />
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
                      <span className="block text-xs font-normal text-gedaempft">
                        {b.einheitTitel ? `gilt für die einzige Einheit „${b.einheitTitel}“` : "nicht einer Einheit zugeordnet"}
                      </span>
                    </span>
                  )}
                  {b.anteilBasispunkte !== undefined && (
                    <span className="block text-xs font-normal text-gedaempft">Anteil {formatiereAnteil(b.anteilBasispunkte)}</span>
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
          erfasst ist. Selbst genutzte Zeiträume zählen nicht: Ausgaben und Grundsteuer einer Einheit zählen taggenau
          anteilig für die Tage ohne Selbstnutzung (Betrag × Tage / Tage des Jahres), Einnahmen voll; ebenso Buchungen
          am Objekt, wenn es nur eine Einheit hat. Keine
          Steuerberechnung (z. B. AfA) – die Zahlen sind eine Zusammenstellung für die Steuererklärung.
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
                  {b.beschreibung && <Klapptext text={b.beschreibung} className="text-gedaempft" />}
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
                  {b.betragVollCent !== b.betragCent && (
                    <span className="block text-xs font-normal text-gedaempft">
                      {b.anteilBasispunkte !== undefined ? `Anteil ${formatiereAnteil(b.anteilBasispunkte)} · ` : "anteilig "}von {euro(b.betragVollCent)}
                    </span>
                  )}
                </Zelle>
              </Zeile>
            ))}
          </TabellenRumpf>
        </Tabelle>
        )}
      </section>

      <SelbstGenutzt report={report} />
    </div>
  );
}

/**
 * Selbst genutzte Einheiten des Jahres (Pakete „Häuser“ und „steuer“): Posten der Hausgeldabrechnungen und
 * Ausgabe-Buchungen mit Kennzeichen nach § 35a EStG. Nur eine Liste der Beträge, keine Berechnung der Steuerermäßigung.
 */
function SelbstGenutzt({ report }: { report: SteuerReport }) {
  if (report.selbstgenutzt.length === 0) return null;
  return (
    <section aria-labelledby="report-selbst">
      <h2 id="report-selbst" className="mb-1 text-base font-semibold tracking-tight">
        Selbst genutzt: haushaltsnahe Dienstleistungen und Handwerkerleistungen (§ 35a EStG)
      </h2>
      <p className="mb-3 text-sm text-gedaempft">
        Posten der Hausgeldabrechnungen {report.jahr} und Ausgabe-Buchungen aus {report.jahr}, die als haushaltsnahe
        Dienstleistung oder Handwerkerleistung gekennzeichnet sind – gleich ob „steuerrelevant“. Die Beträge stehen voll da; bei gemischter Nutzung im Jahr ist der Anteil für die
        Steuererklärung selbst zu bestimmen. Keine Berechnung der Steuerermäßigung.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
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
