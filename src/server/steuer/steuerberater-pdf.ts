// PDF „Für den Steuerberater“ (Paket „steuer2“): ein Dokument je Jahr mit einer Summe – der des Steuer-Reports.
// Aufbau: Deckblatt (Vermieter, Objekte, Ergebnis je Bereich), Überleitung zur Jahresmappe, „Bitte prüfen“, je Bereich die
// Gliederung in Anlehnung an die Anlage V mit Abschreibungen, Anhang mit den Buchungen je Rubrik und Belegverzeichnis.
// Jeder Posten steht im Anhang einmal. Abschreibung, Verteilung nach § 82b EStDV und Rücklage haben beim Bereich zusätzlich eine Herleitung; der
// Rechenweg steht nur dort, die Zeile im Anhang verweist darauf (Paket „reste“: vorher stand er an beiden Stellen, ohne Bezug zueinander).
// Gerechnet wird hier nichts: alle Zahlen kommen aus `SteuerReport` und `ueberleitung`. Ohne Zeilennummern des Vordrucks.

import { formatiereDatum, heute } from "@/lib/datum";
import { formatiereAnteil } from "@/lib/eigentum";
import { euroText } from "@/lib/geld";
import type { Bereich, SteuerReport } from "@/lib/steuer-report";
import { satzText } from "@/lib/steuer/abschreibung";
import { vergleicheNachDatum, type GliederungPosten, type Gliederung, type RubrikBlock } from "@/lib/steuer/gliederung";
import { buendleHinweise, pruefenUeberschrift } from "@/lib/steuer/hinweise";
import { SEITE_TEXT, type Seite } from "@/lib/steuer/rubriken";
import { ueberleitungBetrag, ueberleitungSatz, type UeberleitungZeile } from "@/lib/steuer/ueberleitung";
import { GROESSE, PdfSatz } from "@/server/pdf/satz";

export interface SteuerberaterDaten {
  report: SteuerReport;
  ueberleitung: UeberleitungZeile[];
  /** „Alle Objekte“ oder Name des Objekts */
  bereichTitel: string;
  /** Vermieter bzw. gewählter Eigentümer: Name und Anschrift */
  vermieter: { name: string; anschrift: string }[];
  objekte: { name: string; anschrift: string; einheiten: string[] }[];
}

export interface BelegVerweis {
  kennung: string;
  id: string;
  titel: string;
}

/** Belege des Reports mit fortlaufender Kennung (B1, B2 …) in der Reihenfolge des Anhangs; jeder Beleg einmal. */
export function belegKennungen(report: SteuerReport): Map<string, BelegVerweis> {
  const m = new Map<string, BelegVerweis>();
  for (const r of report.gesamt.gliederung.rubriken) {
    for (const { posten } of anhangPosten(report, r)) {
      if (posten.beleg && !m.has(posten.beleg.id)) m.set(posten.beleg.id, { kennung: `B${m.size + 1}`, id: posten.beleg.id, titel: posten.beleg.titel });
    }
  }
  return m;
}

const bereicheVon = (r: SteuerReport): Bereich[] => [...r.wohnungen, ...r.objekte];

/** Was beim Bereich hergeleitet wird: Abschreibungsreihen, § 82b (Teile aus Vorjahren und Teil 1 des Jahres an der Buchung), Rücklage. */
function herleitung(b: Bereich) {
  const posten = b.gliederung.rubriken.flatMap((r) => r.posten);
  const reihen = (art: "afa" | "afaBeweglich") => b.zusatz.filter((z) => z.art === art && z.reihe);
  const gebaeude = reihen("afa");
  const beweglich = reihen("afaBeweglich");
  const verteilt = posten.filter((p) => p.schluessel.startsWith("verteilt:") || (p.schluessel.startsWith("buchung:") && p.soGerechnet?.includes("§ 82b")));
  const ruecklage = posten.filter((p) => p.schluessel.startsWith("ruecklage-"));
  return { gebaeude, beweglich, verteilt, ruecklage, schluessel: new Set([...[...gebaeude, ...beweglich].map((z) => z.id), ...[...verteilt, ...ruecklage].map((p) => p.schluessel)]) };
}

