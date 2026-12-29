// Prüfregeln und Warnungen für Mietvertragsentwürfe. Reine Funktionen (Formular, Vorschau und Dienst).
//
// Stufen: „fehler“ verhindert das Erzeugen (unlesbare Eingaben, fehlende Pflichtangaben, Vereinbarungen, die das
// Gesetz nicht zulässt); „warnung“ ist ein Hinweis zur Plausibilität, das Erzeugen bleibt möglich.

import { formatiereDatum, plusJahre } from "@/lib/datum";
import { formatiereEuro } from "@/lib/geld";
import type { Gelesen } from "./angaben";
import { stromHindernis } from "./strom";

export interface Hinweis {
  /** Pfad des Felds, z. B. „kaution.betrag“ oder „miete.staffeln.1.ab“. */
  feld: string;
  text: string;
  stufe: "fehler" | "warnung";
  /** fehlende Pflichtangabe (das Formular zeigt sie erst nach einem Versuch zu erzeugen) */
  pflicht?: boolean;
}

/**
 * Richtwerte für Kleinreparaturen: Praxis, keine Grenze des Gesetzes oder des BGH. Gelesen am 26.12.2026:
 * - BGH, Urteil vom 10.02.2010, VIII ZR 343/08, Rn. 36 (amtliche Fassung): nur wirksam, wenn gegenständlich und betragsmäßig beschränkt.
 * - BGH, Urteil vom 07.06.1989, VIII ZR 91/88 (BGHZ 108, 1; Abschrift, nicht amtlich): 100 DM je Fall gebilligt; ohne Jahresgrenze unwirksam. Ihre
 *   Höhe ließ er offen und nannte als Beträge des Schrifttums 300 DM bis 8 % der Jahresmiete. Daher `jahrProzent`.
 * - BGH, Urteil vom 06.05.1992, VIII ZR 129/91 (BGHZ 118, 194; Abschrift): 150 DM je Fall und 6 % der Jahresbruttokaltmiete nicht beanstandet; der
 *   Mieter darf nur Kosten tragen, nicht selbst reparieren lassen müssen.
 * - Euro-Beträge kennen nur Amtsgerichte, uneinheitlich (Abschriften): 120 € wirksam (AG Neukölln, 05.06.2013, 10 C 332/12, mit 6 %), 120 €
 *   unwirksam, 75 bis 100 € üblich (AG Bingen, 04.04.2013, 25 C 19/13). Daher Hinweis schon über `einzelUeblichCent`.
 */
export const KLEINREPARATUR_RICHTWERT = { einzelUeblichCent: 10_000, einzelCent: 12_000, jahrProzent: 8 } as const;

export interface PruefOptionen {
  /** Heutiger Kalendertag (Stichtag für den Vertragsschluss, wenn kein Datum angegeben ist). */
  heute: Date;
  /** Auch Pflichtangaben prüfen (beim Erzeugen). */
  vollstaendig?: boolean;
}

