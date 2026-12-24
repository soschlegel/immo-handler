// Art der Mietanpassung am Mietverhältnis (Paket „mieterhoehung“): Vergleichsmiete (Vorgabe ohne Eintrag), Index- oder
// Staffelmiete; Indexstand der heutigen Miete; vereinbarte Staffeln als künftige Mietstufen; Datum der Dämpfung in den
// Einstellungen. Schreiben und ihr Verlauf: ./mieterhoehungen.ts, Regeln: src/lib/mieterhoehung/.
//
// Rechte: Lesen ab VIEWER im Bereich (auch per Key), Ändern ab EDITOR nur in der Web-Sitzung, Einstellung nur ADMIN.

import { datumZuEingabe, formatiereDatum, heute } from "@/lib/datum";
import { ausschluss558, type MietanpassungArt } from "@/lib/mieterhoehung/arten";
import { stufenBisEnde } from "@/lib/mieterhoehung/mietende";
import { naechsteStaffeln, pruefeStaffeln } from "@/lib/mieterhoehung/staffel";
import { stufeAm } from "@/lib/mietkonto/stufen";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { ladeDaempfungAb, ladeErhoehungsGrundlage, speichereDaempfungAb } from "@/server/mieterhoehung/laden";
import { ladeMvImBestand, MV_UNBEKANNT } from "@/server/mietkonto/mv";
import { istDoppelt, pruefe } from "./gemeinsam";
import { daempfungSchema, mietanpassungSchema, staffelnSchema } from "./mieterhoehung-schemata";
import { legeStufeInTx } from "./mietstufen";

export const MELDUNG_NUR_WEB_ANPASSUNG = "Mietanpassungen, Mieterhöhungsverlangen und Indexerklärungen bearbeitet ein Mensch in der Web-Oberfläche, nicht ein API-Key oder Assistent.";

/** Schreiben nur in der Web-Sitzung (Rolle ab EDITOR). */
export function verlangeWebSchreiben(akteur: Akteur) {
  verlangeSchreiben(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_NUR_WEB_ANPASSUNG);
}

const ART_IM_VERTRAG: Record<string, MietanpassungArt> = { STAFFEL: "STAFFELMIETE", INDEX: "INDEXMIETE" };

/** Der jüngste erzeugte Mietvertrag vereinbart eine andere Art, als am Mietverhältnis gilt (nur Hinweis). */
async function artLautVertrag(mietverhaeltnisId: string, art: MietanpassungArt): Promise<MietanpassungArt | null> {
  const v = await db.mietvertragsentwurf.findFirst({ where: { mietverhaeltnisId, erzeugtAm: { not: null } }, orderBy: { erzeugtAm: "desc" }, select: { angaben: true } });
  const erhoehung = (v?.angaben as { miete?: { erhoehung?: unknown } } | null)?.miete?.erhoehung;
  const vertrag = typeof erhoehung === "string" ? ART_IM_VERTRAG[erhoehung] : undefined;
  return vertrag && vertrag !== art ? vertrag : null;
}

/** Art, Indexstand, nächste Staffeln und alles, woraus Oberfläche und Prüfung rechnen. */
export async function holeMietanpassung(akteur: Akteur, mietverhaeltnisId: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "lesen", MV_UNBEKANNT);
  const g = await ladeErhoehungsGrundlage(mietverhaeltnisId);
  if (!g) throw new NichtGefundenFehler(MV_UNBEKANNT);
  return {
    ...g,
    ausschluss558: ausschluss558(g.art, g.einheitArt),
    vertragArt: await artLautVertrag(mietverhaeltnisId, g.art),
    // Staffeln nach dem Mietende wirken nicht (Hinweis im Bereich)
    naechsteStaffeln: naechsteStaffeln(stufenBisEnde(g.stufen, g.ende), heute()),
    daempfungAb: await ladeDaempfungAb(),
  };
}

