// Bereich „Mietkonto“ am Mietverhältnis (Paket „mietkonto“): Saldo groß, darunter die Monate (neueste zuerst; Offenes und
// die letzten drei stehen offen da, der Rest klappt auf, Regel in src/lib/mietkonto/sicht.ts) als Karten mit Soll, Gezahlt, Offen, Fälligkeit und Zustand, dazu Monats-Anpassungen, „Konto führen
// ab …“, die Freigabe für den Mieterbereich und die letzten Zahlungen. Server-Komponente. Paket „breitbild“: schmal je
// Monat eine Karte, ab mittlerer Breite des Bereichs eine Zeile je Monat (dasselbe Markup), breit Saldo und Zahlungen
// neben den Monaten.

import Link from "next/link";
import {
  aendereMonatsAnpassungAktion,
  legeMonatsAnpassungAnAktion,
  loescheMonatsAnpassungAktion,
  ordneMietbuchungenZuAktion,
  setzeMietkontoFuerMieterAktion,
} from "@/app/(app)/mietverhaeltnisse/mietkonto-aktionen";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteInhalt } from "@/components/ui/karte";
import { KlappListe } from "@/components/ui/klapp-liste";
import { Meldung } from "@/components/ui/meldung";
import { cn } from "@/lib/cn";
import { formatiereDatum } from "@/lib/datum";
import { KATEGORIE_BEZEICHNUNG } from "@/lib/finanzen";
import { centZuEingabe, euroText } from "@/lib/geld";
import { aeltereText, inSeiten, mengeText, SICHTBARE_ZAHLUNGEN, teilePosten } from "@/lib/mietkonto/sicht";
import { monatText } from "@/lib/mietkonto/stufen";
import type { holeMietkonto } from "@/server/dienste/mietkonto";
import { ANPASSUNG_FELDER } from "./felder";
import { KontoAbDialog } from "./konto-ab-dialog";
import { kontoAbSatz, postenTitel, saldoAnzeige, zustandAnzeige } from "./texte";

/** So viele der neuesten Zahlungen zeigt der Bereich aufgeklappt; alle stehen unter „Alle Buchungen der Einheit“. */
const ZAHLUNGEN_HOECHSTENS = 5;

/** Zeile eines Monats: ohne eigene Fälligkeits-Spalte steht die Fälligkeit unter dem Monat. */
const MONATS_ZEILE =
  "@lg:grid @lg:items-center @lg:gap-x-3 @lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(5rem,1fr))_minmax(6.5rem,auto)] @3xl:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_repeat(3,minmax(5rem,1fr))_minmax(6.5rem,auto)]";

/** Die aufgeklappten Monate stehen in einem eigenen Rahmen unter der Zusammenfassung. */
const MONATS_LISTE =
  "mt-1 flex flex-col gap-2 @lg:gap-0 @lg:divide-y @lg:divide-rand @lg:overflow-hidden @lg:rounded-xl @lg:border @lg:border-rand @lg:bg-flaeche @lg:shadow-karte";

type Daten = Awaited<ReturnType<typeof holeMietkonto>>;
type Posten = NonNullable<Daten["konto"]>["posten"][number];

