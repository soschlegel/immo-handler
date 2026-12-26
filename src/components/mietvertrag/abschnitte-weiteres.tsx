"use client";

// Formularabschnitte „Zustand und Reparaturen“, „Nutzung“, „Anlagen und Sondervereinbarungen“, „Abschluss“.

import { Abschnitt, Feld, Haken, useFormular, Wahl, Zwischentitel } from "./formular-felder";

export function AbschnittZustand() {
  const { a } = useFormular();
  const renoviert = a.zustand.art === "RENOVIERT";
  return (
    <Abschnitt id="zustand" titel="8. Zustand, Schönheits- und Kleinreparaturen">
      <Wahl
        pfad="zustand.art"
        beschriftung="Zustand bei Übergabe"
        optionen={[
          { wert: "RENOVIERT", text: "renoviert" },
          { wert: "UNRENOVIERT", text: "unrenoviert" },
          { wert: "BESCHREIBUNG", text: "anders, mit Beschreibung" },
        ]}
      />
      {a.zustand.art === "BESCHREIBUNG" && <Feld pfad="zustand.beschreibung" beschriftung="Beschreibung des Zustands" typ="textbereich" pflicht breit />}
      <Haken pfad="zustand.protokoll" beschriftung="Übergabeprotokoll als Anlage" hinweis="empfohlen: Zustand, Schlüssel und Zählerstände" breit />

      <Zwischentitel>Schönheitsreparaturen</Zwischentitel>
      <Wahl
        pfad="schoenheitsreparaturen"
        beschriftung="Wer renoviert während der Mietzeit?"
        optionen={[
          { wert: "GESETZLICH", text: "Gesetzliche Regelung: der Vermieter", hinweis: "Der Mieter renoviert weder während der Mietzeit noch bei Auszug." },
          {
            wert: "MIETER",
            text: "Der Mieter übernimmt laufende Schönheitsreparaturen",
            hinweis: renoviert ? "ohne feste Fristen, keine Endrenovierung" : "nur möglich, wenn die Einheit renoviert übergeben wird",
            deaktiviert: !renoviert && a.schoenheitsreparaturen !== "MIETER",
          },
        ]}
      />

      <Zwischentitel>Kleinreparaturen</Zwischentitel>
      <Haken
        pfad="kleinreparaturen.aktiv"
        beschriftung="Mieter trägt Kosten kleiner Reparaturen"
        hinweis="nur Teile mit häufigem Zugriff (Schalter, Armaturen, Griffe …), mit Grenze je Fall und je Jahr"
        breit
      />
      {a.kleinreparaturen.aktiv && (
        <>
          <Feld pfad="kleinreparaturen.einzel" beschriftung="Grenze je Reparatur" typ="betrag" pflicht />
          <Feld pfad="kleinreparaturen.jahr" beschriftung="Grenze je Kalenderjahr" typ="betrag" pflicht />
        </>
      )}

      <Zwischentitel>Nutzung (fest im Vertrag)</Zwischentitel>
      <ul className="list-disc space-y-1 pl-5 text-sm text-gedaempft sm:col-span-2">
        <li>Untervermietung nur mit Erlaubnis (Anspruch nach § 553 BGB bleibt).</li>
        <li>Kleintiere frei; andere Tiere mit Zustimmung im Einzelfall.</li>
        <li>Rauchwarnmelder nach Landesrecht; Lüften und Heizen; Mängel melden.</li>
        <li>Bauliche Veränderungen nur mit Zustimmung; Betreten nur mit Anlass und Ankündigung.</li>
      </ul>
    </Abschnitt>
  );
}

export function AbschnittAnlagen() {
  const { a } = useFormular();
  return (
    <Abschnitt id="anlagen" titel="9. Anlagen und Sondervereinbarungen">
      <Haken pfad="anlagen.hausordnung" beschriftung="Hausordnung als Anlage" breit />
      <Haken pfad="anlagen.energieausweis" beschriftung="Energieausweis vor Vertragsschluss vorgelegt" breit />
      {a.anlagen.energieausweis && <Feld pfad="anlagen.energieausweisDatum" beschriftung="Datum des Energieausweises" typ="datum" />}
      <Haken pfad="anlagen.datenschutz" beschriftung="Datenschutzhinweise als Anlage" breit />
      <Feld pfad="anlagen.weitere" beschriftung="Weitere Anlagen" typ="textbereich" zeilen={2} hinweis="je Zeile eine Anlage" breit />
      <Feld
        pfad="sondervereinbarungen"
        beschriftung="Sondervereinbarungen"
        typ="textbereich"
        zeilen={5}
        breit
        hinweis="Wird unverändert als eigener Paragraph übernommen (Leerzeile = neuer Absatz). Eigene Formulierungen prüft die App nicht."
      />
    </Abschnitt>
  );
}

export function AbschnittAbschluss() {
  return (
    <Abschnitt id="abschluss" titel="10. Ort und Datum" beschreibung="Leer lassen, um beides bei der Unterschrift von Hand einzutragen. Ohne Datum gilt für die Prüfung des Kündigungsverzichts der heutige Tag.">
      <Feld pfad="abschluss.ort" beschriftung="Ort" />
      <Feld pfad="abschluss.datum" beschriftung="Datum" typ="datum" />
    </Abschnitt>
  );
}
