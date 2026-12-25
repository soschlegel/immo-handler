import { FileText, Wallet } from "lucide-react";
import Link from "next/link";
import { aendereBuchungAktion, loescheBuchungAktion } from "@/app/(app)/finanzen/aktionen";
import { LoeschenDialog } from "@/components/formular/formular-dialog";
import { GesperrtKnopf } from "@/components/formular/gesperrt-knopf";
import { Abzeichen } from "@/components/ui/abzeichen";
import { OrtName } from "@/components/ui/ort-name";
import { Klapptext } from "@/components/ui/klapptext";
import { KlappTabelle } from "@/components/ui/klapp-tabelle";
import { AKTIONS_ZELLE, KARTE_OFFEN, KARTE_UNTEN, KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, WEITERE_ZEILEN, Zeile, Zelle } from "@/components/ui/tabelle";
import { ZeilenAktionen } from "@/components/ui/zeilen-aktionen";
import { cn } from "@/lib/cn";
import { formatiereDatum } from "@/lib/datum";
import { ART_BEZEICHNUNG, KATEGORIE_BEZEICHNUNG, type BuchungsArt, type BuchungsKategorie } from "@/lib/finanzen";
import { formatiereEuro } from "@/lib/geld";
import { kuerze } from "@/lib/kurzliste";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import { STEUERERMAESSIGUNG_TEXT, type Steuerermaessigung } from "@/lib/steuer-report";
import { BuchungDialog } from "./buchung-dialog";
import { SteuerrelevantAbzeichen } from "./steuerrelevant-abzeichen";
import { buchungWerte, ortHref, ortTeile, ortText, type BuchungsOptionen } from "./felder";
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
    weitereBelege: o.weitereBelege,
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

/** Spalten, die erst eine breite Tabelle zeigt (ab 80 rem); darunter stehen die Angaben unter dem Titel der Buchung. */
const NUR_BREIT = "hidden align-top @7xl:table-cell";
const NUR_SCHMAL = "@7xl:hidden";

function SteuerAbzeichen({ b }: { b: BuchungsZeile }) {
  return (
    <>
      <SteuerrelevantAbzeichen relevant={b.steuerrelevant} />
      {b.steuerermaessigung && (
        <Abzeichen
          ton="akzent"
          title={`§ 35a EStG: ${STEUERERMAESSIGUNG_TEXT[b.steuerermaessigung]}${b.lohnanteilCent != null ? `, Lohnanteil ${formatiereEuro(b.lohnanteilCent)}` : ""}`}
        >
          § 35a
        </Abzeichen>
      )}
      {b.verteilungJahre && (
        <Abzeichen
          title={`Steuerlich verteilt auf ${b.verteilungJahre} Jahre (§ 82b EStDV)${b.restAnsetzenJahr ? `, Rest angesetzt in ${b.restAnsetzenJahr}` : ""}`}
        >
          verteilt auf {b.verteilungJahre} Jahre
        </Abzeichen>
      )}
    </>
  );
}

/**
 * Buchungen als Tabelle; auf schmalen Bildschirmen gestapelt. `mitOrt` zeigt den Ort (Listen über alle Orte).
 * In breiten Tabellen haben Beschreibung, Mieter, Beleg und Steuer eigene Spalten (Paket „breitbild2“).
 * `sperren` (Paket „sperre“, gebündelt je Seite über `buchungsSperrenFuer`): statt „Löschen“ ein Schloss mit Grund, im
 * Bearbeiten-Dialog sind die gesperrten Felder ausgegraut. `hinweise` (Paket „sperre2“, `herkunftHinweiseFuer`): Satz für
 * die Rückfrage beim Löschen, welche Posten ihre Herkunft verlieren. `grenze` (Paket „breitbild2“): nur die ersten Zeilen
 * offen, der Rest klappt auf; `id` macht den eingeklappten Teil auf der Seite eindeutig.
 */
