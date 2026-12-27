// Job-Arten des Pakets „kauf2“: Exposé auslesen und Vergleichsmiete aus einem Mietspiegel vorschlagen. Laufen im Worker
// (Systemkontext); Anstoß, Rechte und AuditLog prüfen die Dienste (`src/server/dienste/auslesevorschlaege.ts`). Was an
// die KI geht, entscheidet `planeKiSenden` wie bei der Auswertung von Abrechnungen; das Ergebnis wird als Vorschlag
// gespeichert (Status OFFEN), nie übernommen.

import { planeKiSenden } from "@/lib/ki-grundlage";
import { db } from "@/server/db";
import { kiAufruf } from "@/server/ki/aufruf";
import type { KiAuftrag } from "@/server/ki/auftrag";
import { EXPOSE_AUFTRAG, kiAntwortZuExposeDaten } from "@/server/ki/expose-auslesen";
import { kiAntwortZuVergleichsmiete, mietspiegelAuftrag } from "@/server/ki/mietspiegel";
import { EndgueltigerFehler, type AbgeholterJob, type JobArt } from "../registry";
import { endpunktFuerAuswertung, ladeDokument, textFuer } from "./dokumente";

function vorschlagId(job: AbgeholterJob): string {
  const n = job.nutzlast as { objekt?: unknown } | null;
  if (typeof n?.objekt !== "string") throw new EndgueltigerFehler("Nutzlast ohne Vorschlag.");
  return n.objekt;
}

/** Merkmale der Einheit für den Mietspiegel (Einheit des Vorschlags, sonst die erste des Objekts). */
async function merkmale(wohnobjektId: string, wohnungId: string | null) {
  const o = await db.wohnobjekt.findUnique({
    where: { id: wohnobjektId },
    select: {
      ort: true,
      baujahr: true,
      wohnungen: {
        where: wohnungId ? { id: wohnungId } : undefined,
        orderBy: [{ erstelltAm: "asc" }, { id: "asc" }],
        take: 1,
        select: { art: true, wohnflaecheQm: true, zimmer: true, lage: true },
      },
    },
  });
  const w = o?.wohnungen[0];
  return {
    ort: o?.ort && o.ort !== "–" ? o.ort : null,
    baujahr: o?.baujahr ?? null,
    wohnflaecheQm: w?.wohnflaecheQm?.toNumber() ?? null,
    zimmer: w?.zimmer?.toNumber() ?? null,
    lage: w?.lage ?? null,
    art: w?.art ?? null,
  };
}

/** Gemeinsamer Ablauf: Dokument laden, Plan, Aufruf, Umsetzung, Vorschlag OFFEN (auch für Paket „kauf3“). */
export async function lese(job: AbgeholterJob, auftragFuer: (v: { wohnobjektId: string; wohnungId: string | null; dokumentId: string | null }) => Promise<KiAuftrag>, umsetzen: (roh: unknown) => object | null) {
  const v = await db.auslesevorschlag.findUnique({ where: { id: vorschlagId(job) } });
  if (!v || v.status !== "LAEUFT") return; // inzwischen verworfen oder gelöscht
  if (!v.dokumentId) throw new EndgueltigerFehler("Der Vorschlag hat kein Dokument.");
  const dok = await ladeDokument(v.dokumentId);
  if (!dok) throw new EndgueltigerFehler("Das Dokument gibt es nicht mehr.");
  const endpunkt = await endpunktFuerAuswertung();
  const { text, textQuelle } = endpunkt.art === "ANTHROPIC" ? { text: dok.text, textQuelle: dok.textQuelle } : await textFuer(dok);
  const plan = planeKiSenden({ mimeTyp: dok.mimeTyp, kategorie: dok.kategorie, text, textQuelle, ocrStatus: dok.ocrStatus, mitUnterschriftsbild: dok.mitUnterschriftsbild }, endpunkt);
  if (!plan.ok) throw new EndgueltigerFehler(plan.meldung);
  const roh = await kiAufruf()({ inhalt: dok.inhalt, mimeTyp: dok.mimeTyp, text, textQuelle }, endpunkt, await auftragFuer(v));
  const daten = umsetzen(roh);
  if (!daten) throw new EndgueltigerFehler("Die Antwort der KI hat nicht das erwartete Format.");
  await db.auslesevorschlag.updateMany({
    where: { id: v.id, status: "LAEUFT" },
    data: {
      status: "OFFEN",
      daten,
      fehler: null,
      auswerter: `${endpunkt.name} (${endpunkt.modell})`.slice(0, 300),
      grundlage: plan.grundlage,
      version: { increment: 1 },
    },
  });
}

export async function scheitern(job: AbgeholterJob, meldung: string) {
  await db.auslesevorschlag.updateMany({
    where: { id: vorschlagId(job), status: "LAEUFT" },
    data: { status: "FEHLER", fehler: meldung.slice(0, 2000), version: { increment: 1 } },
  });
}

export const exposeAuslesen: JobArt = {
  ausfuehren: (job) => lese(job, async () => EXPOSE_AUFTRAG, kiAntwortZuExposeDaten),
  endgueltigGescheitert: scheitern,
};

export const vergleichsmieteVorschlagen: JobArt = {
  ausfuehren: (job) =>
    lese(
      job,
      async (v) => mietspiegelAuftrag(await merkmale(v.wohnobjektId, v.wohnungId)),
      (roh) => {
        const d = kiAntwortZuVergleichsmiete(roh);
        if (!d) throw new EndgueltigerFehler("Die KI hat im Mietspiegel keine passende Spanne gefunden.");
        return d;
      },
    ),
  endgueltigGescheitert: scheitern,
};
