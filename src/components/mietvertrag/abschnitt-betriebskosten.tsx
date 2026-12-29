"use client";

// Formularabschnitt „Betriebskosten“: Art, Beträge, Heizung, Umlageschlüssel mit Ausnahmen je Kostenart, sonstige und neue Betriebskosten.

import { useId } from "react";
import { Auswahl } from "@/components/ui/auswahl";
import { Button } from "@/components/ui/button";
import { Meldung } from "@/components/ui/meldung";
import { Verweis } from "@/components/ui/verweis";
import { KOSTENART_SCHLUESSEL, SCHLUESSEL_KOSTENARTEN, UMLAGESCHLUESSEL } from "@/lib/mietvertrag/angaben";
import { UMLAGE_TEXT } from "@/lib/mietvertrag/umlage";
import { kostenartText } from "@/lib/nebenkosten/kostenarten";
import { Entfernen, Hinzufuegen } from "./abschnitte-parteien";
import { Abschnitt, Abweichung, Feld, Haken, Meldungen, useFormular, Wahl } from "./formular-felder";

/** Ausnahmen von der Grundregel, je Zeile eine Kostenart. */
function JeKostenart() {
  const { a, setze, meldungen, gesperrt } = useFormular();
  const id = useId();
  const zeilen = a.betriebskosten.jeKostenart;
  const frei = SCHLUESSEL_KOSTENARTEN.filter((nr) => !zeilen.some((x) => x.nr === nr));
  const pfad = "betriebskosten.jeKostenart";
  const aendere = (i: number, neu: Partial<(typeof zeilen)[number]>) => setze(pfad, zeilen.map((x, j) => (j === i ? { ...x, ...neu } : x)));
  return (
    <fieldset data-feld={pfad} className="flex min-w-0 flex-col gap-3 sm:col-span-2" data-testid="je-kostenart">
      <legend className="mb-1.5 text-sm font-medium">Andere Schlüssel für einzelne Kostenarten</legend>
      {zeilen.map((x, i) => (
        <div key={x.nr} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
          <Auswahl
            id={`${id}-${i}-nr`}
            aria-label={`Kostenart ${i + 1}`}
            disabled={gesperrt}
            value={String(x.nr)}
            optionen={SCHLUESSEL_KOSTENARTEN.filter((nr) => nr === x.nr || frei.includes(nr)).map((nr) => ({ wert: String(nr), text: kostenartText(nr) }))}
            onChange={(e) => aendere(i, { nr: Number(e.target.value) as (typeof x)["nr"] })}
          />
          <div className="row-start-2 sm:row-start-auto">
            <Auswahl
              aria-label={`Umlageschlüssel für ${kostenartText(x.nr)}`}
              disabled={gesperrt}
              value={x.schluessel}
              optionen={KOSTENART_SCHLUESSEL.map((s) => ({ wert: s, text: UMLAGE_TEXT[s] }))}
              onChange={(e) => aendere(i, { schluessel: e.target.value as (typeof x)["schluessel"] })}
            />
          </div>
          <Entfernen beschriftung={`${kostenartText(x.nr)} entfernen`} onClick={() => setze(pfad, zeilen.filter((_, j) => j !== i))} />
        </div>
      ))}
      <Meldungen m={meldungen(pfad)} />
      <Abweichung pfad={pfad} />
      {frei.length > 0 && <Hinzufuegen text="Kostenart hinzufügen" onClick={() => setze(pfad, [...zeilen, { nr: frei[0], schluessel: "VERBRAUCH" }])} />}
      <p className="text-xs text-gedaempft">
        Heizung und Warmwasser (Nr. 4 bis 6) stehen hier nicht: Sie werden immer nach der Heizkostenverordnung verteilt. „Direkt für die Wohnung“ passt für Kosten mit eigenem Bescheid, z. B. die Grundsteuer einer Eigentumswohnung.
      </p>
    </fieldset>
  );
}

/** Vorschlag für Nr. 17 aus der letzten Abrechnung; übernommen wird erst mit dem Klick. */
function SonstigeVorschlag() {
  const { a, setze, gesperrt, sonstige } = useFormular();
  if (!sonstige?.text || a.betriebskosten.sonstige.trim() === sonstige.text) return null;
  return (
    <div className="flex flex-col items-start gap-2 rounded-lg border border-rand bg-flaeche-2 px-3 py-2 text-sm sm:col-span-2" data-testid="sonstige-vorschlag">
      <p>
        <span className="font-medium">Vorschlag aus der <Verweis imText href={`/abrechnungen/${sonstige.abrechnungId}`}>Nebenkostenabrechnung {sonstige.jahr}</Verweis>:</span> {sonstige.text}
      </p>
      <Button groesse="klein" variante="sekundaer" disabled={gesperrt} onClick={() => setze("betriebskosten.sonstige", sonstige.text)}>
        Vorschlag übernehmen
      </Button>
    </div>
  );
}

