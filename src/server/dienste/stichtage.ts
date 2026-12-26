// Entscheidungen zu gesetzlichen Stichtagen (Paket „stichtage“, Regeln in src/lib/nebenkosten/stichtage.ts): Ein Mensch bestätigt den
// Betrag eines Postens, übernimmt die Aufteilung nach Tagen oder nimmt den Posten aus der Umlage. Versendete und erledigte Abrechnungen
// bleiben, wie sie sind. Paket „co2angaben“: „trifft nicht zu“ zu den CO2-Angaben (src/lib/nebenkosten/pflichtangaben.ts). Rechte wie beim Ändern der Abrechnung bzw. der Hauskosten; nicht über REST oder MCP angeboten.

import { z } from "zod";
import { regelnFuer, stichtagsLage } from "@/lib/nebenkosten/stichtage";
import { CO2_AUSNAHME_IDS, CO2_TEXT_MAX } from "@/lib/nebenkosten/pflichtangaben";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeSchreiben, verlangeWeb } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { sperreUndPruefeHauskosten, verlangeNichtFest } from "./abrechnung-fest";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { nimmVersion, pruefeBearbeitbar, rechneErgebnisNeu, UNBEKANNT } from "./nebenkosten-gemeinsam";
import { co2FundZu, ladeNebenkostenKontext } from "./nebenkosten-kontext";
import { betragBisStichtag } from "./nebenkosten-plan";

const HK_UNBEKANNT = "Diese Hauskosten gibt es nicht.";
const POSTEN_FREMD = "Ein Posten gehört nicht zu dieser Abrechnung. Bitte die Seite neu laden.";
const NICHT_BETROFFEN = "Für diesen Posten gibt es in diesem Zeitraum keinen Stichtag. Bitte die Seite neu laden.";

const STICHTAG_ENTSCHEIDUNGEN = ["BESTAETIGT", "AUFTEILEN", "NICHT_UMLAGEFAEHIG", "ZURUECKNEHMEN"] as const;

const schema = z.object({
  postenId: z.string().trim().min(1).max(50),
  regel: z.string().trim().min(1).max(50),
  entscheidung: z.enum(STICHTAG_ENTSCHEIDUNGEN, { error: "Bitte eine Entscheidung wählen." }),
});

/** Speichert die Entscheidung zu einem Posten einer Hausgeld- oder Nebenkostenabrechnung. */
export async function entscheideStichtag(akteur: Akteur, abrechnungId: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(schema, eingabe);
  await verlangeOrt(akteur, { abrechnungId }, "aendern", UNBEKANNT);
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Abrechnung" WHERE id = ${abrechnungId} FOR UPDATE`;
    const a = await tx.abrechnung.findUnique({ where: { id: abrechnungId }, include: { posten: true } });
    if (!a) throw new NichtGefundenFehler(UNBEKANNT);
    const nk = a.art === "NEBENKOSTEN";
    if (nk) pruefeBearbeitbar(a);
    else verlangeNichtFest(a);
    const p = a.posten.find((x) => x.id === d.postenId);
    if (!p) throw new RegelFehler(POSTEN_FREMD);
    const regel = regelnFuer(p).find((r) => r.id === d.regel);
    const lage = regel ? stichtagsLage({ von: a.zeitraumVon, bis: a.zeitraumBis }, regel.letzterTag) : "davor";
    if (!regel || !p.umlagefaehig || (lage === "davor" && d.entscheidung !== "ZURUECKNEHMEN")) throw new RegelFehler(NICHT_BETROFFEN);
    if (p.umlagefaehigBis && d.entscheidung !== "ZURUECKNEHMEN") throw new RegelFehler("Der Posten ist schon aufgeteilt. Bitte die Aufteilung zuerst zurücknehmen.");
    await nimmVersion(tx, abrechnungId, version);

    const ohne = p.stichtagBestaetigt.filter((x) => x !== regel.id);
    let daten: Prisma.AbrechnungspostenUncheckedUpdateInput;
    if (d.entscheidung === "BESTAETIGT") daten = { stichtagBestaetigt: [...ohne, regel.id] };
    else if (d.entscheidung === "NICHT_UMLAGEFAEHIG") daten = { umlagefaehig: false, stichtagBestaetigt: ohne };
    else if (d.entscheidung === "AUFTEILEN") {
      if (!nk) throw new RegelFehler("Aufgeteilt wird in der Nebenkostenabrechnung des Mieters: Dort zählt seine Mietzeit.");
      if (lage !== "darin") throw new RegelFehler("Der Zeitraum liegt ganz nach dem Stichtag; der Posten ist nicht mehr umlagefähig.");
      const k = await ladeNebenkostenKontext(tx, abrechnungId);
      daten = { ...(await betragBisStichtag(tx, k, p.id, regel.letzterTag)), umlagefaehigBis: regel.letzterTag, stichtagBestaetigt: ohne };
    } else {
      daten = { umlagefaehigBis: null, stichtagBestaetigt: ohne };
      if (p.umlagefaehigBis) daten = { ...daten, ...(await betragBisStichtag(tx, await ladeNebenkostenKontext(tx, abrechnungId), p.id, null)) };
    }
    const neu = await tx.abrechnungsposten.update({ where: { id: p.id }, data: { ...daten, version: { increment: 1 } } });

    if (nk && (neu.betragCent !== p.betragCent || !neu.umlagefaehig)) await rechneErgebnisNeu(tx, abrechnungId);
    // Hausgeld: Die Summen können von der Abrechnung der Hausverwaltung übernommen sein; nur der Betrag wechselt die Seite.
    else if (!nk && !neu.umlagefaehig) {
      await tx.abrechnung.update({
        where: { id: abrechnungId },
        data: {
          umlagefaehigCent: a.umlagefaehigCent === null ? null : a.umlagefaehigCent - p.betragCent,
          nichtUmlagefaehigCent: a.nichtUmlagefaehigCent === null ? null : a.nichtUmlagefaehigCent + p.betragCent,
        },
      });
    }
    await auditEintrag(tx, akteur, "stichtag_entscheiden", "Abrechnung", abrechnungId, { postenId: p.id, regel: regel.id, entscheidung: d.entscheidung, betragVorherCent: p.betragCent, betragCent: neu.betragCent });
    return neu;
  });
}

