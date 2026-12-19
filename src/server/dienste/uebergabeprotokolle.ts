// Übergabeprotokolle (Paket „Zähler und Übergabeprotokoll“): Aufnahme bei Ein- und Auszug als Entwurf, Abschluss mit
// beiden Unterschriften. Abgeschlossen ist ein Protokoll für alle unveränderlich (auch seine Stände und Fotos). Lesen ab
// VIEWER; Aufnehmen, Ändern, Unterschreiben, Abschließen und Verwerfen eines Entwurfs ab EDITOR nur über die
// Web-Sitzung; ein abgeschlossenes Protokoll löscht nur ein ADMIN (samt Ständen, Fotos, Dateien und PDF-Dokument).
// Fotos und Unterschriften: uebergabe-dateien.ts. Daten der Druckansicht: uebergabe-ansicht.ts. PDF: uebergabe-pdf.ts.

import type { Prisma } from "@/generated/prisma/client";
import { heute } from "@/lib/datum";
import { fehltZumAbschluss, raumVorschlag, raumZuordnung, schluesselVorschlag, type Zaehlerangabe } from "@/lib/uebergabe";
import { brauchtNotiz, MELDUNG_NIEDRIGER, ZAEHLER_ART_BEZEICHNUNG, type ZaehlerArt } from "@/lib/zaehler";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { loescheDokumentInTx, raeumeDateiAuf } from "./dokumente";
import { istDoppelt, pruefe, pruefeVersion } from "./gemeinsam";
import {
  entwurfZumAendern,
  raeumeDateienAuf,
  sperreProtokoll,
  UNBEKANNT_PROTOKOLL,
  unterschriftenZuruecksetzen,
  verlangeAufnahme,
} from "./uebergabe-gemeinsam";
import {
  leseRaeume,
  leseSchluessel,
  leseZaehlerangaben,
  neuesProtokollSchema,
  protokollAenderungSchema,
  type ProtokollAenderung,
} from "./uebergabe-schemata";
import { legeProtokollPdfAb, setzeProtokollPdf, type ProtokollPdf } from "./uebergabe-pdf";
import { sperreZaehler } from "./zaehlerstaende";

export { darfProtokollAufnehmen, MELDUNG_ABGESCHLOSSEN } from "./uebergabe-gemeinsam";

const MV_UNBEKANNT = "Dieses Mietverhältnis gibt es nicht.";

/** Protokolle eines Mietverhältnisses (Entwürfe und abgeschlossene), ohne Inhalte. */
export async function listeUebergabeprotokolle(akteur: Akteur, mietverhaeltnisId: string) {
  verlangeLesen(akteur);
  const mv = await db.mietverhaeltnis.findUnique({ where: { id: mietverhaeltnisId }, select: { id: true } });
  if (!mv) throw new NichtGefundenFehler(MV_UNBEKANNT);
  return db.uebergabeprotokoll.findMany({
    where: { mietverhaeltnisId },
    select: {
      id: true,
      mietverhaeltnisId: true,
      art: true,
      status: true,
      datum: true,
      version: true,
      abgeschlossenAm: true,
      erstelltAm: true,
      geaendertAm: true,
      _count: { select: { fotos: true, staende: true } },
    },
    orderBy: [{ art: "asc" }, { status: "desc" }, { erstelltAm: "desc" }],
  });
}

/** Ein Protokoll mit Räumen, Schlüsseln, Zählerangaben, Fotos (ohne Bilddaten), Ständen und den Zählern der Wohnung. */
export async function holeUebergabeprotokoll(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  return ladeProtokoll({ id });
}

