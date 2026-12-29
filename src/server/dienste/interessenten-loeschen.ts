// Löschen von Interessenten und Prüfangaben (Paket „interessenten“). Nur ab EDITOR in der Web-Oberfläche, immer von einem Menschen
// bestätigt. Fristen (src/lib/interessenten/regeln.ts) sind Vormerkungen mit Erinnerung, gelöscht wird nie von selbst.
//
// - `loescheInteressent`: alles – Personen, Links mit Eingaben, Verlauf, Nachweise, Mietangebot und Vertragsentwurf samt Dateien und E-Mails dazu und die Aufgaben zum Termin. Im AuditLog
//   steht nur, DASS gelöscht wurde. Ein daraus entstandenes Mietverhältnis bleibt.
// - `loeschePruefdaten` (nach dem Vertragsschluss): alle Links mit ihren Eingaben, alle Nachweise und alles, was für den Vertrag nicht mehr am
//   Interessenten stehen muss (Kontakt, Geburtsdatum, Anschrift, Bankverbindung, Notfallkontakt, Haushalt, Termin, Notiz). Es bleiben Name,
//   Stand, Verlauf und der Verweis auf das Mietverhältnis; was übernommen wurde, steht dort (Orientierungshilfe der DSK, Abschnitt D).

import { heute } from "@/lib/datum";
import { spaetestensLoeschen } from "@/lib/interessenten/regeln";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeSchreiben, verlangeUnterangabeLoeschen, verlangeWeb } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { dateiVorhanden, leseAbgelegteDatei } from "@/server/speicher";
import { raeumeDateiAuf } from "./dokument-ablage";
import { pruefe, pruefeVersion } from "./gemeinsam";
import { leereInteressent, loescheInteressentMails } from "@/server/interessenten/speichern";
import { darfPruefung, UNBEKANNT_INTERESSENT, verlangeInteressent } from "./interessenten";
import { fristSchema } from "./interessenten-schemata";

async function raeumeAuf(hashes: readonly string[]) {
  for (const hash of new Set(hashes)) await raeumeDateiAuf(hash);
}

export async function loescheInteressent(akteur: Akteur, id: string): Promise<{ wohnungId: string; neuvermietungId: string | null }> {
  verlangeUnterangabeLoeschen(akteur);
  const { wohnungId, neuvermietungId, hashes } = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Interessent" WHERE id = ${id} FOR UPDATE`;
    const x = await verlangeInteressent(tx, akteur, id);
    const unterlagen = await tx.interessentUnterlage.findMany({ where: { interessentId: id }, select: { sha256: true } });
    const schreiben = await tx.interessentSchreiben.findMany({ where: { interessentId: id }, select: { sha256: true } });
    await tx.aufgabe.deleteMany({ where: { interessentId: id } });
    const links = await tx.interessentLink.findMany({ where: { interessentId: id }, select: { id: true } });
    await tx.erinnerung.deleteMany({ where: { bezugId: { in: [id, ...links.map((l) => l.id)] }, anlass: { startsWith: "interessent-" } } });
    await loescheInteressentMails(tx, id);
    await tx.interessent.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Interessent", id, { wohnungId: x.wohnungId, unterlagen: unterlagen.length });
    return { wohnungId: x.wohnungId, neuvermietungId: x.neuvermietungId, hashes: [...unterlagen, ...schreiben].map((u) => u.sha256) };
  });
  await raeumeAuf(hashes);
  return { wohnungId, neuvermietungId };
}

export async function loeschePruefdaten(akteur: Akteur, id: string): Promise<void> {
  verlangeUnterangabeLoeschen(akteur);
  const hashes = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Interessent" WHERE id = ${id} FOR UPDATE`;
    const x = await verlangeInteressent(tx, akteur, id);
    if (x.stand !== "VERTRAG") throw new RegelFehler("Nur die Prüfangaben zu löschen geht nach dem Vertragsschluss. Vorher bitte den ganzen Interessenten löschen.");
    const unterlagen = await tx.interessentUnterlage.findMany({ where: { interessentId: id }, select: { sha256: true } });
    const links = await tx.interessentLink.count({ where: { interessentId: id } });
    const schreiben = await leereInteressent(tx, id, false);
    await auditEintrag(tx, akteur, "pruefdaten-loeschen", "Interessent", id, { links, unterlagen: unterlagen.length });
    return [...unterlagen.map((u) => u.sha256), ...schreiben];
  });
  await raeumeAuf(hashes);
}

/** Ändert den vorgemerkten Tag; später als sechs Monate nach dem letzten Standwechsel geht nicht. */
export async function setzeLoeschfrist(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<void> {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const version = pruefeVersion(baseVersion);
  const { loeschenAb } = pruefe(fristSchema, eingabe);
  await db.$transaction(async (tx) => {
    const x = await verlangeInteressent(tx, akteur, id);
    const feld = x.stand === "VERTRAG" ? "pruefdatenLoeschenAb" : x.stand === "ABGESAGT" || x.stand === "ZURUECKGEZOGEN" ? "loeschenAb" : null;
    if (!feld) throw new RegelFehler("Eine Frist zum Löschen gibt es erst nach einer Absage, einem Rückzug oder dem Vertragsschluss.");
    if (loeschenAb.getTime() > spaetestensLoeschen(x.standSeit).getTime()) throw new EingabeFehler({ loeschenAb: "Höchstens sechs Monate nach dem letzten Standwechsel. Früher geht jederzeit." });
    if (loeschenAb.getTime() < heute().getTime()) throw new EingabeFehler({ loeschenAb: "Der Tag liegt in der Vergangenheit. Zum sofortigen Löschen bitte „Löschen“ wählen." });
    const { count } = await tx.interessent.updateMany({ where: { id, version }, data: { [feld]: loeschenAb, version: { increment: 1 } } });
    if (count === 0) throw new KonfliktFehler();
    await auditEintrag(tx, akteur, "aendern", "Interessent", id, { felder: [feld] });
  });
}

/** Prüfung vor jedem Abruf eines Nachweises (nur Web-Sitzung ab EDITOR). Name und Typ für die Dateiansicht, ohne Inhalt und ohne Eintrag im AuditLog. */
export async function nachweisAngaben(akteur: Akteur, interessentId: string, unterlageId: string) {
  verlangeSchreiben(akteur);
  verlangeWeb(akteur);
  const u = await db.interessentUnterlage.findFirst({ where: { id: unterlageId, interessentId, imEingang: false }, select: { id: true, sha256: true, mimeTyp: true, dateiname: true, art: true, interessent: { select: { wohnungId: true } } } });
  if (!u) throw new NichtGefundenFehler(UNBEKANNT_INTERESSENT);
  await verlangeOrt(akteur, { wohnungId: u.interessent.wohnungId }, "aendern", UNBEKANNT_INTERESSENT);
  if (!(await darfPruefung(akteur, u.interessent.wohnungId)) || !(await dateiVorhanden(u.sha256))) throw new NichtGefundenFehler(UNBEKANNT_INTERESSENT);
  return { sha256: u.sha256, mimeTyp: u.mimeTyp, dateiname: u.dateiname, art: u.art };
}

/** Datei eines Nachweises; jeder Abruf steht im AuditLog. */
export async function ladeNachweis(akteur: Akteur, interessentId: string, unterlageId: string) {
  const u = await nachweisAngaben(akteur, interessentId, unterlageId);
  await auditEintrag(db, akteur, "nachweis-ansehen", "Interessent", interessentId, { art: u.art });
  return { inhalt: await leseAbgelegteDatei(u.sha256), mimeTyp: u.mimeTyp, dateiname: u.dateiname };
}
