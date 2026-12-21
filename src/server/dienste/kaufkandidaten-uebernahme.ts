// „Gekauft – in den Bestand übernehmen“ (Paket „kaufrechner“). Nur ein Mensch über die Web-Sitzung: uneingeschränkt
// nur ADMIN, eingeschränkt wer das Objekt und seine Einträge am Objekt ändern darf (eigenes Objekt oder Freigabe
// „bearbeiten“, Rolle EDITOR). REST und MCP kennen den Weg nicht; der Dienst lehnt Key-Akteure zusätzlich ab.
//
// In einer Transaktion: Status → BESTAND (bedingt: nur von einem Kandidaten-Status und mit der gelesenen Version, so
// wird nichts doppelt übernommen), Kaufpreis und Kaufdatum aus dem gewählten Szenario in die Kaufdaten der Einheiten
// (nur, wo noch kein Kaufpreis steht; mehrere Einheiten nach Wohnfläche, sonst gleich geteilt, Restcent an die
// letzte), die gewählten Darlehen des Szenarios als echte Darlehen am Objekt, `uebernommenAm` am Szenario, AuditLog.

import { z } from "zod";
import { leseEingaben, rechneSzenario } from "@/lib/kaufrechner";
import { KANDIDATEN_STATUS } from "@/lib/objekt-status";
import { KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeSchreiben, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { istEingeschraenkt, verlangeOrt, verlangeWohnobjekt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { ladeRahmenDaten } from "@/server/kaufrechner/rahmen";
import { pruefe, pruefeVersion } from "./gemeinsam";
import { datumPflicht } from "./schemata";

const UNBEKANNT = "Dieses Wohnobjekt gibt es nicht.";
export const MELDUNG_NUR_MENSCH = "In den Bestand übernimmt nur ein Mensch in der Web-Oberfläche.";

const uebernahmeSchema = z.object({
  szenarioId: z.string({ error: "Bitte ein Szenario wählen." }).min(1, "Bitte ein Szenario wählen.").max(50),
  kaufdatum: datumPflicht("Bitte das Kaufdatum angeben."),
  /** Indizes der Darlehen des Szenarios, die als Darlehen angelegt werden („0“, „1“ …) */
  darlehen: z
    .union([z.array(z.union([z.string(), z.number()])), z.string(), z.number()])
    .optional()
    .transform((w) => (w === undefined ? [] : (Array.isArray(w) ? w : [w]).map(Number))),
});

function plusJahre(d: Date, jahre: number): Date {
  return new Date(Date.UTC(d.getUTCFullYear() + jahre, d.getUTCMonth(), d.getUTCDate()));
}

/** Teilt den Kaufpreis nach Gewichten (Wohnfläche in Hundertstel m²; ohne Flächen gleich), Restcent an die letzte. */
function teileKaufpreis(kaufpreisCent: number, gewichte: readonly (number | null)[]): number[] {
  if (gewichte.length === 0) return [];
  const g = gewichte.every((x) => x !== null && x > 0) ? (gewichte as number[]) : gewichte.map(() => 1);
  const summe = g.reduce((a, b) => a + b, 0);
  const teile = g.map((x) => Math.floor((kaufpreisCent * x) / summe));
  teile[teile.length - 1] += kaufpreisCent - teile.reduce((a, b) => a + b, 0);
  return teile;
}

async function verlangeUebernahme(akteur: Akteur, id: string) {
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_NUR_MENSCH);
  if (!istEingeschraenkt(akteur)) return verlangeVerwalten(akteur);
  verlangeSchreiben(akteur);
  await verlangeWohnobjekt(akteur, id, "aendern", UNBEKANNT);
  await verlangeOrt(akteur, { wohnobjektId: id }, "aendern", UNBEKANNT);
}

export async function uebernimmInBestand(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  await verlangeUebernahme(akteur, id);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(uebernahmeSchema, eingabe);
  const szenario = await db.szenario.findFirst({ where: { id: d.szenarioId, wohnobjektId: id } });
  if (!szenario) throw new NichtGefundenFehler("Dieses Szenario gibt es an diesem Objekt nicht.");
  const rahmen = await ladeRahmenDaten(db, id);
  const eingaben = leseEingaben(szenario.eingaben);
  const ergebnis = rechneSzenario(eingaben, szenario.nutzung, rahmen.rahmen, d.kaufdatum);
  const gewaehlt = [...new Set(d.darlehen)].filter((i) => Number.isInteger(i) && i >= 0 && i < eingaben.finanzierung.darlehen.length);

  return db.$transaction(async (tx) => {
    const { count } = await tx.wohnobjekt.updateMany({
      where: { id, version, status: { in: [...KANDIDATEN_STATUS] } },
      data: { status: "BESTAND", version: { increment: 1 } },
    });
    if (count === 0) {
      const jetzt = await tx.wohnobjekt.findUnique({ where: { id }, select: { status: true } });
      if (!jetzt) throw new NichtGefundenFehler(UNBEKANNT);
      if (jetzt.status === "BESTAND") throw new RegelFehler("Dieses Objekt ist schon im Bestand.");
      if (jetzt.status === "VERWORFEN") throw new RegelFehler("Ein verworfenes Objekt bitte erst wieder auf einen Kandidaten-Status setzen.");
      throw new KonfliktFehler();
    }
    const einheiten = rahmen.objekt.wohnungen;
    const offen = einheiten.filter((w) => w.kaufpreisCent === null);
    const preise = teileKaufpreis(eingaben.kauf.kaufpreisCent, offen.map((w) => (w.wohnflaecheQm === null ? null : Math.round(w.wohnflaecheQm.toNumber() * 100))));
    for (const [i, w] of offen.entries()) {
      await tx.wohnung.update({ where: { id: w.id }, data: { kaufpreisCent: preise[i], kaufdatum: w.kaufdatum ?? d.kaufdatum, version: { increment: 1 } } });
      await auditEintrag(tx, akteur, "aendern", "Wohnung", w.id, { felder: ["kaufpreisCent", "kaufdatum"], grund: "Übernahme aus dem Kaufrechner" });
    }
    const darlehenIds: string[] = [];
    for (const i of gewaehlt) {
      const e = eingaben.finanzierung.darlehen[i];
      const r = ergebnis.finanzierung.darlehen[i];
      if (e.betragCent <= 0) continue;
      const dl = await tx.darlehen.create({
        data: {
          wohnobjektId: id,
          bank: e.name || `Darlehen ${i + 1}`,
          betragCent: e.betragCent,
          zinssatzProzent: (e.sollzinsBp / 100).toFixed(3),
          zinsbindungBis: plusJahre(d.kaufdatum, e.zinsbindungJahre),
          rateCent: r.rateCent,
          beginn: d.kaufdatum,
          restschuldCent: e.betragCent,
          restschuldStand: d.kaufdatum,
          notiz: "Aus dem Kaufrechner übernommen.",
        },
      });
      darlehenIds.push(dl.id);
      await auditEintrag(tx, akteur, "anlegen", "Darlehen", dl.id, { wohnobjektId: id, grund: "Übernahme aus dem Kaufrechner" });
    }
    await tx.szenario.update({ where: { id: szenario.id }, data: { uebernommenAm: new Date(), version: { increment: 1 } } });
    await auditEintrag(tx, akteur, "in-bestand", "Wohnobjekt", id, {
      szenarioId: szenario.id,
      einheiten: offen.map((w) => w.id),
      ohneAenderung: einheiten.filter((w) => w.kaufpreisCent !== null).map((w) => w.id),
      darlehenIds,
    });
    return { wohnobjektId: id, einheiten: offen.length, darlehen: darlehenIds.length };
  });
}
