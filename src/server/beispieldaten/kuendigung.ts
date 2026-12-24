// Beispieldaten, Teil „kuendigung“: ein kleines Haus mit drei Mietverhältnissen – eine erfasste, noch nicht bestätigte
// Kündigung, eine bestätigte mit Aufgaben zum Auszug und ein Entwurf eines Aufhebungsvertrags mit Ausgleichszahlung.
// Alles erfunden. Mehrfach aufrufbar: Gibt es das Haus schon, passiert nichts.

import { datumZuEingabe, heute, plusTage } from "@/lib/datum";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { aendereAufhebungsvertrag, holeAufhebungsvertrag, legeAufhebungsvertragAn } from "@/server/dienste/aufhebungsvertraege";
import { legeAuszugAufgabenAn } from "@/server/dienste/auszug-aufgaben";
import { bestaetigeKuendigung } from "@/server/dienste/kuendigung-ablauf";
import { legeKuendigungAn } from "@/server/dienste/kuendigungen";
import { legeMietverhaeltnisAn } from "@/server/dienste/mietverhaeltnisse";
import { legeWohnobjektAn } from "@/server/dienste/wohnobjekte";
import { legeWohnungAn } from "@/server/dienste/wohnungen";

const KENN_HAUS = "Haus Ahornweg";

export async function legeKuendigungsBeispieleAn(a: Akteur): Promise<void> {
  if (await db.wohnobjekt.findFirst({ where: { name: KENN_HAUS }, select: { id: true } })) return;
  const h = heute();
  const tag = (n: number) => datumZuEingabe(plusTage(h, n));
  const haus = await legeWohnobjektAn(a, { name: KENN_HAUS, strasse: "Ahornweg 5", plz: "04229", ort: "Leipzig", weg: "nein" });
  // Konto erst ab diesem Monat geführt: kein Rückstand aus der Vergangenheit
  const kontoAb = datumZuEingabe(new Date(Date.UTC(h.getUTCFullYear(), h.getUTCMonth() + 1, 1)));
  const mieter = async (bezeichnung: string, beginn: string, name: string, anrede: string) => {
    const w = await legeWohnungAn(a, haus.id, { bezeichnung, wohnflaecheQm: "64" });
    return legeMietverhaeltnisAn(a, w.id, { beginn, kaltmiete: "620", nebenkostenVorauszahlung: "160", kaution: "1860", kontoAb, mieter: [{ name, anrede }] });
  };
  const offen = await mieter("EG", "2019-05-01", "Paula Umzug", "FRAU");
  await legeKuendigungAn(a, offen.id, { von: "MIETER", art: "ORDENTLICH", form: "SCHRIFT", datumSchreiben: tag(-4), zugangAm: tag(-2), notiz: "Liegt im Briefkasten, Umschlag aufbewahrt." });
  const fest = await mieter("1. OG", "2021-02-01", "Konrad Weiterzug", "HERR");
  const k = await legeKuendigungAn(a, fest.id, { von: "MIETER", art: "ORDENTLICH", form: "SCHRIFT", datumSchreiben: tag(-25), zugangAm: tag(-22) });
  await bestaetigeKuendigung(a, k.id, k.version, {});
  await legeAuszugAufgabenAn(a, fest.id, { aufgaben: [{ schritt: "TERMIN", faelligAm: tag(21) }, { schritt: "KAUTION", faelligAm: tag(150) }] });
  const vertrag = await mieter("2. OG", "2016-09-01", "Selma Einig", "FRAU");
  const { id } = await legeAufhebungsvertragAn(a, vertrag.id);
  const e = await holeAufhebungsvertrag(a, id);
  const ende = datumZuEingabe(new Date(Date.UTC(h.getUTCFullYear(), h.getUTCMonth() + 5, 0)));
  await aendereAufhebungsvertrag(a, id, e.version, {
    ...e.angaben,
    ende,
    rueckgabeAm: ende,
    ausgleich: "MIETER",
    ausgleichBetrag: "1.500,00",
    ausgleichFaelligAm: ende,
    einbauten: "Die Einbauküche des Mieters bleibt in der Wohnung und geht ohne weitere Zahlung an den Vermieter über.",
  });
}
