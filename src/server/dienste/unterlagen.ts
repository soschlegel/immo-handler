// Unterlagenliste eines Kaufkandidaten (Paket „kauf3“): mitgelieferte Punkte nach Art (WEG, Haus, vermietet) mit
// Status und optional einem Dokument am Objekt bzw. an einer seiner Einheiten.
//
// Rechte wie Einträge am Objekt: lesen ab VIEWER, Status setzen ab EDITOR (auch per Schreib-Key über REST/MCP).
// Ein Punkt hat höchstens eine Zeile je Objekt; ohne Zeile gilt „offen“ (`baseVersion` 0 legt an). Titel verknüpfter
// Dokumente nur, wenn das Dokument im Bereich liegt.

import { verweisGewechselt } from "@/lib/dokumente/verweis";
import { z } from "zod";
import { heute } from "@/lib/datum";
import { geltendeUnterlagen, unterlageDefinition, UNTERLAGE_STATUS, UNTERLAGEN, unterlagenFortschritt, type UnterlageStatus } from "@/lib/sanierung/unterlagen";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { objektStatusBedingung } from "@/server/access/bestand";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { dokumentBedingung, ladeSicht, objektEintraegeBedingung, undBereich, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { aktuellBedingung, istDoppelt, pruefe, pruefeAktualisiert } from "./gemeinsam";

const OBJEKT_UNBEKANNT = "Dieses Wohnobjekt gibt es nicht.";
const SCHLUESSEL = UNTERLAGEN.map((u) => u.schluessel) as [string, ...string[]];

async function rahmen(wohnobjektId: string) {
  const o = await db.wohnobjekt.findUnique({
    where: { id: wohnobjektId },
    select: { id: true, name: true, status: true, weg: true, wohnungen: { select: { id: true, _count: { select: { mietverhaeltnisse: { where: aktuellBedingung(heute()) } } } } } },
  });
  if (!o) throw new NichtGefundenFehler(OBJEKT_UNBEKANNT);
  return { objekt: o, r: { weg: o.weg, vermietet: o.wohnungen.some((w) => w._count.mietverhaeltnisse > 0) } };
}

/** Die Liste eines Objekts: geltende Punkte und gespeicherte außerhalb davon, mit Fortschritt. */
export async function holeUnterlagen(akteur: Akteur, wohnobjektId: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { wohnobjektId }, "lesen", OBJEKT_UNBEKANNT);
  const { objekt, r } = await rahmen(wohnobjektId);
  const zeilen = await db.unterlage.findMany({ where: { wohnobjektId } });
  const nach = new Map(zeilen.map((z) => [z.schluessel, z]));
  const dokIds = zeilen.map((z) => z.dokumentId).filter((x): x is string => !!x);
  const dokumente = dokIds.length
    ? await db.dokument.findMany({ where: undBereich({ id: { in: dokIds } }, dokumentBedingung(await ladeSicht(akteur))), select: { id: true, titel: true } })
    : [];
  const titel = new Map(dokumente.map((d) => [d.id, d.titel]));
  const geltend = geltendeUnterlagen(r);
  const schluessel = [...geltend.map((u) => u.schluessel), ...zeilen.map((z) => z.schluessel).filter((s) => !geltend.some((u) => u.schluessel === s))];
  const punkte = schluessel.map((s) => {
    const def = unterlageDefinition(s);
    const z = nach.get(s);
    return {
      schluessel: s,
      bezeichnung: def?.bezeichnung ?? s,
      hinweis: def?.hinweis ?? null,
      geltend: geltend.some((u) => u.schluessel === s),
      status: (z?.status ?? "OFFEN") as UnterlageStatus,
      version: z?.version ?? 0,
      dokument: z?.dokumentId && titel.has(z.dokumentId) ? { id: z.dokumentId, titel: titel.get(z.dokumentId)! } : null,
      notiz: z?.notiz ?? null,
    };
  });
  return {
    id: objekt.id,
    wohnobjekt: { id: objekt.id, name: objekt.name, status: objekt.status, weg: objekt.weg },
    vermietet: r.vermietet,
    punkte,
    fortschritt: unterlagenFortschritt(r, zeilen.map((z) => ({ schluessel: z.schluessel, status: z.status }))),
  };
}
export type UnterlagenAnsicht = Awaited<ReturnType<typeof holeUnterlagen>>;