/**
 * Posten einer Rubrik über alle Bereiche, jeder einmal, in der Reihenfolge des Bildschirms (`vergleicheNachDatum`). `hergeleitet`: Der Rechenweg
 * steht beim Bereich.
 */
export function anhangPosten(report: SteuerReport, rubrik: Pick<RubrikBlock, "rubrik">): { bereich: string; posten: GliederungPosten; hergeleitet: boolean }[] {
  return bereicheVon(report)
    .flatMap((b) => {
      const { schluessel } = herleitung(b);
      return (b.gliederung.rubriken.find((x) => x.rubrik === rubrik.rubrik)?.posten ?? []).map((posten) => ({ bereich: b.titel, posten, hergeleitet: schluessel.has(posten.schluessel) }));
    })
    .sort((a, b) => vergleicheNachDatum(a.posten, b.posten));
}

const HINWEISE = [
  "Überschlag aus den in der Immobilienverwaltung erfassten Daten, keine Steuerberatung. Es gilt eine Summe: die des Steuer-Reports.",
  "Die Gliederung lehnt sich an die Anlage V an und nennt keine Zeilennummern (sie wechseln jährlich).",
  "Einnahmen und Ausgaben stehen im Jahr der Zahlung. Ausgaben selbst genutzter Einheiten zählen taggenau nur für die Tage ohne Selbstnutzung.",
];

/** Tabelle „Bezeichnung | Betrag“ einer Seite der Gliederung (nur Rubriken mit Posten), Summe fett. */
function seitenTabelle(satz: PdfSatz, g: Gliederung, seite: Seite) {
  const zeilen = g.rubriken.filter((r) => r.seite === seite && r.posten.length > 0).map((r) => [r.text, euroText(r.cent)]);
  zeilen.push([`Summe ${SEITE_TEXT[seite]}`, euroText(seite === "einnahmen" ? g.einnahmenCent : g.werbungskostenCent)]);
  satz.tabelle({ spalten: [{ titel: SEITE_TEXT[seite], anteil: 4 }, { titel: "Betrag", anteil: 1.2, ausrichtung: "right" }], zeilen, fettZeilen: [zeilen.length - 1] });
}

function setzeDeckblatt(satz: PdfSatz, d: SteuerberaterDaten) {
  const { report } = d;
  satz.titel(`Vermietung und Verpachtung ${report.jahr}`, "Unterlagen für den Steuerberater");
  satz.tabelle({
    spalten: [{ anteil: 1, fett: true }, { anteil: 3.4 }],
    rahmen: false,
    zeilen: [
      [report.eigentuemer ? "Eigentümer" : "Vermieter", d.vermieter.map((v) => [v.name, v.anschrift.replace(/\s*\n\s*/g, ", ")].filter(Boolean).join(", ")).join("\n") || "nicht hinterlegt"],
      ["Jahr", String(report.jahr)],
      ["Umfang", d.bereichTitel],
      ...d.objekte.map((o, i) => [i === 0 ? "Objekte" : "", `${o.name}, ${o.anschrift}${o.einheiten.length > 0 ? `\n${o.einheiten.join(", ")}` : ""}`]),
    ],
  });
  if (report.eigentuemer) satz.absatz(`Alle Beträge mit dem Anteil von ${report.eigentuemer.name} am jeweiligen Ort (ganze Cent).`, { ausrichtung: "left" });
  satz.ueberschrift("Ergebnis", { folgeZeilen: 5 });
  const bereiche = bereicheVon(report);
  if (bereiche.length === 0) satz.absatz(`Für ${report.jahr} ist nichts steuerlich anzusetzen.`);
  const g = report.gesamt.gliederung;
  satz.tabelle({
    spalten: [
      { titel: "Bereich", anteil: 3 },
      { titel: "Einnahmen", anteil: 1.4, ausrichtung: "right" },
      { titel: "Werbungskosten", anteil: 1.4, ausrichtung: "right" },
      { titel: "Überschuss", anteil: 1.4, ausrichtung: "right" },
    ],
    zeilen: [
      ...bereiche.map((b) => [
        `${b.titel}${b.anteilBasispunkte !== undefined ? ` (Anteil ${formatiereAnteil(b.anteilBasispunkte)})` : ""}`,
        euroText(b.gliederung.einnahmenCent),
        euroText(b.gliederung.werbungskostenCent),
        euroText(b.gliederung.ueberschussCent),
      ]),
      ["Gesamt", euroText(g.einnahmenCent), euroText(g.werbungskostenCent), euroText(g.ueberschussCent)],
    ],
    fettZeilen: [bereiche.length],
  });
  satz.hinweisKasten("Hinweise", HINWEISE, { groesse: GROESSE.klein });
}

