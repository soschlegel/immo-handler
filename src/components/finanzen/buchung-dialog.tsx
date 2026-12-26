"use client";

// Dialog zum Anlegen oder Bearbeiten einer Buchung. Die Auswahl passt sich an: Kategorien je Art, Mietverhältnisse
// und Belege je Ort, „steuerrelevant“ folgt der Vorgabe der Kategorie, bis es von Hand geändert wird.
// § 35a (Paket „steuer“): Kennzeichen und Lohnanteil nur bei Ausgaben an einem Ort, der im Jahr des Datums selbst
// genutzt ist (oder wenn schon gesetzt) – nur dort erscheint es im Steuer-Report. Unabhängig von „steuerrelevant“.
// Geprüft wird alles noch einmal im Dienst.
// Paket „beleg“: Beleg wählen oder hochladen (`BelegFeld`); im Eingang steht die Datei fest.
// Paket „schnell“: Beim Anlegen steht das Datum auf heute; bei „Miete“ und „Nebenkosten-Vorauszahlung“ an einer Einheit
// ist das am Datum einzige laufende Mietverhältnis vorbelegt (änderbar), und eine „Miete“ in Höhe der Warmmiete
// bekommt einen Hinweis (kein Verbot).
// Paket „sperre2“: Bei einer gesperrten Buchung (`sperre`, Text aus dem gebündelten Laden der Liste) sind Art, Kategorie,
// Betrag, Datum, Mietverhältnis und „steuerrelevant“ ausgegraut; versteckte Felder tragen die gespeicherten Werte mit.
// Eine Verteilung mit abgelaufenem ersten Jahr ändert sich nur mit Haken (`verteilungsRueckfrage`).

import { useId, useState, type ReactNode } from "react";
import { mvAbschnittHref } from "@/lib/mietverhaeltnis-reiter";
import { zeigt } from "@/lib/ansicht/bereiche";
import { verteilungsRueckfrage } from "@/lib/buchung-sperre";
import { datumZuEingabe, heute } from "@/lib/datum";
import { leseEuro } from "@/lib/geld";
import { formularName } from "@/lib/formular/adresse";
import { usePersoenlich } from "@/components/ansicht/persoenlich";
import { STEUERERMAESSIGUNG_OPTIONEN } from "@/components/abrechnungen/felder";
import { FormularDialog, type FormularDialogProps } from "@/components/formular/formular-dialog";
import type { AuswahlOption } from "@/components/ui/auswahl";
import { Auswahl } from "@/components/ui/auswahl";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Meldung } from "@/components/ui/meldung";
import { Ortsauswahl } from "@/components/ui/ortsauswahl";
import { Verweis } from "@/components/ui/verweis";
import {
  ART_BEZEICHNUNG,
  BUCHUNGS_ARTEN,
  istBuchungsArt,
  istBuchungsKategorie,
  KATEGORIE_BEZEICHNUNG,
  kategorienFuerArt,
  steuerrelevantVorgabe,
  type BuchungsArt,
} from "@/lib/finanzen";
import { BelegFeld } from "./beleg-feld";
import {
  belegWahl,
  einzigesMietverhaeltnisAm,
  istWarmmiete,
  KATEGORIEN_MIT_MIETVERHAELTNIS,
  selbstGenutztAm,
  selbstGenutztImJahr,
  VERTEILUNG_OPTIONEN,
  type BuchungsOptionen,
} from "./felder";

interface Props {
  optionen: BuchungsOptionen;
  /** fester Ort (Bearbeiten, Seite einer Wohnung oder eines Wohnobjekts), z. B. „wohnung:abc“ */
  ortFest?: string;
  start: Record<string, string>;
  fehler: Record<string, string>;
  /** Anlegen (nicht Bearbeiten): Datum heute, Mietverhältnis vorbelegen */
  neu: boolean;
  /** Paket „beleg“: Dialog direkt am Beleg öffnen („Beleg hinzufügen“) */
  belegFokus?: boolean;
  /** Paket „beleg“: Beleg steht fest (Dateiname eines Eingangs-Eintrags) */
  belegFest?: string;
  /** unter dem festen Beleg, z. B. der Zuschnitt des Fotos (Paket „nacharbeit8“) */
  belegZusatz?: ReactNode;
  /** Paket „sperre2“: Grund und Weg, wenn die Buchung gebunden ist (Regel 3 in `src/lib/buchung-sperre.ts`) */
  sperre?: string;
}