/** Fortschritt je Kandidat im Bereich (für die Kandidatenliste und REST/MCP), Seite. */
export async function listeUnterlagenlisten(akteur: Akteur, filter: { offset?: number; anzahl?: number } = {}) {
  verlangeLesen(akteur);
  const where = undBereich(objektStatusBedingung("kandidaten") ?? {}, objektEintraegeBedingung(await ladeSicht(akteur)));
  const [gesamt, objekte] = await Promise.all([
    db.wohnobjekt.count({ where }),
    db.wohnobjekt.findMany({
      where,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: filter.offset ?? 0,
      take: filter.anzahl ?? 200,
      select: {
        id: true,
        name: true,
        status: true,
        weg: true,
        unterlagen: { select: { schluessel: true, status: true } },
        wohnungen: { select: { _count: { select: { mietverhaeltnisse: { where: aktuellBedingung(heute()) } } } } },
      },
    }),
  ]);
  const eintraege = objekte.map((o) => ({
    id: o.id,
    wohnobjekt: o.name,
    status: o.status,
    fortschritt: unterlagenFortschritt({ weg: o.weg, vermietet: o.wohnungen.some((w) => w._count.mietverhaeltnisse > 0) }, o.unterlagen),
  }));
  return { eintraege, gesamt };
}

const setzenSchema = z
  .object({
    schluessel: z.enum(SCHLUESSEL, { error: `Bitte einen Punkt der Liste angeben: ${SCHLUESSEL.join(", ")}.` }),
    status: z.enum(UNTERLAGE_STATUS, { error: `Bitte einen Status angeben: ${UNTERLAGE_STATUS.join(", ")}.` }).optional(),
    dokumentId: z.string().trim().max(50).nullable().optional().transform((s) => (s === undefined ? undefined : s || null)),
    notiz: z.string().trim().max(1000, "Höchstens 1000 Zeichen.").nullable().optional().transform((s) => (s === undefined ? undefined : s || null)),
  })
  .strict();

/** Prüft, dass ein Dokument am Objekt oder an einer seiner Einheiten liegt und im Bereich ist. */
async function pruefeDokument(akteur: Akteur, wohnobjektId: string, dokumentId: string) {
  const dok = await db.dokument.findFirst({
    where: undBereich({ id: dokumentId, OR: [{ wohnobjektId }, { wohnung: { wohnobjektId } }] }, dokumentBedingung(await ladeSicht(akteur))),
    select: { id: true },
  });
  if (!dok) throw new EingabeFehler({ dokumentId: "Bitte ein Dokument dieses Objekts oder einer seiner Einheiten wählen." });
}

/** Setzt Status, Dokument und/oder Notiz eines Punkts; `baseVersion` 0 = noch ohne Angabe. */
export async function setzeUnterlage(akteur: Akteur, wohnobjektId: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = typeof baseVersion === "string" ? Number(baseVersion) : baseVersion;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 0) {
    throw new EingabeFehler({ baseVersion: "Die Version fehlt (0 für einen Punkt ohne Angabe). Bitte die Seite neu laden." });
  }
  const d = pruefe(setzenSchema, eingabe);
  await verlangeOrt(akteur, { wohnobjektId }, "aendern", OBJEKT_UNBEKANNT);
  if (d.dokumentId) {
    const bisher = await db.unterlage.findUnique({ where: { wohnobjektId_schluessel: { wohnobjektId, schluessel: d.schluessel } }, select: { dokumentId: true } });
    if (verweisGewechselt(d.dokumentId, bisher?.dokumentId)) await pruefeDokument(akteur, wohnobjektId, d.dokumentId);
  }
  const { schluessel, ...felder } = d;
  try {
    return await db.$transaction(async (tx) => {
      const alt = await tx.unterlage.findUnique({ where: { wohnobjektId_schluessel: { wohnobjektId, schluessel } }, select: { id: true } });
      if (version === 0) {
        if (alt) throw new KonfliktFehler();
        const u = await tx.unterlage.create({ data: { wohnobjektId, schluessel, ...felder } });
        await auditEintrag(tx, akteur, "anlegen", "Unterlage", u.id, { wohnobjektId, schluessel, status: u.status });
        return { schluessel, status: u.status, version: u.version };
      }
      if (!alt) throw new KonfliktFehler();
      const { count } = await tx.unterlage.updateMany({ where: { id: alt.id, version }, data: { ...felder, version: { increment: 1 } } });
      await pruefeAktualisiert(count, () => tx.unterlage.findUnique({ where: { id: alt.id } }), "Diesen Punkt gibt es nicht.");
      const u = await tx.unterlage.findUniqueOrThrow({ where: { id: alt.id } });
      await auditEintrag(tx, akteur, "aendern", "Unterlage", u.id, { wohnobjektId, schluessel, status: u.status });
      return { schluessel, status: u.status, version: u.version };
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw new KonfliktFehler();
    throw fehler;
  }
}
