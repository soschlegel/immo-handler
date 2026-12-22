// Vorschläge des Pakets „kauf3“: Zustand der Bauteile (Art SANIERUNG, KI aus Exposé/Foto oder Assistent) und Warnzeichen
// aus WEG-Unterlagen (Art WEG_PRUEFUNG, KI). Anstoßen, Prüfen und Übernehmen; Lesen und Verwerfen wie bei den übrigen
// Vorschlägen (`auslesevorschlaege.ts`).
//
// Rechte: KI anstoßen ab EDITOR mit Recht „ki“ am Dokument, Web-Sitzung und REST mit Schreib-Key, nicht MCP (kein
// Werkzeug). Assistent trägt einen Sanierungs-Vorschlag mit Schreib-Key ein (Quelle ASSISTENT). Übernehmen nur ein
// Mensch über die Web-Sitzung, in einer Transaktion, Konflikte über die gezeigten Versionen (409, nichts halb).

import { z } from "zod";
import { planeKiSenden } from "@/lib/ki-grundlage";
import { istKandidat } from "@/lib/objekt-status";
import { BAUTEIL_KENNUNGEN } from "@/lib/sanierung/bauteile";
import { leseSanierungVorschlag, leseWegPruefung, sanierungVorschlagSchema } from "@/lib/sanierung/vorschlag";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { JOB_SANIERUNG_VORSCHLAG, JOB_WEG_PRUEFUNG, legeJobAn } from "@/server/jobs/warteschlange";
import { kiAnzeige } from "@/server/ki/aufruf";
import { endpunktFaehigkeit } from "@/server/ki/endpunkt";
import { holeAuslesevorschlag } from "./auslesevorschlaege";
import { KiNichtEingerichtetFehler, verlangeDokumentImBereich } from "./dokumente";
import { pruefe, pruefeVersion } from "./gemeinsam";
import { setzeZustandInTx } from "@/server/sanierung/zustand";

const UNBEKANNT = "Diesen Vorschlag gibt es nicht.";
const OBJEKT_UNBEKANNT = "Dieses Wohnobjekt gibt es nicht.";
export const MELDUNG_UEBERNEHMEN_MENSCH = "Einen Vorschlag übernimmt nur ein Mensch in der Web-Oberfläche.";
export const WEG_KATEGORIEN = ["PROTOKOLL", "ABRECHNUNG", "SONSTIGES"] as const;

async function starte(akteur: Akteur, dokumentId: string, art: "SANIERUNG" | "WEG_PRUEFUNG") {
  verlangeSchreiben(akteur);
  await verlangeDokumentImBereich(akteur, dokumentId, "ki");
  const ki = await kiAnzeige();
  if (!ki.verfuegbar) throw new KiNichtEingerichtetFehler();
  const dok = await db.dokument.findUnique({
    where: { id: dokumentId },
    select: { kategorie: true, mimeTyp: true, text: true, textQuelle: true, ocrStatus: true, wohnobjektId: true, wohnung: { select: { wohnobjektId: true } } },
  });
  if (!dok) throw new NichtGefundenFehler("Dieses Dokument gibt es nicht.");
  const wohnobjektId = dok.wohnobjektId ?? dok.wohnung?.wohnobjektId ?? null;
  if (!wohnobjektId) throw new RegelFehler("Das Dokument muss an einem Wohnobjekt oder einer Einheit liegen.");
  if (art === "SANIERUNG" && dok.kategorie !== "KAUFEXPOSE" && dok.kategorie !== "FOTO") {
    throw new RegelFehler("Den Zustand schlägt die KI nur aus einem Verkaufs-Exposé oder einem Foto vor.");
  }
  if (art === "WEG_PRUEFUNG") {
    if (!(WEG_KATEGORIEN as readonly string[]).includes(dok.kategorie)) throw new RegelFehler("Auf Warnzeichen prüft die KI Protokolle, Wirtschaftspläne und Hausgeldabrechnungen (Kategorie Protokoll, Abrechnung oder Sonstiges).");
    const o = await db.wohnobjekt.findUnique({ where: { id: wohnobjektId }, select: { status: true } });
    if (!istKandidat(o?.status)) throw new RegelFehler("Die Prüfung der WEG-Unterlagen gibt es nur für Kaufkandidaten.");
  }
  await verlangeOrt(akteur, { wohnobjektId }, "aendern", OBJEKT_UNBEKANNT);
  const plan = planeKiSenden(dok, endpunktFaehigkeit(ki.wirksam));
  if (!plan.ok) throw new RegelFehler(plan.meldung);
  return db.$transaction(async (tx) => {
    // Sperre je Dokument und Art: zwei gleichzeitige Anstöße (Doppelklick) sehen sonst beide keinen laufenden Vorschlag.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`auslesevorschlag:${dokumentId}:${art}`}))`;
    const laufend = await tx.auslesevorschlag.findFirst({ where: { dokumentId, art, status: "LAEUFT" }, select: { id: true } });
    if (laufend) return { vorschlagId: laufend.id, neu: false };
    const v = await tx.auslesevorschlag.create({
      data: { art, quelle: "KI", status: "LAEUFT", wohnobjektId, dokumentId, erstelltVonId: akteur.nutzer.id, keyPraefix: akteur.art === "key" ? akteur.keyPraefix : null },
    });
    const job = await legeJobAn(tx, art === "SANIERUNG" ? JOB_SANIERUNG_VORSCHLAG : JOB_WEG_PRUEFUNG, { objekt: v.id });
    await auditEintrag(tx, akteur, "ki_senden", "Dokument", dokumentId, { zweck: art === "SANIERUNG" ? "sanierung" : "weg-pruefung", vorschlagId: v.id, jobId: job.id, grundlage: plan.grundlage });
    return { vorschlagId: v.id, neu: true };
  });
}