function setzeUeberleitung(satz: PdfSatz, zeilen: UeberleitungZeile[]) {
  satz.ueberschrift("Überleitung: von den Belegen der Jahresmappe zum Steuer-Report", { folgeZeilen: 8 });
  satz.absatz(
    "Die Jahresmappe listet jede Buchung mit vollem Betrag, der Steuer-Report setzt an, was steuerlich zählt. Diese Aufstellung erklärt den Unterschied; maßgeblich ist die letzte Zeile.",
    { ausrichtung: "left" },
  );
  satz.tabelle({
    spalten: [
      { titel: "Schritt", anteil: 4 },
      { titel: "Einnahmen", anteil: 1.35, ausrichtung: "right" },
      { titel: "Ausgaben", anteil: 1.35, ausrichtung: "right" },
    ],
    zeilen: zeilen.map((z) => {
      const betrag = (c: number) => ueberleitungBetrag(z, c);
      return [z.einzeln.length > 0 ? `${z.text}\n${z.einzeln.join("; ")}` : z.text, betrag(z.einnahmenCent), betrag(z.ausgabenCent)];
    }),
    fettZeilen: zeilen.flatMap((z, i) => (z.art === "summe" ? [i] : [])),
  });
  satz.absatz(ueberleitungSatz(zeilen), { ausrichtung: "left" });
}

function setzePruefen(satz: PdfSatz, report: SteuerReport) {
  const h = buendleHinweise(report.pruefen);
  if (h.faelle === 0) {
    satz.ueberschrift("Bitte prüfen");
    satz.absatz("Keine offenen Hinweise.");
    return;
  }
  satz.ueberschrift(pruefenUeberschrift(h.faelle), { folgeZeilen: 5 });
  const fund = (f: string | null) => (f ? ` (${f})` : "");
  satz.tabelle({
    spalten: [{ titel: "Betrifft", anteil: 1.3 }, { titel: "Hinweis", anteil: 3.4 }],
    groesse: GROESSE.klein,
    zeilen: h.zeilen.flatMap((z) =>
      z.typ === "einzeln"
        ? [[z.punkt.titel, `${z.punkt.text}${fund(z.punkt.fundstelle)}`]]
        : z.text
          ? [[z.punkte.map((p) => p.titel).join("\n"), `${z.titel}: ${z.text}${fund(z.fundstelle)}`]]
          : z.punkte.map((p) => [p.titel, `${p.text}${fund(p.fundstelle)}`]),
    ),
  });
}