/** Lädt ein Protokoll ohne Rechteprüfung (nur für Dienste, die selbst geprüft und gefiltert haben). */
export async function ladeProtokoll(where: Prisma.UebergabeprotokollWhereInput) {
  const p = await db.uebergabeprotokoll.findFirst({
    where,
    include: {
      mietverhaeltnis: {
        select: {
          id: true,
          beginn: true,
          ende: true,
          wohnungId: true,
          wohnung: {
            select: {
              id: true,
              bezeichnung: true,
              lage: true,
              zimmer: true,
              wohnobjekt: { select: { id: true, name: true, strasse: true, plz: true, ort: true } },
            },
          },
          mieter: { select: { name: true }, orderBy: { erstelltAm: "asc" } },
        },
      },
      fotos: {
        select: { id: true, raumIndex: true, beschriftung: true, dateiname: true, mimeTyp: true, groesse: true, reihenfolge: true },
        orderBy: [{ reihenfolge: "asc" }, { erstelltAm: "asc" }],
      },
      staende: { select: { id: true, zaehlerId: true, datum: true, stand: true, notiz: true } },
    },
  });
  if (!p) throw new NichtGefundenFehler(UNBEKANNT_PROTOKOLL);
  const zaehler = await db.zaehler.findMany({
    where: { wohnungId: p.mietverhaeltnis.wohnungId },
    include: { staende: { select: { datum: true, stand: true, quelle: true }, orderBy: [{ datum: "desc" }, { erstelltAm: "desc" }] } },
    orderBy: [{ art: "asc" }, { nummer: "asc" }],
  });
  return {
    ...p,
    raeume: leseRaeume(p.raeume),
    schluessel: leseSchluessel(p.schluessel),
    zaehlerangaben: leseZaehlerangaben(p.zaehlerangaben),
    staende: p.staende.map((s) => ({ ...s, stand: s.stand.toString() })),
    zaehler: zaehler.map((z) => ({
      id: z.id,
      art: z.art,
      nummer: z.nummer,
      einheit: z.einheit,
      lage: z.lage,
      ausgebautAm: z.ausgebautAm,
      staende: z.staende.map((s) => ({ ...s, stand: s.stand.toString() })),
    })),
  };
}

export type ProtokollRoh = Awaited<ReturnType<typeof ladeProtokoll>>;

/** Legt einen Entwurf an: Räume aus der Zimmerzahl der Wohnung, übliche Schlüsselarten, Datum heute (oder angegeben). */
export async function legeUebergabeprotokollAn(akteur: Akteur, mietverhaeltnisId: string, eingabe: unknown) {
  verlangeAufnahme(akteur);
  const daten = pruefe(neuesProtokollSchema, eingabe);
  return db.$transaction(async (tx) => {
    const mv = await tx.mietverhaeltnis.findUnique({ where: { id: mietverhaeltnisId }, select: { wohnung: { select: { zimmer: true } } } });
    if (!mv) throw new NichtGefundenFehler(MV_UNBEKANNT);
    const p = await tx.uebergabeprotokoll.create({
      data: {
        mietverhaeltnisId,
        art: daten.art,
        datum: daten.datum ?? heute(),
        raeume: raumVorschlag(mv.wohnung.zimmer ? Number(mv.wohnung.zimmer) : null) as unknown as Prisma.InputJsonValue,
        schluessel: schluesselVorschlag() as unknown as Prisma.InputJsonValue,
      },
    });
    await auditEintrag(tx, akteur, "anlegen", "Uebergabeprotokoll", p.id, { mietverhaeltnisId, art: p.art });
    return p;
  });
}

/** Prüft Zählerangaben gegen die Wohnung und die Regel „niedriger als zuvor → Notiz“. Liefert die bereinigte Liste. */
async function pruefeZaehlerangaben(tx: Tx, wohnungId: string, datum: Date, roh: NonNullable<ProtokollAenderung["zaehlerangaben"]>) {
  const angaben: Zaehlerangabe[] = [];
  const index = new Map<string, number>();
  for (const a of roh) {
    if (a.stand === null) continue;
    const vorher = index.get(a.zaehlerId);
    const eintrag = { zaehlerId: a.zaehlerId, stand: a.stand, notiz: a.notiz };
    if (vorher !== undefined) angaben[vorher] = eintrag;
    else {
      index.set(a.zaehlerId, angaben.length);
      angaben.push(eintrag);
    }
  }
  if (angaben.length === 0) return angaben;
  const zaehler = await tx.zaehler.findMany({
    where: { id: { in: angaben.map((a) => a.zaehlerId) }, wohnungId },
    include: { staende: { select: { datum: true, stand: true } } },
  });
  const nachId = new Map(zaehler.map((z) => [z.id, z]));
  const fehler: Record<string, string> = {};
  roh.forEach((a, i) => {
    if (a.stand === null) return;
    const z = nachId.get(a.zaehlerId);
    if (!z) fehler[`zaehlerangaben.${i}.zaehlerId`] = "Dieser Zähler gehört nicht zu dieser Wohnung.";
    else if (!a.notiz && brauchtNotiz(z.staende, datum, a.stand)) fehler[`zaehlerangaben.${i}.notiz`] = MELDUNG_NIEDRIGER;
  });
  if (Object.keys(fehler).length > 0) throw new EingabeFehler(fehler);
  return angaben;
}