/** „Zustand vorschlagen“: Verkaufs-Exposé oder Foto an die KI (Baujahr, Art und erfasste Zustände ohne Personendaten). */
export async function starteSanierungsVorschlag(akteur: Akteur, dokumentId: string) {
  return starte(akteur, dokumentId, "SANIERUNG");
}

/** „Auf Warnzeichen prüfen“: Protokoll, Wirtschaftsplan oder Hausgeldabrechnung eines Kandidaten an die KI. */
export async function starteWegPruefung(akteur: Akteur, dokumentId: string) {
  return starte(akteur, dokumentId, "WEG_PRUEFUNG");
}

const assistentSchema = z.object({
  wohnobjektId: z.string({ error: "Bitte das Wohnobjekt angeben." }).trim().min(1).max(50),
  dokumentId: z.string().trim().min(1).max(50).nullish(),
  daten: sanierungVorschlagSchema,
});

/** Assistent trägt einen Zustands-Vorschlag ein (Quelle ASSISTENT); übernommen wird nichts. */
export async function legeSanierungsVorschlagAn(akteur: Akteur, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const d = pruefe(assistentSchema, eingabe);
  await verlangeOrt(akteur, { wohnobjektId: d.wohnobjektId }, "aendern", OBJEKT_UNBEKANNT);
  if (d.daten.bauteile.length === 0) throw new EingabeFehler({ daten: "Bitte mindestens ein Bauteil angeben." });
  if (d.dokumentId) {
    await verlangeDokumentImBereich(akteur, d.dokumentId, "lesen");
    const dok = await db.dokument.findUnique({ where: { id: d.dokumentId }, select: { wohnobjektId: true, wohnung: { select: { wohnobjektId: true } } } });
    if ((dok?.wohnobjektId ?? dok?.wohnung?.wohnobjektId) !== d.wohnobjektId) throw new EingabeFehler({ dokumentId: "Das Dokument muss am selben Objekt (oder einer seiner Einheiten) liegen." });
  }
  const v = await db.$transaction(async (tx) => {
    const v = await tx.auslesevorschlag.create({
      data: {
        art: "SANIERUNG",
        quelle: "ASSISTENT",
        status: "OFFEN",
        wohnobjektId: d.wohnobjektId,
        dokumentId: d.dokumentId ?? null,
        daten: leseSanierungVorschlag(d.daten),
        erstelltVonId: akteur.nutzer.id,
        keyPraefix: akteur.art === "key" ? akteur.keyPraefix : null,
      },
    });
    await auditEintrag(tx, akteur, "anlegen", "Auslesevorschlag", v.id, { art: "SANIERUNG", quelle: "ASSISTENT", wohnobjektId: d.wohnobjektId, bauteile: d.daten.bauteile.length });
    return v;
  });
  return holeAuslesevorschlag(akteur, v.id);
}

/** Vorschlag mit Art prüfen (404 bei anderer Art) und den heutigen Stand dazu laden. */
async function ladeVorschlag(akteur: Akteur, id: string, art: "SANIERUNG" | "WEG_PRUEFUNG") {
  const v = await holeAuslesevorschlag(akteur, id);
  if (v.art !== art) throw new NichtGefundenFehler(UNBEKANNT);
  const roh = await db.auslesevorschlag.findUniqueOrThrow({ where: { id }, select: { daten: true } });
  return { v, roh: roh.daten };
}

/** Prüf-Dialog Sanierung: je Bauteil Vorschlag mit Fundstelle neben dem heutigen Zustand (mit Version). */
export async function holeSanierungsPruefung(akteur: Akteur, id: string) {
  const { v, roh } = await ladeVorschlag(akteur, id, "SANIERUNG");
  const daten = leseSanierungVorschlag(roh);
  const heute = await db.bauteilZustand.findMany({ where: { wohnobjektId: v.wohnobjektId }, select: { bauteil: true, zustand: true, erneuertJahr: true, version: true } });
  const nach = new Map(heute.map((z) => [z.bauteil, z]));
  return {
    vorschlag: v,
    hinweis: daten.hinweis,
    zeilen: daten.bauteile.map((b) => ({ ...b, heute: nach.get(b.bauteil) ?? null })),
  };
}