export function BuchungsListe({
  buchungen,
  optionen,
  schreiben,
  loeschen,
  sperren = {},
  hinweise = {},
  mitOrt = false,
  grenze,
  id = "buchungen",
}: {
  buchungen: BuchungsZeile[];
  optionen: BuchungsOptionen | null;
  schreiben: boolean;
  loeschen: boolean;
  sperren?: Record<string, { meldung: string; href: string | null }>;
  hinweise?: Record<string, string>;
  mitOrt?: boolean;
  grenze?: number;
  id?: string;
}) {
  if (buchungen.length === 0) {
    return (
      <LeererZustand kompakt icon={Wallet} titel="Keine Buchungen." />
    );
  }
  const mitMieter = buchungen.some((b) => b.mietverhaeltnis);
  const { sichtbar, weitere } = kuerze(buchungen.length, grenze);
  const rumpfId = `${id}-weitere`;
  const zeilen = buchungen.map((b) => {
    const ort = b.wohnungId ? `wohnung:${b.wohnungId}` : `wohnobjekt:${b.wohnobjektId}`;
    const titel = `${KATEGORIE_BEZEICHNUNG[b.kategorie]} vom ${formatiereDatum(b.datum)}`;
    const mieter = b.mietverhaeltnis?.mieter.map((m) => m.name).join(", ");
    const eigene = schreiben && optionen ? optionenFuer(optionen, ort) : null;
    // Paket „beleg“: Ausgabe ohne Beleg (Regel der Jahresmappe) → Dialog direkt am Beleg öffnen
    const belegKnopf = !b.dokument && eigene && istOhneBeleg({ art: b.art, hatBeleg: b.dokumentId !== null }) && (
      <BuchungDialog
        knopf="Beleg hinzufügen"
        knopfVariante="geist"
        icon="plus"
        titel="Beleg hinzufügen"
        beschreibung={`${titel} · ${ortText(b)}`}
        aktion={aendereBuchungAktion}
        optionen={eigene}
        ortFest={ort}
        werte={buchungWerte(b)}
        sperre={sperren[b.id]?.meldung}
        versteckt={{ id: b.id, baseVersion: String(b.version) }}
        belegFokus
      />
    );
    const belegLink = b.dokument && (
      <Link
        href={`/dokumente/${b.dokument.id}`}
        className="mt-0.5 inline-flex max-w-full items-center gap-1 text-xs text-akzent underline-offset-4 hover:underline @7xl:max-w-72"
      >
        <FileText className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">{b.dokument.titel}</span>
      </Link>
    );
    return (
      <Zeile key={b.id}>
        <Zelle className={cn(spalte("buchungen", "datum"), "align-top text-gedaempft tabular-nums")}>{formatiereDatum(b.datum)}</Zelle>
        <Zelle className={cn(KARTE_OFFEN, "w-full max-w-0 align-top @4xl:w-auto @4xl:max-w-none")}>
          <span className="block font-medium @7xl:whitespace-nowrap">
            {KATEGORIE_BEZEICHNUNG[b.kategorie]}
          </span>
          <div className={cn(NUR_SCHMAL, KARTE_UNTEN)}>
            {b.beschreibung && <Klapptext text={b.beschreibung} className="text-gedaempft" />}
            <span className={cn(stattSpalte("buchungen", "datum"), "block text-xs text-gedaempft")}>{formatiereDatum(b.datum)}</span>
            {mitOrt && (
              <Link href={ortHref(b)} className={cn(stattSpalte("buchungen", "ort"), "block text-xs text-gedaempft underline-offset-4 hover:underline")}>
                <OrtName {...ortTeile(b)} />
              </Link>
            )}
            {mieter && <span className="block text-xs text-gedaempft">Mieter: {mieter}</span>}
            <span className="mt-1 flex flex-wrap gap-1">
              <SteuerAbzeichen b={b} />
            </span>
            {belegKnopf && <div className="mt-1 -ml-3 whitespace-nowrap">{belegKnopf}</div>}
            {belegLink}
          </div>
        </Zelle>
        <Zelle className={NUR_BREIT}>{b.beschreibung && <Klapptext text={b.beschreibung} className="max-w-[60ch] text-gedaempft" />}</Zelle>
        {mitOrt && (
          <Zelle className={cn(spalte("buchungen", "ort"), "align-top text-gedaempft")}>
            <Link href={ortHref(b)} className="underline-offset-4 hover:underline">
              {ortText(b)}
            </Link>
          </Zelle>
        )}
        {mitMieter && <Zelle className={cn(NUR_BREIT, "text-gedaempft")}>{mieter}</Zelle>}
        <Zelle className={NUR_BREIT}>
          {belegKnopf && <div className="-my-1.5 -ml-3 whitespace-nowrap">{belegKnopf}</div>}
          {belegLink}
        </Zelle>
        <Zelle className={NUR_BREIT}>
          <span className="flex flex-wrap gap-1">
            <SteuerAbzeichen b={b} />
          </span>
        </Zelle>
        <Zelle rechts className={cn("align-top font-medium whitespace-nowrap", b.art === "EINNAHME" ? "text-erfolg" : "text-text")}>
          <span className="sr-only">{ART_BEZEICHNUNG[b.art]}: </span>
          {b.art === "AUSGABE" ? "−" : "+"}
          {formatiereEuro(b.betragCent)}
        </Zelle>
        {(schreiben || loeschen) && (
          <Zelle className={AKTIONS_ZELLE}>
            <ZeilenAktionen name={titel}>
              {eigene && (
                <BuchungDialog
                  knopf={`${titel} bearbeiten`}
                  knopfVariante="geist"
                  icon="stift"
                  nurIcon
                  titel="Buchung bearbeiten"
                  beschreibung={ortText(b)}
                  aktion={aendereBuchungAktion}
                  optionen={eigene}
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
            </ZeilenAktionen>
          </Zelle>
        )}
      </Zeile>
    );
  });
  const tabelle = (
    <Tabelle karten>
      <TabellenKopf>
        <tr>
          <KopfZelle className={cn(spalte("buchungen", "datum"), "w-28")}>Datum</KopfZelle>
          <KopfZelle>Buchung</KopfZelle>
          <KopfZelle className={NUR_BREIT}>Beschreibung</KopfZelle>
          {mitOrt && <KopfZelle className={spalte("buchungen", "ort")}>Ort</KopfZelle>}
          {mitMieter && <KopfZelle className={NUR_BREIT}>Mieter</KopfZelle>}
          <KopfZelle className={NUR_BREIT}>Beleg</KopfZelle>
          <KopfZelle className={NUR_BREIT}>Steuer</KopfZelle>
          <KopfZelle rechts>Betrag</KopfZelle>
          {(schreiben || loeschen) && (
            <KopfZelle className="w-0">
              <span className="sr-only">Aktionen</span>
            </KopfZelle>
          )}
        </tr>
      </TabellenKopf>
      <TabellenRumpf>
        {zeilen.slice(0, sichtbar)}
      </TabellenRumpf>
      {weitere > 0 && (
        <TabellenRumpf id={rumpfId} className={WEITERE_ZEILEN}>
          {zeilen.slice(sichtbar)}
        </TabellenRumpf>
      )}
    </Tabelle>
  );
  if (weitere === 0) return tabelle;
  return (
    <KlappTabelle rumpfId={rumpfId} weitere={weitere}>
      {tabelle}
    </KlappTabelle>
  );
}