export function pruefeAngaben({ werte: w, fehler }: Gelesen, o: PruefOptionen): Hinweis[] {
  const a = w.angaben;
  const h: Hinweis[] = Object.entries(fehler).map(([feld, text]) => ({ feld, text, stufe: "fehler" as const }));
  const hat = (feld: string) => h.some((x) => x.feld === feld);
  const fehlerAn = (feld: string, text: string) => {
    if (!hat(feld)) h.push({ feld, text, stufe: "fehler" });
  };
  const warnung = (feld: string, text: string) => h.push({ feld, text, stufe: "warnung" });
  const vertragsschluss = w.abschlussDatum ?? o.heute;
  const zeitmiete = a.mietzeit.art === "ZEITMIETVERTRAG";

  // Belegung (Vorlage 1.6)
  if (w.personen !== null && w.personen < w.mieter.length) {
    warnung("mietsache.personen", `Im Vertrag stehen ${w.mieter.length} Mieter, also mehr als hier Personen. Das passt nur, wenn nicht alle Mieter einziehen.`);
  }

  // Kaution (§ 551 Abs. 1 BGB)
  if (w.kaution !== null && w.grundmiete !== null && w.kaution > 3 * w.grundmiete) {
    fehlerAn(
      "kaution.betrag",
      `Die Kaution darf höchstens drei Monatskaltmieten betragen (§ 551 Abs. 1 BGB), hier also ${formatiereEuro(3 * w.grundmiete)}.`,
    );
  }

  // Mietzeit
  if (zeitmiete) {
    if (!a.mietzeit.grund) {
      fehlerAn("mietzeit.grund", "Ein Zeitmietvertrag braucht einen der gesetzlichen Befristungsgründe (§ 575 Abs. 1 BGB).");
    }
    if (!a.mietzeit.grundText.trim()) {
      fehlerAn("mietzeit.grundText", "Bitte den Befristungsgrund konkret beschreiben; ohne Begründung gilt der Vertrag als unbefristet.");
    }
    if (w.beginn && w.ende && w.ende <= w.beginn) fehlerAn("mietzeit.ende", "Das Ende muss nach dem Beginn liegen.");
  } else if (a.mietzeit.verzicht && w.verzichtBis) {
    const grenze = plusJahre(vertragsschluss, 4);
    if (w.verzichtBis > grenze) {
      fehlerAn(
        "mietzeit.verzichtBis",
        `Ein Kündigungsverzicht im Formularvertrag ist höchstens vier Jahre ab Vertragsschluss zulässig, hier also bis ${formatiereDatum(grenze)}.`,
      );
    }
    if (w.beginn && w.verzichtBis <= w.beginn) fehlerAn("mietzeit.verzichtBis", "Der Verzicht muss nach dem Mietbeginn enden.");
  }

  // Staffelmiete (§ 557a Abs. 2 BGB): jede Miete mindestens ein Jahr unverändert
  if (a.miete.erhoehung === "STAFFEL") {
    let vorher: Date | null = w.beginn;
    let betragVorher = w.grundmiete;
    w.staffeln.forEach((s, i) => {
      if (!s.ab) return;
      if (vorher && s.ab < plusJahre(vorher, 1)) {
        fehlerAn(
          `miete.staffeln.${i}.ab`,
          i === 0
            ? "Die erste Staffel darf frühestens ein Jahr nach Mietbeginn gelten (§ 557a Abs. 2 BGB)."
            : "Zwischen zwei Staffeln muss mindestens ein Jahr liegen (§ 557a Abs. 2 BGB).",
        );
      }
      if (s.betrag !== null && betragVorher !== null && s.betrag <= betragVorher) {
        warnung(`miete.staffeln.${i}.betrag`, "Die Staffel ist nicht höher als die Miete davor.");
      }
      vorher = s.ab;
      if (s.betrag !== null) betragVorher = s.betrag;
    });
  }

  // Schönheitsreparaturen nur bei renovierter Übergabe auf den Mieter
  if (a.schoenheitsreparaturen === "MIETER" && a.zustand.art !== "RENOVIERT") {
    fehlerAn(
      "schoenheitsreparaturen",
      "Laufende Schönheitsreparaturen kann der Mieter nur übernehmen, wenn die Einheit renoviert übergeben wird.",
    );
  }

  // Kleinreparaturen
  if (a.kleinreparaturen.aktiv) {
    if (w.kleinEinzel !== null && w.kleinEinzel > KLEINREPARATUR_RICHTWERT.einzelCent) {
      warnung(
        "kleinreparaturen.einzel",
        `Für mehr als ${formatiereEuro(KLEINREPARATUR_RICHTWERT.einzelCent)} je Reparatur ist hier keine Entscheidung belegt, die das billigt. Ein zu hoher Betrag kann die ganze Regelung unwirksam machen.`,
      );
    } else if (w.kleinEinzel !== null && w.kleinEinzel > KLEINREPARATUR_RICHTWERT.einzelUeblichCent) {
      warnung(
        "kleinreparaturen.einzel",
        `Über ${formatiereEuro(KLEINREPARATUR_RICHTWERT.einzelUeblichCent)} je Reparatur urteilen Amtsgerichte verschieden; eines hielt ${formatiereEuro(KLEINREPARATUR_RICHTWERT.einzelCent)} für unwirksam. Dann entfällt die ganze Regelung.`,
      );
    }
    if (w.kleinJahr !== null && w.grundmiete !== null) {
      const grenze = Math.floor((w.grundmiete * 12 * KLEINREPARATUR_RICHTWERT.jahrProzent) / 100);
      if (w.kleinJahr > grenze) {
        warnung(
          "kleinreparaturen.jahr",
          `Üblich ist in der Praxis eine Jahresgrenze von höchstens etwa ${KLEINREPARATUR_RICHTWERT.jahrProzent} % der Jahresgrundmiete, hier ${formatiereEuro(grenze)}.`,
        );
      }
    }
    if (w.kleinEinzel !== null && w.kleinJahr !== null && w.kleinJahr < w.kleinEinzel) {
      warnung("kleinreparaturen.jahr", "Die Jahresgrenze ist kleiner als die Grenze je Reparatur.");
    }
  }

  // Betriebskosten
  if (a.betriebskosten.art === "PAUSCHALE" && a.betriebskosten.heizung === "IN_BETRIEBSKOSTEN") {
    warnung(
      "betriebskosten.heizung",
      "Bei zentraler Heizung oder Warmwasserversorgung verlangt die Heizkostenverordnung eine Abrechnung nach Verbrauch; eine Pauschale für diese Kosten ist dann nicht zulässig. Heizkosten besser getrennt vorauszahlen lassen.",
    );
  }
  if (a.betriebskosten.heizung === "MIETER_DIREKT" && w.heizBetrag) {
    warnung(
      "betriebskosten.heizung",
      `Vorgesehen sind ${formatiereEuro(w.heizBetrag)} Heizkosten im Monat. Zahlt der Mieter direkt an den Versorger, stehen sie nicht im Vertrag; bitte Angebot und Vertrag abgleichen.`,
    );
  }
  if (new Set(a.betriebskosten.jeKostenart.map((x) => x.nr)).size < a.betriebskosten.jeKostenart.length) {
    fehlerAn("betriebskosten.jeKostenart", "Jede Kostenart kann nur einen Umlageschlüssel haben.");
  }
  if ([a.betriebskosten.schluessel, ...a.betriebskosten.jeKostenart.map((x) => x.schluessel)].includes("WEG") && a.mietsache.art !== "EIGENTUMSWOHNUNG" && a.mietsache.art !== "HAUS") {
    warnung("betriebskosten.schluessel", "„Wie in der Eigentümergemeinschaft“ passt nur, wenn die Einheit zu einer WEG gehört (§ 556a Abs. 3 BGB).");
  }
  if (a.betriebskosten.schluessel === "MITEIGENTUM" && a.mietsache.art !== "EIGENTUMSWOHNUNG" && a.mietsache.art !== "HAUS") {
    warnung("betriebskosten.schluessel", "Die Umlage nach Miteigentumsanteilen ist für vermietete Eigentumswohnungen gedacht (§ 556a Abs. 3 BGB).");
  }

  // Strom aus einer Anlage des Hauses (Vorlage 1.5)
  const strom = stromHindernis(a);
  if (strom) fehlerAn(strom.feld, strom.text);

  // Haus (Vorlage 1.1)
  if (a.mietsache.art === "HAUS" && a.haus.wartung === "MIETER") {
    warnung(
      "haus.wartung",
      "Ob der Mieter Schornsteinfeger und Wartung selbst beauftragen muss, ist rechtlich nicht abschließend geklärt. Sicherer ist es, wenn der Vermieter beauftragt und die Kosten als Betriebskosten umlegt.",
    );
  }
  if (a.mietsache.art === "HAUS" && a.betriebskosten.schluessel === "MITEIGENTUM") {
    warnung("betriebskosten.schluessel", "Die Umlage nach Miteigentumsanteilen passt nur, wenn das Haus zu einer WEG gehört.");
  }

  if (o.vollstaendig) {
    pruefePflicht(w, (feld, text) => {
      if (!hat(feld)) h.push({ feld, text, stufe: "fehler", pflicht: true });
    });
  }
  return h;
}

