// Beispieldaten, Teil Mieterhöhung (Paket „mieterhoehung“), alle Werte erfunden:
// - Peter und Sabine Schmidt (Musterhaus): Vergleichsmiete am Objekt, versendetes Mieterhöhungsverlangen ohne Ergebnis.
// - Lena Probst (Lindenhof WE 3): Indexmiete mit Indexstand.
// - Familie Probe (Haus am Waldrand): Staffelmiete mit zwei künftigen Staffeln.
// Mehrfach aufrufbar: Gibt es schon einen Eintrag zur Mietanpassung, passiert nichts.

import { datumZuEingabe, heute, plusJahre, plusTage } from "@/lib/datum";
import { centZuEingabe } from "@/lib/geld";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { legeStaffelnAn, setzeMietanpassung } from "@/server/dienste/mietanpassung";
import { erstelleVerlangen, pruefeMieterhoehung, vermerkeErhoehungVersand } from "@/server/dienste/mieterhoehungen";
import { setzeVergleichsmiete } from "@/server/dienste/vergleichsmiete";

const mvVon = (name: string) =>
  db.mietverhaeltnis.findFirst({ where: { mieter: { some: { name } } }, orderBy: { beginn: "desc" }, select: { id: true, kaltmieteCent: true, wohnung: { select: { wohnobjekt: { select: { id: true, version: true, vergleichsmieteVonCent: true } } } } } });

export async function legeMieterhoehungBeispieleAn(a: Akteur) {
  if (await db.mietanpassung.findFirst({ select: { id: true } })) return;
  const h = heute();

  const lena = await mvVon("Lena Probst");
  if (lena) await setzeMietanpassung(a, lena.id, 0, { art: "INDEXMIETE", indexMonat: `${h.getUTCFullYear() - 1}-10`, indexWert: "121,5", indexBasisjahr: "2020" });

  const probe = await mvVon("Jonas Probe");
  if (probe) {
    await setzeMietanpassung(a, probe.id, 0, { art: "STAFFELMIETE" });
    const erste = new Date(Date.UTC(h.getUTCFullYear(), h.getUTCMonth() + 1, 1));
    await legeStaffelnAn(a, probe.id, {
      staffeln: [1, 2].map((n) => ({ gueltigAb: datumZuEingabe(plusJahre(erste, n - 1)), kaltmiete: centZuEingabe(probe.kaltmieteCent + n * 4_000) })),
    });
  }

  const schmidt = await mvVon("Peter Schmidt");
  if (!schmidt) return;
  const o = schmidt.wohnung.wohnobjekt;
  if (o.vergleichsmieteVonCent === null) {
    await setzeVergleichsmiete(a, { wohnobjektId: o.id }, o.version, {
      vergleichsmieteVon: "8,20",
      vergleichsmieteBis: "10,60",
      vergleichsmieteMittel: "9,40",
      vergleichsmieteQuelle: "Mietspiegel Musterstadt 2026 (Beispiel), Feld C 3",
      vergleichsmieteStand: "2026-03-01",
      vergleichsmieteBegruendung: "MIETSPIEGEL",
    });
  }
  const datum = plusTage(h, -10);
  const p = await pruefeMieterhoehung(a, schmidt.id, { zugang: datumZuEingabe(plusTage(datum, 3)) });
  if (p.verfahren !== "VERGLEICHSMIETE" || p.einwaende.length > 0 || !p.ergebnis.hoechstCent || p.ergebnis.hoechstCent <= p.ergebnis.bisherCent) return;
  const v = await erstelleVerlangen(a, schmidt.id, { datum: datumZuEingabe(datum), neueMiete: centZuEingabe(p.ergebnis.hoechstCent), begruendung: "MIETSPIEGEL", einordnung: "Baujahr 1996, mittlere Wohnlage, Balkon" });
  await vermerkeErhoehungVersand(a, v.id, 1, { versendetAm: datumZuEingabe(datum), versandWeg: "POST" });
}
