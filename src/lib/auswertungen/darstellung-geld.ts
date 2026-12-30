// Darstellung der Themen „Überschuss und Rendite“ und „Ausgaben nach Kategorie“ (Paket „auswertungen“). Reine Funktionen.

import { formatiereDatum } from "@/lib/datum";
import { einheitReiterHref } from "@/lib/einheit-reiter";
import { KATEGORIE_BEZEICHNUNG } from "@/lib/finanzen";
import { euroText } from "@/lib/geld";
import { formatiereBp } from "@/lib/prozent";
import { bpText, centText, jahresTabelle, karte, jahrName, mitUmfangText, MONATE, selbstText, umfangBaustein, UMFANG_ERKLAERUNG, type Baustein, type TabellenDaten, type ThemaDarstellung } from "./darstellung-bausteine";
import type { AusgabenDaten, Auswertung, UeberschussDaten, UeberschussJahr } from "./typen";
import { zeitraumText } from "./wahl";

/** Letztes Jahr des Zeitraums mit einem Wert, sonst das letzte abgeschlossene (dort steht, was fehlt) */
function neuestes(jahre: readonly UeberschussJahr[], feld: "bruttorenditeBp" | "nettorenditeBp", a: Auswertung): UeberschussJahr {
  const rueckwaerts = [...jahre].reverse();
  return rueckwaerts.find((j) => j[feld].wert !== null) ?? rueckwaerts.find((j) => !a.laufendesJahr || j.jahr < a.wahl.bis) ?? jahre[jahre.length - 1];
}