export function MietkontoBereich({
  daten,
  wohnungId,
  schreiben,
  loeschen,
  mensch,
}: {
  daten: Daten;
  wohnungId: string;
  schreiben: boolean;
  loeschen: boolean;
  /** Web-Sitzung (Freigabe für Mieter setzt nur ein Mensch) */
  mensch: boolean;
}) {
  const { mv, konto, ohneMietverhaeltnis } = daten;
  if (!konto) {
    return (
      <section aria-labelledby="mietkonto-titel">
        <h2 id="mietkonto-titel" className="mb-3 text-base font-semibold tracking-tight">
          Mietkonto
        </h2>
        <Meldung ton="hinweis">Kaufkandidaten haben kein Mietkonto.</Meldung>
      </section>
    );
  }
  const posten = [...konto.posten].reverse();
  const { sichtbar, aeltere } = teilePosten(posten);
  const saldo = saldoAnzeige(konto);
  const versteckt = { id: mv.id, baseVersion: String(mv.version) };
  const zahlungen = konto.zahlungen.slice(0, ZAHLUNGEN_HOECHSTENS);

  return (
    <section aria-labelledby="mietkonto-titel" className="@container min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="mietkonto-titel" className="text-base font-semibold tracking-tight">
          Mietkonto
        </h2>
        {schreiben && (
          <div className="flex flex-wrap items-center gap-2">
            <FormularDialog
              knopf="Monat anpassen"
              titel="Monat anpassen"
              beschreibung="Abweichender Betrag für einen Monat, z. B. bei einer Mietminderung oder wenn der Vertrag für einen Teilmonat etwas anderes sagt."
              aktion={legeMonatsAnpassungAnAktion}
              felder={ANPASSUNG_FELDER}
              versteckt={{ mietverhaeltnisId: mv.id }}
              absenden="Anlegen"
            />
            <KontoAbDialog
              mietverhaeltnisId={mv.id}
              baseVersion={mv.version}
              kontoAb={mv.kontoAb ? mv.kontoAb.toISOString().slice(0, 10) : ""}
              anfangssaldo={mv.kontoAnfangssaldoCent ? `${mv.kontoAnfangssaldoCent < 0 ? "-" : ""}${centZuEingabe(Math.abs(mv.kontoAnfangssaldoCent))}` : ""}
            />
          </div>
        )}
      </div>

      <div className="@5xl:grid @5xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] @5xl:grid-rows-[auto_1fr] @5xl:gap-x-6">
      <div className="min-w-0">
      <Karte>
        <KarteInhalt className="flex flex-col gap-2">
          <p className="text-xs font-medium text-gedaempft">Saldo</p>
          <p
            className={cn("text-3xl font-semibold tracking-tight tabular-nums", konto.rueckstandCent > 0 ? "text-fehler" : konto.saldoCent >= 0 && "text-erfolg")}
            data-saldo
          >
            {euroText(konto.saldoCent)}
          </p>
          <p>
            <Abzeichen ton={saldo.ton}>{saldo.text}</Abzeichen>
          </p>
          <p className="text-xs text-gedaempft">
            Fällig am dritten Werktag des Monats; als Rückstand zählt ein Betrag {konto.schonfristTage} Tage danach.
          </p>
          {mv.kontoAb && (
            <p className="text-xs text-gedaempft" data-konto-ab={formatiereDatum(mv.kontoAb)}>
              {kontoAbSatz(mv.kontoAb)}
              {mv.kontoAnfangssaldoCent !== 0 &&
                (mv.kontoAnfangssaldoCent > 0
                  ? ` Rückstand zum Startpunkt: ${euroText(mv.kontoAnfangssaldoCent)}.`
                  : ` Guthaben zum Startpunkt: ${euroText(-mv.kontoAnfangssaldoCent)}.`)}
            </p>
          )}
          {schreiben && mensch && (
            <div className="mt-1 flex flex-wrap items-center gap-2 border-t border-rand pt-3 text-sm">
              <span className="text-gedaempft">Im Mieterbereich:</span>
              <Abzeichen ton={mv.mietkontoFuerMieter ? "akzent" : "neutral"}>{mv.mietkontoFuerMieter ? "sichtbar" : "nicht sichtbar"}</Abzeichen>
              <FormularDialog
                knopf={mv.mietkontoFuerMieter ? "Für Mieter ausblenden" : "Für Mieter sichtbar machen"}
                knopfVariante="geist"
                titel={mv.mietkontoFuerMieter ? "Mietkonto für Mieter ausblenden?" : "Mietkonto für Mieter sichtbar machen?"}
                vorspann={
                  <p className="text-gedaempft">
                    {mv.mietkontoFuerMieter
                      ? "Die Mieter sehen das Mietkonto dann nicht mehr."
                      : "Die Mieter dieses Mietverhältnisses sehen in ihrem Bereich Fälliges, Gezahltes und den Saldo – nur lesend, ohne Notizen und Gründe."}
                  </p>
                }
                aktion={setzeMietkontoFuerMieterAktion}
                felder={[]}
                versteckt={{ ...versteckt, sichtbar: mv.mietkontoFuerMieter ? "nein" : "ja" }}
                absenden={mv.mietkontoFuerMieter ? "Ausblenden" : "Sichtbar machen"}
                rueckmeldung="Gespeichert"
              />
            </div>
          )}
        </KarteInhalt>
      </Karte>

      {ohneMietverhaeltnis.anzahl > 0 && (
        <Meldung ton="hinweis" className="mt-3">
          <span className="block">
            {ohneMietverhaeltnis.anzahl === 1 ? "1 Mietbuchung" : `${ohneMietverhaeltnis.anzahl} Mietbuchungen`} an dieser Einheit in der Laufzeit (
            {euroText(ohneMietverhaeltnis.summeCent)}) {ohneMietverhaeltnis.anzahl === 1 ? "hat" : "haben"} kein Mietverhältnis und{" "}
            {ohneMietverhaeltnis.anzahl === 1 ? "zählt" : "zählen"} hier nicht.
          </span>
          {schreiben && (
            <span className="mt-2 block">
              <FormularDialog
                knopf="Zuordnen"
                titel="Mietbuchungen zuordnen?"
                vorspann={
                  <p className="text-gedaempft">
                    {ohneMietverhaeltnis.anzahl === 1 ? "1 Buchung" : `${ohneMietverhaeltnis.anzahl} Buchungen`} (Miete und Nebenkosten-Vorauszahlung) vom{" "}
                    {formatiereDatum(ohneMietverhaeltnis.von)} bis {formatiereDatum(ohneMietverhaeltnis.bis)}, zusammen{" "}
                    {euroText(ohneMietverhaeltnis.summeCent)}, werden diesem Mietverhältnis zugeordnet und zählen dann im Mietkonto.
                    Buchungen am Wohnobjekt bleiben unverändert.
                  </p>
                }
                aktion={ordneMietbuchungenZuAktion}
                felder={[]}
                versteckt={{ mietverhaeltnisId: mv.id }}
                absenden="Zuordnen"
              />
            </span>
          )}
        </Meldung>
      )}

      </div>

      <div className="@container min-w-0 @5xl:col-start-2 @5xl:row-span-2 @5xl:row-start-1 @5xl:-mt-3">
      {posten.length === 0 ? (
        <p className="mt-3 text-sm text-gedaempft">Noch keine fälligen Monate.</p>
      ) : (
        <div className="mt-3 @lg:overflow-hidden @lg:rounded-xl @lg:border @lg:border-rand @lg:bg-flaeche @lg:shadow-karte">
        <div aria-hidden className={cn("hidden border-b border-rand bg-flaeche-2/60 px-4 py-2.5 text-xs font-medium tracking-wide text-gedaempft uppercase", MONATS_ZEILE)}>
          <span>Monat</span>
          <span className="hidden @3xl:block">Fällig</span>
          <span className="text-right">Soll</span>
          <span className="text-right">Gezahlt</span>
          <span className="text-right">Offen</span>
          <span className="text-right">Stand</span>
        </div>
        <ul className="flex flex-col gap-2 @lg:gap-0 @lg:divide-y @lg:divide-rand" aria-label="Monate im Mietkonto">
          {sichtbar.map((p) => (
            <MonatsZeile key={p.schluessel} p={p} />
          ))}
        </ul>
        </div>
      )}
      {aeltere.length > 0 && (
        <KlappListe
          className="mt-2"
          knopf={`Weitere anzeigen (${mengeText(aeltere)})`}
          zusammenfassung={aeltereText(aeltere)}
          seiten={inSeiten(aeltere).map((teil, i) => (
            <ul key={i} className={MONATS_LISTE} aria-label="Ältere Monate im Mietkonto">
              {teil.map((p) => (
                <MonatsZeile key={p.schluessel} p={p} />
              ))}
            </ul>
          ))}
        />
      )}
      </div>

      <div className="min-w-0 @5xl:col-start-1 @5xl:row-start-2">

      {mv.mietkontoAnpassungen.length > 0 && (
        <div className="mt-4">
          <h3 className="text-sm font-semibold">Angepasste Monate</h3>
          <ul className="mt-2 divide-y divide-rand rounded-xl border border-rand bg-flaeche text-sm">
            {mv.mietkontoAnpassungen.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                <span className="min-w-0">
                  <span className="font-medium">{monatText(a.monat.getUTCFullYear(), a.monat.getUTCMonth())}</span>
                  <span className="tabular-nums">
                    {" "}
                    · {euroText(a.kaltmieteCent + a.nebenkostenVorauszahlungCent)}
                  </span>
                  <span className="text-gedaempft"> · {a.grund}</span>
                </span>
                {schreiben && (
                  <span className="flex items-center gap-1">
                    <FormularDialog
                      knopf="Anpassung ändern"
                      nurIcon
                      icon="stift"
                      knopfVariante="geist"
                      titel="Anpassung ändern"
                      aktion={aendereMonatsAnpassungAktion}
                      felder={ANPASSUNG_FELDER}
                      werte={{
                        monat: a.monat.toISOString().slice(0, 7),
                        kaltmiete: centZuEingabe(a.kaltmieteCent),
                        nebenkostenVorauszahlung: centZuEingabe(a.nebenkostenVorauszahlungCent),
                        grund: a.grund,
                      }}
                      versteckt={{ id: a.id, baseVersion: String(a.version) }}
                    />
                    {loeschen && (
                      <LoeschenDialog
                        aktion={loescheMonatsAnpassungAktion}
                        id={a.id}
                        was="Anpassung"
                        nurIcon
                        knopf="Anpassung entfernen"
                        art="entfernen"
                        text="Der Monat gilt dann wieder mit dem Betrag aus der Miete."
                      />
                    )}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Letzte Zahlungen</h3>
          <Link href={`/finanzen?ort=wohnung:${wohnungId}`} className="text-sm font-medium text-akzent underline-offset-4 hover:underline">
            Alle Buchungen der Einheit
          </Link>
        </div>
        {zahlungen.length === 0 ? (
          <p className="mt-2 text-sm text-gedaempft">Noch keine Zahlung erfasst.</p>
        ) : (
          <ul className="mt-2 divide-y divide-rand rounded-xl border border-rand bg-flaeche text-sm">
            {zahlungen.slice(0, SICHTBARE_ZAHLUNGEN).map((z) => (
              <ZahlungsZeile key={z.id} z={z} />
            ))}
          </ul>
        )}
        {zahlungen.length > SICHTBARE_ZAHLUNGEN && (
          <KlappListe
            className="mt-1"
            knopf={`Weitere anzeigen (${zahlungen.length - SICHTBARE_ZAHLUNGEN})`}
            seiten={[
              <ul key="z" className="mt-1 divide-y divide-rand rounded-xl border border-rand bg-flaeche text-sm" aria-label="Weitere Zahlungen">
                {zahlungen.slice(SICHTBARE_ZAHLUNGEN).map((z) => (
                  <ZahlungsZeile key={z.id} z={z} />
                ))}
              </ul>,
            ]}
          />
        )}
      </div>
      </div>
      </div>
    </section>
  );
}

function MonatsZeile({ p }: { p: Posten }) {
  const z = zustandAnzeige(p);
  return (
    <li className={cn("border-rand bg-flaeche px-4 py-3 text-sm @lg:py-2 @max-lg:rounded-xl @max-lg:border", MONATS_ZEILE)} data-monat={p.schluessel}>
      <div className="flex flex-wrap items-center justify-between gap-2 @lg:contents">
        <p className="font-medium @lg:col-start-1 @lg:row-start-1">{postenTitel(p)}</p>
        <span className="@lg:col-start-5 @lg:row-span-2 @lg:row-start-1 @lg:text-right @3xl:col-start-6">
          <Abzeichen ton={z.ton}>{z.text}</Abzeichen>
        </span>
      </div>
      <dl className="mt-2 grid grid-cols-3 gap-2 tabular-nums @lg:contents">
        <div className="@lg:col-start-2 @lg:row-span-2 @lg:row-start-1 @lg:text-right @3xl:col-start-3">
          <dt className="text-xs text-gedaempft @lg:sr-only">Soll</dt>
          <dd>{euroText(p.betragCent)}</dd>
        </div>
        <div className="@lg:col-start-3 @lg:row-span-2 @lg:row-start-1 @lg:text-right @3xl:col-start-4">
          <dt className="text-xs text-gedaempft @lg:sr-only">Gezahlt</dt>
          <dd>{euroText(p.gezahltCent)}</dd>
        </div>
        <div className="@lg:col-start-4 @lg:row-span-2 @lg:row-start-1 @lg:text-right @3xl:col-start-5">
          <dt className="text-xs text-gedaempft @lg:sr-only">Offen</dt>
          <dd className={cn(p.offenCent > 0 && "font-medium")}>{euroText(p.offenCent)}</dd>
        </div>
      </dl>
      <p className="mt-1 text-xs text-gedaempft @lg:col-start-1 @lg:row-start-2 @lg:mt-0 @3xl:col-start-2 @3xl:row-start-1">
        fällig am {formatiereDatum(p.faelligAm)}
        {p.anteilig && ` · anteilig ${p.anteilig.tage}/${p.anteilig.monatstage} Tage`}
        {p.anpassung && ` · angepasst: ${p.anpassung}`}
      </p>
    </li>
  );
}

function ZahlungsZeile({ z }: { z: NonNullable<Daten["konto"]>["zahlungen"][number] }) {
  return (
    <li className={cn("flex flex-wrap items-center justify-between gap-2 px-4 py-2.5", z.vorKonto && "text-gedaempft")}>
      <span>
        {formatiereDatum(z.datum)} · {(KATEGORIE_BEZEICHNUNG as Record<string, string>)[z.kategorie] ?? z.kategorie}
        {z.vorKonto && " · vor Kontobeginn, zählt nicht"}
      </span>
      <span className="tabular-nums">{euroText(z.betragCent)}</span>
    </li>
  );
}
