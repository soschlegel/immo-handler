// Eine Zeile der Jahresmappe als Karte (mobil zuerst): Datum und Art, Titel einzeilig, Ort, Kennzeichen, Verweise,
// Betrag rechts. Titel und Ort einzeilig gekürzt (voller Text im title); die Beschreibung einer Buchung (Freitext)
// über Klapptext. Paket „breitbild“: In breiten Karten stehen Kennzeichen und Verweise neben dem Titel statt darunter.
// Vermerke zur Sicht (Paket „sichten“) als Abzeichen.

import { einheitReiterHref } from "@/lib/einheit-reiter";
import { objektAbschnittHref } from "@/lib/objekt-reiter";
import { formatiereAnteil } from "@/lib/eigentum";
import { Download, FileText } from "lucide-react";
import type { ReactNode } from "react";
import { SteuerrelevantAbzeichen } from "@/components/finanzen/steuerrelevant-abzeichen";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Klapptext } from "@/components/ui/klapptext";
import { buttonKlassen } from "@/components/ui/button";
import { Verweis, ZeilenLink } from "@/components/ui/verweis";
import { cn } from "@/lib/cn";
import type { Sicht } from "@/lib/belege/jahr";
import { ABRECHNUNG_ART_TEXT, centText, DOKUMENT_KATEGORIE_TEXT } from "@/lib/belege/uebersicht";
import type { MappenAbrechnung, MappenBuchung, MappenDokument, MappenOrt } from "@/lib/belege/typen";
import { abrechnungVermerke, buchungVermerke, dokumentVermerke, type Vermerk } from "@/lib/belege/vermerke";
import { formatiereDatum } from "@/lib/datum";
import { ART_BEZEICHNUNG, KATEGORIE_BEZEICHNUNG } from "@/lib/finanzen";
import { STEUERERMAESSIGUNG_TEXT } from "@/lib/steuer-report";

function ortHref(o: MappenOrt): string {
  return o.wohnungId ? `/wohnungen/${o.wohnungId}` : `/wohnobjekte/${o.wohnobjektId}`;
}

function vermerkAbzeichen(v: Vermerk[]): ReactNode[] {
  return v.map((x) => (
    <Abzeichen key={`v-${x.text}`} ton={x.warnung ? "warnung" : "neutral"} title={x.erklaerung} className="whitespace-normal" data-vermerk>
      {x.text}
    </Abzeichen>
  ));
}

function Rahmen({
  datum,
  art,
  titel,
  freitext,
  href,
  ort,
  betrag,
  kennzeichen,
  verweise,
  eingerueckt,
}: {
  datum: Date;
  art: string;
  titel: string;
  /** Titel ist ein Freitext (Beschreibung): Klapptext statt einzeiliger Kürzung */
  freitext?: boolean;
  /** Der Eintrag hat eine eigene Seite: Die ganze Zeile führt dorthin, der Ort steht dann als Text da. */
  href?: string;
  ort: MappenOrt;
  betrag?: ReactNode;
  kennzeichen: ReactNode[];
  verweise: ReactNode[];
  eingerueckt?: boolean;
}) {
  return (
    <li
      data-linkzeile
      className={cn(
        eingerueckt ? "border-l-2 border-rand py-2.5 pr-4 pl-4 ml-4" : "px-4 py-3",
        "@5xl:grid @5xl:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_minmax(0,4fr)_7rem] @5xl:items-start @5xl:gap-x-6",
        // Sehr breit eine Zeile: Datum und Art, Titel, Ort, Kennzeichen, Verweise, Betrag
        "@7xl:grid-cols-[minmax(0,10fr)_minmax(0,4fr)_minmax(0,3fr)_7rem]",
        // Ausdruck: dichte Zeilen im Raster (globals.css, „Jahresmappe“)
        "mappen-zeile",
      )}
    >
      <div className="mappen-kopf flex items-start gap-3 @5xl:contents">
        <div className="mappen-titel min-w-0 flex-1 @7xl:grid @7xl:grid-cols-[20rem_minmax(0,1fr)_minmax(0,1fr)] @7xl:items-baseline @7xl:gap-x-6">
          <p className="flex flex-wrap gap-x-2 text-xs text-gedaempft">
            <span className="tabular-nums">{formatiereDatum(datum)}</span>
            <span>{art}</span>
          </p>
          {freitext ? (
            <Klapptext text={titel} className="font-medium" />
          ) : (
            <p className="truncate font-medium" title={titel}>
              {href ? <ZeilenLink href={href}>{titel}</ZeilenLink> : titel}
            </p>
          )}
          {href ? (
            <span className="block truncate text-xs text-gedaempft" title={ort.titel}>
              {ort.titel}
            </span>
          ) : (
            <Verweis kurz href={ortHref(ort)} className="text-xs" title={ort.titel}>{ort.titel}</Verweis>
          )}
        </div>
        {betrag && <div className="mappen-betrag shrink-0 text-right text-sm font-semibold tabular-nums @5xl:col-start-4 @5xl:row-start-1">{betrag}</div>}
      </div>
      {kennzeichen.length > 0 && <div className="mappen-kennzeichen mt-1.5 flex flex-wrap gap-1 @5xl:col-start-2 @5xl:row-start-1 @5xl:mt-0">{kennzeichen}</div>}
      {verweise.length > 0 && <div className="mappen-verweise mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm @5xl:col-start-3 @5xl:row-start-1 @5xl:mt-0">{verweise}</div>}
    </li>
  );
}

/** Paket „eigentuemer“: Anteil des gewählten Eigentümers am Ort (Betrag bleibt voll). */
function anteilAbzeichen(bp: number | undefined): ReactNode[] {
  return bp === undefined ? [] : [<Abzeichen key="anteil">Anteil {formatiereAnteil(bp)}</Abzeichen>];
}

