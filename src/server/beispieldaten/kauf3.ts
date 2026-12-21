// Beispieldaten, Teil „kauf3“: am Beispiel-Kandidaten (ETW Gartenstraße) einige Bauteil-Zustände, eine abgeschlossene
// Besichtigung mit Fotos und Antworten, eine teilweise erledigte Unterlagenliste, ein offener Zustands-Vorschlag eines
// Assistenten, ein Protokoll mit zwei übernommenen Hinweisen und die übernommene Sanierung im Hauptszenario (für die
// 15-Prozent-Zeile). Legt nichts doppelt an (Kennung: es gibt schon Zustände am Kandidaten).

import { leseEingaben, wendeSanierungAn } from "@/lib/kaufrechner";
import { uebernahmeAus } from "@/lib/sanierung/schaetzung";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { fuegeBesichtigungsFotoHinzu, schliesseBesichtigungAb } from "@/server/dienste/besichtigung-abschluss";
import { aendereBesichtigung, legeBesichtigungAn } from "@/server/dienste/besichtigungen";
import { legeDokumentAn } from "@/server/dienste/dokumente";
import { holeSanierung, setzeBauteilZustand } from "@/server/dienste/sanierung";
import { legeSanierungsVorschlagAn, uebernimmWegPruefung } from "@/server/dienste/sanierung-vorschlaege";
import { aendereSzenario } from "@/server/dienste/szenarien";
import { setzeUnterlage } from "@/server/dienste/unterlagen";
import { raumBild } from "./expose";
import { KENN_KANDIDAT_ETW } from "./kaufrechner";

const PROTOKOLL = `Protokoll der ordentlichen Eigentümerversammlung 2025 (Beispiel)
Gartenstraße 12, 04109 Leipzig

TOP 4: Erhaltungsrücklage – Stand 31.12.2024: 48.000 € (Vorjahr 52.000 €).
TOP 5: Sanierung der Balkone – Die Versammlung beschließt eine Sonderumlage von 36.000 € für die Balkonsanierung im Jahr 2026, fällig zum 1.3.2026.
TOP 6: Verschiedenes – Ein Eigentümer kündigt an, den Beschluss zu TOP 5 anzufechten.`;

