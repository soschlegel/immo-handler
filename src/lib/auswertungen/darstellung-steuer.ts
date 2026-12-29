// Darstellung der Themen „Steuer im Überblick“ und „Darlehen und Vermögen“ (Paket „auswertungen“). Reine Funktionen.

import { formatiereDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { RUBRIK_SEITE, RUBRIK_TEXT, type Rubrik } from "@/lib/steuer/rubriken";
import { centText, jahresTabelle, karte, jahrName, mitUmfangText, STRICH, UMFANG_ERKLAERUNG, umfangBaustein, zinsText, type Baustein, type ThemaDarstellung } from "./darstellung-bausteine";
import type { Auswertung, DarlehenDaten, Kennzahl, Restschuld, SteuerDaten, VermoegenJahr } from "./typen";

const GRUPPEN: { name: string; rubriken: Rubrik[] }[] = [
  { name: "Abschreibung", rubriken: ["AFA", "AFA_BEWEGLICH"] },
  { name: "Schuldzinsen", rubriken: ["SCHULDZINSEN"] },
  { name: "Erhaltung", rubriken: ["ERHALTUNG"] },
  { name: "Umlagefähige laufende Kosten", rubriken: ["LAUFENDE_KOSTEN"] },
  { name: "Verwaltung und Sonstiges", rubriken: ["VERWALTUNG", "SONSTIGE_WERBUNGSKOSTEN"] },
];

export function steuer(d: SteuerDaten, a: Auswertung): ThemaDarstellung {
  const sicht = "Steuerliche Sicht des Steuer-Reports: nur steuerrelevante Buchungen im Jahr der Zahlung, dazu Abschreibung, Rücklage und verteilter Erhaltungsaufwand.";
  const erklaerungen = [
    "Alle Zahlen stammen aus dem Steuer-Report des jeweiligen Jahres; dort stehen die einzelnen Buchungen und Rechenwege.",
    "Werbungskosten sind die Ausgaben, die der Report in Anlehnung an die Anlage V ansetzt. Eine Aussage zur Steuerlast ist das nicht.",
    "Beträge nach § 35a EStG gelten selbst genutzten Einheiten, stehen in voller Höhe da und zählen nicht zum Ergebnis der Vermietung.",
  ];
  const mit35a = d.jahre.some((j) => j.paragraf35a.dienstleistungenCent !== 0 || j.paragraf35a.handwerkerCent !== 0);
  const bausteine: Baustein[] = [];
  const jahre = d.jahre.map((j) => j.jahr);
  const kategorien = jahre.map(String);
  if (d.bereiche.length === 0) bausteine.push({ art: "leer", titel: "Für diesen Zeitraum gibt es keine steuerrelevanten Buchungen und keine Abschreibung." });
  else {
    const letztes = d.jahre[d.jahre.length - 1];
    const rubrikWert = (j: SteuerDaten["jahre"][number], rubriken: readonly Rubrik[]) => j.rubriken.filter((r) => rubriken.includes(r.rubrik)).reduce((s, r) => s + r.cent, 0);
    bausteine.push(
      {
        art: "kennzahlen",
        eintraege: [
          { titel: "Einnahmen", wert: euroText(letztes.einnahmenCent), zusatz: jahrName(letztes.jahr, a) },
          { titel: "Werbungskosten", wert: euroText(letztes.werbungskostenCent), zusatz: jahrName(letztes.jahr, a) },
          { titel: "Ergebnis", wert: euroText(letztes.ergebnisCent), zusatz: jahrName(letztes.jahr, a) },
          { titel: "Abschreibung", wert: euroText(letztes.abschreibungCent), zusatz: jahrName(letztes.jahr, a) },
          { titel: "Schuldzinsen", wert: euroText(letztes.schuldzinsenCent), zusatz: jahrName(letztes.jahr, a) },
        ],
      },
      {
        art: "diagramm",
        id: "ergebnis",
        titel: "Einnahmen, Werbungskosten und Ergebnis",
        diagramm: {
          art: "gestapelt",
          kategorien,
          reihen: [
            { name: "Einnahmen", stil: 0, werte: d.jahre.map((j) => j.einnahmenCent) },
            { name: "Werbungskosten", stil: 1, werte: d.jahre.map((j) => (j.werbungskostenCent === 0 ? 0 : -j.werbungskostenCent)) },
          ],
          linie: { name: "Ergebnis", werte: d.jahre.map((j) => j.ergebnisCent) },
        },
        tabelle: {
          spalten: ["Jahr", "Zu prüfen", "Einnahmen", "Werbungskosten", "Ergebnis"].map((titel) => ({ titel })),
          zeilen: d.jahre.map((j) => ({ zellen: [jahrName(j.jahr, a), String(j.zuPruefen), euroText(j.einnahmenCent), euroText(j.werbungskostenCent), euroText(j.ergebnisCent)], href: `/finanzen?reiter=report&rjahr=${j.jahr}${a.eigentuemer ? `&eigentuemer=${a.eigentuemer.id}` : ""}` })),
        },
      },
      {
        art: "diagramm",
        id: "werbungskosten",
        titel: "Werbungskosten nach Gruppen",
        diagramm: { art: "gestapelt", kategorien, reihen: GRUPPEN.map((g, i) => ({ name: g.name, stil: i, werte: d.jahre.map((j) => rubrikWert(j, g.rubriken)) })) },
        tabelle: jahresTabelle(
          jahre,
          a,
          [
            ...letztes.rubriken
              .filter((r) => RUBRIK_SEITE[r.rubrik] === "werbungskosten" && d.jahre.some((j) => rubrikWert(j, [r.rubrik]) !== 0))
              .map((r) => ({ name: RUBRIK_TEXT[r.rubrik] as string, werte: d.jahre.map((j) => rubrikWert(j, [r.rubrik])) })),
            { name: "Summe Werbungskosten", werte: d.jahre.map((j) => j.werbungskostenCent), fett: true },
          ],
          "Rubrik",
        ),
      },
    );
    if (d.bereiche.length > 1) {
      bausteine.push({
        art: "tabelle",
        id: "bereiche",
        titel: "Ergebnis je Einheit und Objekt",
        tabelle: jahresTabelle(
          jahre,
          a,
          [...d.bereiche.map((b) => ({ name: b.titel, werte: b.jahre.map((j) => j.ergebnisCent) })), { name: "Gesamt", werte: d.jahre.map((j) => j.ergebnisCent), fett: true }],
          "Einheit oder Objekt",
        ),
      });
    }
  }
  if (mit35a) {
    bausteine.push({
      art: "tabelle",
      id: "paragraf35a",
      titel: "§ 35a EStG für selbst genutzte Einheiten",
      text: "Getrennt vom Ergebnis der Vermietung, volle Beträge.",
      tabelle: {
        spalten: ["Jahr", "Haushaltsnahe Dienstleistungen", "Handwerkerleistungen", "davon Lohnanteil"].map((titel) => ({ titel })),
        zeilen: d.jahre.map((j) => ({ zellen: [jahrName(j.jahr, a), euroText(j.paragraf35a.dienstleistungenCent), euroText(j.paragraf35a.handwerkerCent), euroText(j.paragraf35a.lohnanteilCent)] })),
      },
    });
  }
  return { sicht, bausteine, erklaerungen };
}

const RESTSCHULD_ZUSATZ: Record<NonNullable<Restschuld["art"]>, string> = { eingetragen: "", gerechnet: " (gerechnet)", vorBeginn: " (vor Beginn)", beendet: " (beendet)" };
const restText = (r: Restschuld | null) => (r === null || r.cent === null ? STRICH : `${euroText(r.cent)}${r.art ? RESTSCHULD_ZUSATZ[r.art] : ""}`);

/** Steht der Umfang schon am Kaufpreis der Zeile? */
const gleicherUmfang = (j: VermoegenJahr) => j.kaufpreisCent.umfang?.ueber === j.eigenkapitalCent.umfang?.ueber && j.kaufpreisCent.umfang?.von === j.eigenkapitalCent.umfang?.von;

export function darlehen(d: DarlehenDaten, a: Auswertung): ThemaDarstellung {
  const sicht = "Stand am 31.12. jedes Jahres, im laufenden Jahr heute; Zinsen und Tilgung laut Buchungen im Jahr der Zahlung.";
  const erklaerungen = [
    "Restschuld: Ausgehend von der eingetragenen Restschuld mit Stichtag rechnet die App Monat für Monat mit der eingetragenen Rate und dem Zinssatz vor und zurück; Sondertilgungen kennt sie nur über eine nachgetragene Restschuld.",
    "Nach dem Ende der Zinsbindung sind Zinssatz und Rate unbekannt; dann steht kein Wert da.",
    "Rechnerisches Eigenkapital = Kaufpreis minus Restschuld. Das ist keine Bewertung: Wertänderungen und Nebenkosten des Kaufs sind nicht enthalten.",
    "Fehlt bei einzelnen Einheiten Kaufpreis, Kaufdatum oder Restschuld, zählen Kaufpreis und Restschuld nur der übrigen; dabei steht, über wie viele gerechnet ist. Ein Darlehen am Objekt gehört zu allen seinen Einheiten: Fehlt eine, bleibt das ganze Objekt außen vor.",
    "Selbst genutzte Einheiten zählen hier voll mit, auch bei Zinsen und Tilgung.",
  ];
  const mitZahlung = d.jahre.some((j) => j.zinsenCent !== 0 || j.tilgungCent !== 0);
  const mitKaufpreis = d.jahre.some((j) => (j.kaufpreisCent.wert ?? 0) > 0);
  if (d.darlehen.length === 0 && !mitZahlung && !mitKaufpreis) return { sicht, erklaerungen, bausteine: [{ art: "leer", titel: "Für diese Auswahl sind weder Darlehen noch vollständige Kaufpreise eingetragen." }] };
  const letztes = d.jahre[d.jahre.length - 1];
  const kategorien = d.jahre.map((j) => String(j.jahr));
  const stand = `am ${formatiereDatum(letztes.stichtag)}`;
  const aus = letztes.eigenkapitalAus;
  const naechste = d.darlehen.filter((x) => x.zinsbindungBis && x.zinsbindungBis.getTime() >= a.stand.getTime()).sort((x, y) => x.zinsbindungBis!.getTime() - y.zinsbindungBis!.getTime())[0];
  const bausteine: Baustein[] = [
    {
      art: "kennzahlen",
      eintraege: [
        karte("Restschuld", letztes.restschuldCent, centText, stand),
        karte("Kaufpreis", letztes.kaufpreisCent, centText, stand),
        karte("Rechnerisches Eigenkapital", letztes.eigenkapitalCent, centText, letztes.eigenkapitalCent.umfang && aus ? `Kaufpreis ${euroText(aus.kaufpreisCent)} minus Restschuld ${euroText(aus.restschuldCent)}, keine Bewertung` : "Kaufpreis minus Restschuld, keine Bewertung"),
        ...(naechste ? [{ titel: "Nächstes Ende einer Zinsbindung", wert: formatiereDatum(naechste.zinsbindungBis!), zusatz: `${naechste.bank}, ${naechste.ort}` }] : []),
      ],
    },
    ...umfangBaustein([
      { titel: "Kaufpreis", k: letztes.kaufpreisCent },
      { titel: "Rechnerisches Eigenkapital", k: letztes.eigenkapitalCent },
    ]),
  ];
  const teilweise = d.jahre.some((j) => j.kaufpreisCent.umfang || j.eigenkapitalCent.umfang);
  const linien = [
    { name: "Restschuld", stil: 0, werte: d.jahre.map((j) => j.restschuldCent.wert) },
    { name: "Kaufpreis", stil: 1, werte: d.jahre.map((j) => j.kaufpreisCent.wert) },
  ].filter((r) => r.werte.some((w) => w !== null));
  if (linien.length > 0 && (d.darlehen.length > 0 || mitKaufpreis)) {
    bausteine.push({
      art: "diagramm",
      id: "restschuld",
      titel: "Restschuld und Kaufpreis",
      text: teilweise ? `Der Kaufpreis zählt nur Einheiten, bei denen er samt Kaufdatum eingetragen ist, die Restschuld alle Darlehen. ${UMFANG_ERKLAERUNG} Das gilt ebenso für das Eigenkapital.` : undefined,
      diagramm: { art: "linie", kategorien, reihen: linien },
      tabelle: {
        spalten: ["Jahr", "Restschuld", "Kaufpreis", "Rechnerisches Eigenkapital"].map((titel) => ({ titel })),
        zeilen: d.jahre.map((j) => ({ zellen: [jahrName(j.jahr, a), centText(j.restschuldCent), mitUmfangText(j.kaufpreisCent, centText), (gleicherUmfang(j) ? centText : (k: Kennzahl) => mitUmfangText(k, centText))(j.eigenkapitalCent)] })),
      },
    });
  }
  if (mitZahlung) {
    bausteine.push({
      art: "diagramm",
      id: "zahlungen",
      titel: "Zinsen und Tilgung je Jahr",
      text: "Laut Buchungen. Raten, die nicht gebucht sind, fehlen.",
      diagramm: {
        art: "gestapelt",
        kategorien,
        reihen: [
          { name: "Tilgung", stil: 0, werte: d.jahre.map((j) => j.tilgungCent) },
          { name: "Zinsen", stil: 1, werte: d.jahre.map((j) => j.zinsenCent) },
        ],
      },
      tabelle: {
        spalten: ["Jahr", "Zinsen", "Tilgung", "Zusammen"].map((titel) => ({ titel })),
        zeilen: d.jahre.map((j) => ({ zellen: [jahrName(j.jahr, a), euroText(j.zinsenCent), euroText(j.tilgungCent), euroText(j.zinsenCent + j.tilgungCent)] })),
      },
    });
  } else if (d.darlehen.length > 0) bausteine.push({ art: "text", titel: "Zinsen und Tilgung je Jahr", saetze: ["Für diesen Zeitraum gibt es keine Buchungen der Kategorien Darlehenszinsen und Tilgung."] });
  if (d.darlehen.length > 0) {
    bausteine.push({
      art: "tabelle",
      id: "darlehen",
      titel: "Darlehen",
      tabelle: {
        spalten: [{ titel: "Darlehen" }, { titel: "Betrag" }, { titel: "Zinssatz" }, { titel: "Zinsbindung bis" }, { titel: "Restschuld dann" }, { titel: `Restschuld ${stand}` }],
        zeilen: d.darlehen.map((x) => ({
          zellen: [`${x.bank}, ${x.ort}`, euroText(x.betragCent), x.zinssatzTausendstel === null ? STRICH : zinsText(x.zinssatzTausendstel), x.zinsbindungBis ? formatiereDatum(x.zinsbindungBis) : STRICH, restText(x.restBeiZinsbindungsende), restText(x.jahre[x.jahre.length - 1])],
          href: "/finanzen?reiter=darlehen",
        })),
      },
    });
  }
  return { sicht, bausteine, erklaerungen };
}
