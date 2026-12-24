"use client";

// Formularabschnitte „Mietzeit“, „Miete“, „Betriebskosten“, „Zahlung und Kaution“.

import { useId } from "react";
import { Auswahl } from "@/components/ui/auswahl";
import { Entfernen, Hinzufuegen } from "./abschnitte-parteien";
import { Abschnitt, Feld, Haken, Meldungen, useFormular, Wahl, Zwischentitel } from "./formular-felder";

export function AbschnittMietzeit() {
  const { a } = useFormular();
  const z = a.mietzeit;
  return (
    <Abschnitt id="mietzeit" titel="3. Mietzeit">
      <Feld pfad="mietzeit.beginn" beschriftung="Beginn" typ="datum" pflicht />
      <div className="hidden sm:block" />
      <Wahl
        pfad="mietzeit.art"
        beschriftung="Dauer"
        optionen={[
          { wert: "UNBEFRISTET", text: "Unbefristet", hinweis: "Regelfall; Kündigung nach den gesetzlichen Fristen" },
          { wert: "ZEITMIETVERTRAG", text: "Zeitmietvertrag (§ 575 BGB)", hinweis: "nur mit einem der gesetzlichen Gründe" },
        ]}
      />
      {z.art === "UNBEFRISTET" ? (
        <>
          <Haken
            pfad="mietzeit.verzicht"
            beschriftung="Beiderseitiger Kündigungsverzicht"
            hinweis="Höchstens vier Jahre ab Vertragsschluss"
            breit
          />
          {z.verzicht && <Feld pfad="mietzeit.verzichtBis" beschriftung="Kündigung frühestens wirksam zum" typ="datum" pflicht />}
        </>
      ) : (
        <>
          <Feld pfad="mietzeit.ende" beschriftung="Ende" typ="datum" pflicht />
          <Feld
            pfad="mietzeit.grund"
            beschriftung="Befristungsgrund"
            typ="auswahl"
            leer="Bitte wählen"
            pflicht
            optionen={[
              { wert: "EIGENNUTZUNG", text: "Eigennutzung (Nr. 1)" },
              { wert: "BAUMASSNAHME", text: "Bauliche Maßnahmen (Nr. 2)" },
              { wert: "DIENSTWOHNUNG", text: "Vermietung an Dienstverpflichtete (Nr. 3)" },
            ]}
          />
          <Feld
            pfad="mietzeit.grundText"
            beschriftung="Konkrete Beschreibung des Grunds"
            typ="textbereich"
            pflicht
            breit
            hinweis="z. B. wer einziehen soll oder welche Arbeiten geplant sind. Ohne konkreten Grund gilt der Vertrag als unbefristet."
          />
        </>
      )}
    </Abschnitt>
  );
}

