// Eingang (Paket „App-Installation“): persönliche Ablage für geteilte oder hochgeladene Dateien, die noch keinem
// Ort zugeordnet sind. Nur ab EDITOR; Ablegen, Lesen und Zuordnen auch mit Schreib-Key (Paket „MCP-Upload“),
// Verwerfen und die Datei selbst nur über die Web-Sitzung. Jeder sieht nur die eigenen Einträge, Fremdes ist
// „unbekannt“ (404). Die Datei liegt inhaltsadressiert in der Ablage wie bei Dokumenten;
// sie wird erst entfernt, wenn weder ein Dokument noch ein Eingangs-Eintrag auf den Hash verweist.

import { TAG_MS } from "@/lib/datum";
import {
  AUFBEWAHRUNG_TAGE,
  ersatzName,
  kuerze,
  MAX_DATEIEN_JE_TEILEN,
  MAX_OFFENE_EINTRAEGE,
  MAX_TEXT,
  MAX_TITEL,
  textLesbar,
} from "@/lib/eingang";
import { NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { darfSchreiben, type Akteur } from "@/server/access/regeln";
import { auditEintrag, systemEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { leseTextAus } from "@/server/jobs/arten/dokumente";
import {
  bereinigeDateiname,
  dateiVorhanden,
  erkenneTyp,
  legeDateiAb,
  leseAbgelegteDatei,
  pruefeDatei,
  sha256,
} from "@/server/speicher";
import {
  erzeugeDokument,
  pruefeNeuesDokument,
  raeumeDateiAuf,
  sperreDatei,
  type HochgeladeneDatei,
} from "./dokumente";
import { blattAbfrage, zaehleFuerBlatt, type Blatt } from "./blatt";

const UNBEKANNT = "Diesen Eintrag gibt es nicht (mehr) im Eingang.";

/** Navigation: Eingang in der Web-Oberfläche ab EDITOR. Mieter und Betrachter sehen ihn nicht. */
export function darfEingang(akteur: Akteur): boolean {
  return akteur.art === "sitzung" && darfSchreiben(akteur);
}

/**
 * Ab EDITOR; seit Paket „MCP-Upload“ auch mit Schreib-Key (Ablegen, Lesen, Zuordnen über REST/MCP).
 * `nurSitzung`: Verwerfen und die Datei selbst bleiben der Web-Oberfläche vorbehalten.
 */
export function verlangeEingang(akteur: Akteur, nurSitzung = false): string {
  if (!darfSchreiben(akteur)) {
    throw new VerbotenFehler("Der Eingang steht erst ab der Rolle Bearbeiter zur Verfügung (bzw. mit einem Schreib-Key).");
  }
  if (nurSitzung && akteur.art !== "sitzung") {
    throw new VerbotenFehler("Das geht nur in der Web-Oberfläche.");
  }
  return akteur.nutzer.id;
}

/** Fehlercodes beim Ablegen (für die Meldung auf /eingang). */
export type AblageGrund = "leer" | "anzahl" | "voll";

export class AblageFehler extends RegelFehler {
  constructor(
    readonly grund: AblageGrund,
    message: string,
  ) {
    super(message);
  }
}

export interface AblageErgebnis {
  /** Ids der neuen Einträge in der Reihenfolge der Dateien */
  angelegt: string[];
  abgelehnt: { name: string; meldung: string }[];
}

/**
 * Legt Dateien in den Eingang des Akteurs (Teilen-Ziel oder Hochladen auf /eingang). Prüfung wie beim Upload
 * (Inhalt, Endung, 25 MB). Ganz abgelehnt werden: keine Datei, mehr als 10 Dateien, Eingang voll (50).
 * Einzelne unpassende Dateien werden übersprungen und gemeldet.
 */
export async function legeInEingangAb(
  akteur: Akteur,
  dateien: HochgeladeneDatei[],
  angaben: { titel?: unknown; text?: unknown; herkunft?: Record<string, string> } = {},
): Promise<AblageErgebnis> {
  const nutzerId = verlangeEingang(akteur);
  const echte = dateien.filter((d) => d.inhalt.length > 0 || d.name);
  if (echte.length === 0) throw new AblageFehler("leer", "Es kam keine Datei an.");
  if (echte.length > MAX_DATEIEN_JE_TEILEN) {
    throw new AblageFehler("anzahl", `Höchstens ${MAX_DATEIEN_JE_TEILEN} Dateien auf einmal.`);
  }
  const titel = kuerze(angaben.titel, MAX_TITEL);
  const text = kuerze(angaben.text, MAX_TEXT);

  const gueltig: { dateiname: string; mimeTyp: string; inhalt: Uint8Array; hash: string }[] = [];
  const abgelehnt: AblageErgebnis["abgelehnt"] = [];
  echte.forEach((d, i) => {
    // Manche Apps teilen ohne Dateinamen: Name aus dem erkannten Inhalt, geprüft wird trotzdem wie beim Upload.
    const name = d.name.trim() ? d.name : ersatzName(erkenneTyp(d.inhalt), i);
    const geprueft = pruefeDatei(d.inhalt, name);
    if (!geprueft.ok) {
      abgelehnt.push({ name: bereinigeDateiname(name), meldung: geprueft.meldung });
      return;
    }
    gueltig.push({ dateiname: bereinigeDateiname(name), mimeTyp: geprueft.mimeTyp, inhalt: d.inhalt, hash: sha256(d.inhalt) });
  });
  if (gueltig.length === 0) return { angelegt: [], abgelehnt };

  try {
    const angelegt = await db.$transaction(async (tx) => {
      // Gleichzeitige Ablagen desselben Nutzers nacheinander, damit die Höchstzahl hält.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`eingang:${nutzerId}`}))`;
      const offen = await tx.eingangsDatei.count({ where: { nutzerId } });
      if (offen + gueltig.length > MAX_OFFENE_EINTRAEGE) {
        throw new AblageFehler("voll", `Im Eingang liegen schon ${offen} Einträge (höchstens ${MAX_OFFENE_EINTRAEGE}).`);
      }
      const ids = new Map<(typeof gueltig)[number], string>();
      // Sperren auf die Hashes immer in derselben Reihenfolge (keine Verklemmung mit parallelen Ablagen).
      for (const d of [...gueltig].sort((a, b) => a.hash.localeCompare(b.hash))) {
        await sperreDatei(tx, d.hash);
        await legeDateiAb(d.inhalt);
        const e = await tx.eingangsDatei.create({
          data: { nutzerId, dateiname: d.dateiname, mimeTyp: d.mimeTyp, groesse: d.inhalt.length, sha256: d.hash, titel, text },
          select: { id: true },
        });
        await auditEintrag(tx, akteur, "eingang-ablegen", "EingangsDatei", e.id, {
          dateiname: d.dateiname,
          groesse: d.inhalt.length,
          ...angaben.herkunft,
        });
        ids.set(d, e.id);
      }
      return gueltig.map((d) => ids.get(d)!);
    });
    return { angelegt, abgelehnt };
  } catch (fehler) {
    for (const d of gueltig) await raeumeDateiAuf(d.hash);
    throw fehler;
  }
}

/** Eigene Einträge, neueste zuerst. */
export async function listeEingang(akteur: Akteur, blatt?: Blatt) {
  const nutzerId = verlangeEingang(akteur);
  await zaehleFuerBlatt(blatt, () => db.eingangsDatei.count({ where: { nutzerId } }));
  return db.eingangsDatei.findMany({
    where: { nutzerId },
    select: { id: true, dateiname: true, mimeTyp: true, groesse: true, titel: true, text: true, erstelltAm: true },
    orderBy: [{ erstelltAm: "desc" }, { id: "asc" }],
    ...blattAbfrage(blatt),
  });
}

/** Anzahl eigener Einträge für die Navigation; null, wenn der Akteur keinen Eingang hat. */
export async function zaehleEingang(akteur: Akteur): Promise<number | null> {
  if (!darfEingang(akteur)) return null;
  return db.eingangsDatei.count({ where: { nutzerId: akteur.nutzer.id } });
}

async function eigenerEintrag(tx: Tx | typeof db, nutzerId: string, id: string) {
  const e = await tx.eingangsDatei.findFirst({ where: { id, nutzerId } });
  if (!e) throw new NichtGefundenFehler(UNBEKANNT);
  return e;
}

/**
 * Ein eigener Eintrag; mit `mitText` samt Textauszug. Der Text wird beim Abruf mit derselben Funktion ausgelesen
 * wie im Job „Text auslesen“ (`leseTextAus`) und nicht gespeichert – der Eintrag ist kurzlebig, nach dem Zuordnen
 * liest der Job den Text des Dokuments ohnehin aus. Fremde oder unbekannte Ids → 404.
 */
export async function holeEingang(akteur: Akteur, id: string, mitText = false) {
  const nutzerId = verlangeEingang(akteur);
  const e = await eigenerEintrag(db, nutzerId, id);
  const eintrag = {
    id: e.id,
    dateiname: e.dateiname,
    mimeTyp: e.mimeTyp,
    groesse: e.groesse,
    titel: e.titel,
    text: e.text,
    erstelltAm: e.erstelltAm,
  };
  if (!mitText || !textLesbar(e.mimeTyp)) return { ...eintrag, auszug: null as string | null, auszugFehler: null as string | null };
  if (!(await dateiVorhanden(e.sha256))) throw new NichtGefundenFehler("Die Datei fehlt in der Ablage.");
  try {
    return { ...eintrag, auszug: await leseTextAus(await leseAbgelegteDatei(e.sha256), e.mimeTyp), auszugFehler: null };
  } catch {
    return { ...eintrag, auszug: null, auszugFehler: "Der Text der Datei konnte nicht gelesen werden." };
  }
}

/** Datei eines eigenen Eintrags zur Auslieferung (nur Web-Oberfläche). Fremde oder unbekannte Ids → 404. */
export async function ladeEingangsDatei(akteur: Akteur, id: string) {
  const nutzerId = verlangeEingang(akteur, true);
  const e = await eigenerEintrag(db, nutzerId, id);
  if (!(await dateiVorhanden(e.sha256))) throw new NichtGefundenFehler("Die Datei fehlt in der Ablage.");
  return { inhalt: await leseAbgelegteDatei(e.sha256), mimeTyp: e.mimeTyp, dateiname: e.dateiname };
}

/**
 * Eigener Eintrag zum Weiterverarbeiten in der Transaktion des Aufrufers: Zeile gesperrt (kein doppeltes Zuordnen),
 * Sperre auf den Hash, Datei in der Ablage vorhanden. Zuordnen und „Als Beleg buchen“ (Paket „beleg“).
 */
export async function sperreEigenenEintrag(tx: Tx, nutzerId: string, id: string) {
  const [gesperrt] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "EingangsDatei" WHERE id = ${id} AND "nutzerId" = ${nutzerId} FOR UPDATE`;
  if (!gesperrt) throw new NichtGefundenFehler(UNBEKANNT);
  const e = await eigenerEintrag(tx, nutzerId, id);
  await sperreDatei(tx, e.sha256);
  if (!(await dateiVorhanden(e.sha256))) throw new RegelFehler("Die Datei fehlt in der Ablage. Bitte den Eintrag verwerfen.");
  return e;
}

/**
 * Ordnet einen Eintrag zu: legt über den Dokument-Dienst ein Dokument am gewählten Ort an (Prüfung von Ort,
 * Rolle und Freigabe wie beim Upload, Job „Text auslesen“) und entfernt den Eintrag – alles in einer Transaktion.
 * Die Datei bleibt in der Ablage, weil das Dokument auf denselben Hash verweist.
 */
export async function ordneEingangZu(akteur: Akteur, id: string, eingabe: unknown) {
  const nutzerId = verlangeEingang(akteur);
  const neu = pruefeNeuesDokument(eingabe);
  return db.$transaction(async (tx) => {
    const e = await sperreEigenenEintrag(tx, nutzerId, id);
    const dok = await erzeugeDokument(
      tx,
      akteur,
      neu,
      { hash: e.sha256, dateiname: e.dateiname, mimeTyp: e.mimeTyp, groesse: e.groesse },
      { herkunft: `eingang:${e.id}` },
    );
    await tx.eingangsDatei.delete({ where: { id: e.id } });
    await auditEintrag(tx, akteur, "eingang-zuordnen", "EingangsDatei", e.id, {
      dateiname: e.dateiname,
      dokumentId: dok.id,
      ort: `${neu.ort.art}:${neu.ort.id}`,
    });
    return dok;
  });
}

/** Verwirft einen eigenen Eintrag; die Datei verschwindet, wenn niemand sonst auf sie verweist. */
export async function verwerfeEingang(akteur: Akteur, id: string): Promise<void> {
  const nutzerId = verlangeEingang(akteur, true);
  const hash = await db.$transaction(async (tx) => {
    const e = await eigenerEintrag(tx, nutzerId, id);
    const { count } = await tx.eingangsDatei.deleteMany({ where: { id: e.id, nutzerId } });
    if (count !== 1) throw new NichtGefundenFehler(UNBEKANNT);
    await auditEintrag(tx, akteur, "eingang-verwerfen", "EingangsDatei", e.id, { dateiname: e.dateiname });
    return e.sha256;
  });
  await raeumeDateiAuf(hash);
}

/**
 * Systemweg für den Job „Eingang aufräumen“ (Worker): entfernt Einträge, die älter als 30 Tage sind, samt
 * Dateien ohne weitere Verweise. Liefert die Zahl der entfernten Einträge. Je Durchgang ein AuditLog-Eintrag mit
 * Kanal SYSTEM (`eingang-aufraeumen`, Anzahl je Nutzer, ohne Dateinamen).
 */
export async function raeumeEingangAuf(jetzt: Date = new Date()): Promise<number> {
  const grenze = new Date(jetzt.getTime() - AUFBEWAHRUNG_TAGE * TAG_MS);
  let entfernt = 0;
  for (;;) {
    const alt = await db.eingangsDatei.findMany({
      where: { erstelltAm: { lt: grenze } },
      select: { id: true, sha256: true, nutzerId: true },
      take: 200,
    });
    if (alt.length === 0) break;
    const count = await db.$transaction(async (tx) => {
      const { count } = await tx.eingangsDatei.deleteMany({ where: { id: { in: alt.map((e) => e.id) } } });
      await systemEintrag(tx, "eingang-aufraeumen", "EingangsDatei", "eingang", {
        entfernt: count,
        nutzer: new Set(alt.map((e) => e.nutzerId)).size,
        aelterAls: `${AUFBEWAHRUNG_TAGE} Tage`,
      });
      return count;
    });
    entfernt += count;
    for (const hash of new Set(alt.map((e) => e.sha256))) await raeumeDateiAuf(hash);
  }
  return entfernt;
}
