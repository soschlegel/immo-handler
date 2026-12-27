// Vorschläge aus einem Exposé bzw. Mietspiegel (Paket „kauf2“): anlegen (KI der App über einen Job oder Assistent über
// MCP/REST), lesen, verwerfen. Übernehmen steht in `expose-uebernahme.ts` und `vergleichsmiete-uebernahme.ts`.
//
// Rechte: Lesen ab VIEWER (`auslesevorschlagBedingung`: ohne Einheit wie Einträge am Objekt, mit Einheit wie die
// Einheit). KI anstoßen ab EDITOR mit Recht „ki“ am Dokument (eingeschränkt nur an eigenen Orten), über die
// Web-Sitzung und REST mit Schreib-Key, nicht über MCP (dort gibt es kein Werkzeug). Ein Assistent legt mit Schreib-Key
// einen Exposé-Vorschlag an (gleiches Schema, Quelle ASSISTENT); Verwerfen nur ein Mensch über die Web-Sitzung.
// Exposé-Vorschläge nur für Kaufkandidaten; Vergleichsmiete für jedes Objekt.

import { z } from "zod";
import type { AuslesevorschlagArt } from "@/generated/prisma/client";
import { exposeDatenSchema, anzahlAngaben, leseExposeDaten } from "@/lib/kaufrechner/expose-daten";
import { VORLAEUFIG } from "@/lib/kaufrechner/expose-uebernahme";
import { planeKiSenden } from "@/lib/ki-grundlage";
import { leseVergleichsmieteVorschlag } from "@/lib/mietrecht/vorschlag";
import { leseSanierungVorschlag, leseWegPruefung } from "@/lib/sanierung/vorschlag";
import { istKandidat } from "@/lib/objekt-status";
import { EingabeFehler, NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auslesevorschlagBedingung, dokumentBedingung, ladeSicht, undBereich, verlangeOrt, verlangeWohnobjekt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { JOB_EXPOSE_AUSLESEN, JOB_VERGLEICHSMIETE, legeJobAn } from "@/server/jobs/warteschlange";
import { kiAnzeige } from "@/server/ki/aufruf";
import { endpunktFaehigkeit } from "@/server/ki/endpunkt";
import { KiNichtEingerichtetFehler, verlangeDokumentImBereich } from "./dokumente";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { legeKandidatAn } from "./kaufkandidaten";

const UNBEKANNT = "Diesen Vorschlag gibt es nicht.";
const DOK_UNBEKANNT = "Dieses Dokument gibt es nicht.";
const OBJEKT_UNBEKANNT = "Dieses Wohnobjekt gibt es nicht.";
export const MELDUNG_NUR_KANDIDATEN = "Exposé-Vorschläge gibt es nur für Kaufkandidaten.";
export const MELDUNG_VERWERFEN_MENSCH = "Einen Vorschlag verwirft nur ein Mensch in der Web-Oberfläche.";

type VorschlagZeile = NonNullable<Awaited<ReturnType<typeof db.auslesevorschlag.findUnique>>>;

function ortDes(v: { wohnobjektId: string; wohnungId: string | null }) {
  return v.wohnungId ? { wohnungId: v.wohnungId } : { wohnobjektId: v.wohnobjektId };
}

/** Wer hat den Vorschlag eingetragen bzw. angestoßen (Name oder E-Mail), ohne Fremdschlüssel. */
async function namen(ids: (string | null)[]) {
  const liste = [...new Set(ids.filter((x): x is string => !!x))];
  if (liste.length === 0) return new Map<string, string>();
  const nutzer = await db.user.findMany({ where: { id: { in: liste } }, select: { id: true, name: true, email: true } });
  return new Map(nutzer.map((n) => [n.id, n.name || n.email]));
}

/** Namen und Dokumente (nur im Bereich) für mehrere Vorschläge in je einer Abfrage. */
async function verweise(liste: readonly VorschlagZeile[], akteur: Akteur) {
  const dokIds = [...new Set(liste.map((v) => v.dokumentId).filter((x): x is string => !!x))];
  const [n, doks] = await Promise.all([
    namen(liste.flatMap((v) => [v.erstelltVonId, v.erledigtVonId])),
    // Titel des Dokuments nur, wenn es im Bereich liegt (Verweise nur im Bereich).
    dokIds.length > 0
      ? ladeSicht(akteur).then((sicht) => db.dokument.findMany({ where: undBereich({ id: { in: dokIds } }, dokumentBedingung(sicht)), select: { id: true, titel: true } }))
      : Promise.resolve([]),
  ]);
  return { n, doks: new Map(doks.map((d) => [d.id, d])) };
}

async function ausgabe(v: VorschlagZeile, akteur: Akteur, mitDaten: boolean) {
  return ausgabeMit(v, await verweise([v], akteur), mitDaten);
}

/** Plain für Listen und Seiten (Daten geprüft gelesen). */
function ausgabeMit(v: VorschlagZeile, { n, doks }: Awaited<ReturnType<typeof verweise>>, mitDaten: boolean) {
  const dok = v.dokumentId ? (doks.get(v.dokumentId) ?? null) : null;
  const expose = v.art === "EXPOSE" ? leseExposeDaten(v.daten) : null;
  // Paket „kauf3“: Zustand der Bauteile bzw. Warnzeichen aus WEG-Unterlagen
  const sanierung = v.art === "SANIERUNG" ? leseSanierungVorschlag(v.daten) : null;
  const weg = v.art === "WEG_PRUEFUNG" ? leseWegPruefung(v.daten) : null;
  return {
    id: v.id,
    version: v.version,
    art: v.art,
    quelle: v.quelle,
    status: v.status,
    wohnobjektId: v.wohnobjektId,
    wohnungId: v.wohnungId,
    dokument: dok,
    fehler: v.fehler,
    auswerter: v.auswerter,
    grundlage: v.grundlage,
    erstelltVon: v.erstelltVonId ? (n.get(v.erstelltVonId) ?? null) : null,
    keyPraefix: v.keyPraefix,
    erstelltAm: v.erstelltAm.toISOString(),
    erledigtAm: v.erledigtAm?.toISOString() ?? null,
    erledigtVon: v.erledigtVonId ? (n.get(v.erledigtVonId) ?? null) : null,
    anzahlAngaben: expose ? anzahlAngaben(expose) : sanierung ? sanierung.bauteile.length : weg ? weg.funde.length : null,
    ...(mitDaten ? { daten: expose ?? sanierung ?? weg ?? leseVergleichsmieteVorschlag(v.daten) } : {}),
  };
}

export type AuslesevorschlagAusgabe = ReturnType<typeof ausgabeMit>;

/** Vorschläge, optional eines Objekts und nur offene/laufende; neueste zuerst. Seite für REST/MCP. */
export async function listeAuslesevorschlaege(
  akteur: Akteur,
  filter: { wohnobjektId?: string; nurOffen?: boolean; art?: "EXPOSE" | "VERGLEICHSMIETE" | "SANIERUNG" | "WEG_PRUEFUNG"; offset?: number; anzahl?: number } = {},
) {
  verlangeLesen(akteur);
  if (filter.wohnobjektId) await verlangeWohnobjekt(akteur, filter.wohnobjektId, "lesen", OBJEKT_UNBEKANNT);
  const basis = {
    ...(filter.wohnobjektId ? { wohnobjektId: filter.wohnobjektId } : {}),
    ...(filter.nurOffen ? { status: { in: ["LAEUFT" as const, "OFFEN" as const, "FEHLER" as const] } } : {}),
    ...(filter.art ? { art: filter.art } : {}),
  };
  const where = undBereich(basis, auslesevorschlagBedingung(await ladeSicht(akteur)));
  const [gesamt, liste] = await Promise.all([
    db.auslesevorschlag.count({ where }),
    db.auslesevorschlag.findMany({ where, orderBy: [{ erstelltAm: "desc" }, { id: "asc" }], skip: filter.offset ?? 0, take: filter.anzahl ?? 100 }),
  ]);
  const v = await verweise(liste, akteur);
  return { eintraege: liste.map((z) => ausgabeMit(z, v, false)), gesamt };
}

export async function holeAuslesevorschlag(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const v = await db.auslesevorschlag.findUnique({ where: { id } });
  if (!v) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, ortDes(v), "lesen", UNBEKANNT);
  return ausgabe(v, akteur, true);
}

