import { FileText, Wallet } from "lucide-react";
import Link from "next/link";
import { aendereBuchungAktion, loescheBuchungAktion } from "@/app/(app)/finanzen/aktionen";
import { LoeschenDialog } from "@/components/formular/formular-dialog";
import { GesperrtKnopf } from "@/components/formular/gesperrt-knopf";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Klapptext } from "@/components/ui/klapptext";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { cn } from "@/lib/cn";
import { formatiereDatum } from "@/lib/datum";
import { ART_BEZEICHNUNG, KATEGORIE_BEZEICHNUNG, type BuchungsArt, type BuchungsKategorie } from "@/lib/finanzen";
import { formatiereEuro } from "@/lib/geld";
import { STEUERERMAESSIGUNG_TEXT, type Steuerermaessigung } from "@/lib/steuer-report";
import { BuchungDialog } from "./buchung-dialog";
import { buchungWerte, ortHref, ortText, type BuchungsOptionen } from "./felder";
import { istOhneBeleg } from "@/lib/belege/ohne-beleg";
import { LeererZustand } from "@/components/ui/leerer-zustand";

export interface BuchungsZeile {
  id: string;
  version: number;
  art: BuchungsArt;
  kategorie: BuchungsKategorie;
  betragCent: number;
  datum: Date;
  beschreibung: string | null;
  steuerrelevant: boolean;
  /** § 35a (Paket „steuer“) */
  steuerermaessigung?: Steuerermaessigung | null;
  lohnanteilCent?: number | null;
  /** § 82b EStDV (Paket „steuer“) */
  verteilungJahre?: number | null;
  restAnsetzenJahr?: number | null;
  wohnobjektId: string | null;
  wohnungId: string | null;
  mietverhaeltnisId: string | null;
  dokumentId: string | null;
  wohnobjekt: { name: string } | null;
  wohnung: { bezeichnung: string; wohnobjekt: { name: string } } | null;
  mietverhaeltnis: { mieter: { name: string }[] } | null;
  dokument: { id: string; titel: string } | null;
}

export interface Summen {
  einnahmenCent: number;
  ausgabenCent: number;
  saldoCent: number;
}

