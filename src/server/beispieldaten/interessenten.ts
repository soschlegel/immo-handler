// Beispieldaten, Teil „interessenten“: an der freien Einheit „Whg. 2“ eine Anfrage über den offenen Link (ungeprüft) und eine
// Interessentin, die anmieten will und die Selbstauskunft ausgefüllt hat (Vorschläge zum Übernehmen). Alles erfunden. Die Links
// entstehen dabei wirklich, ihr Token wird nicht aufbewahrt. Mehrfach aufrufbar: Gibt es schon Interessenten, passiert nichts.

import { heute } from "@/lib/datum";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { legeInteressentAn, setzeInteressentStand } from "@/server/dienste/interessenten";
import { erzeugeInteressentLink, erzeugeOffenenLink } from "@/server/dienste/interessenten-links";
import { speichereAngaben } from "@/server/dienste/interessentenportal";

const ABSENDER = "beispieldaten";
const token = (pfad: string) => pfad.split("/").at(-1);

export async function legeInteressentenBeispieleAn(a: Akteur): Promise<void> {
  const w = await db.wohnung.findFirst({ where: { bezeichnung: "Whg. 2", wohnobjekt: { name: "Musterstraße 5" } }, select: { id: true } });
  if (!w || (await db.interessent.count({ where: { wohnungId: w.id } })) > 0) return;
  // Vermietet jemand die Einheit in der Entwicklungs-Datenbank selbst, passen Interessenten nicht mehr.
  if ((await db.mietverhaeltnis.count({ where: { wohnungId: w.id, OR: [{ ende: null }, { ende: { gte: heute() } }] } })) > 0) return;

  const { id } = await legeInteressentAn(a, w.id, { personen: [{ vorname: "Leonie", name: "Birkner", telefon: "0341 5550177" }], notiz: "Hat sich auf den Aushang gemeldet." });
  await setzeInteressentStand(a, id, 1, { stand: "BESICHTIGT", verlaufNotiz: "Wohnung gefällt, fragt nach dem Keller." });
  await setzeInteressentStand(a, id, 2, { stand: "WILL_ANMIETEN" });
  const b = await erzeugeInteressentLink(a, id, "ANMIETUNG", { anschrift: "ja", zimmer: "ja", flaeche: "ja", kaltmiete: "690", nebenkosten: "190", einkommenArt: "SCHWELLE", schwelle: "2640" });
  await speichereAngaben(token(b.pfad), ABSENDER, {
    personen: [{ vorname: "Leonie", name: "Birkner", beruf: "Tischlerin", arbeitgeber: "Holzwerk Beispiel" }, { vorname: "Jannis", name: "Ahrens", beruf: "Erzieher", arbeitgeber: "Kita Regenbogen (Beispiel)" }],
    oeffentlicheStelle: "nein",
    schwelleErreicht: "ja",
    erwachsene: "2",
    kinder: "1",
    haustiere: "ja",
    haustiereWelche: "eine Katze",
    insolvenz: "nein",
    raeumungstitel: "nein",
  });

  const offen = await erzeugeOffenenLink(a, w.id, { zimmer: "ja", flaeche: "ja", kaltmiete: "690", nebenkosten: "190" });
  await speichereAngaben(token(offen.pfad), ABSENDER, { vorname: "Oskar", name: "Feldmann", email: "oskar.feldmann@example.com", wunschtermine: "werktags ab 17 Uhr oder samstags" });
}