/** Pflichtangaben für das Erzeugen des Vertrags. */
function pruefePflicht(w: Gelesen["werte"], fehlt: (feld: string, text: string) => void) {
  const a = w.angaben;
  const leer = (s: string) => !s.trim();
  const pflicht = (feld: string, wert: unknown) => {
    if (wert === null || wert === undefined || (typeof wert === "string" && leer(wert))) fehlt(feld, "Bitte angeben.");
  };
  pflicht("vermieter.name", a.vermieter.name);
  pflicht("vermieter.anschrift", a.vermieter.anschrift);
  a.weitereVermieter.forEach((v, i) => {
    pflicht(`weitereVermieter.${i}.name`, v.name);
    pflicht(`weitereVermieter.${i}.anschrift`, v.anschrift);
  });
  if (a.mieter.length === 0) fehlt("mieter", "Bitte mindestens einen Mieter angeben.");
  a.mieter.forEach((m, i) => pflicht(`mieter.${i}.name`, m.name));
  pflicht("mietsache.bezeichnung", a.mietsache.bezeichnung);
  pflicht("mietsache.strasse", a.mietsache.strasse);
  pflicht("mietsache.plz", a.mietsache.plz);
  pflicht("mietsache.ort", a.mietsache.ort);
  if (a.mietsache.art === "ANDERES") pflicht("mietsache.artText", a.mietsache.artText);
  if (a.mietsache.art === "HAUS" && a.haus.grundstueck === "TEIL") pflicht("haus.grundstueckText", a.haus.grundstueckText);
  if (a.mietsache.raeume.includes("SONSTIGES")) {
    pflicht("mietsache.raeumeText", a.mietsache.raeumeText);
  }
  w.schluessel.forEach((s, i) => {
    pflicht(`mietsache.schluessel.${i}.art`, s.art);
    if (s.anzahl === null) fehlt(`mietsache.schluessel.${i}.anzahl`, "Bitte die Anzahl angeben oder die Zeile entfernen.");
  });
  pflicht("mietzeit.beginn", w.beginn);
  if (a.mietzeit.art === "ZEITMIETVERTRAG") pflicht("mietzeit.ende", w.ende);
  else if (a.mietzeit.verzicht) pflicht("mietzeit.verzichtBis", w.verzichtBis);
  pflicht("miete.grundmiete", w.grundmiete);
  if (a.miete.bremse === "VORMIETE") pflicht("miete.vormiete", w.vormiete);
  if (a.miete.bremse === "AUSNAHME") pflicht("miete.ausnahme", a.miete.ausnahme);
  if (a.miete.erhoehung === "STAFFEL") {
    if (w.staffeln.length === 0) fehlt("miete.staffeln", "Bitte mindestens eine Staffel angeben.");
    w.staffeln.forEach((s, i) => {
      pflicht(`miete.staffeln.${i}.ab`, s.ab);
      pflicht(`miete.staffeln.${i}.betrag`, s.betrag);
    });
  }
  pflicht("betriebskosten.betrag", w.bkBetrag);
  if (a.betriebskosten.heizung === "GETRENNT") pflicht("betriebskosten.heizBetrag", w.heizBetrag);
  if (!a.zahlung.lastschrift) {
    pflicht("zahlung.iban", w.iban);
    pflicht("zahlung.inhaber", a.zahlung.inhaber);
  }
  if (!a.zustand.art) fehlt("zustand.art", "Bitte den Zustand bei Übergabe wählen.");
  if (a.zustand.art === "BESCHREIBUNG") pflicht("zustand.beschreibung", a.zustand.beschreibung);
  if (a.kleinreparaturen.aktiv) {
    pflicht("kleinreparaturen.einzel", w.kleinEinzel);
    pflicht("kleinreparaturen.jahr", w.kleinJahr);
  }
}

/** Nur die Fehler, als Meldungen je Feld (für EingabeFehler). */
export function fehlerJeFeld(hinweise: Hinweis[]): Record<string, string> {
  const ergebnis: Record<string, string> = {};
  for (const x of hinweise) if (x.stufe === "fehler" && !ergebnis[x.feld]) ergebnis[x.feld] = x.text;
  return ergebnis;
}