function BuchungFelder({ optionen, ortFest, start, fehler, neu, belegFokus, belegFest, belegZusatz, sperre }: Props) {
  const basis = useId();
  // Paket „ansicht“: Das Feld „Mietverhältnis“ fehlt nur, solange auch keins eingetragen oder vorgeschlagen ist.
  const mitMietverhaeltnis = zeigt(usePersoenlich().ansicht, "mietverhaeltnisse");
  const [ort, setOrt] = useState(ortFest ?? start.ort ?? "");
  const [art, setArt] = useState<BuchungsArt>(istBuchungsArt(start.art) ? start.art : "EINNAHME");
  const [kategorie, setKategorie] = useState(start.kategorie ?? "");
  const [steuer, setSteuer] = useState<boolean | null>(start.steuerrelevant ? start.steuerrelevant === "ja" : null);
  const [datum, setDatum] = useState(start.datum ?? (neu ? datumZuEingabe(heute()) : ""));
  const [betrag, setBetrag] = useState(start.betrag ?? "");
  // null = nicht von Hand gewählt; dann gilt die Vorbelegung bzw. der Startwert.
  const [mvGewaehlt, setMvGewaehlt] = useState<string | null>(null);
  const [ermaessigung, setErmaessigung] = useState(start.steuerermaessigung ?? "");
  const [verteilung, setVerteilung] = useState(start.verteilungJahre ?? "");
  const [restBleibt, setRestBleibt] = useState(true);
  const fest = Boolean(sperre);
  /** Ausgegraut (ohne Namen, der Wert kommt aus `Fest`), solange die Buchung gesperrt ist. */
  const festProps = (name: string) => (fest ? { disabled: true } : { name });

  const kategorien: AuswahlOption[] = kategorienFuerArt(art).map((k) => ({ wert: k, text: KATEGORIE_BEZEICHNUNG[k] }));
  const kategoriePasst = kategorien.some((k) => k.wert === kategorie);
  const wohnungId = ort.startsWith("wohnung:") ? ort.slice("wohnung:".length) : null;
  const mvs = wohnungId ? optionen.mvs.filter((m) => m.wohnungId === wohnungId) : [];
  const mvVorschlag = neu && KATEGORIEN_MIT_MIETVERHAELTNIS.includes(kategorie) ? einzigesMietverhaeltnisAm(mvs, datum) : null;
  const mvId = mvGewaehlt ?? (start.mietverhaeltnisId || mvVorschlag?.id || "");
  const warmmiete = art === "EINNAHME" && kategorie === "MIETE" && istWarmmiete(leseEuro(betrag), mvs.find((m) => m.id === mvId));
  const belege = ort ? belegWahl(optionen, ort) : null;
  // Am Buchungsdatum selbst genutzt: zunächst nicht für die Vermietung (lässt sich anhaken).
  const vorgabe = selbstGenutztAm(optionen.selbstnutzung?.[ort], datum) ? false : istBuchungsKategorie(kategorie) ? steuerrelevantVorgabe(kategorie) : true;
  const steuerrelevant = steuer ?? vorgabe;
  const mit35a = art === "AUSGABE" && (Boolean(start.steuerermaessigung) || selbstGenutztImJahr(optionen.selbstnutzung?.[ort], datum));
  // § 82b: Ein angesetzter Rest bleibt nur bei derselben Zahl der Jahre und solange er angehakt ist.
  const instandhaltung = art === "AUSGABE" && kategorie === "INSTANDHALTUNG";
  const mitRest = instandhaltung && Boolean(start.restAnsetzenJahr) && verteilung !== "" && verteilung === start.verteilungJahre;
  const rest = mitRest && restBleibt ? start.restAnsetzenJahr : "";
  const zahlOder = (w: string | undefined) => (w ? Number(w) : null);
  const rueckfrage =
    neu || !start.datum || !instandhaltung
      ? null
      : verteilungsRueckfrage(
          { datum: new Date(`${start.datum}T00:00:00Z`), verteilungJahre: zahlOder(start.verteilungJahre), restAnsetzenJahr: zahlOder(start.restAnsetzenJahr) },
          { verteilungJahre: zahlOder(verteilung), restAnsetzenJahr: zahlOder(rest) },
          heute().getUTCFullYear(),
        );
  const feld = (name: string) => ({ id: `${basis}-${name}`, fehler: fehler[name] });

  return (
    <div className="felder-raster">
      {sperre && (
        <div className="sm:col-span-2" data-sperre-grund>
          <Meldung ton="hinweis">{sperre} Bis dahin sind die ausgegrauten Felder fest; Beschreibung und Beleg bleiben bearbeitbar.</Meldung>
        </div>
      )}
      {sperre &&
        ["art", "kategorie", "betrag", "datum", "mietverhaeltnisId", "steuerrelevant"].map((name) => <input key={name} type="hidden" name={name} value={start[name] ?? ""} />)}
      {ortFest ? (
        <input type="hidden" name="ort" value={ortFest} />
      ) : (
        <Formularfeld {...feld("ort")} beschriftung="Ort" pflicht className="sm:col-span-2">
          <Ortsauswahl name="ort" optionen={optionen.orte} value={ort} onWahl={(neu) => {
            setOrt(neu);
            setMvGewaehlt(null);
          }} />
        </Formularfeld>
      )}
      <fieldset className="flex flex-col gap-1.5 sm:col-span-2">
        <legend className="mb-1.5 text-sm font-medium">Art</legend>
        <div className="flex flex-wrap gap-4">
          {BUCHUNGS_ARTEN.map((a) => (
            <label key={a} className="inline-flex items-center gap-2 text-sm">
              <input
                type="radio"
                {...festProps("art")}
                value={a}
                checked={art === a}
                onChange={() => setArt(a)}
                className="size-4 accent-akzent"
              />
              {ART_BEZEICHNUNG[a]}
            </label>
          ))}
        </div>
        {fehler.art && (
          <p role="alert" className="text-xs font-medium text-fehler">
            {fehler.art}
          </p>
        )}
      </fieldset>
      <Formularfeld {...feld("kategorie")} beschriftung="Kategorie" pflicht>
        <Auswahl
          {...festProps("kategorie")}
          optionen={kategorien}
          leer="Bitte wählen"
          value={kategoriePasst ? kategorie : ""}
          onChange={(e) => setKategorie(e.target.value)}
        />
      </Formularfeld>
      <Formularfeld {...feld("betrag")} beschriftung="Betrag" pflicht hinweis="immer positiv; die Richtung steht in „Art“">
        <Eingabefeld {...festProps("betrag")} inputMode="decimal" autoComplete="off" placeholder="0,00" value={betrag} onChange={(e) => setBetrag(e.target.value)} />
      </Formularfeld>
      <Formularfeld {...feld("datum")} beschriftung="Datum" pflicht>
        <Eingabefeld type="date" {...festProps("datum")} value={datum} onChange={(e) => setDatum(e.target.value)} />
      </Formularfeld>
      <Formularfeld {...feld("beschreibung")} beschriftung="Beschreibung">
        <Eingabefeld name="beschreibung" autoComplete="off" defaultValue={start.beschreibung} />
      </Formularfeld>
      {wohnungId && (mitMietverhaeltnis || mvId) && (
        <Formularfeld {...feld("mietverhaeltnisId")} beschriftung="Mietverhältnis" className="sm:col-span-2">
          <Auswahl
            {...festProps("mietverhaeltnisId")}
            optionen={mvs.map((m) => ({ wert: m.id, text: m.text }))}
            leer={mvs.length ? "keines" : "keine Mietverhältnisse"}
            value={mvs.some((m) => m.id === mvId) ? mvId : ""}
            onChange={(e) => setMvGewaehlt(e.target.value)}
          />
        </Formularfeld>
      )}
      {warmmiete && (
        <p role="status" className="rounded-lg border border-akzent/20 bg-akzent-weich px-3.5 py-2.5 text-sm text-akzent-weich-text sm:col-span-2">
          Das ist die Warmmiete. Bitte über{" "}
          <Verweis imText href={mvAbschnittHref(mvId, "mietkonto")}>„Mietzahlung erfassen“ am Mietverhältnis</Verweis>{" "}
          eintragen: Die App teilt die Zahlung dann in Miete und Nebenkosten-Vorauszahlung, sonst stimmen Abrechnung und
          Steuer-Report nicht.
        </p>
      )}
      <BelegFeld
        id={basis}
        belege={belege}
        jahr={/^\d{4}-/.test(datum) ? Number(datum.slice(0, 4)) : undefined}
        ortSchluessel={ort}
        startId={start.dokumentId}
        fehler={fehler}
        fokus={belegFokus}
        festeDatei={belegFest}
        zusatz={belegZusatz}
      />
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        {!fest && <input type="hidden" name="steuerrelevant" value={steuerrelevant ? "ja" : "nein"} />}
        <label className="flex items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={steuerrelevant}
            disabled={fest}
            onChange={(e) => setSteuer(e.target.checked)}
            className="mt-0.5 size-4 shrink-0 accent-akzent"
          />
          <span>
            <span className="font-medium">Steuerrelevant</span>
            <span className="mt-0.5 block text-xs text-gedaempft">
              Zählt im Steuer-Report für die Vermietung (bei Selbstnutzung im Jahr nur anteilig). Vorgabe: bei
              Selbstnutzung am Datum nein, Tilgung nein, alles andere ja (auch Nebenkosten-Vorauszahlungen).
            </span>
          </span>
        </label>
        {fehler.steuerrelevant && (
          <p role="alert" className="text-xs font-medium text-fehler">
            {fehler.steuerrelevant}
          </p>
        )}
      </div>
      {/* Paket „steuer“: § 82b EStDV – nur Instandhaltung; der angesetzte Rest kommt aus dem Steuer-Report und bleibt. */}
      {instandhaltung ? (
        <Formularfeld
          {...feld("verteilungJahre")}
          beschriftung="Steuerlich verteilen (§ 82b EStDV)"
          hinweis="Größeren Erhaltungsaufwand gleichmäßig auf 2 bis 5 Jahre verteilen; das Jahr der Zahlung ist das erste. Überschlag, keine Steuerberatung."
        >
          <Auswahl name="verteilungJahre" optionen={VERTEILUNG_OPTIONEN} leer="nicht verteilen" value={verteilung} onChange={(e) => setVerteilung(e.target.value)} />
        </Formularfeld>
      ) : (
        <input type="hidden" name="verteilungJahre" value="" />
      )}
      <input type="hidden" name="restAnsetzenJahr" value={rest} />
      {mitRest && (
        <label className="flex items-start gap-2.5 self-center text-sm">
          <input type="checkbox" checked={restBleibt} onChange={(e) => setRestBleibt(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-akzent" />
          <span className="font-medium">Rest der Verteilung in {start.restAnsetzenJahr} angesetzt</span>
        </label>
      )}
      {rueckfrage && (
        <div className="flex flex-col gap-2 rounded-lg border border-warnung/40 bg-warnung-weich px-3.5 py-3 text-sm sm:col-span-2" data-verteilung-rueckfrage>
          <p className="text-warnung">
            {rueckfrage}
            {start.restAnsetzenJahr && verteilung !== "" && !mitRest && ` Der in ${start.restAnsetzenJahr} angesetzte Rest entfällt.`}
          </p>
          <label className="flex items-start gap-2.5">
            <input type="checkbox" name="verteilungBestaetigt" value="ja" className="mt-0.5 size-4 shrink-0 accent-akzent" />
            <span className="font-medium">Verteilung trotzdem ändern</span>
          </label>
        </div>
      )}
      {mit35a ? (
        <>
          <Formularfeld
            {...feld("steuerermaessigung")}
            beschriftung="§ 35a EStG (selbst genutzt)"
            hinweis="Handwerkerleistung oder haushaltsnahe Dienstleistung für die eigene Steuererklärung; unabhängig von „steuerrelevant“."
          >
            <Auswahl
              name="steuerermaessigung"
              optionen={STEUERERMAESSIGUNG_OPTIONEN}
              leer="keine"
              value={ermaessigung}
              onChange={(e) => setErmaessigung(e.target.value)}
            />
          </Formularfeld>
          {ermaessigung ? (
            <Formularfeld {...feld("lohnanteil")} beschriftung="davon Lohnanteil" hinweis="Arbeits-, Maschinen- und Fahrtkosten laut Rechnung, ohne Material">
              <Eingabefeld name="lohnanteil" inputMode="decimal" autoComplete="off" placeholder="0,00" defaultValue={start.lohnanteil} />
            </Formularfeld>
          ) : (
            <input type="hidden" name="lohnanteil" value="" />
          )}
        </>
      ) : (
        <>
          <input type="hidden" name="steuerermaessigung" value="" />
          <input type="hidden" name="lohnanteil" value="" />
        </>
      )}
    </div>
  );
}

/** Knopf zum Anlegen oder Bearbeiten einer Buchung (Detailfeld). */
export function BuchungDialog({
  optionen,
  ortFest,
  werte = {},
  belegFokus,
  belegFest,
  belegZusatz,
  neu,
  sperre,
  ...props
}: Omit<FormularDialogProps, "zusatz" | "felder" | "werte"> & {
  optionen: BuchungsOptionen;
  ortFest?: string;
  werte?: Record<string, string>;
  belegFokus?: boolean;
  belegFest?: string;
  /** unter dem festen Beleg, z. B. der Zuschnitt des Fotos (Paket „nacharbeit8“) */
  belegZusatz?: ReactNode;
  /** Anlegen statt Bearbeiten; Vorgabe: ohne versteckte `id` */
  neu?: boolean;
  /** Paket „sperre2“: Grund und Weg einer gesperrten Buchung (graut die gebundenen Felder aus) */
  sperre?: string;
}) {
  return (
    <FormularDialog
      adresse={formularName(belegFokus ? "beleg" : "buchung", props.versteckt?.id)}
      // Ort, Art, Kategorie, Betrag, Datum, Beschreibung, Mietverhältnis, Beleg, steuerrelevant, Verteilung, § 35a, Lohnanteil
      feldzahl={12}
      {...props}
      felder={[]}
      werte={werte}
      zusatz={(fehler, start) => (
        <BuchungFelder
          optionen={optionen}
          ortFest={ortFest}
          start={start}
          fehler={fehler}
          neu={neu ?? !props.versteckt?.id}
          belegFokus={belegFokus}
          belegFest={belegFest}
          belegZusatz={belegZusatz}
          sperre={sperre}
        />
      )}
    />
  );
}
