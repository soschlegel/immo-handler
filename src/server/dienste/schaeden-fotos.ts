// Fotos eines Schadens (Paket „schaeden“), Verwaltung: hinzufügen und entfernen nur in der Web-Oberfläche ab EDITOR, ansehen
// ab VIEWER. Aufbereitung und Ablage: src/server/schaden-fotos.ts (nutzt sharp; nicht aus Worker-Dateien importieren).
// Über REST und MCP kommen Fotos als Dokument (Kategorie Foto) mit dem vorhandenen Upload und werden verknüpft.

import { MAX_FOTOS_SCHADEN } from "@/lib/schaeden/arten";
import { EingabeFehler, NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt, type OrtRecht } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { plaetze } from "@/server/last/plaetze";
import type { DateiQuelle } from "@/server/pdf/fotos-pdf";
import { bereiteFotosAuf, FOTO_FELD, legeFotosAbInTx, mitFotos, pruefeFotoAuswahl } from "@/server/schaden-fotos";
import { dateiVorhanden, leseAbgelegteDatei } from "@/server/speicher";
import { raeumeDateiAuf } from "./dokument-ablage";
import { finanzOrtFelder, finanzOrtVon } from "./finanz-ort";
import { UNBEKANNT_SCHADEN } from "./schaeden";

const FOTO_UNBEKANNT = "Dieses Foto gibt es nicht.";

async function verlangeSchaden(akteur: Akteur, id: string, recht: OrtRecht) {
  const x = await db.schaden.findUnique({ where: { id }, select: { wohnobjektId: true, wohnungId: true } });
  if (!x) throw new NichtGefundenFehler(UNBEKANNT_SCHADEN);
  await verlangeOrt(akteur, finanzOrtFelder(finanzOrtVon(x)), recht, UNBEKANNT_SCHADEN);
}

export async function fuegeSchadenFotosHinzu(akteur: Akteur, schadenId: string, quellen: readonly DateiQuelle[]) {
  verlangeSchreiben(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler("Fotos am Schaden legt die Web-Oberfläche ab; über Schnittstellen bitte als Dokument hochladen und verknüpfen.");
  await verlangeSchaden(akteur, schadenId, "aendern");
  const auswahl = pruefeFotoAuswahl(quellen, MAX_FOTOS_SCHADEN);
  if (auswahl.length === 0) throw new EingabeFehler({ [FOTO_FELD]: "Bitte mindestens ein Foto auswählen." });
  const fotos = await bereiteFotosAuf(auswahl, plaetze.fotos);
  await mitFotos(fotos, async (tx) => {
    await legeFotosAbInTx(tx, schadenId, fotos, false);
    await tx.schaden.update({ where: { id: schadenId }, data: { bewegtAm: new Date() } });
    await auditEintrag(tx, akteur, "foto-hinzufuegen", "Schaden", schadenId, { anzahl: fotos.length });
  });
  return { anzahl: fotos.length };
}

export async function entferneSchadenFoto(akteur: Akteur, fotoId: string) {
  verlangeUnterangabeLoeschen(akteur);
  const f = await db.schadenFoto.findUnique({ where: { id: fotoId }, select: { schadenId: true, sha256: true, vomMieter: true } });
  if (!f) throw new NichtGefundenFehler(FOTO_UNBEKANNT);
  await verlangeSchaden(akteur, f.schadenId, "aendern");
  await db.$transaction(async (tx) => {
    const { count } = await tx.schadenFoto.deleteMany({ where: { id: fotoId } });
    if (count === 0) throw new NichtGefundenFehler(FOTO_UNBEKANNT);
    await auditEintrag(tx, akteur, "foto-entfernen", "Schaden", f.schadenId, { fotoId, vomMieter: f.vomMieter });
  });
  await raeumeDateiAuf(f.sha256);
  return { schadenId: f.schadenId };
}

/** Prüfung vor jedem Abruf: Das Foto muss zum Schaden gehören und aus dem Mieter-Image übernommen sein. Name und Typ für die Dateiansicht, ohne Inhalt und ohne Eintrag im AuditLog. */
export async function schadenFotoAngaben(akteur: Akteur, schadenId: string, fotoId: string) {
  verlangeLesen(akteur);
  await verlangeSchaden(akteur, schadenId, "lesen");
  const f = await db.schadenFoto.findFirst({ where: { id: fotoId, schadenId, imEingang: false }, select: { sha256: true, mimeTyp: true, dateiname: true } });
  if (!f || !(await dateiVorhanden(f.sha256))) throw new NichtGefundenFehler(FOTO_UNBEKANNT);
  return f;
}

/** Datei eines Schadensfotos. */
export async function ladeSchadenFoto(akteur: Akteur, schadenId: string, fotoId: string) {
  const f = await schadenFotoAngaben(akteur, schadenId, fotoId);
  return { inhalt: await leseAbgelegteDatei(f.sha256), mimeTyp: f.mimeTyp, dateiname: f.dateiname };
}