/** Nur die Optionen, die zum Ort einer vorhandenen Buchung passen (kleinere Seite). */
function optionenFuer(o: BuchungsOptionen, ort: string): BuchungsOptionen {
  const wohnungId = ort.startsWith("wohnung:") ? ort.slice(8) : null;
  return {
    orte: o.orte.filter((x) => x.wert === ort),
    mvs: o.mvs.filter((m) => m.wohnungId === wohnungId),
    belege: o.belege.filter((b) => b.orte.includes(ort)),
    selbstnutzung: o.selbstnutzung?.[ort] ? { [ort]: o.selbstnutzung[ort] } : {},
  };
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
 * `sperren` (Paket „sperre“, gebündelt je Seite über `buchungsSperrenFuer`): statt „Löschen“ ein Schloss mit Grund, im
 * Bearbeiten-Dialog sind die gesperrten Felder ausgegraut. `hinweise` (Paket „sperre2“, `herkunftHinweiseFuer`): Satz für
 * die Rückfrage beim Löschen, welche Posten ihre Herkunft verlieren.
 */
export function BuchungsListe({
  buchungen,
  optionen,
  schreiben,
  loeschen,
  sperren = {},
  hinweise = {},
  mitOrt = false,
}: {
  buchungen: BuchungsZeile[];
  optionen: BuchungsOptionen | null;
  schreiben: boolean;
  loeschen: boolean;
  sperren?: Record<string, { meldung: string; href: string | null }>;
  hinweise?: Record<string, string>;
  mitOrt?: boolean;
}) {
  if (buchungen.length === 0) {
    return (
      <LeererZustand kompakt icon={Wallet} titel="Keine Buchungen." />
    );
  }
  return (
    <Tabelle>
      <TabellenKopf>
        <tr>
          <KopfZelle className="hidden w-28 sm:table-cell">Datum</KopfZelle>
          <KopfZelle>Buchung</KopfZelle>
          {mitOrt && <KopfZelle className="hidden lg:table-cell">Ort</KopfZelle>}
          <KopfZelle rechts>Betrag</KopfZelle>
          {(schreiben || loeschen) && (
            <KopfZelle className="w-0">
              <span className="sr-only">Aktionen</span>
            </KopfZelle>
          )}
        </tr>
      </TabellenKopf>
      <TabellenRumpf>
        {buchungen.map((b) => {
          const ort = b.wohnungId ? `wohnung:${b.wohnungId}` : `wohnobjekt:${b.wohnobjektId}`;
          const titel = `${KATEGORIE_BEZEICHNUNG[b.kategorie]} vom ${formatiereDatum(b.datum)}`;
          return (
            <Zeile key={b.id}>
              <Zelle className="hidden align-top text-gedaempft tabular-nums sm:table-cell">{formatiereDatum(b.datum)}</Zelle>
              <Zelle className="w-full max-w-0 align-top sm:max-w-none">
                <span className="block font-medium">
                  {KATEGORIE_BEZEICHNUNG[b.kategorie]}
                  {!b.steuerrelevant && (
                    <Abzeichen className="ml-2 align-middle" title="Zählt nicht im Steuer-Report">
                      nicht steuerrelevant
                    </Abzeichen>
                  )}
                  {b.steuerermaessigung && (
                    <Abzeichen
                      ton="akzent"
                      className="ml-2 align-middle"
                      title={`§ 35a EStG: ${STEUERERMAESSIGUNG_TEXT[b.steuerermaessigung]}${b.lohnanteilCent != null ? `, Lohnanteil ${formatiereEuro(b.lohnanteilCent)}` : ""}`}
                    >
                      § 35a
                    </Abzeichen>
                  )}
                  {b.verteilungJahre && (
                    <Abzeichen
                      className="ml-2 align-middle"
                      title={`Steuerlich verteilt auf ${b.verteilungJahre} Jahre (§ 82b EStDV)${b.restAnsetzenJahr ? `, Rest angesetzt in ${b.restAnsetzenJahr}` : ""}`}
                    >
                      verteilt auf {b.verteilungJahre} Jahre
                    </Abzeichen>
                  )}
                </span>
                {b.beschreibung && <Klapptext text={b.beschreibung} className="text-gedaempft" />}
                <span className="block text-xs text-gedaempft sm:hidden">{formatiereDatum(b.datum)}</span>
                {mitOrt && (
                  <Link href={ortHref(b)} className={cn("block text-xs text-gedaempft underline-offset-4 hover:underline", "lg:hidden")}>
                    {ortText(b)}
                  </Link>
                )}
                {b.mietverhaeltnis && (
                  <span className="block text-xs text-gedaempft">Mieter: {b.mietverhaeltnis.mieter.map((m) => m.name).join(", ")}</span>
                )}
                {/* Paket „beleg“: Ausgabe ohne Beleg (Regel der Jahresmappe) → Dialog direkt am Beleg öffnen */}
                {!b.dokument && schreiben && optionen && istOhneBeleg({ art: b.art, hatBeleg: b.dokumentId !== null }) && (
                  <div className="mt-1">
                    <BuchungDialog
                      knopf="Beleg hinzufügen"
                      knopfVariante="geist"
                      icon="plus"
                      titel="Beleg hinzufügen"
                      beschreibung={`${titel} · ${ortText(b)}`}
                      aktion={aendereBuchungAktion}
                      optionen={optionenFuer(optionen, ort)}
                      ortFest={ort}
                      werte={buchungWerte(b)}
                      sperre={sperren[b.id]?.meldung}
                      versteckt={{ id: b.id, baseVersion: String(b.version) }}
                      belegFokus
                    />
                  </div>
                )}
                {b.dokument && (
                  <Link
                    href={`/dokumente/${b.dokument.id}`}
                    className="mt-0.5 inline-flex max-w-full items-center gap-1 text-xs text-akzent underline-offset-4 hover:underline"
                  >
                    <FileText className="size-3.5 shrink-0" aria-hidden />
                    <span className="truncate">{b.dokument.titel}</span>
                  </Link>
                )}
              </Zelle>
              {mitOrt && (
                <Zelle className="hidden align-top text-gedaempft lg:table-cell">
                  <Link href={ortHref(b)} className="underline-offset-4 hover:underline">
                    {ortText(b)}
                  </Link>
                </Zelle>
              )}
              <Zelle rechts className={cn("align-top font-medium whitespace-nowrap", b.art === "EINNAHME" ? "text-erfolg" : "text-text")}>
                <span className="sr-only">{ART_BEZEICHNUNG[b.art]}: </span>
                {b.art === "AUSGABE" ? "−" : "+"}
                {formatiereEuro(b.betragCent)}
              </Zelle>
              {(schreiben || loeschen) && (
                <Zelle className="pr-1 pl-0 align-top sm:px-2">
                  <div className="-my-1 flex flex-col items-end sm:flex-row sm:justify-end">
                    {schreiben && optionen && (
                      <BuchungDialog
                        knopf={`${titel} bearbeiten`}
                        knopfVariante="geist"
                        icon="stift"
                        nurIcon
                        titel="Buchung bearbeiten"
                        beschreibung={ortText(b)}
                        aktion={aendereBuchungAktion}
                        optionen={optionenFuer(optionen, ort)}
                        ortFest={ort}
                        werte={buchungWerte(b)}
                        sperre={sperren[b.id]?.meldung}
                        versteckt={{ id: b.id, baseVersion: String(b.version) }}
                      />
                    )}
                    {loeschen && sperren[b.id] && (
                      <GesperrtKnopf
                        knopf={`${titel} löschen`}
                        nurIcon
                        variante="geist"
                        titel="Buchung lässt sich nicht löschen"
                        meldung={sperren[b.id].meldung}
                        zusatz="Beschreibung und Beleg lassen sich weiter bearbeiten."
                        href={sperren[b.id].href}
                      />
                    )}
                    {loeschen && !sperren[b.id] && (
                      <LoeschenDialog
                        knopf={`${titel} löschen`}
                        nurIcon
                        was="Buchung"
                        aktion={loescheBuchungAktion}
                        id={b.id}
                        text={`${titel} über ${formatiereEuro(b.betragCent)} wird gelöscht.${hinweise[b.id] ? ` ${hinweise[b.id]}` : ""} Das lässt sich nicht rückgängig machen.`}
                      />
                    )}
                  </div>
                </Zelle>
              )}
            </Zeile>
          );
        })}
      </TabellenRumpf>
    </Tabelle>
  );
}