const gleich = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Ändert Teile eines Entwurfs (Angaben, Räume, Schlüssel, Zählerangaben); fehlende Teile bleiben. Räume tragen
 * `herkunft` (bisheriger Index), damit Fotos beim Raum bleiben; ein Raum mit Fotos lässt sich nicht entfernen.
 * Ändert sich der Inhalt nach dem Unterschreiben, fallen beide Unterschriften weg. Liefert die neue Version.
 */
export async function aendereUebergabeprotokoll(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeAufnahme(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(protokollAenderungSchema, eingabe);
  const ergebnis = await db.$transaction(async (tx) => {
    const alt = await entwurfZumAendern(tx, id, version);
    const data: Prisma.UebergabeprotokollUpdateInput = {};
    const teile: string[] = [];
    const datum = daten.datum ?? alt.datum;

    if (daten.datum !== undefined && daten.datum.getTime() !== alt.datum.getTime()) data.datum = daten.datum;
    if (daten.anwesende !== undefined && daten.anwesende !== alt.anwesende) data.anwesende = daten.anwesende;
    if (daten.bemerkungen !== undefined && daten.bemerkungen !== alt.bemerkungen) data.bemerkungen = daten.bemerkungen;

    if (daten.raeume) {
      const alteRaeume = leseRaeume(alt.raeume);
      const raeume = daten.raeume.map(({ name, zustand, beschreibung }) => ({ name, zustand, beschreibung }));
      const { neu, entfallen } = raumZuordnung(alteRaeume.length, daten.raeume.map((r) => r.herkunft));
      const fotos = await tx.protokollFoto.findMany({ where: { protokollId: id, raumIndex: { not: null } }, select: { id: true, raumIndex: true } });
      const mitFotos = entfallen.filter((i) => fotos.some((f) => f.raumIndex === i));
      if (mitFotos.length > 0) {
        throw new RegelFehler(`Der Raum „${alteRaeume[mitFotos[0]].name}“ hat noch Fotos. Bitte zuerst die Fotos entfernen.`);
      }
      for (const f of fotos) {
        const ziel = neu.get(f.raumIndex!);
        if (ziel !== undefined && ziel !== f.raumIndex) await tx.protokollFoto.update({ where: { id: f.id }, data: { raumIndex: ziel } });
      }
      if (!gleich(raeume, alteRaeume) || [...neu.entries()].some(([a, b]) => a !== b)) data.raeume = raeume;
    }
    if (daten.schluessel) {
      const schluessel = daten.schluessel.filter((s) => s.anzahl > 0);
      if (!gleich(schluessel, leseSchluessel(alt.schluessel))) data.schluessel = schluessel;
    }
    let keineZaehler = daten.keineZaehler;
    if (daten.zaehlerangaben !== undefined) {
      const angaben = keineZaehler ? [] : await pruefeZaehlerangaben(tx, alt.mietverhaeltnis.wohnungId, datum, daten.zaehlerangaben);
      if (angaben.length > 0) keineZaehler = false;
      if (!gleich(angaben, leseZaehlerangaben(alt.zaehlerangaben))) data.zaehlerangaben = angaben as unknown as Prisma.InputJsonValue;
    } else if (keineZaehler) {
      if (leseZaehlerangaben(alt.zaehlerangaben).length > 0) data.zaehlerangaben = [];
    }
    if (keineZaehler !== undefined && keineZaehler !== alt.keineZaehler) data.keineZaehler = keineZaehler;

    const geaendert = Object.keys(data);
    if (geaendert.length === 0) return { version: alt.version, unterschriftenZurueckgesetzt: false, alte: [] as string[] };
    teile.push(...geaendert);
    const reset = unterschriftenZuruecksetzen(alt);
    const neu = await tx.uebergabeprotokoll.update({
      where: { id },
      data: { ...data, ...reset.felder, version: { increment: 1 } },
      select: { version: true },
    });
    await auditEintrag(tx, akteur, "aendern", "Uebergabeprotokoll", id, {
      felder: teile,
      ...(reset.alte.length > 0 ? { unterschriftenZurueckgesetzt: true } : {}),
    });
    return { version: neu.version, unterschriftenZurueckgesetzt: reset.alte.length > 0, alte: reset.alte };
  });
  await raeumeDateienAuf(ergebnis.alte);
  return { version: ergebnis.version, unterschriftenZurueckgesetzt: ergebnis.unterschriftenZurueckgesetzt };
}

/** PDF zum Abschluss: nur, wenn der Entwurf in dieser Version abschließbar ist (sonst meldet die Transaktion den Grund). */
async function pdfZumAbschluss(id: string, version: number, abgeschlossenAm: Date): Promise<ProtokollPdf | null> {
  const p = await ladeProtokoll({ id });
  if (p.status !== "ENTWURF" || p.version !== version || fehltZumAbschluss(p).length > 0) return null;
  return setzeProtokollPdf(p, abgeschlossenAm);
}

/**
 * Schließt ein Protokoll ab. Zuerst wird das PDF gesetzt (scheitert es, bleibt der Entwurf unverändert), dann in einer
 * Transaktion: Voraussetzungen prüfen, Zählerstände mit Quelle UEBERGABE und Verweis aufs Protokoll anlegen,
 * Zähler-Angaben festhalten, PDF als Dokument am Mietverhältnis ablegen und verknüpfen, Status setzen, AuditLog.
 * Danach unveränderlich.
 */
export async function schliesseUebergabeAb(akteur: Akteur, id: string, baseVersion: unknown) {
  verlangeAufnahme(akteur);
  const version = pruefeVersion(baseVersion);
  const abgeschlossenAm = new Date();
  const pdf = await pdfZumAbschluss(id, version, abgeschlossenAm);
  try {
    return await db.$transaction(async (tx) => {
      const p = await entwurfZumAendern(tx, id, version);
      const angaben = leseZaehlerangaben(p.zaehlerangaben);
      const fehlt = fehltZumAbschluss({ ...p, zaehlerangaben: angaben });
      if (fehlt.length > 0) throw new RegelFehler(`Zum Abschließen fehlt noch: ${fehlt.join(", ")}.`);
      const schon = await tx.uebergabeprotokoll.count({
        where: { mietverhaeltnisId: p.mietverhaeltnisId, art: p.art, status: "ABGESCHLOSSEN" },
      });
      if (schon > 0) {
        throw new RegelFehler(`Für dieses Mietverhältnis gibt es schon ein abgeschlossenes ${p.art === "EINZUG" ? "Einzugs" : "Auszugs"}protokoll.`);
      }
      const festgehalten: Zaehlerangabe[] = [];
      for (const a of angaben) {
        await sperreZaehler(tx, a.zaehlerId);
        const z = await tx.zaehler.findFirst({
          where: { id: a.zaehlerId, wohnungId: p.mietverhaeltnis.wohnungId },
          include: { staende: { select: { datum: true, stand: true } } },
        });
        if (!z) throw new RegelFehler("Ein erfasster Zähler gehört nicht (mehr) zu dieser Wohnung. Bitte den Schritt „Zähler“ prüfen.");
        const name = `${ZAEHLER_ART_BEZEICHNUNG[z.art as ZaehlerArt]} ${z.nummer}`;
        if (!a.notiz && brauchtNotiz(z.staende, p.datum, a.stand)) throw new RegelFehler(`${name}: ${MELDUNG_NIEDRIGER}`);
        if (z.staende.some((s) => s.datum.getTime() === p.datum.getTime())) {
          const gleicherTag = await tx.zaehlerstand.count({ where: { zaehlerId: z.id, datum: p.datum, quelle: "UEBERGABE" } });
          if (gleicherTag > 0) throw new RegelFehler(`${name}: Für diesen Tag gibt es schon einen Stand aus einer Übergabe.`);
        }
        await tx.zaehlerstand.create({
          data: { zaehlerId: z.id, datum: p.datum, stand: a.stand, quelle: "UEBERGABE", uebergabeprotokollId: id, notiz: a.notiz },
        });
        festgehalten.push({ ...a, art: z.art, nummer: z.nummer, einheit: z.einheit, lage: z.lage });
      }
      const fotos = await tx.protokollFoto.count({ where: { protokollId: id } });
      // Ohne PDF kommt man hier nur an, wenn sich der Entwurf seit dem Setzen geändert hat (Version geprüft) – also nie.
      if (!pdf) throw new KonfliktFehler();
      const dokumentId = await legeProtokollPdfAb(tx, akteur, id, pdf);
      const fertig = await tx.uebergabeprotokoll.update({
        where: { id },
        data: {
          status: "ABGESCHLOSSEN",
          abgeschlossenAm,
          abgeschlossenVonId: akteur.nutzer.id,
          dokumentId,
          zaehlerangaben: festgehalten as unknown as Prisma.InputJsonValue,
          keineZaehler: festgehalten.length === 0,
          version: { increment: 1 },
        },
      });
      await auditEintrag(tx, akteur, "abschliessen", "Uebergabeprotokoll", id, {
        mietverhaeltnisId: p.mietverhaeltnisId,
        art: p.art,
        datum: p.datum.toISOString().slice(0, 10),
        zaehlerstaende: festgehalten.length,
        fotos,
        unterschriftVermieter: p.unterschriftVermieterName,
        unterschriftMieter: p.unterschriftMieterName,
        dokumentId,
      });
      return fertig;
    });
  } catch (fehler) {
    if (pdf) await raeumeDateiAuf(pdf.hash);
    if (istDoppelt(fehler)) {
      throw new RegelFehler("Abschließen nicht möglich: Es gibt schon ein abgeschlossenes Protokoll dieser Art oder einen Stand aus einer Übergabe an diesem Tag.");
    }
    throw fehler;
  }
}

/** Verwirft einen Entwurf samt Fotos (ab EDITOR, Web-Sitzung). Abgeschlossene löscht nur ein ADMIN. */
export async function verwerfeUebergabeEntwurf(akteur: Akteur, id: string) {
  verlangeAufnahme(akteur);
  const { hashes, mietverhaeltnisId } = await db.$transaction(async (tx) => {
    await sperreProtokoll(tx, id);
    const p = await tx.uebergabeprotokoll.findUniqueOrThrow({ where: { id }, include: { fotos: { select: { sha256: true } } } });
    if (p.status !== "ENTWURF") throw new RegelFehler("Ein abgeschlossenes Protokoll kann nur ein Administrator löschen.");
    await tx.uebergabeprotokoll.delete({ where: { id } });
    await auditEintrag(tx, akteur, "verwerfen", "Uebergabeprotokoll", id, {
      mietverhaeltnisId: p.mietverhaeltnisId,
      art: p.art,
      fotos: p.fotos.length,
    });
    return {
      hashes: [...p.fotos.map((f) => f.sha256), p.unterschriftVermieterSha, p.unterschriftMieterSha],
      mietverhaeltnisId: p.mietverhaeltnisId,
    };
  });
  await raeumeDateienAuf(hashes);
  return { mietverhaeltnisId };
}

/** Löscht ein Protokoll (auch abgeschlossen) mit seinen Ständen, Fotos und Dateien: nur ADMIN über die Web-Sitzung. */
export async function loescheUebergabeprotokoll(akteur: Akteur, id: string) {
  verlangeVerwalten(akteur);
  const { hashes, mietverhaeltnisId } = await db.$transaction(async (tx) => {
    await sperreProtokoll(tx, id);
    const p = await tx.uebergabeprotokoll.findUniqueOrThrow({ where: { id }, include: { fotos: { select: { sha256: true } } } });
    const { count: staende } = await tx.zaehlerstand.deleteMany({ where: { uebergabeprotokollId: id } });
    await tx.uebergabeprotokoll.delete({ where: { id } });
    // Das PDF gehört zum Protokoll und geht mit (sofern das Dokument noch existiert).
    const dok = p.dokumentId ? await loescheDokumentInTx(tx, akteur, p.dokumentId, { herkunft: `Uebergabeprotokoll:${id}` }) : null;
    await auditEintrag(tx, akteur, "loeschen", "Uebergabeprotokoll", id, {
      mietverhaeltnisId: p.mietverhaeltnisId,
      art: p.art,
      status: p.status,
      zaehlerstaende: staende,
      fotos: p.fotos.length,
      ...(dok ? { dokumentId: dok.id } : {}),
    });
    return {
      hashes: [...p.fotos.map((f) => f.sha256), p.unterschriftVermieterSha, p.unterschriftMieterSha, dok?.sha256],
      mietverhaeltnisId: p.mietverhaeltnisId,
    };
  });
  await raeumeDateienAuf(hashes);
  return { mietverhaeltnisId };
}