export function ueberschuss(d: UeberschussDaten, a: Auswertung): ThemaDarstellung {
  const sicht = "Alle Buchungen im Jahr der Zahlung, auch nicht steuerrelevante, mit Zinsen und Tilgung.";
  const erklaerungen = [
    "Überschuss = Einnahmen − Ausgaben laut Buchungen, einschließlich Zinsen und Tilgung.",
    "Bruttomietrendite = gebuchte Kaltmieten eines Jahres geteilt durch den Kaufpreis.",
    "Nettomietrendite = Einnahmen minus Ausgaben ohne Zinsen und Tilgung, geteilt durch den Kaufpreis (ohne Nebenkosten des Kaufs).",
    "Renditen gibt es nur für volle Jahre: nicht für das laufende Jahr, das Kaufjahr und Jahre mit zeitweiser Selbstnutzung.",
    "Fehlen bei einzelnen Einheiten Kaufpreis oder Mietbuchungen oder ist ihr Jahr nicht voll, zählen Mieten, Ausgaben und Kaufpreis nur der übrigen Einheiten; dabei steht, über wie viele gerechnet ist. Ausgaben am Objekt zählen dann nur, wenn keine seiner Einheiten fehlt. Ganzjährig selbst genutzte und noch nicht gekaufte Einheiten zählen nie.",
    "Leerstand = Tage ohne Mietverhältnis und ohne Selbstnutzung im Verhältnis zu allen Tagen ohne Selbstnutzung, ab Kaufdatum (ohne Kaufdatum ab dem ersten eingetragenen Mietverhältnis).",
    "Kaltmiete je m² = vereinbarte Kaltmiete im Monat am 31.12. (im laufenden Jahr heute) geteilt durch die Wohnfläche der dann vermieteten Einheiten, ohne Stellplätze.",
    "Fehlen bei einzelnen Einheiten Kaufdatum und Mietverhältnis (Leerstand) oder Kaltmiete bzw. Wohnfläche (Kaltmiete je m²), rechnen auch diese beiden nur über die übrigen; dabei steht, über wie viele. Beim Leerstand zählen die im Jahr vermietbaren Einheiten, bei der Kaltmiete je m² die am Stichtag vermieteten.",
    "Ausgaben für Zeiten, in denen Sie eine Einheit selbst nutzen, zählen nicht mit – taggenau wie im Steuer-Report.",
  ];
  if (d.jahre.every((j) => j.einnahmenCent === 0 && j.ausgabenCent === 0 && j.selbstnutzungCent === 0)) return { sicht, erklaerungen, bausteine: [{ art: "leer", titel: "Für diesen Zeitraum gibt es keine Buchungen." }] };
  const letztes = d.jahre[d.jahre.length - 1];
  const brutto = neuestes(d.jahre, "bruttorenditeBp", a);
  const netto = neuestes(d.jahre, "nettorenditeBp", a);
  const tilgung = d.jahre.reduce((s, j) => s + j.tilgungCent, 0);
  const zeitraum = zeitraumText(a.wahl);
  const grundTabelle = (erste: string, zeilen: { name: string; s: { einnahmenCent: number; ausgabenCent: number; ueberschussCent: number }; fett?: boolean }[]): TabellenDaten => ({
    spalten: [{ titel: erste }, { titel: "Einnahmen" }, { titel: "Ausgaben" }, { titel: "Überschuss" }],
    zeilen: zeilen.map((z) => ({ zellen: [z.name, euroText(z.s.einnahmenCent), euroText(z.s.ausgabenCent), euroText(z.s.ueberschussCent)], fett: z.fett })),
  });
  const reihen = (liste: { einnahmenCent: number; ausgabenCent: number; ueberschussCent: number }[]) => ({
    reihen: [
      { name: "Einnahmen", stil: 0, werte: liste.map((x) => x.einnahmenCent) },
      { name: "Ausgaben", stil: 1, werte: liste.map((x) => (x.ausgabenCent === 0 ? 0 : -x.ausgabenCent)) },
    ],
    linie: { name: "Überschuss", werte: liste.map((x) => x.ueberschussCent) },
  });
  const orte = [...d.orte].filter((o) => o.gesamt.einnahmenCent !== 0 || o.gesamt.ausgabenCent !== 0).sort((x, y) => y.gesamt.ueberschussCent - x.gesamt.ueberschussCent);
  const bausteine: Baustein[] = [
    {
      art: "kennzahlen",
      eintraege: [
        { titel: "Einnahmen", wert: euroText(d.gesamt.einnahmenCent), zusatz: zeitraum },
        { titel: "Ausgaben", wert: euroText(d.gesamt.ausgabenCent), zusatz: tilgung > 0 ? `davon Tilgung ${euroText(tilgung)}` : zeitraum },
        { titel: "Überschuss", wert: euroText(d.gesamt.ueberschussCent), zusatz: zeitraum },
        karte("Bruttomietrendite", brutto.bruttorenditeBp, bpText, String(brutto.jahr)),
        karte("Nettomietrendite", netto.nettorenditeBp, bpText, String(netto.jahr)),
        karte("Leerstand", letztes.leerstandBp, bpText, `${jahrName(letztes.jahr, a)}${letztes.leerstandTage !== null ? `, ${letztes.leerstandTage} ${letztes.leerstandTage === 1 ? "Tag" : "Tage"}` : ""}`),
        karte("Kaltmiete je m²", letztes.kaltmieteJeQmCent, centText, jahrName(letztes.jahr, a)),
      ],
    },
    ...umfangBaustein([
      { titel: `Bruttomietrendite ${brutto.jahr}`, k: brutto.bruttorenditeBp },
      { titel: `Nettomietrendite ${netto.jahr}`, k: netto.nettorenditeBp },
      { titel: `Leerstand ${jahrName(letztes.jahr, a)}`, k: letztes.leerstandBp },
      { titel: `Kaltmiete je m² ${jahrName(letztes.jahr, a)}`, k: letztes.kaltmieteJeQmCent },
    ]),
  ];
  const teilweise = d.jahre.some((j) => [j.bruttorenditeBp, j.nettorenditeBp, j.leerstandBp, j.kaltmieteJeQmCent].some((k) => k.umfang));
  if (d.monate) {
    bausteine.push({
      art: "diagramm",
      id: "verlauf",
      titel: `Einnahmen und Ausgaben ${zeitraum} je Monat`,
      diagramm: { art: "gestapelt", kategorien: MONATE, ...reihen(d.monate) },
      tabelle: grundTabelle("Monat", [...d.monate.map((m) => ({ name: MONATE[m.monat], s: m })), { name: "Summe", s: d.gesamt, fett: true }]),
    });
  } else {
    bausteine.push({
      art: "diagramm",
      id: "verlauf",
      titel: "Einnahmen und Ausgaben je Jahr",
      diagramm: { art: "gestapelt", kategorien: d.jahre.map((j) => String(j.jahr)), ...reihen(d.jahre) },
      tabelle: grundTabelle("Jahr", [...d.jahre.map((j) => ({ name: jahrName(j.jahr, a), s: j })), { name: "Summe", s: d.gesamt, fett: true }]),
    });
  }
  bausteine.push({
    art: "tabelle",
    id: "kennzahlen",
    titel: "Kennzahlen je Jahr",
    text: `Brutto = Kaltmieten geteilt durch den Kaufpreis. Netto = Einnahmen minus Ausgaben ohne Zinsen und Tilgung, geteilt durch den Kaufpreis. „–“: Es fehlt eine Angabe oder das Jahr ist nicht voll.${teilweise ? ` ${UMFANG_ERKLAERUNG}` : ""}`,
    tabelle: {
      spalten: ["Jahr", "Brutto", "Netto", "Leerstand", "Kaltmiete je m²"].map((titel) => ({ titel })),
      zeilen: d.jahre.map((j) => ({ zellen: [jahrName(j.jahr, a), mitUmfangText(j.bruttorenditeBp, bpText), mitUmfangText(j.nettorenditeBp, bpText), mitUmfangText(j.leerstandBp, bpText), mitUmfangText(j.kaltmieteJeQmCent, centText)] })),
    },
  });
  if (orte.length > 1) {
    bausteine.push(
      {
        art: "diagramm",
        id: "orte",
        titel: `Überschuss je Einheit und Objekt ${zeitraum}`,
        text: "Buchungen am Objekt sind nicht auf die Einheiten verteilt, außer das Objekt hat nur eine.",
        diagramm: { art: "quer", kategorien: orte.map((o) => o.titel), reihen: [{ name: "Überschuss", stil: 0, werte: orte.map((o) => o.gesamt.ueberschussCent) }] },
      },
      {
        art: "tabelle",
        id: "orte-tabelle",
        titel: `Je Einheit und Objekt ${zeitraum}`,
        text: "Renditen aus dem neuesten vollen Jahr des Zeitraums.",
        tabelle: {
          spalten: ["Einheit oder Objekt", "Brutto", "Netto", "Einnahmen", "Ausgaben", "Überschuss"].map((titel) => ({ titel })),
          zeilen: [
            ...orte.map((o) => ({
              zellen: [o.titel, bpText(neuestes(o.jahre, "bruttorenditeBp", a).bruttorenditeBp), bpText(neuestes(o.jahre, "nettorenditeBp", a).nettorenditeBp), euroText(o.gesamt.einnahmenCent), euroText(o.gesamt.ausgabenCent), euroText(o.gesamt.ueberschussCent)],
              href: o.art === "wohnung" ? einheitReiterHref(o.id, "geld") : undefined,
            })),
            { zellen: ["Summe", mitUmfangText(brutto.bruttorenditeBp, bpText), mitUmfangText(netto.nettorenditeBp, bpText), euroText(d.gesamt.einnahmenCent), euroText(d.gesamt.ausgabenCent), euroText(d.gesamt.ueberschussCent)], fett: true },
          ],
        },
      },
    );
  }
  if (d.gesamt.selbstnutzungCent > 0) bausteine.push({ art: "text", saetze: [selbstText(d.gesamt.selbstnutzungCent)] });
  return { sicht, bausteine, erklaerungen };
}

