// „Anzeige abrufen“ (Paket „kauf2“): Ein Mensch stößt am Kaufkandidaten mit hinterlegtem Anzeige-Link den Abruf an.
// Die Schutzregeln des Abrufs stehen an einer Stelle (`src/server/abruf/abrufer.ts`); hier Rechte, Begrenzung und
// Ablage. Das Ergebnis wird als Dokument der Kategorie Verkaufs-Exposé am Kandidaten abgelegt (HTML als reiner Text,
// PDF über die normale Ablage mit Prüfung am Inhalt), mit Vermerk „abgerufen am … von <Host>“; danach derselbe Weg wie
// beim hochgeladenen Exposé („Exposé auslesen“).
//
// Rechte: nur Web-Sitzung ab EDITOR mit Schreibrecht an den Einträgen am Objekt; nie per Key (REST/MCP kennen den Weg
// nicht). Begrenzung über das AuditLog (jeder Versuch ein Eintrag `anzeige-abrufen`, auch gescheiterte): je Kandidat
// höchstens ein Abruf alle 10 Minuten, insgesamt höchstens 10 je Stunde.

import { formatiereDatum, heute } from "@/lib/datum";
import { istKandidat } from "@/lib/objekt-status";
import { NichtGefundenFehler, RegelFehler, VerbotenFehler, ZuVieleAnfragenFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { AbrufFehler, dnsAufloeser, holeAnzeige, type AbrufErgebnis } from "@/server/abruf/abrufer";
import { erzeugeTransport } from "@/server/abruf/transport";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { legeDokumentAn } from "./dokumente";

const UNBEKANNT = "Dieses Wohnobjekt gibt es nicht.";
export const MELDUNG_ABRUF_MENSCH = "Den Abruf einer Anzeige stößt nur ein Mensch in der Web-Oberfläche an.";
export const ABRUF_ABSTAND_MS = 10 * 60 * 1000;
export const ABRUFE_JE_STUNDE = 10;
const AKTION = "anzeige-abrufen";

type Abrufer = (url: string) => Promise<AbrufErgebnis>;
const echterAbrufer: Abrufer = (url) => holeAnzeige(url, { transport: erzeugeTransport(), aufloeser: dnsAufloeser });
let ersatz: Abrufer | null = null;

/** Nur für Tests: ersetzt den Abrufer (null = echter Abruf). */
export function setzeAnzeigeAbrufer(a: Abrufer | null): void {
  ersatz = a;
}

/** Ergebnis für die Oberfläche: Dokument oder Meldung (Fehler des Abrufs sind kein Ausnahmefall). */
export type AbrufAntwort = { ok: true; dokumentId: string; host: string } | { ok: false; meldung: string };

export async function rufeAnzeigeAb(akteur: Akteur, wohnobjektId: string): Promise<AbrufAntwort> {
  verlangeSchreiben(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_ABRUF_MENSCH);
  await verlangeOrt(akteur, { wohnobjektId }, "aendern", UNBEKANNT);
  const o = await db.wohnobjekt.findUnique({ where: { id: wohnobjektId }, select: { status: true, anzeigeUrl: true } });
  if (!o) throw new NichtGefundenFehler(UNBEKANNT);
  if (!istKandidat(o.status)) throw new RegelFehler("Anzeigen ruft die App nur für Kaufkandidaten ab.");
  if (!o.anzeigeUrl) throw new RegelFehler("Für diesen Kandidaten ist kein Link zur Anzeige hinterlegt.");
  const url = o.anzeigeUrl;
  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {
    // die Prüfung im Abrufer meldet das
  }

  // Begrenzung und Vermerk des Versuchs in einer Transaktion (gleichzeitige Klicks nacheinander).
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('anzeige-abrufen'))`;
    const jetzt = Date.now();
    // nacheinander: Eine Transaktion hat nur eine Verbindung (pg 9 lehnt gleichzeitige Abfragen darauf ab)
    const kandidat = await tx.auditLog.findFirst({
      where: { aktion: AKTION, objektArt: "Wohnobjekt", objektId: wohnobjektId, zeitpunkt: { gt: new Date(jetzt - ABRUF_ABSTAND_MS) } },
      orderBy: { zeitpunkt: "desc" },
      select: { zeitpunkt: true },
    });
    const gesamt = await tx.auditLog.count({ where: { aktion: AKTION, zeitpunkt: { gt: new Date(jetzt - 60 * 60 * 1000) } } });
    if (kandidat) {
      const warten = Math.ceil((kandidat.zeitpunkt.getTime() + ABRUF_ABSTAND_MS - jetzt) / 1000);
      throw new ZuVieleAnfragenFehler(warten, `Diese Anzeige wurde eben erst abgerufen. Ein neuer Versuch geht in ${Math.ceil(warten / 60)} Minuten.`);
    }
    if (gesamt >= ABRUFE_JE_STUNDE) throw new ZuVieleAnfragenFehler(600, "Es wurden in der letzten Stunde schon viele Anzeigen abgerufen. Bitte später erneut versuchen.");
    await auditEintrag(tx, akteur, AKTION, "Wohnobjekt", wohnobjektId, { host });
  });

  let ergebnis: AbrufErgebnis;
  try {
    ergebnis = await (ersatz ?? echterAbrufer)(url);
  } catch (fehler) {
    if (fehler instanceof AbrufFehler) return { ok: false, meldung: fehler.message };
    throw fehler;
  }
  const datum = formatiereDatum(heute());
  const vermerk = `abgerufen am ${datum} von ${ergebnis.host}`;
  const datei =
    ergebnis.art === "pdf"
      ? { name: `anzeige-${ergebnis.host}.pdf`, inhalt: new Uint8Array(ergebnis.inhalt) }
      : { name: `anzeige-${ergebnis.host}.txt`, inhalt: new TextEncoder().encode(`Anzeige von ${ergebnis.host}, ${vermerk} (Inhalt Dritter, nur Text)\n\n${ergebnis.text}\n`) };
  const dok = await legeDokumentAn(
    akteur,
    { kategorie: "KAUFEXPOSE", wohnobjektId, titel: `Anzeige ${ergebnis.host}`.slice(0, 200), notiz: vermerk },
    datei,
    { herkunft: "anzeige-abruf", host: ergebnis.host },
  );
  return { ok: true, dokumentId: dok.id, host: ergebnis.host };
}
