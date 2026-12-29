// Abschluss eines Übergabeprotokolls (Paket „pflege3“: aus uebergabeprotokolle.ts gelöst): PDF setzen, Zählerstände
// mit Quelle UEBERGABE anlegen, PDF als Dokument ablegen, Status setzen; Unterschriften auf Papier als Alternative.

import type { Prisma } from "@/generated/prisma/client";
import { fehltZumAbschluss, type Zaehlerangabe } from "@/lib/uebergabe";
import { brauchtNotiz, MELDUNG_NIEDRIGER, ZAEHLER_ART_BEZEICHNUNG, type ZaehlerArt } from "@/lib/zaehler";
import { EingabeFehler, KonfliktFehler, RegelFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { erledigeAppAufgabenInTx } from "./aufgaben-erledigen";
import { raeumeDateiAuf } from "./dokumente";
import { istDoppelt, pruefe, pruefeVersion } from "./gemeinsam";
import { entwurfZumAendern, raeumeDateienAuf, verlangeAufnahme, verlangeProtokollOrt } from "./uebergabe-gemeinsam";
import { legeProtokollPdfAb, setzeProtokollPdf, type ProtokollPdf } from "./uebergabe-pdf";
import { leseZaehlerangaben, papierSchema } from "./uebergabe-schemata";
import { ladeProtokoll } from "@/server/uebergabe/laden";
import { sperreZaehler } from "./zaehlerstaende";

type Papier = { hinweis: string; am: Date | null; dokumentId: string | null };

/** Der Scan muss ein Dokument am selben Mietverhältnis sein. */
async function papierDokument(tx: Tx | typeof db, mietverhaeltnisId: string, papier: Papier | null) {
  if (!papier?.dokumentId) return null;
  const d = await tx.dokument.findFirst({ where: { id: papier.dokumentId, mietverhaeltnisId }, select: { id: true, titel: true } });
  if (!d) throw new EingabeFehler({ dokumentId: "Dieses Dokument gehört nicht zu diesem Mietverhältnis." });
  return d;
}

/** Felder des Abschlusses mit Unterschriften auf Papier (gezeichnete Unterschriften entfallen). */
function papierFelder(papier: Papier, datum: Date) {
  return {
    papierUnterschriftHinweis: papier.hinweis,
    papierUnterschriftAm: papier.am ?? datum,
    papierUnterschriftDokumentId: papier.dokumentId,
    unterschriftVermieterSha: null,
    unterschriftMieterSha: null,
  };
}

/** PDF zum Abschluss: nur, wenn der Entwurf in dieser Version abschließbar ist (sonst meldet die Transaktion den Grund). */
async function pdfZumAbschluss(id: string, version: number, abgeschlossenAm: Date, papier: Papier | null): Promise<ProtokollPdf | null> {
  const geladen = await ladeProtokoll({ id });
  const p = papier
    ? { ...geladen, ...papierFelder(papier, geladen.datum), papierDokument: await papierDokument(db, geladen.mietverhaeltnisId, papier) }
    : geladen;
  if (p.status !== "ENTWURF" || p.version !== version || fehltZumAbschluss({ ...p, papier: !!papier }).length > 0) return null;
  return setzeProtokollPdf(p, abgeschlossenAm);
}

/**
 * Schließt ein Protokoll ab (nur ab EDITOR über die Web-Sitzung, nie per Key). Zuerst wird das PDF gesetzt (scheitert
 * es, bleibt der Entwurf unverändert), dann in einer Transaktion: Voraussetzungen prüfen, Zählerstände mit Quelle
 * UEBERGABE und Verweis aufs Protokoll anlegen, Zähler-Angaben festhalten, PDF als Dokument am Mietverhältnis ablegen und
 * verknüpfen, Status setzen, AuditLog. Danach unveränderlich.
 * `papier` (optional): Unterschriften liegen auf Papier vor – `hinweis` (Pflicht), `am` (leer = Datum der Übergabe),
 * `dokumentId` (Scan am Mietverhältnis). Dann sind gezeichnete Unterschriften nicht nötig; vorhandene entfallen.
 */
export async function schliesseUebergabeAb(akteur: Akteur, id: string, baseVersion: unknown, papierEingabe?: unknown) {
  verlangeAufnahme(akteur);
  await verlangeProtokollOrt(akteur, id, "aendern");
  const version = pruefeVersion(baseVersion);
  const papier = papierEingabe === undefined || papierEingabe === null ? null : pruefe(papierSchema, papierEingabe);
  const abgeschlossenAm = new Date();
  const pdf = await pdfZumAbschluss(id, version, abgeschlossenAm, papier);
  let alteUnterschriften: string[] = [];
  try {
    const fertig = await db.$transaction(async (tx) => {
      const p = await entwurfZumAendern(tx, id, version);
      await papierDokument(tx, p.mietverhaeltnisId, papier);
      const angaben = leseZaehlerangaben(p.zaehlerangaben);
      const fehlt = fehltZumAbschluss({ ...p, zaehlerangaben: angaben, papier: !!papier });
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
        if (!z) throw new RegelFehler("Ein erfasster Zähler gehört nicht (mehr) zu dieser Einheit. Bitte den Schritt „Zähler“ prüfen.");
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
      if (papier) alteUnterschriften = [p.unterschriftVermieterSha, p.unterschriftMieterSha].filter((h): h is string => !!h);
      const fertig = await tx.uebergabeprotokoll.update({
        where: { id },
        data: {
          ...(papier ? papierFelder(papier, p.datum) : {}),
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
        ...(papier
          ? { papierUnterschrieben: true, papierDokumentId: papier.dokumentId }
          : { unterschriftVermieter: p.unterschriftVermieterName, unterschriftMieter: p.unterschriftMieterName }),
        dokumentId,
      });
      // Mit der Übergabe sind Termin und Protokoll erledigt; „Zähler ablesen“ bleibt (dazu gehört die Meldung beim Versorger).
      if (p.art === "AUSZUG") await erledigeAppAufgabenInTx(tx, akteur, p.mietverhaeltnisId, [{ auszugSchritt: "TERMIN" }, { auszugSchritt: "PROTOKOLL" }]);
      return fertig;
    });
    await raeumeDateienAuf(alteUnterschriften);
    return fertig;
  } catch (fehler) {
    if (pdf) await raeumeDateiAuf(pdf.hash);
    if (istDoppelt(fehler)) {
      throw new RegelFehler("Abschließen nicht möglich: Es gibt schon ein abgeschlossenes Protokoll dieser Art oder einen Stand aus einer Übergabe an diesem Tag.");
    }
    throw fehler;
  }
}