export function AbschnittMiete() {
  const { a, setze, meldungen } = useFormular();
  const m = a.miete;
  return (
    <Abschnitt id="miete" titel="4. Miete">
      <Feld pfad="miete.grundmiete" beschriftung="Grundmiete (Nettokaltmiete) monatlich" typ="betrag" pflicht />
      <div className="hidden sm:block" />
      <Feld
        pfad="miete.bremse"
        beschriftung="Angabe zur Mietpreisbremse"
        typ="auswahl"
        hinweis="Nur in Gebieten mit Mietpreisbremse; die Auskunft muss vor Vertragsschluss in Textform erteilt werden (§ 556g Abs. 1a BGB)."
        optionen={[
          { wert: "KEINE_ANGABE", text: "keine Angabe" },
          { wert: "VORMIETE", text: "Vormiete" },
          { wert: "AUSNAHME", text: "Ausnahme" },
        ]}
        breit
      />
      {m.bremse === "VORMIETE" && <Feld pfad="miete.vormiete" beschriftung="Vormiete monatlich" typ="betrag" pflicht />}
      {m.bremse === "AUSNAHME" && (
        <Feld
          pfad="miete.ausnahme"
          beschriftung="Ausnahme"
          typ="auswahl"
          leer="Bitte wählen"
          pflicht
          optionen={[
            { wert: "NEUBAU", text: "Erstnutzung nach dem 1.10.2014" },
            { wert: "UMFASSENDE_MODERNISIERUNG", text: "Erste Vermietung nach umfassender Modernisierung" },
            { wert: "MODERNISIERUNG", text: "Modernisierung in den letzten drei Jahren" },
          ]}
        />
      )}
      {m.bremse !== "KEINE_ANGABE" && <Feld pfad="miete.bremseText" beschriftung="Ergänzung (optional)" typ="textbereich" zeilen={2} breit />}

      <Zwischentitel>Mieterhöhung</Zwischentitel>
      <Wahl
        pfad="miete.erhoehung"
        beschriftung="Art"
        optionen={[
          { wert: "GESETZLICH", text: "Gesetzlich", hinweis: "Erhöhung bis zur ortsüblichen Vergleichsmiete und nach Modernisierung (§§ 558 ff. BGB)" },
          { wert: "STAFFEL", text: "Staffelmiete (§ 557a BGB)", hinweis: "feste Beträge ab festen Tagen, jeweils mindestens ein Jahr" },
          { wert: "INDEX", text: "Indexmiete (§ 557b BGB)", hinweis: "folgt dem Verbraucherpreisindex" },
        ]}
      />
      {m.erhoehung === "STAFFEL" && (
        <>
          {m.staffeln.map((_, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-start gap-3 sm:col-span-2">
              <Feld pfad={`miete.staffeln.${i}.ab`} beschriftung={`Staffel ${i + 1} ab`} typ="datum" pflicht />
              <Feld pfad={`miete.staffeln.${i}.betrag`} beschriftung="Grundmiete" typ="betrag" pflicht />
              <div className="pt-7">
                <Entfernen beschriftung={`Staffel ${i + 1} entfernen`} onClick={() => setze("miete.staffeln", m.staffeln.filter((__, j) => j !== i))} />
              </div>
            </div>
          ))}
          <div className="sm:col-span-2">
            <Meldungen m={meldungen("miete.staffeln")} />
          </div>
          {m.staffeln.length < 10 && <Hinzufuegen text="Staffel hinzufügen" onClick={() => setze("miete.staffeln", [...m.staffeln, { ab: "", betrag: "" }])} />}
        </>
      )}
    </Abschnitt>
  );
}

export function AbschnittBetriebskosten() {
  const { a } = useFormular();
  const b = a.betriebskosten;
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
      <Feld pfad="betriebskosten.betrag" beschriftung={b.art === "PAUSCHALE" ? "Pauschale monatlich" : "Vorauszahlung monatlich"} typ="betrag" pflicht />
      <div className="hidden sm:block" />
      <Feld
        pfad="betriebskosten.heizung"
        beschriftung="Heizung und Warmwasser"
        typ="auswahl"
        breit
        optionen={[
          { wert: "IN_BETRIEBSKOSTEN", text: "in den Betriebskosten enthalten" },
          { wert: "GETRENNT", text: "getrennte Vorauszahlung" },
          { wert: "MIETER_DIREKT", text: "Anlage in der Einheit, Mieter zahlt direkt an den Versorger" },
        ]}
      />
      {b.heizung === "GETRENNT" && <Feld pfad="betriebskosten.heizBetrag" beschriftung="Vorauszahlung Heizung/Warmwasser monatlich" typ="betrag" pflicht />}
      {(b.art === "VORAUSZAHLUNG" || b.heizung === "GETRENNT") && (
        <Feld
          pfad="betriebskosten.schluessel"
          beschriftung="Umlageschlüssel"
          typ="auswahl"
          hinweis="Heizkosten immer nach der Heizkostenverordnung (50–70 % nach Verbrauch)."
          optionen={[
            { wert: "WOHNFLAECHE", text: "Wohnfläche" },
            { wert: "MITEIGENTUM", text: "Miteigentumsanteile (Eigentumswohnung)" },
          ]}
        />
      )}
      <Feld
        pfad="betriebskosten.sonstige"
        beschriftung="Sonstige Betriebskosten (§ 2 Nr. 17 BetrKV)"
        typ="textbereich"
        zeilen={2}
        breit
        hinweis="Nur konkret benannte Kosten werden umgelegt, z. B. „Wartung der Rauchwarnmelder, Dachrinnenreinigung“. Leer lassen, wenn keine."
      />
    </Abschnitt>
  );
}

