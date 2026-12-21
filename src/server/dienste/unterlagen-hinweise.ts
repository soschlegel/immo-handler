// Hinweise aus den Unterlagen (Paket „kauf3“): Funde aus WEG-Protokollen, Wirtschaftsplan oder Hausgeldabrechnung, die
// ein Mensch aus einem Vorschlag übernommen hat. Einzeln als „gelesen“ oder „in die Notiz übernommen“ abhaken; Beträge
// (z. B. Sonderumlage) per Klick als Investition oder sonstige Kosten ins Szenario – je Szenario nur einmal.
//
// Rechte wie Einträge am Objekt: lesen ab VIEWER (auch REST/MCP), abhaken und übernehmen ab EDITOR über die
// Web-Sitzung. Die Notiz des Objekts bekommt nur den Text des Hinweises (keine Titel anderer Einträge).

import { z } from "zod";
import { formatiereDatum, heute } from "@/lib/datum";
import { leseEingaben, uebernimmHinweisBetrag } from "@/lib/kaufrechner";
import { HINWEIS_ART_TEXT } from "@/lib/sanierung/vorschlag";
import { NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { amObjektBedingung, dokumentBedingung, ladeSicht, undBereich, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";

const UNBEKANNT = "Diesen Hinweis gibt es nicht.";
const OBJEKT_UNBEKANNT = "Dieses Wohnobjekt gibt es nicht.";
const MELDUNG_MENSCH = "Hinweise hakt ein Mensch in der Web-Oberfläche ab.";

type Zeile = NonNullable<Awaited<ReturnType<typeof db.unterlagenHinweis.findUnique>>>;

async function ausgabe(liste: Zeile[], akteur: Akteur) {
  const ids = [...new Set(liste.map((h) => h.dokumentId).filter((x): x is string => !!x))];
  const doks = ids.length ? await db.dokument.findMany({ where: undBereich({ id: { in: ids } }, dokumentBedingung(await ladeSicht(akteur))), select: { id: true, titel: true } }) : [];
  const titel = new Map(doks.map((d) => [d.id, d.titel]));
  return liste.map((h) => ({
    id: h.id,
    version: h.version,
    wohnobjektId: h.wohnobjektId,
    art: h.art,
    artText: HINWEIS_ART_TEXT[h.art],
    text: h.text,
    zitat: h.zitat,
    stelle: h.stelle,
    jahr: h.jahr,
    betragCent: h.betragCent,
    status: h.status,
    szenarioIds: h.szenarioIds,
    dokument: h.dokumentId && titel.has(h.dokumentId) ? { id: h.dokumentId, titel: titel.get(h.dokumentId)! } : null,
    erstelltAm: h.erstelltAm.toISOString(),
  }));
}
export type UnterlagenHinweisAusgabe = Awaited<ReturnType<typeof ausgabe>>[number];

export async function listeUnterlagenHinweise(akteur: Akteur, filter: { wohnobjektId?: string; offset?: number; anzahl?: number } = {}) {
  verlangeLesen(akteur);
  if (filter.wohnobjektId) await verlangeOrt(akteur, { wohnobjektId: filter.wohnobjektId }, "lesen", OBJEKT_UNBEKANNT);
  const where = undBereich(filter.wohnobjektId ? { wohnobjektId: filter.wohnobjektId } : {}, amObjektBedingung(await ladeSicht(akteur)));
  const [gesamt, liste] = await Promise.all([
    db.unterlagenHinweis.count({ where }),
    db.unterlagenHinweis.findMany({ where, orderBy: [{ status: "asc" }, { erstelltAm: "desc" }, { id: "asc" }], skip: filter.offset ?? 0, take: filter.anzahl ?? 200 }),
  ]);
  return { eintraege: await ausgabe(liste, akteur), gesamt };
}

export async function holeUnterlagenHinweis(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const h = await db.unterlagenHinweis.findUnique({ where: { id } });
  if (!h) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, { wohnobjektId: h.wohnobjektId }, "lesen", UNBEKANNT);
  return (await ausgabe([h], akteur))[0];
}

async function ladeZumAendern(akteur: Akteur, id: string) {
  verlangeSchreiben(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_MENSCH);
  const h = await db.unterlagenHinweis.findUnique({ where: { id } });
  if (!h) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, { wohnobjektId: h.wohnobjektId }, "aendern", UNBEKANNT);
  return h;
}