export async function legeKauf3BeispieleAn(a: Akteur): Promise<void> {
  const etw = await db.wohnobjekt.findFirst({ where: { name: KENN_KANDIDAT_ETW }, select: { id: true, status: true } });
  if (!etw || (await db.bauteilZustand.count({ where: { wohnobjektId: etw.id } })) > 0) return;
  const id = etw.id;

  // Zustand und Sanierung (aus dem Exposé bekannt bzw. geschätzt)
  const zustaende: [string, Record<string, unknown>][] = [
    ["heizung", { zustand: "GUT", erneuertJahr: 2012, notiz: "Fernwärme-Übergabestation laut Exposé von 2012" }],
    ["fenster", { zustand: "ERNEUERT", erneuertJahr: 2008 }],
    ["fassade", { zustand: "ERNEUERT", erneuertJahr: 2016 }],
    ["bad", { zustand: "ERNEUERT", erneuertJahr: 2019 }],
    ["kueche", { zustand: "MITTELFRISTIG", notiz: "Einbauküche des Mieters, gehört nicht zum Kauf" }],
    ["elektrik", { zustand: "MITTELFRISTIG" }],
  ];
  for (const [bauteil, werte] of zustaende) await setzeBauteilZustand(a, id, bauteil, 0, werte);

  // Abgeschlossene Besichtigung: Böden und Maler fällig, Balkon (Gemeinschaft) fällig; zwei Fotos
  const b = await legeBesichtigungAn(a, id, { datum: "2026-12-12", teilnehmer: "Maria Makler, ich" });
  await aendereBesichtigung(a, b.id, 1, {
    eindruck: "Helle Wohnung, gepflegtes Treppenhaus. Laminat im Wohnzimmer abgenutzt, Wände vergilbt (Raucher). Balkonplatte mit Rissen – laut Makler ist die Sanierung beschlossen.",
    positionen: [
      { bauteil: "boeden", zustand: "FAELLIG", notiz: "Laminat Wohnzimmer und Flur durchgelaufen" },
      { bauteil: "maler", zustand: "FAELLIG", notiz: "vergilbt, Raucherwohnung" },
      { bauteil: "balkon", zustand: "FAELLIG", notiz: "Risse in der Platte, Abdichtung undicht" },
      { bauteil: "innentueren", zustand: "GUT" },
    ],
  });
  await fuegeBesichtigungsFotoHinzu(a, b.id, "boeden", { name: "boden-wohnzimmer.png", inhalt: raumBild([214, 206, 190], [150, 120, 90], 800, 600) });
  await fuegeBesichtigungsFotoHinzu(a, b.id, "balkon", { name: "balkon.png", inhalt: raumBild([200, 205, 210], [120, 120, 120], 800, 600) });
  const v = (await db.besichtigung.findUniqueOrThrow({ where: { id: b.id }, select: { version: true, fragen: true } })).version;
  const fragen = [
    { schluessel: "verkaufsgrund", frage: "Warum wird verkauft?", antwort: "Verkäufer zieht ins Ausland" },
    { schluessel: "ruecklage", frage: "Wie hoch ist die Erhaltungsrücklage, und wie hat sie sich entwickelt?", antwort: "48.000 €, leicht gesunken" },
    { schluessel: "sonderumlagen", frage: "Gibt es beschlossene oder absehbare Sonderumlagen?", antwort: "Balkone 2026, Anteil der Wohnung etwa 3.000 €" },
    { schluessel: "heizung", frage: "Welche Heizung, aus welchem Jahr, wann zuletzt gewartet?", antwort: "Fernwärme, Station 2012" },
    { schluessel: null, frage: "Gibt es einen Kellerraum?", antwort: "Ja, Nr. 7" },
  ];
  await aendereBesichtigung(a, b.id, v, { fragen });
  await schliesseBesichtigungAb(a, b.id, v + 1, { bauteile: ["boeden", "maler", "balkon", "innentueren"] });

  // Unterlagenliste teilweise erledigt; Protokoll mit zwei übernommenen Hinweisen
  const protokoll = await legeDokumentAn(a, { kategorie: "PROTOKOLL", wohnobjektId: id, titel: "Protokoll Eigentümerversammlung 2025" }, { name: "protokoll-2025.txt", inhalt: new TextEncoder().encode(PROTOKOLL) });
  await setzeUnterlage(a, id, 0, { schluessel: "protokolle", status: "LIEGT_VOR", dokumentId: protokoll.id });
  await setzeUnterlage(a, id, 0, { schluessel: "energieausweis", status: "LIEGT_VOR" });
  await setzeUnterlage(a, id, 0, { schluessel: "grundbuch", status: "ANGEFORDERT" });
  await setzeUnterlage(a, id, 0, { schluessel: "teilungserklaerung", status: "ANGEFORDERT" });
  await setzeUnterlage(a, id, 0, { schluessel: "mieterliste", status: "NICHT_NOETIG", notiz: "nur eine Wohnung, Mietvertrag genügt" });
  const weg = await db.auslesevorschlag.create({
    data: {
      art: "WEG_PRUEFUNG",
      quelle: "KI",
      status: "OFFEN",
      wohnobjektId: id,
      dokumentId: protokoll.id,
      auswerter: "Beispieldaten (ohne KI)",
      grundlage: "TEXT",
      erstelltVonId: a.nutzer.id,
      daten: {
        funde: [
          { art: "SONDERUMLAGE", text: "Sonderumlage für die Balkonsanierung, fällig 1.3.2026", zitat: "beschließt eine Sonderumlage von 36.000 € für die Balkonsanierung im Jahr 2026", stelle: "TOP 5", jahr: 2026, betragCent: 3_600_000 },
          { art: "STREIT", text: "Ein Eigentümer will den Beschluss zur Balkonsanierung anfechten", zitat: "Ein Eigentümer kündigt an, den Beschluss zu TOP 5 anzufechten.", stelle: "TOP 6", jahr: 2025, betragCent: null },
        ],
        hinweis: null,
      },
    },
  });
  await uebernimmWegPruefung(a, weg.id, 1, { funde: [0, 1] });

  // Offener Zustands-Vorschlag eines Assistenten
  const key: Akteur = { art: "key", nutzer: a.nutzer, scope: "WRITE", keyPraefix: "immo_beisp" };
  await legeSanierungsVorschlagAn(key, {
    wohnobjektId: id,
    daten: {
      bauteile: [
        { bauteil: "dach", zustand: "MITTELFRISTIG", begruendung: "Dach im Exposé nicht erwähnt, Baujahr 1998", fundstelle: "Baujahr: 1998", sicherheit: "NIEDRIG" },
        { bauteil: "leitungen", zustand: "GUT", begruendung: "Baujahr 1998, keine Hinweise auf Schäden", fundstelle: "Baujahr: 1998", sicherheit: "NIEDRIG" },
      ],
      hinweis: "Dach und Leitungen bei der Hausverwaltung erfragen.",
    },
  });

  // Hauptszenario: Sanierung übernommen (Anfangsinvestition, mittelfristig in die Rücklage)
  const haupt = await db.szenario.findFirst({ where: { wohnobjektId: id, hauptszenario: true }, select: { id: true, version: true, eingaben: true } });
  if (haupt) {
    const s = await holeSanierung(a, id);
    const eingaben = wendeSanierungAn(leseEingaben(haupt.eingaben), uebernahmeAus(s.schaetzung), "2026-12-12");
    await aendereSzenario(a, haupt.id, haupt.version, { eingaben: { kauf: eingaben.kauf, sanierung: { ...eingaben.sanierung, mittelfristigInRuecklage: true } } });
  }
}