export function ausgaben(d: AusgabenDaten, a: Auswertung): ThemaDarstellung {
  const sicht = "Alle Ausgaben im Jahr der Zahlung, auch nicht steuerrelevante, mit Zinsen und Tilgung.";
  const erklaerungen = [
    "Jede Ausgabe zählt mit der Kategorie ihrer Buchung. Erstattungen sind Einnahmen und mindern hier nichts.",
    "Buchungen sagen nicht, ob sie umlagefähig sind. Die Aufteilung kommt aus den Posten der Hausgeldabrechnungen und gilt für das Abrechnungsjahr, nicht für das Jahr der Zahlung.",
    "Ausgaben für Zeiten der Selbstnutzung zählen nicht mit – taggenau wie im Steuer-Report.",
  ];
  const zeitraum = zeitraumText(a.wahl);
  const bausteine: Baustein[] = [];
  if (d.kategorien.length === 0) bausteine.push({ art: "leer", titel: "Für diesen Zeitraum gibt es keine Ausgaben." });
  else {
    const erste = d.kategorien[0];
    bausteine.push(
      {
        art: "kennzahlen",
        eintraege: [
          { titel: "Ausgaben", wert: euroText(d.gesamtCent), zusatz: zeitraum },
          { titel: "Größte Kategorie", wert: KATEGORIE_BEZEICHNUNG[erste.kategorie], zusatz: `${euroText(erste.cent)}, ${formatiereBp(erste.anteilBp ?? 0, "ohneNullen")}` },
          { titel: "Ohne Tilgung", wert: euroText(d.gesamtCent - (d.kategorien.find((k) => k.kategorie === "TILGUNG")?.cent ?? 0)), zusatz: "Tilgung baut Schulden ab" },
        ],
      },
      {
        art: "diagramm",
        id: "kategorien",
        titel: `Ausgaben nach Kategorie ${zeitraum}`,
        diagramm: { art: "quer", kategorien: d.kategorien.map((k) => `${KATEGORIE_BEZEICHNUNG[k.kategorie]} (${formatiereBp(k.anteilBp ?? 0, "ohneNullen")})`), reihen: [{ name: "Ausgaben", stil: 0, werte: d.kategorien.map((k) => k.cent) }] },
      },
    );
    if (d.jahre.length > 1) {
      const vorn = d.kategorien.length <= 5 ? d.kategorien : d.kategorien.slice(0, 4);
      const rest = d.kategorien.slice(vorn.length);
      bausteine.push({
        art: "diagramm",
        id: "verlauf",
        titel: "Ausgaben je Jahr",
        diagramm: {
          art: "gestapelt",
          kategorien: d.jahre.map((j) => String(j.jahr)),
          reihen: [
            ...vorn.map((k, i) => ({ name: KATEGORIE_BEZEICHNUNG[k.kategorie], stil: i, werte: k.jahre.map((j) => j.cent) })),
            ...(rest.length > 0 ? [{ name: "Übrige", stil: 4, werte: d.jahre.map((_, i) => rest.reduce((s, k) => s + k.jahre[i].cent, 0)) }] : []),
          ],
        },
        tabelle: jahresTabelle(
          d.jahre.map((j) => j.jahr),
          a,
          [...d.kategorien.map((k) => ({ name: KATEGORIE_BEZEICHNUNG[k.kategorie] as string, werte: k.jahre.map((j) => j.cent) })), { name: "Summe", werte: d.jahre.map((j) => j.cent), fett: true }],
          "Kategorie",
        ),
      });
    }
    if (d.groesste.length > 0) {
      bausteine.push({
        art: "tabelle",
        id: "groesste",
        titel: "Größte Posten",
        tabelle: {
          spalten: [{ titel: "Buchung" }, { titel: "Datum", text: true }, { titel: "Ort", text: true }, { titel: "Betrag" }],
          zeilen: d.groesste.map((p) => ({ zellen: [p.beschreibung ? `${KATEGORIE_BEZEICHNUNG[p.kategorie]}: ${p.beschreibung.slice(0, 120)}` : KATEGORIE_BEZEICHNUNG[p.kategorie], formatiereDatum(p.datum), p.ort, euroText(p.cent)] })),
        },
      });
    }
  }
  if (d.hausgeld.length > 0) {
    bausteine.push({
      art: "diagramm",
      id: "umlagefaehig",
      titel: "Umlagefähig laut Hausgeldabrechnungen",
      text: "Nach Abrechnungsjahr; Jahre ohne Abrechnung fehlen.",
      diagramm: {
        art: "gestapelt",
        kategorien: d.hausgeld.map((h) => String(h.jahr)),
        reihen: [
          { name: "umlagefähig", stil: 0, werte: d.hausgeld.map((h) => h.umlagefaehigCent) },
          { name: "nicht umlagefähig", stil: 1, werte: d.hausgeld.map((h) => h.nichtUmlagefaehigCent) },
        ],
      },
      tabelle: {
        spalten: ["Jahr", "umlagefähig", "nicht umlagefähig", "Abrechnungen"].map((titel) => ({ titel })),
        zeilen: d.hausgeld.map((h) => ({ zellen: [String(h.jahr), euroText(h.umlagefaehigCent), euroText(h.nichtUmlagefaehigCent), String(h.abrechnungen)] })),
      },
    });
  }
  if (d.selbstnutzungCent > 0) bausteine.push({ art: "text", saetze: [selbstText(d.selbstnutzungCent)] });
  return { sicht, bausteine, erklaerungen };
}