/** Konto übernehmen, das geltende zuerst (nur wenn es mehr als eines gibt oder der Entwurf abweicht). */
function KontoWahl() {
  const { a, setze, gesperrt, konten = [] } = useFormular();
  const id = useId();
  const passend = konten.findIndex((k) => k.iban === a.zahlung.iban.trim());
  if (konten.length === 0 || (konten.length === 1 && passend === 0)) return null;
  const abweichend = konten[0].gilt && passend !== 0;
  return (
    <div className="flex flex-col gap-1.5 sm:col-span-2">
      <label htmlFor={id} className="text-sm font-medium">
        Konto für die Miete
      </label>
      <Auswahl
        id={id}
        value={passend < 0 ? "" : String(passend)}
        disabled={gesperrt}
        leer={passend < 0 ? "eigene Angabe (unten)" : "Bitte wählen"}
        optionen={konten.map((k, i) => ({ wert: String(i), text: `${k.name} · ${k.iban}${k.gilt ? " (gilt für diese Einheit)" : ""}` }))}
        onChange={(e) => {
          const k = konten[Number(e.target.value)];
          if (!k) return;
          setze("zahlung.iban", k.iban);
          setze("zahlung.inhaber", k.inhaber);
          setze("zahlung.bank", k.bank);
        }}
      />
      <p className={abweichend ? "text-xs text-warnung" : "text-xs text-gedaempft"}>
        {abweichend ? "Der Entwurf nennt ein anderes Konto als Mahnungen und Abrechnungen für diese Einheit. " : ""}Die Auswahl übernimmt Kontoinhaber, IBAN und Bank.
      </p>
    </div>
  );
}

export function AbschnittZahlungKaution() {
  const { a } = useFormular();
  return (
    <Abschnitt id="zahlung" titel="6. Zahlung und Kaution" beschreibung="Die Miete ist bis zum dritten Werktag eines Monats im Voraus fällig.">
      <KontoWahl />
      <Feld pfad="zahlung.inhaber" beschriftung="Kontoinhaber" pflicht={!a.zahlung.lastschrift} />
      <Feld pfad="zahlung.iban" beschriftung="IBAN" pflicht={!a.zahlung.lastschrift} />
      <Feld pfad="zahlung.bank" beschriftung="Bank" breit />
      <Haken pfad="zahlung.lastschrift" beschriftung="Zahlung per SEPA-Lastschrift" hinweis="Der Mieter erteilt ein gesondertes Mandat." breit />

      <Zwischentitel>Kaution</Zwischentitel>
      <Feld pfad="kaution.betrag" beschriftung="Kaution" typ="betrag" hinweis="Höchstens drei Monatskaltmieten. Leer lassen, wenn keine Kaution vereinbart wird." />
      <Feld
        pfad="kaution.art"
        beschriftung="Art"
        typ="auswahl"
        hinweis={a.kaution.art === "BUERGSCHAFT" ? undefined : "Der Mieter darf in drei Monatsraten zahlen; das steht im Vertrag."}
        optionen={[
          { wert: "BAR", text: "Barkaution bzw. Überweisung" },
          { wert: "SPARBUCH", text: "Verpfändetes Sparkonto" },
          { wert: "BUERGSCHAFT", text: "Bankbürgschaft" },
        ]}
      />
    </Abschnitt>
  );
}