const co2Schema = z.object({
  entscheidung: z.enum(["TRIFFT_NICHT_ZU", "ZURUECKNEHMEN"], { error: "Bitte eine Entscheidung wählen." }),
  grund: z.string().trim().optional(),
  text: z.string().trim().max(CO2_TEXT_MAX, `Höchstens ${CO2_TEXT_MAX} Zeichen.`).optional(),
});

/** „CO2-Angaben treffen nicht zu“ mit Grund, oder zurück. Nur ein Mensch in der Web-Oberfläche; Beträge ändern sich nie. */
export async function entscheideCo2Angaben(akteur: Akteur, abrechnungId: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(co2Schema, eingabe);
  const setzen = d.entscheidung === "TRIFFT_NICHT_ZU";
  const grund = CO2_AUSNAHME_IDS.find((x) => x === d.grund);
  if (setzen && !grund) throw new EingabeFehler({ grund: "Bitte einen Grund wählen." });
  if (setzen && grund === "ANDERER" && !d.text) throw new EingabeFehler({ text: "Bitte den Grund kurz nennen." });
  await verlangeOrt(akteur, { abrechnungId }, "aendern", UNBEKANNT);
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Abrechnung" WHERE id = ${abrechnungId} FOR UPDATE`;
    const k = await ladeNebenkostenKontext(tx, abrechnungId);
    pruefeBearbeitbar(k.a);
    if (setzen && !co2FundZu(k)) throw new RegelFehler("An dieser Abrechnung fehlen keine CO2-Angaben. Bitte die Seite neu laden.");
    await nimmVersion(tx, abrechnungId, version);
    const neu = await tx.abrechnung.update({ where: { id: abrechnungId }, data: { co2AusnahmeGrund: setzen ? grund! : null, co2AusnahmeText: setzen ? d.text || null : null } });
    await auditEintrag(tx, akteur, "co2_entscheiden", "Abrechnung", abrechnungId, { entscheidung: d.entscheidung, grund: neu.co2AusnahmeGrund });
    return neu;
  });
}

const hausSchema = z.object({ postenId: z.string().trim().min(1).max(50), regel: z.string().trim().min(1).max(50), entscheidung: z.enum(["BESTAETIGT", "ZURUECKNEHMEN"], { error: "Bitte eine Entscheidung wählen." }) });

/** Bestätigt einen Posten der Hauskosten bzw. nimmt das zurück; gilt für alle Abrechnungen daraus. In einer versendeten Abrechnung fest. */
export async function entscheideHauspostenStichtag(akteur: Akteur, hauskostenId: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(hausSchema, eingabe);
  const kopf = await db.hauskosten.findUnique({ where: { id: hauskostenId }, select: { wohnobjektId: true, jahr: true } });
  if (!kopf) throw new NichtGefundenFehler(HK_UNBEKANNT);
  await verlangeOrt(akteur, { wohnobjektId: kopf.wohnobjektId }, "aendern", HK_UNBEKANNT);
  return db.$transaction(async (tx) => {
    const sperre = await sperreUndPruefeHauskosten(tx, akteur, { id: hauskostenId, jahr: kopf.jahr });
    if (sperre?.posten[d.postenId]) throw new RegelFehler(sperre.posten[d.postenId]);
    const p = await tx.hauskostenposten.findFirst({ where: { id: d.postenId, hauskostenId } });
    if (!p) throw new RegelFehler("Ein Posten gehört nicht zu diesen Hauskosten. Bitte die Seite neu laden.");
    if (!regelnFuer(p).some((r) => r.id === d.regel)) throw new RegelFehler(NICHT_BETROFFEN);
    const { count } = await tx.hauskosten.updateMany({ where: { id: hauskostenId, version }, data: { version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.hauskosten.findUnique({ where: { id: hauskostenId } }), HK_UNBEKANNT);
    const ohne = p.stichtagBestaetigt.filter((x) => x !== d.regel);
    const neu = await tx.hauskostenposten.update({
      where: { id: p.id },
      data: { stichtagBestaetigt: d.entscheidung === "BESTAETIGT" ? [...ohne, d.regel] : ohne, version: { increment: 1 } },
    });
    await auditEintrag(tx, akteur, "stichtag_entscheiden", "Hauskosten", hauskostenId, { postenId: p.id, regel: d.regel, entscheidung: d.entscheidung });
    return neu;
  });
}