const statusSchema = z.object({ status: z.enum(["NEU", "GELESEN", "IN_NOTIZ"], { error: "Bitte einen Status wählen." }) });

/**
 * Hakt einen Hinweis ab. „In die Notiz übernehmen“ hängt den Text (mit Art, Jahr und Betrag, ohne Dokumenttitel) an die
 * Notiz des Objekts an – nur beim ersten Mal; die Version des Objekts steigt (offene Formulare melden dann einen Konflikt).
 */
export async function setzeHinweisStatus(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  const version = pruefeVersion(baseVersion);
  const d = pruefe(statusSchema, eingabe);
  const h = await ladeZumAendern(akteur, id);
  return db.$transaction(async (tx) => {
    const { count } = await tx.unterlagenHinweis.updateMany({ where: { id, version }, data: { status: d.status, erledigtVonId: akteur.nutzer.id, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.unterlagenHinweis.findUnique({ where: { id } }), UNBEKANNT);
    if (d.status === "IN_NOTIZ" && h.status !== "IN_NOTIZ") {
      const o = await tx.wohnobjekt.findUniqueOrThrow({ where: { id: h.wohnobjektId }, select: { notiz: true } });
      const zeile = `Aus den Unterlagen (${formatiereDatum(heute())}): ${HINWEIS_ART_TEXT[h.art]}${h.jahr ? ` ${h.jahr}` : ""} – ${h.text}${h.betragCent !== null ? ` (${(h.betragCent / 100).toLocaleString("de-DE", { minimumFractionDigits: 2 })} €)` : ""}`;
      const notiz = [o.notiz?.trim(), zeile].filter(Boolean).join("\n").slice(0, 10_000);
      await tx.wohnobjekt.update({ where: { id: h.wohnobjektId }, data: { notiz, version: { increment: 1 } } });
    }
    await auditEintrag(tx, akteur, "aendern", "UnterlagenHinweis", id, { status: d.status, wohnobjektId: h.wohnobjektId });
    return { wohnobjektId: h.wohnobjektId };
  });
}

const szenarioSchema = z.object({
  szenarioId: z.string({ error: "Bitte ein Szenario wählen." }).min(1).max(50),
  ziel: z.enum(["investition", "sonstige"], { error: "Bitte Investition oder sonstige Kosten wählen." }),
  szenarioVersion: z.coerce.number().int().min(1),
});

/** Übernimmt den Betrag eines Hinweises ins Szenario desselben Objekts (je Szenario einmal, Konflikt über die Version). */
export async function uebernimmHinweisInSzenario(akteur: Akteur, id: string, eingabe: unknown) {
  const d = pruefe(szenarioSchema, eingabe);
  const h = await ladeZumAendern(akteur, id);
  if (h.betragCent === null || h.betragCent <= 0) throw new RegelFehler("Dieser Hinweis hat keinen Betrag.");
  if (h.szenarioIds.includes(d.szenarioId)) throw new RegelFehler("Dieser Betrag ist im Szenario schon enthalten.");
  const s = await db.szenario.findUnique({ where: { id: d.szenarioId }, select: { wohnobjektId: true, eingaben: true } });
  if (!s || s.wohnobjektId !== h.wohnobjektId) throw new NichtGefundenFehler("Dieses Szenario gibt es an diesem Objekt nicht.");
  const r = uebernimmHinweisBetrag(leseEingaben(s.eingaben), { hinweisId: id, bezeichnung: `${HINWEIS_ART_TEXT[h.art]}${h.jahr ? ` ${h.jahr}` : ""}: ${h.text}`, betragCent: h.betragCent, ziel: d.ziel });
  if (r.doppelt) throw new RegelFehler("Dieser Betrag ist im Szenario schon enthalten.");
  return db.$transaction(async (tx) => {
    const { count } = await tx.szenario.updateMany({ where: { id: d.szenarioId, version: d.szenarioVersion }, data: { eingaben: r.eingaben, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.szenario.findUnique({ where: { id: d.szenarioId } }), "Dieses Szenario gibt es nicht.");
    await tx.unterlagenHinweis.update({ where: { id }, data: { szenarioIds: { push: d.szenarioId }, version: { increment: 1 } } });
    await auditEintrag(tx, akteur, "uebernehmen", "UnterlagenHinweis", id, { szenarioId: d.szenarioId, ziel: d.ziel, betragCent: h.betragCent! });
    return { wohnobjektId: h.wohnobjektId, szenarioId: d.szenarioId };
  });
}