/** Art der Mietanpassung setzen; `baseVersion` 0 = noch kein Eintrag. Bei anderer Art bleibt ein Indexstand gespeichert. */
export async function setzeMietanpassung(akteur: Akteur, mietverhaeltnisId: string, baseVersion: unknown, eingabe: unknown) {
  verlangeWebSchreiben(akteur);
  const version = Number(baseVersion);
  if (!Number.isInteger(version) || version < 0) throw new EingabeFehler({ baseVersion: "Die Version fehlt. Bitte die Seite neu laden." });
  const d = pruefe(mietanpassungSchema, eingabe);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
  const daten = { art: d.art, ...(d.art === "INDEXMIETE" ? { indexMonat: d.indexMonat, indexWertZehntel: d.indexWert, indexBasisjahr: d.indexBasisjahr } : {}) };
  try {
    return await db.$transaction(async (tx) => {
      if (version === 0) {
        await tx.mietanpassung.create({ data: { mietverhaeltnisId, ...daten } });
      } else {
        const { count } = await tx.mietanpassung.updateMany({ where: { mietverhaeltnisId, version }, data: { ...daten, version: { increment: 1 } } });
        if (count === 0) throw new KonfliktFehler();
      }
      const m = await tx.mietanpassung.findUniqueOrThrow({ where: { mietverhaeltnisId } });
      await auditEintrag(tx, akteur, version === 0 ? "anlegen" : "aendern", "Mietanpassung", m.id, {
        mietverhaeltnisId,
        art: m.art,
        indexMonat: datumZuEingabe(m.indexMonat) || null,
        indexWertZehntel: m.indexWertZehntel,
        indexBasisjahr: m.indexBasisjahr,
      });
      return m;
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw new KonfliktFehler();
    throw fehler;
  }
}

/**
 * Vereinbarte Staffeln als künftige Mietstufen (Grund „Staffelmiete“), alle oder keine. Die Vorauszahlung kommt aus der dann
 * gültigen Stufe. Warnungen (Jahresabstand, nicht höher) hindern nicht und kommen zurück.
 */
export async function legeStaffelnAn(akteur: Akteur, mietverhaeltnisId: string, eingabe: unknown) {
  verlangeWebSchreiben(akteur);
  const { staffeln } = pruefe(staffelnSchema, eingabe);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
  try {
    return await db.$transaction(async (tx) => {
      const mv = await ladeMvImBestand(tx, mietverhaeltnisId);
      const stufen = await tx.mietstufe.findMany({ where: { mietverhaeltnisId }, orderBy: { gueltigAb: "asc" } });
      const { fehler, warnungen } = pruefeStaffeln(mv, stufen, staffeln.map((x) => ({ gueltigAb: x.gueltigAb, kaltmieteCent: x.kaltmiete })));
      if (Object.keys(fehler).length > 0) throw new EingabeFehler(fehler);
      for (const x of [...staffeln].sort((a, b) => a.gueltigAb!.getTime() - b.gueltigAb!.getTime())) {
        await legeStufeInTx(tx, akteur, mietverhaeltnisId, {
          gueltigAb: x.gueltigAb!,
          kaltmiete: x.kaltmiete!,
          nebenkostenVorauszahlung: stufeAm(stufen, x.gueltigAb!)?.nebenkostenVorauszahlungCent ?? null,
          grund: "STAFFEL",
          notiz: null,
        });
      }
      return { angelegt: staffeln.length, warnungen };
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw new KonfliktFehler();
    throw fehler;
  }
}

/** Einstellung „Dämpfung der Indexmiete gilt ab“ (lesen ab VIEWER). */
export async function holeDaempfung(akteur: Akteur) {
  verlangeLesen(akteur);
  return { daempfungAb: await ladeDaempfungAb() };
}

/** Datum setzen oder leeren (nur ADMIN über die Web-Sitzung). */
export async function setzeDaempfung(akteur: Akteur, eingabe: unknown) {
  verlangeVerwalten(akteur);
  const { daempfungAb } = pruefe(daempfungSchema, eingabe);
  const vorher = await ladeDaempfungAb();
  await db.$transaction(async (tx) => {
    await speichereDaempfungAb(tx, datumZuEingabe(daempfungAb) || null);
    await auditEintrag(tx, akteur, "aendern", "Einstellung", "indexmiete", { daempfungAb: formatiereDatum(daempfungAb) || null, vorher: formatiereDatum(vorher) || null });
  });
  return { daempfungAb };
}
