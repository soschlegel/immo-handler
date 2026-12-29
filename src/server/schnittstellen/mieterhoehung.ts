// Art „mieterhoehungen“ und „Mieterhöhung prüfen“ für REST und MCP (Paket „mieterhoehung“). Nur Eingabe und Ausgabe; die Regeln
// stehen in src/server/dienste/mieterhoehungen.ts und src/lib/mieterhoehung/.
//
// - mieterhoehungen: nur lesen (Verlauf der Mieterhöhungsverlangen und Indexerklärungen). Erzeugen, Versand, Zustimmung und
//   Übernahme nur ein Mensch in der Web-Oberfläche.
// - prüfen: rechnet, ohne zu speichern (REST GET /api/v1/mietverhaeltnisse/{id}/mieterhoehung-pruefen, MCP pruefe_mieterhoehung).

import { z } from "zod";
import { heute } from "@/lib/datum";
import { zustandVon } from "@/lib/mieterhoehung/arten";
import { EingabeFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { holeMieterhoehung, listeMieterhoehungen, pruefeMieterhoehung } from "@/server/dienste/mieterhoehungen";
import type { Art } from "./arten";
import { tag } from "./gemeinsam";
import { seiteAusDienst } from "./seiten";

type Eintrag = Awaited<ReturnType<typeof holeMieterhoehung>>;
const eintragAus = (m: Eintrag) => ({
  id: m.id,
  version: m.version,
  mietverhaeltnisId: m.mietverhaeltnisId,
  art: m.art,
  zustand: zustandVon(m, heute()),
  datum: tag(m.datum),
  zugangAngenommen: tag(m.zugangAngenommen),
  zugangAm: tag(m.zugangAm),
  zustimmungsfristBis: tag(m.fristBis),
  wirksamAb: tag(m.wirksamAb),
  bisherigeKaltmieteCent: m.bisherCent,
  neueKaltmieteCent: m.neuCent,
  grundlage: m.grundlage,
  dokumentId: m.dokumentId,
  versendetAm: tag(m.versendetAm),
  versandWeg: m.versandWeg,
  ergebnis: m.ergebnis,
  ergebnisAm: tag(m.ergebnisAm),
  mietstufeId: m.mietstufeId,
});

const MELDUNG_FILTER = "Bitte den Filter mietverhaeltnis angeben (Id).";

export const mieterhoehungen: Art = {
  name: "mieterhoehungen",
  einzahl: "mieterhoehung",
  bezeichnung: "Mieterhöhungsverlangen (§ 558 BGB) oder Erklärung zur Indexmiete (§ 557b BGB) eines Mietverhältnisses (Verlauf; nur lesen): bisherige und neue Kaltmiete, Fristen, Zustand",
  filter: [{ name: "mietverhaeltnis", typ: "id", beschreibung: "Schreiben dieses Mietverhältnisses (Id), neueste zuerst. Pflicht." }],
  blaettern: true,
  liste: (a, f) =>
    seiteAusDienst(
      f,
      "Mieterhöhungen",
      (b) => {
        if (typeof f.mietverhaeltnis !== "string" || !f.mietverhaeltnis) throw new EingabeFehler({ mietverhaeltnis: MELDUNG_FILTER }, MELDUNG_FILTER);
        return listeMieterhoehungen(a, f.mietverhaeltnis, b);
      },
      eintragAus,
    ),
  hole: async (a, id) => eintragAus(await holeMieterhoehung(a, id)),
};

const text = () => z.string().max(30).optional();
export const PRUEFEN_FELDER = {
  zugang: text().describe("Angenommener Tag, an dem das Schreiben dem Mieter zugeht (JJJJ-MM-TT); ohne Angabe heute + 3 Tage."),
  neueKaltmieteCent: z.number().int().min(1).max(2_000_000_000).optional().describe("Vergleichsmiete: gewünschte neue Kaltmiete in Cent; die Antwort nennt, was dagegen spricht."),
  indexMonat: text().describe("Indexmiete (dann Pflicht): Monat des neuen Indexstands (JJJJ-MM)."),
  indexWert: text().describe("Indexmiete (dann Pflicht): neuer Wert des Verbraucherpreisindex, z. B. „124,8“."),
  indexBasisjahr: z.number().int().optional().describe("Indexmiete: Basisjahr des neuen Werts; ohne Angabe das am Mietverhältnis eingetragene."),
  indexZwischenwerte: z
    .array(z.strictObject({ monat: z.string().min(1).max(30).describe("Monat (JJJJ-MM)"), wert: z.string().min(1).max(30).describe("Indexwert, z. B. „121,5“") }))
    .max(100)
    .optional()
    .describe("Indexmiete: Indexstände an den Jahrestagen zwischen altem und neuem Indexmonat, gleiches Basisjahr. Nur nötig, wenn die Antwort in fehlendeIndexstaende Monate nennt; bis dahin ist neuCent null."),
};

export const PRUEFEN_BESCHREIBUNG =
  "Rechnet eine Mieterhöhung für ein Mietverhältnis, ohne etwas zu speichern: bei Vergleichsmiete (§ 558 BGB) höchstmögliche Kaltmiete aus Kappungsgrenze und Vergleichsmiete, frühester Zugang, Zustimmungsfrist und Beginn der neuen Miete; bei Indexmiete (§ 557b BGB) neue Kaltmiete aus den beiden Indexständen. Mit Rechenweg, Einwänden und Hinweisen nach den eingetragenen Werten; keine Rechtsberatung. Bei Staffelmiete ist keine Erhöhung nach § 558 BGB möglich. Indexwerte nie raten, sondern vom Nutzer nennen lassen. Gilt die Begrenzung über 3 % und liegen mehr als zwölf Monate zwischen den Indexständen, nennt fehlendeIndexstaende die Monate, deren Stand noch fehlt: diese beim Nutzer erfragen und als indexZwischenwerte mitgeben. Wie mehrere Jahre zusammengerechnet werden, ist dabei eine Annahme der App (steht in hinweise).";

const euroEingabe = (cent: number) => `${Math.floor(cent / 100)},${String(cent % 100).padStart(2, "0")}`;

/** Datumswerte als JJJJ-MM-TT, sonst unverändert. */
function flach(wert: unknown): unknown {
  if (wert instanceof Date) return tag(wert);
  if (Array.isArray(wert)) return wert.map(flach);
  if (wert && typeof wert === "object") return Object.fromEntries(Object.entries(wert).map(([k, w]) => [k, flach(w)]));
  return wert;
}

export async function pruefeMieterhoehungAussen(a: Akteur, mietverhaeltnisId: string, e: z.output<z.ZodObject<typeof PRUEFEN_FELDER>>) {
  return flach(
    await pruefeMieterhoehung(a, mietverhaeltnisId, {
      zugang: e.zugang,
      neueMiete: e.neueKaltmieteCent === undefined ? undefined : euroEingabe(e.neueKaltmieteCent),
      indexMonat: e.indexMonat,
      indexWert: e.indexWert,
      indexBasisjahr: e.indexBasisjahr === undefined ? undefined : String(e.indexBasisjahr),
      indexZwischenwerte: e.indexZwischenwerte,
    }),
  );
}

const ZAHLEN = ["neueKaltmieteCent", "indexBasisjahr"];

/** „2025-05:121,5;2026-05:124,0“ → Liste; was nicht passt, lehnt die Prüfung danach ab. */
const zwischenAusText = (t: string) =>
  t.split(";").map((teil) => {
    const [monat = "", ...wert] = teil.split(":").map((x) => x.trim());
    return { monat, wert: wert.join(":") };
  });

/** REST: Abfrageparameter → Eingabe; Unbekanntes und Ungültiges wird abgelehnt. */
export function pruefenAusAbfrage(p: URLSearchParams) {
  const roh = Object.fromEntries([...p].map(([k, w]) => [k, ZAHLEN.includes(k) ? Number(w) : k === "indexZwischenwerte" ? zwischenAusText(w) : w]));
  const r = z.strictObject(PRUEFEN_FELDER).safeParse(roh);
  if (r.success) return r.data;
  const meldung = `Bitte nur diese Angaben verwenden: ${Object.keys(PRUEFEN_FELDER).join(", ")} (Beträge und Jahr als ganze Zahl, indexZwischenwerte wie 2025-05:121,5;2026-05:124,0).`;
  throw new EingabeFehler(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0] ?? "_"), meldung])), meldung);
}