const assistentSchema = z.object({
  wohnobjektId: z.string().trim().min(1).max(50).nullish(),
  dokumentId: z.string().trim().min(1).max(50).nullish(),
  daten: exposeDatenSchema,
  eigentuemerId: z.string().max(50).nullish(),
});

/**
 * Assistent trägt einen Exposé-Vorschlag ein (Quelle ASSISTENT): am genannten Kandidaten oder – ohne Objekt – an einem
 * neuen Kandidaten im Status „Zu prüfen“ mit vorläufigen Angaben. Übernommen wird nichts; ein Mensch prüft Feld für Feld.
 */
export async function legeExposeVorschlagAn(akteur: Akteur, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const d = pruefe(assistentSchema, eingabe);
  let wohnobjektId = d.wohnobjektId ?? null;
  let neuerKandidat = false;
  if (wohnobjektId) {
    await verlangeOrt(akteur, { wohnobjektId }, "aendern", OBJEKT_UNBEKANNT);
    const o = await db.wohnobjekt.findUnique({ where: { id: wohnobjektId }, select: { status: true } });
    if (!o) throw new NichtGefundenFehler(OBJEKT_UNBEKANNT);
    if (!istKandidat(o.status)) throw new RegelFehler(MELDUNG_NUR_KANDIDATEN);
  }
  if (d.dokumentId) {
    await verlangeDokumentImBereich(akteur, d.dokumentId, "lesen");
    const dok = await db.dokument.findUnique({ where: { id: d.dokumentId }, select: { wohnobjektId: true, wohnung: { select: { wohnobjektId: true } } } });
    const ort = dok?.wohnobjektId ?? dok?.wohnung?.wohnobjektId ?? null;
    if (!dok || !wohnobjektId || ort !== wohnobjektId) {
      throw new EingabeFehler({ dokumentId: "Das Dokument muss am selben Kaufkandidaten (Objekt oder Einheit) liegen." });
    }
  }
  if (!wohnobjektId) {
    const k = await legeKandidatAn(akteur, { ...VORLAEUFIG, eigentuemerId: d.eigentuemerId ?? undefined });
    wohnobjektId = k.wohnobjekt.id;
    neuerKandidat = true;
  }
  const v = await db.$transaction(async (tx) => {
    const v = await tx.auslesevorschlag.create({
      data: {
        art: "EXPOSE",
        quelle: "ASSISTENT",
        status: "OFFEN",
        wohnobjektId: wohnobjektId!,
        dokumentId: d.dokumentId ?? null,
        daten: d.daten,
        erstelltVonId: akteur.nutzer.id,
        keyPraefix: akteur.art === "key" ? akteur.keyPraefix : null,
      },
    });
    await auditEintrag(tx, akteur, "anlegen", "Auslesevorschlag", v.id, {
      art: "EXPOSE",
      quelle: "ASSISTENT",
      wohnobjektId: wohnobjektId!,
      angaben: anzahlAngaben(d.daten),
      ...(neuerKandidat ? { neuerKandidat: true } : {}),
    });
    return v;
  });
  return { vorschlag: await ausgabe(v, akteur, true), neuerKandidat };
}

