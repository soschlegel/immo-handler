// Beispieldaten, Teil „schaeden“: am Kenn-Wohnobjekt eine Meldung der Beispiel-Mieterin mit Foto und Antwort, ein beauftragter
// Schaden mit Termin und Angebot und ein erledigter Versicherungsfall am Objekt mit Rechnung und Erstattung. Alles erfunden,
// die Fotos sind gezeichnet. Mehrfach aufrufbar: Gibt es schon einen Schaden am Objekt, passiert nichts.

import { datumZuEingabe, heute, plusTage } from "@/lib/datum";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { legeKontaktAn } from "@/server/dienste/kontakte";
import { ergaenzeSchaden, meldeSchaden } from "@/server/dienste/mieterportal-schaeden";
import { aendereSchaden, legeSchadenAn } from "@/server/dienste/schaeden";
import { legeSchadenBuchungAn, legeSchadenDokumentAn } from "@/server/dienste/schaeden-bezuege";
import { KENN_OBJEKT } from "./bestand";
import { raumBild } from "./expose";
import { beispielPdf } from "./pdf";
import { MIETERIN } from "./uebergaben";

const bild = (wand: [number, number, number], boden: [number, number, number]) => {
  const inhalt = raumBild(wand, boden);
  return { name: "foto.png", groesse: inhalt.length, lese: async () => inhalt };
};

export async function legeSchadenBeispieleAn(a: Akteur): Promise<void> {
  const objekt = await db.wohnobjekt.findFirst({ where: { name: KENN_OBJEKT }, select: { id: true, wohnungen: { where: { bezeichnung: "WE 1" }, select: { id: true } } } });
  const mieterin = await db.user.findUnique({ where: { email: MIETERIN.email }, select: { id: true, email: true, name: true } });
  const wohnungId = objekt?.wohnungen[0]?.id;
  if (!objekt || !wohnungId || !mieterin) return;
  if ((await db.schaden.count({ where: { OR: [{ wohnobjektId: objekt.id }, { wohnungId }] } })) > 0) return;
  const mv = await db.mietverhaeltnis.findFirstOrThrow({ where: { wohnungId, ende: null }, select: { id: true } });
  const tag = (n: number) => datumZuEingabe(plusTage(heute(), n));
  const erika: Akteur = { art: "sitzung", nutzer: { ...mieterin, rolle: "MIETER", eingeschraenkt: false } };

  const gemeldet = await meldeSchaden(
    erika,
    mv.id,
    { titel: "Heizkörper im Bad wird nicht warm", beschreibung: "Seit zwei Tagen bleibt der Heizkörper im Bad kalt, in den anderen Zimmern geht es. Entlüften hat nichts gebracht. Ich bin ab 16 Uhr zu Hause.", raum: "Bad", dringlichkeit: "BALD" },
    [bild([214, 226, 230], [120, 132, 140])],
  );
  await aendereSchaden(a, gemeldet.id, 1, {
    verlauf: { status: "IN_PRUEFUNG", notiz: "Ventil klemmt vermutlich, war 2024 schon einmal.", mitteilung: "Danke für die Meldung. Wir schicken diese Woche jemanden vorbei und nennen Ihnen vorher den Termin." },
  });
  await ergaenzeSchaden(erika, mv.id, gemeldet.id, { text: "Am Donnerstag passt es mir auch vormittags." });

  const handwerker = await legeKontaktAn(a, { rolle: "HANDWERKER", firma: "Rohr & Warm Haustechnik", name: "Timo Zange", gewerke: ["SANITAER_HEIZUNG"], bevorzugt: true, telefon: "0341 5550142", anschrift: "Werkstraße 8\n04229 Leipzig", wohnobjektId: objekt.id });
  const hahn = await legeSchadenAn(a, { titel: "Eckventil unter der Spüle undicht", beschreibung: "Es tropft in den Unterschrank, etwa eine Tasse am Tag. Schale steht darunter.", raum: "Küche", kategorie: "WASSER", dringlichkeit: "BALD", gemeldetVon: "MIETER", gemeldetAm: tag(-3), wohnungId, mietverhaeltnisId: mv.id });
  await aendereSchaden(a, hahn.id, 1, {
    vorgang: { kontaktId: handwerker.id, beauftragtAm: tag(-1), terminAm: tag(6), terminVon: "08:00", terminBis: "10:00", kostenschaetzung: "180", status: "TERMIN" },
    kostentraeger: { kostentraeger: "VERMIETER" },
  });
  await legeSchadenDokumentAn(a, hahn.id, { rolle: "ANGEBOT", titel: "Angebot Eckventil" }, { name: "angebot-eckventil.pdf", inhalt: await beispielPdf("Rohr & Warm Haustechnik", "Angebot Eckventil", ["Eckventil tauschen, An- und Abfahrt", "Summe 178,50 EUR einschließlich Umsatzsteuer"]) });

  const sturm = await legeSchadenAn(a, { titel: "Dachziegel nach Sturm verrutscht", beschreibung: "Sechs Ziegel an der Westseite, eine Stelle war offen.", raum: "Dach", kategorie: "AUSSEN", dringlichkeit: "NOTFALL", gemeldetVon: "HAUSVERWALTUNG", gemeldetAm: tag(-60), wohnobjektId: objekt.id });
  await aendereSchaden(a, sturm.id, 1, {
    kostentraeger: { kostentraeger: "VERSICHERUNG" },
    versicherung: { versicherungStatus: "REGULIERT", versicherungName: "Musterversicherung AG", schadennummer: "ST-2041-88", versicherungGemeldetAm: tag(-58), erstattungErwartet: "640" },
    verlauf: { status: "ERLEDIGT", notiz: "Dach dicht, Rechnung und Erstattung sind da." },
  });
  await legeSchadenBuchungAn(a, sturm.id, { art: "AUSGABE", kategorie: "INSTANDHALTUNG", betrag: "790", datum: tag(-45), beschreibung: "Dachdecker Muster: Ziegel ersetzt" }, { name: "rechnung-dach.pdf", inhalt: await beispielPdf("Dachdecker Muster", "Rechnung Dachreparatur", ["Sechs Ziegel ersetzt", "Summe 790,00 EUR"]) });
  await legeSchadenBuchungAn(a, sturm.id, { art: "EINNAHME", schadenRolle: "VERSICHERUNG", kategorie: "SONSTIGE", betrag: "640", datum: tag(-20), beschreibung: "Erstattung der Versicherung: Sturmschaden" }, null);
}