export function AbschnittBetriebskosten() {
  const { a, bedingungen, heizungImAngebot } = useFormular();
  const b = a.betriebskosten;
  const mitSchluessel = b.art === "VORAUSZAHLUNG" || b.heizung === "GETRENNT";
  const direkt = { wert: "MIETER_DIREKT", text: "Anlage in der Einheit, Mieter zahlt direkt an den Versorger" };
  return (
    <Abschnitt id="betriebskosten" titel="5. Betriebskosten" beschreibung="Umgelegt werden die Kostenarten nach § 2 Betriebskostenverordnung; die Liste steht im Vertrag.">
      <Wahl
        pfad="betriebskosten.art"
        beschriftung="Art"
        optionen={[
          { wert: "VORAUSZAHLUNG", text: "Vorauszahlung mit jährlicher Abrechnung" },
          { wert: "PAUSCHALE", text: "Pauschale ohne Abrechnung" },
        ]}
      />
      {!bedingungen && (
        <>
          <Feld pfad="betriebskosten.betrag" beschriftung={b.art === "PAUSCHALE" ? "Pauschale monatlich" : "Vorauszahlung monatlich"} typ="betrag" pflicht />
          <div className="hidden sm:block" />
        </>
      )}
      <Feld
        pfad="betriebskosten.heizung"
        beschriftung="Heizung und Warmwasser"
        typ="auswahl"
        breit
        optionen={
          bedingungen
            ? [{ wert: heizungImAngebot ?? "IN_BETRIEBSKOSTEN", text: "wie im Angebot: über die Nebenkosten" }, direkt]
            : [{ wert: "IN_BETRIEBSKOSTEN", text: "in den Betriebskosten enthalten" }, { wert: "GETRENNT", text: "getrennte Vorauszahlung" }, direkt]
        }
      />
      {!bedingungen && b.heizung === "GETRENNT" && <Feld pfad="betriebskosten.heizBetrag" beschriftung="Vorauszahlung Heizung/Warmwasser monatlich" typ="betrag" pflicht />}
      {mitSchluessel && (
        <>
          <Feld
            pfad="betriebskosten.schluessel"
            beschriftung="Umlageschlüssel"
            typ="auswahl"
            breit
            hinweis={
              b.schluessel === "WEG"
                ? "Es gilt der Schlüssel, den die Gemeinschaft jeweils beschlossen hat (§ 556a Abs. 3 BGB). Heizkosten immer nach der Heizkostenverordnung (50–70 % nach Verbrauch)."
                : "Heizkosten immer nach der Heizkostenverordnung (50–70 % nach Verbrauch)."
            }
            optionen={UMLAGESCHLUESSEL.map((s) => ({ wert: s, text: s === "MITEIGENTUM" ? "Miteigentumsanteile (Eigentumswohnung)" : UMLAGE_TEXT[s] }))}
          />
          <JeKostenart />
        </>
      )}
      <Feld
        pfad="betriebskosten.sonstige"
        beschriftung="Sonstige Betriebskosten (§ 2 Nr. 17 BetrKV)"
        typ="textbereich"
        zeilen={2}
        breit
        hinweis="Nur konkret benannte Kosten werden umgelegt, z. B. „Wartung der Rauchwarnmelder, Dachrinnenreinigung“. Leer lassen, wenn keine. Haushaltsstrom gehört nicht hierher."
      />
      <SonstigeVorschlag />
      {b.art === "VORAUSZAHLUNG" && (
        <>
          <Haken
            pfad="betriebskosten.neueKosten"
            beschriftung="Klausel: Kosten, die während der Mietzeit neu entstehen"
            hinweis="Für Kostenarten, die der Vertrag schon nennt, etwa eine später abgeschlossene Versicherung. Nicht genannte sonstige Betriebskosten sind ausgenommen."
            breit
          />
          {b.neueKosten && (
            <Meldung className="sm:col-span-2">
              Ob solche Klauseln wirksam sind, ist nicht abschließend geklärt. Der BGH hat 2006 eine für eine im Vertrag genannte Kostenart gelten lassen (VIII ZR 80/06), für neue sonstige Betriebskosten 2022 ausdrücklich offengelassen (VIII ZR 117/21). Der Text hier ist nicht anwaltlich geprüft.
            </Meldung>
          )}
        </>
      )}
    </Abschnitt>
  );
}