export function BuchungZeile({ b, sicht }: { b: MappenBuchung; sicht: Sicht }) {
  const kennzeichen: ReactNode[] = anteilAbzeichen(b.anteilBasispunkte);
  kennzeichen.push(<SteuerrelevantAbzeichen key="s" relevant={b.steuerrelevant} />);
  if (b.steuerermaessigung) {
    kennzeichen.push(
      <Abzeichen key="35a" ton="akzent" title={STEUERERMAESSIGUNG_TEXT[b.steuerermaessigung]}>
        § 35a{b.lohnanteilCent != null ? ` · Lohn ${centText(b.lohnanteilCent)}` : ""}
      </Abzeichen>,
    );
  }
  if (b.ohneBeleg) kennzeichen.push(<Abzeichen key="b" ton="warnung">ohne Beleg</Abzeichen>);
  if (b.amObjekt) kennzeichen.push(<Abzeichen key="o">am Objekt</Abzeichen>);
  kennzeichen.push(...vermerkAbzeichen(buchungVermerke(b, sicht)));
  const verweise: ReactNode[] = [
    <Verweis key="ort" href={b.ort.wohnungId ? einheitReiterHref(b.ort.wohnungId, "geld") : objektAbschnittHref(b.ort.wohnobjektId!, "buchungen")} data-nicht-drucken>Buchungen am Ort</Verweis>,
  ];
  if (b.beleg) {
    verweise.push(
      <Verweis key="beleg" symbol={FileText} kurz href={`/dokumente/${b.beleg.id}`} title={b.beleg.titel}>Beleg: {b.beleg.titel}</Verweis>,
    );
  }
  return (
    <Rahmen
      datum={b.datum}
      art={`${ART_BEZEICHNUNG[b.art]} · ${KATEGORIE_BEZEICHNUNG[b.kategorie]}`}
      titel={b.beschreibung ?? KATEGORIE_BEZEICHNUNG[b.kategorie]}
      freitext={b.beschreibung !== null}
      ort={b.ort}
      betrag={<span className={b.art === "EINNAHME" ? "text-erfolg" : "text-fehler"}>{b.art === "EINNAHME" ? "+" : "−"}{centText(b.betragCent)}</span>}
      kennzeichen={kennzeichen}
      verweise={verweise}
    />
  );
}

export function DokumentZeile({ d, eingerueckt }: { d: MappenDokument; eingerueckt?: boolean }) {
  const kennzeichen: ReactNode[] = anteilAbzeichen(d.anteilBasispunkte);
  if (d.steuer35a) kennzeichen.push(<Abzeichen key="35a" ton="akzent">§ 35a</Abzeichen>);
  if (d.belegZu.length > 0) kennzeichen.push(<Abzeichen key="b">Beleg zu {d.belegZu.length === 1 ? "einer Buchung" : `${d.belegZu.length} Buchungen`}</Abzeichen>);
  if (d.ohneBelegdatum) {
    kennzeichen.push(
      <Abzeichen key="d" ton="warnung" title="Eingeordnet nach dem Tag des Hochladens">
        ohne Belegdatum
      </Abzeichen>,
    );
  }
  kennzeichen.push(...vermerkAbzeichen(dokumentVermerke(d)));
  return (
    <Rahmen
      datum={d.datum}
      art={DOKUMENT_KATEGORIE_TEXT[d.kategorie] ?? d.kategorie}
      titel={d.titel}
      href={`/dokumente/${d.id}`}
      ort={d.ort}
      kennzeichen={kennzeichen}
      eingerueckt={eingerueckt}
      verweise={[
        <a key="h" href={`/api/dokumente/${d.id}/datei?download`} aria-label={`${d.titel} herunterladen`} className={buttonKlassen("sekundaer", "klein")} download>
          <Download aria-hidden />
          Herunterladen
        </a>,
      ]}
    />
  );
}

export function AbrechnungZeile({ a, sicht, jahr }: { a: MappenAbrechnung; sicht: Sicht; jahr: number }) {
  const kennzeichen: ReactNode[] = anteilAbzeichen(a.anteilBasispunkte);
  if (a.posten35a.anzahl > 0) {
    kennzeichen.push(
      <Abzeichen key="35a" ton="akzent">
        § 35a-Posten {centText(a.posten35a.betragCent)} · Lohn {centText(a.posten35a.lohnanteilCent)}
      </Abzeichen>,
    );
  }
  if (a.ergebnisCent !== null) {
    kennzeichen.push(<Abzeichen key="e">{a.ergebnisCent >= 0 ? "Nachzahlung" : "Guthaben"} {centText(Math.abs(a.ergebnisCent))}</Abzeichen>);
  }
  kennzeichen.push(...vermerkAbzeichen(abrechnungVermerke(a, sicht, jahr)));
  const art = ABRECHNUNG_ART_TEXT[a.art] ?? a.art;
  return (
    <>
      <Rahmen
        datum={a.datum}
        art={`${art} · ${formatiereDatum(a.zeitraumVon)}–${formatiereDatum(a.zeitraumBis)}`}
        titel={`${art} ${a.jahr}`}
        href={`/abrechnungen/${a.id}`}
        ort={a.ort}
        betrag={a.gesamtCent !== null ? <span className="font-normal text-gedaempft">{centText(a.gesamtCent)}</span> : undefined}
        kennzeichen={kennzeichen}
        verweise={[]}
      />
      {a.dokumente.map((d) => (
        <DokumentZeile key={d.id} d={d} eingerueckt />
      ))}
    </>
  );
}