function setzeBereich(satz: PdfSatz, b: Bereich) {
  satz.ueberschrift(`${b.titel}${b.anteilBasispunkte !== undefined ? ` – Anteil ${formatiereAnteil(b.anteilBasispunkte)}` : ""}`, { folgeZeilen: 9 });
  const vermerke: string[] = [];
  if (b.selbstnutzung) vermerke.push(`Selbst genutzt an ${b.selbstnutzung.selbstTage} von ${b.selbstnutzung.jahrestage} Tagen; Ausgaben anteilig für ${b.selbstnutzung.tage} Tage.`);
  if (b.einheitTitel) vermerke.push(`Das Objekt hat nur die Einheit „${b.einheitTitel}“; Buchungen am Objekt gelten für sie.`);
  if (b.mitSelbstnutzung) vermerke.push("Eine Einheit des Objekts wurde im Jahr selbst genutzt; Buchungen am Objekt sind nicht aufgeteilt.");
  if (b.grundsteuer && !b.grundsteuer.gezaehlt) vermerke.push("Grundsteuer ist gebucht; der erfasste Jahresbetrag zählt nicht zusätzlich.");
  for (const v of vermerke) satz.absatz(v, { ausrichtung: "left", groesse: GROESSE.klein });
  seitenTabelle(satz, b.gliederung, "einnahmen");
  seitenTabelle(satz, b.gliederung, "werbungskosten");

  const h = herleitung(b);
  if (h.schluessel.size > 0) satz.absatz("Die Herleitungen zeigen nur den Rechenweg. Ihre Beträge sind in den Summen oben schon enthalten und stehen im Anhang je einmal.", { ausrichtung: "left", groesse: GROESSE.klein });
  for (const [art, titel, eigene] of [
    ["afa", "Herleitung: Abschreibung Gebäude", h.gebaeude],
    ["afaBeweglich", "Herleitung: Abschreibung bewegliche Wirtschaftsgüter", h.beweglich],
  ] as const) {
    if (eigene.length === 0) continue;
    satz.ueberschrift(titel, { ebene: 2, folgeZeilen: 8 });
    satz.tabelle({
      spalten: [
        { titel: "Bezeichnung", anteil: 1.7 },
        { titel: "Seit", anteil: 0.95 },
        { titel: art === "afa" ? "Bemessung" : "Kaufpreis", anteil: 1.25, ausrichtung: "right" },
        { titel: art === "afa" ? "Satz" : "Nutzung", anteil: 0.85, ausrichtung: "right" },
        { titel: "So gerechnet", anteil: 2.5 },
        { titel: "Betrag", anteil: 1.1, ausrichtung: "right" },
      ],
      groesse: GROESSE.klein,
      zeilen: eigene.map((z) => [z.reihe!.bezeichnung, formatiereDatum(z.reihe!.beginn), euroText(z.reihe!.bemessungCent), satzText(z.reihe!), z.soGerechnet, euroText(z.cent)]),
    });
  }
  for (const [titel, posten] of [
    ["Herleitung: verteilter Erhaltungsaufwand (§ 82b EStDV)", h.verteilt],
    ["Herleitung: Erhaltungsrücklage", h.ruecklage],
  ] as const) {
    if (posten.length === 0) continue;
    satz.ueberschrift(titel, { ebene: 2, folgeZeilen: 8 });
    satz.tabelle({
      spalten: [{ titel: "Posten", anteil: 2.2 }, { titel: "So gerechnet", anteil: 3 }, { titel: "Betrag", anteil: 1.1, ausrichtung: "right" }],
      groesse: GROESSE.klein,
      zeilen: posten.map((p) => [`${p.text}${p.vorlaeufig ? " (vorläufig)" : ""}`, p.soGerechnet ?? "", euroText(p.cent)]),
    });
  }
  satz.zusammenhalten([{ art: "absatz", text: `Überschuss ${b.titel}: ${euroText(b.gliederung.ueberschussCent)}`, optionen: { fett: true, ausrichtung: "right", abstandDanach: 10 } }]);
}