/** Verwirft einen offenen, laufenden oder gescheiterten Vorschlag (bleibt als erledigt stehen). */
export async function verwerfeAuslesevorschlag(akteur: Akteur, id: string, baseVersion: unknown) {
  verlangeSchreiben(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_VERWERFEN_MENSCH);
  const version = pruefeVersion(baseVersion);
  const v = await db.auslesevorschlag.findUnique({ where: { id } });
  if (!v) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, ortDes(v), "aendern", UNBEKANNT);
  return db.$transaction(async (tx) => {
    const { count } = await tx.auslesevorschlag.updateMany({
      where: { id, version, status: { in: ["LAEUFT", "OFFEN", "FEHLER"] } },
      data: { status: "VERWORFEN", erledigtAm: new Date(), erledigtVonId: akteur.nutzer.id, version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.auslesevorschlag.findUnique({ where: { id } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "verwerfen", "Auslesevorschlag", id, { art: v.art, wohnobjektId: v.wohnobjektId });
    return { wohnobjektId: v.wohnobjektId };
  });
}

/** Gemeinsam für beide KI-Wege: Rechte „ki“ am Dokument, KI vorhanden, Kategorie, Plan; dann Vorschlag + Job. */
async function starteKi(akteur: Akteur, dokumentId: string, art: "EXPOSE" | "VERGLEICHSMIETE", wohnungWahl: string | null) {
  verlangeSchreiben(akteur);
  await verlangeDokumentImBereich(akteur, dokumentId, "ki");
  const ki = await kiAnzeige();
  if (!ki.verfuegbar) throw new KiNichtEingerichtetFehler();
  const dok = await db.dokument.findUnique({
    where: { id: dokumentId },
    select: {
      id: true,
      titel: true,
      kategorie: true,
      mimeTyp: true,
      text: true,
      textQuelle: true,
      ocrStatus: true,
      mitUnterschriftsbild: true,
      wohnobjektId: true,
      wohnungId: true,
      wohnung: { select: { wohnobjektId: true } },
      wohnobjekt: { select: { status: true } },
    },
  });
  if (!dok) throw new NichtGefundenFehler(DOK_UNBEKANNT);
  const wohnobjektId = dok.wohnobjektId ?? dok.wohnung?.wohnobjektId ?? null;
  if (!wohnobjektId) throw new RegelFehler("Das Dokument muss an einem Wohnobjekt oder einer Einheit liegen.");
  if (art === "EXPOSE") {
    if (dok.kategorie !== "KAUFEXPOSE") throw new RegelFehler("Auslesen geht nur bei Dokumenten der Kategorie Verkaufs-Exposé.");
    const o = await db.wohnobjekt.findUnique({ where: { id: wohnobjektId }, select: { status: true } });
    if (!istKandidat(o?.status)) throw new RegelFehler(MELDUNG_NUR_KANDIDATEN);
  } else if (dok.kategorie !== "MIETSPIEGEL") {
    throw new RegelFehler("Eine Vergleichsmiete schlägt die KI nur aus Dokumenten der Kategorie Mietspiegel vor.");
  }
  // Ziel der Vergleichsmiete: gewählte Einheit desselben Objekts, sonst die Einheit des Dokuments, sonst das Objekt.
  const wohnungId = art === "VERGLEICHSMIETE" ? (wohnungWahl ?? dok.wohnungId) : null;
  if (wohnungId) {
    const w = await db.wohnung.findUnique({ where: { id: wohnungId }, select: { wohnobjektId: true } });
    if (!w || w.wohnobjektId !== wohnobjektId) throw new EingabeFehler({ wohnungId: "Bitte eine Einheit dieses Objekts wählen." });
  }
  await verlangeOrt(akteur, wohnungId ? { wohnungId } : { wohnobjektId }, "aendern", OBJEKT_UNBEKANNT);
  const plan = planeKiSenden(dok, endpunktFaehigkeit(ki.wirksam));
  if (!plan.ok) throw new RegelFehler(plan.meldung);
  return legeKiVorschlagAn(akteur, {
    dokumentId,
    art,
    wohnobjektId,
    wohnungId: wohnungId ?? null,
    jobTyp: art === "EXPOSE" ? JOB_EXPOSE_AUSLESEN : JOB_VERGLEICHSMIETE,
    zweck: art === "EXPOSE" ? "expose" : "vergleichsmiete",
    grundlage: plan.grundlage,
  });
}

/**
 * Legt einen KI-Vorschlag (Status LAEUFT) samt Job und AuditLog an – oder liefert den laufenden zu Dokument und Art.
 * Gemeinsamer Baustein der geprüften Anstöße hier und in sanierung-vorschlaege.ts (Paket „pflege3“); die Sperre je
 * Dokument und Art verhindert zwei laufende Vorschläge bei gleichzeitigen Anstößen (Doppelklick).
 */
export async function legeKiVorschlagAn(
  akteur: Akteur,
  p: { dokumentId: string; art: AuslesevorschlagArt; wohnobjektId: string; wohnungId?: string | null; jobTyp: string; zweck: string; grundlage: string },
): Promise<{ vorschlagId: string; neu: boolean }> {
  const { dokumentId, art } = p;
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`auslesevorschlag:${dokumentId}:${art}`}))`;
    const laufend = await tx.auslesevorschlag.findFirst({ where: { dokumentId, art, status: "LAEUFT" }, select: { id: true } });
    if (laufend) return { vorschlagId: laufend.id, neu: false };
    const v = await tx.auslesevorschlag.create({
      data: {
        art,
        quelle: "KI",
        status: "LAEUFT",
        wohnobjektId: p.wohnobjektId,
        ...(p.wohnungId !== undefined ? { wohnungId: p.wohnungId } : {}),
        dokumentId,
        erstelltVonId: akteur.nutzer.id,
        keyPraefix: akteur.art === "key" ? akteur.keyPraefix : null,
      },
    });
    const job = await legeJobAn(tx, p.jobTyp, { objekt: v.id });
    await auditEintrag(tx, akteur, "ki_senden", "Dokument", dokumentId, { zweck: p.zweck, vorschlagId: v.id, jobId: job.id, grundlage: p.grundlage });
    return { vorschlagId: v.id, neu: true };
  });
}

/** „Exposé auslesen“: Dokument der Kategorie Verkaufs-Exposé an einem Kaufkandidaten an die KI. */
export async function starteExposeAuslesen(akteur: Akteur, dokumentId: string) {
  return starteKi(akteur, dokumentId, "EXPOSE", null);
}

const vergleichsmieteStartSchema = z.object({ wohnungId: z.string().trim().max(50).nullish().transform((s) => s || null) });

/** „Vergleichsmiete vorschlagen“: Mietspiegel an die KI, mit den Merkmalen der Einheit (ohne Personendaten). */
export async function starteVergleichsmieteVorschlag(akteur: Akteur, dokumentId: string, eingabe: unknown = {}) {
  const d = pruefe(vergleichsmieteStartSchema, eingabe ?? {});
  return starteKi(akteur, dokumentId, "VERGLEICHSMIETE", d.wohnungId);
}
