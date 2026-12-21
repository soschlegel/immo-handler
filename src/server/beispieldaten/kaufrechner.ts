// Beispieldaten, Teil Kaufrechner (Paket „kaufrechner“): eine Eigentumswohnung zur Vermietung mit zwei Szenarien
// (Angebot, mit KfW-Darlehen und Sondertilgung; gehört Bernd Beispiel, damit die Person mit eingeschränkter Sicht sie
// sieht) und ein Haus zur Eigennutzung. Legt nichts doppelt an (Kennung über den Namen).

import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { setzeEigentumsanteile } from "@/server/dienste/eigentum";
import { legeKandidatAn } from "@/server/dienste/kaufkandidaten";
import { aendereSzenario, kopiereSzenario } from "@/server/dienste/szenarien";
import { legeAufgabeAn } from "@/server/dienste/aufgaben";

export const KENN_KANDIDAT_ETW = "ETW Gartenstraße";
const KENN_KANDIDAT_HAUS = "Haus am Feldrand";

const darlehen = (name: string, betragCent: number, sollzinsBp: number, teil: Record<string, number | string> = {}) => ({
  name,
  betragCent,
  sollzinsBp,
  tilgungsart: "tilgung" as const,
  anfTilgungBp: 200,
  rateCent: 0,
  zinsbindungJahre: 15,
  sondertilgungJahrCent: 0,
  tilgungsfreiMonate: 0,
  anschlusszinsBp: null,
  ...teil,
});

export async function legeKaufkandidatenAn(a: Akteur): Promise<void> {
  if (await db.wohnobjekt.findFirst({ where: { name: KENN_KANDIDAT_ETW }, select: { id: true } })) return;
  const etw = await legeKandidatAn(a, {
    name: KENN_KANDIDAT_ETW,
    strasse: "Gartenstraße 12",
    plz: "04109",
    ort: "Leipzig",
    bundesland: "SN",
    baujahr: "1998",
    art: "WOHNUNG",
    status: "BESICHTIGT",
    wohnflaecheQm: "68",
    zimmer: "2,5",
    kaufpreis: "249.000",
    makler: "3,57",
    hausgeld: "95",
    kaltmiete: "820",
    nutzung: "VERMIETUNG",
    anzeigeUrl: "https://www.example.com/expose/4711",
    notiz: "Vermietet seit 2019, Balkon nach Süden, Tiefgaragenplatz optional.",
  });
  const angebot = await aendereSzenario(a, etw.szenario.id, 1, {
    eingaben: {
      finanzierung: { eigenkapitalCent: 4_500_000, darlehen: [darlehen("Hausbank", 23_156_430, 365)] },
      vermietung: { grenzsteuersatzBp: 4_200 },
    },
  });
  const kopie = await kopiereSzenario(a, angebot.id);
  await aendereSzenario(a, kopie.id, 1, {
    name: "Mit KfW und Sondertilgung",
    eingaben: {
      finanzierung: {
        eigenkapitalCent: 4_500_000,
        darlehen: [darlehen("Hausbank", 13_156_430, 365, { sondertilgungJahrCent: 300_000 }), darlehen("KfW 124", 10_000_000, 290, { zinsbindungJahre: 10, tilgungsfreiMonate: 12 })],
      },
      vermietung: { grenzsteuersatzBp: 4_200 },
    },
  });
  const bernd = await db.eigentuemer.findFirst({ where: { name: "Bernd Beispiel" }, select: { id: true } });
  if (bernd) await setzeEigentumsanteile(a, { wohnobjektId: etw.wohnobjekt.id }, "", [{ eigentuemerId: bernd.id, anteil: "100" }]);
  await legeAufgabeAn(a, { wohnobjektId: etw.wohnobjekt.id, titel: "Zweite Besichtigung mit Gutachter", prioritaet: "MITTEL" });

  const haus = await legeKandidatAn(a, {
    name: KENN_KANDIDAT_HAUS,
    strasse: "Am Feldrand 3",
    plz: "31134",
    ort: "Hildesheim",
    bundesland: "NI",
    baujahr: "1978",
    art: "HAUS",
    status: "KAUFINTERESSE",
    wohnflaecheQm: "132",
    zimmer: "5",
    kaufpreis: "425.000",
    hausgeld: "380",
    kaltmiete: "1.250",
    nutzung: "EIGENNUTZUNG",
  });
  await aendereSzenario(a, haus.szenario.id, 1, {
    eingaben: {
      kauf: { investitionCent: 3_500_000 },
      finanzierung: { eigenkapitalCent: 12_000_000, darlehen: [darlehen("Bausparkasse", 36_975_000, 340, { anfTilgungBp: 250, zinsbindungJahre: 20 })] },
    },
  });
}