function setzeAnhang(satz: PdfSatz, report: SteuerReport, kennungen: Map<string, BelegVerweis>, datei?: (id: string) => string) {
  satz.ueberschrift("Anhang: Buchungen je Rubrik", { folgeZeilen: 8 });
  satz.absatz("Angesetzte Beträge, jeder Posten einmal, nach Datum und Betrag; weicht der Betrag von der Buchung ab, steht der Rechenweg dabei oder in der Herleitung beim Bereich. Zeilen ohne Datum sind gerechnet und haben keine Buchung in diesem Jahr.", { ausrichtung: "left", groesse: GROESSE.klein });
  for (const r of report.gesamt.gliederung.rubriken) {
    const zeilen = anhangPosten(report, r);
    if (zeilen.length === 0) continue;
    satz.ueberschrift(`${SEITE_TEXT[r.seite]}: ${r.text}`, { ebene: 2, folgeZeilen: 8 });
    satz.tabelle({
      spalten: [
        { titel: "Datum", anteil: 1 },
        { titel: "Text", anteil: 3.1 },
        { titel: "Bereich", anteil: 1.7 },
        { titel: "Beleg", anteil: 0.65 },
        { titel: "Betrag", anteil: 1.15, ausrichtung: "right" },
      ],
      groesse: GROESSE.klein,
      zeilen: [
        ...zeilen.map(({ bereich, posten: p, hergeleitet }) => [
          p.datum ? formatiereDatum(p.datum) : "",
          hergeleitet ? `${p.text}\nRechenweg: Herleitung beim Bereich` : p.soGerechnet ? `${p.text}\n${p.soGerechnet}` : p.text,
          bereich,
          p.beleg ? kennungen.get(p.beleg.id)!.kennung : "",
          euroText(p.cent),
        ]),
        ["", "Summe", "", "", euroText(r.cent)],
      ],
      fettZeilen: [zeilen.length],
    });
  }
  satz.ueberschrift("Belegverzeichnis", { folgeZeilen: 5 });
  if (kennungen.size === 0) {
    satz.absatz("Zu den angesetzten Buchungen sind keine Belege hinterlegt.");
    return;
  }
  satz.tabelle({
    spalten: [{ titel: "Beleg", anteil: 0.6 }, { titel: "Titel", anteil: datei ? 2.6 : 5 }, ...(datei ? [{ titel: "Datei im ZIP", anteil: 3 }] : [])],
    groesse: GROESSE.klein,
    zeilen: [...kennungen.values()].map((b) => [b.kennung, b.titel, ...(datei ? [datei(b.id) || "nicht im ZIP (Beleg eines anderen Jahres)"] : [])]),
  });
}

/** `datei`: Pfad eines Belegs im ZIP (nur, wenn das PDF im ZIP der Belege liegt). */
export async function steuerberaterPdf(d: SteuerberaterDaten, o: { erstelltAm?: Date; datei?: (dokumentId: string) => string } = {}): Promise<Buffer> {
  const erstellt = o.erstelltAm ?? new Date();
  const wer = d.report.eigentuemer?.name ?? d.bereichTitel;
  const satz = new PdfSatz({
    titel: `Für den Steuerberater ${d.report.jahr} – ${wer}`,
    kopfzeile: `Vermietung und Verpachtung ${d.report.jahr} · ${[d.report.eigentuemer?.name, d.bereichTitel].filter(Boolean).join(" · ")}`,
    fusszeile: `Stand ${formatiereDatum(heute(erstellt))} · Überschlag, keine Steuerberatung`,
    thema: "Steuer-Report",
    erstelltAm: erstellt,
  });
  setzeDeckblatt(satz, d);
  satz.neueSeite();
  setzeUeberleitung(satz, d.ueberleitung);
  setzePruefen(satz, d.report);
  if (bereicheVon(d.report).length > 0) satz.neueSeite();
  for (const [i, b] of bereicheVon(d.report).entries()) {
    // Kurze Bereiche stehen untereinander; mit weniger als einer halben Seite Platz beginnt der nächste oben
    if (i > 0) satz.stelleSicher(satz.seitenhoehe / 2);
    setzeBereich(satz, b);
  }
  if (bereicheVon(d.report).length > 0) {
    satz.neueSeite();
    setzeAnhang(satz, d.report, belegKennungen(d.report), o.datei);
  }
  return satz.alsBuffer();
}