const uebernahmeSchema = z.object({
  bauteile: z.array(z.enum(BAUTEIL_KENNUNGEN)).min(1, "Bitte mindestens ein Bauteil ankreuzen.").max(40),
  /** gezeigte Versionen je Bauteil (0 = ohne Angabe) */
  versionen: z.record(z.string(), z.number().int().min(0)),
});

async function erledige(tx: Parameters<Parameters<typeof db.$transaction>[0]>[0], akteur: Akteur, id: string, version: number) {
  const { count } = await tx.auslesevorschlag.updateMany({
    where: { id, version, status: "OFFEN" },
    data: { status: "UEBERNOMMEN", erledigtAm: new Date(), erledigtVonId: akteur.nutzer.id, version: { increment: 1 } },
  });
  if (count === 0) throw new KonfliktFehler();
}

/** Übernimmt die angekreuzten Zustände in „Zustand und Sanierung“ (Transaktion, Konflikte über die Versionen). */
export async function uebernimmSanierungsVorschlag(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_UEBERNEHMEN_MENSCH);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(uebernahmeSchema, eingabe);
  const { v, roh } = await ladeVorschlag(akteur, id, "SANIERUNG");
  await verlangeOrt(akteur, { wohnobjektId: v.wohnobjektId }, "aendern", UNBEKANNT);
  if (v.status !== "OFFEN") throw new RegelFehler("Dieser Vorschlag ist schon erledigt.");
  const daten = leseSanierungVorschlag(roh).bauteile.filter((b) => d.bauteile.includes(b.bauteil));
  return db.$transaction(async (tx) => {
    for (const b of daten) {
      await setzeZustandInTx(tx, akteur, v.wohnobjektId, b.bauteil, d.versionen[b.bauteil] ?? 0, { zustand: b.zustand, ...(b.erneuertJahr ? { erneuertJahr: b.erneuertJahr } : {}) }, { herkunft: `Auslesevorschlag:${id}` });
    }
    await erledige(tx, akteur, id, version);
    await auditEintrag(tx, akteur, "uebernehmen", "Auslesevorschlag", id, { art: "SANIERUNG", wohnobjektId: v.wohnobjektId, bauteile: daten.map((b) => b.bauteil).join(",") });
    return { wohnobjektId: v.wohnobjektId, uebernommen: daten.length };
  });
}

/** Prüf-Dialog WEG-Prüfung: Funde mit Zitat und Stelle. */
export async function holeWegPruefung(akteur: Akteur, id: string) {
  const { v, roh } = await ladeVorschlag(akteur, id, "WEG_PRUEFUNG");
  const daten = leseWegPruefung(roh);
  return { vorschlag: v, hinweis: daten.hinweis, funde: daten.funde.map((f, index) => ({ ...f, index })) };
}

const wegUebernahmeSchema = z.object({ funde: z.array(z.number().int().min(0).max(100)).max(60) });

/** Übernimmt die angekreuzten Funde als „Hinweise aus den Unterlagen“ am Kandidaten (nichts davon wirkt automatisch). */
export async function uebernimmWegPruefung(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_UEBERNEHMEN_MENSCH);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(wegUebernahmeSchema, eingabe);
  const { v, roh } = await ladeVorschlag(akteur, id, "WEG_PRUEFUNG");
  await verlangeOrt(akteur, { wohnobjektId: v.wohnobjektId }, "aendern", UNBEKANNT);
  if (v.status !== "OFFEN") throw new RegelFehler("Dieser Vorschlag ist schon erledigt.");
  const funde = leseWegPruefung(roh).funde.filter((_, i) => d.funde.includes(i));
  return db.$transaction(async (tx) => {
    for (const f of funde) {
      const h = await tx.unterlagenHinweis.create({
        data: { wohnobjektId: v.wohnobjektId, vorschlagId: id, dokumentId: v.dokument?.id ?? null, art: f.art, text: f.text, zitat: f.zitat, stelle: f.stelle, jahr: f.jahr, betragCent: f.betragCent },
      });
      await auditEintrag(tx, akteur, "anlegen", "UnterlagenHinweis", h.id, { wohnobjektId: v.wohnobjektId, art: f.art, vorschlagId: id });
    }
    await erledige(tx, akteur, id, version);
    await auditEintrag(tx, akteur, "uebernehmen", "Auslesevorschlag", id, { art: "WEG_PRUEFUNG", wohnobjektId: v.wohnobjektId, funde: funde.length });
    return { wohnobjektId: v.wohnobjektId, uebernommen: funde.length };
  });
}
