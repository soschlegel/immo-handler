// KI-Endpunkte: welche KI Dokumente auswertet (Anthropic oder OpenAI-kompatibel, z. B. Ollama).
// Alles nur ADMIN über die Web-Sitzung, nie über API-Keys. Der API-Key des Endpunkts wird mit secret-box
// verschlüsselt gespeichert und nie wieder ausgegeben – weder in Rückgaben noch im AuditLog.

import { z } from "zod";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { testeVerbindung } from "@/server/ki/aufruf";
import { pruefeBasisUrl, ursprung, zustandsSatz, type KiEndpunktArt, type WirksamerEndpunkt } from "@/server/ki/endpunkt";
import { aufrufEndpunkt, entschluesseleKiKey, KeyNichtLesbarFehler, verschluesseleKiKey, wirksamerEndpunkt } from "@/server/ki/wirksam";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { pflichtText } from "./schemata";

const UNBEKANNT = "Diesen KI-Endpunkt gibt es nicht.";
export const MAX_KI_ENDPUNKTE = 20;

/** Felder, die nach außen gehen – nie `apiKeyVerschluesselt`. */
const AUSWAHL = {
  id: true,
  version: true,
  name: true,
  art: true,
  basisUrl: true,
  modell: true,
  kannDateien: true,
  aktiv: true,
  letzterTestAm: true,
  letzterTestOk: true,
  letzterTestMeldung: true,
  erstelltAm: true,
  geaendertAm: true,
} as const;

export interface KiEndpunktAnsicht {
  id: string;
  version: number;
  name: string;
  art: KiEndpunktArt;
  basisUrl: string | null;
  modell: string;
  kannDateien: boolean;
  aktiv: boolean;
  letzterTestAm: Date | null;
  letzterTestOk: boolean | null;
  letzterTestMeldung: string | null;
  erstelltAm: Date;
  geaendertAm: Date;
  /** Ein Key ist hinterlegt. */
  keyHinterlegt: boolean;
  /** Letzte 4 Zeichen des Keys (nur bei langen Keys), sonst null. */
  keyEnde: string | null;
  /** Der Key lässt sich nicht entschlüsseln (AUTH_SECRET geändert). */
  keyNichtLesbar: boolean;
}

function ansicht(e: Record<keyof typeof AUSWAHL, unknown> & { apiKeyVerschluesselt: string | null }): KiEndpunktAnsicht {
  const { apiKeyVerschluesselt, ...rest } = e;
  const { key, fehler } = entschluesseleKiKey(apiKeyVerschluesselt);
  return {
    ...(rest as Omit<KiEndpunktAnsicht, "keyHinterlegt" | "keyEnde" | "keyNichtLesbar">),
    keyHinterlegt: apiKeyVerschluesselt !== null,
    keyEnde: key && key.length >= 16 ? key.slice(-4) : null,
    keyNichtLesbar: fehler,
  };
}

const artSchema = z.enum(["ANTHROPIC", "OPENAI_KOMPATIBEL"], { error: "Bitte die Art wählen." });

const apiKeySchema = z
  .string()
  .trim()
  .max(500, "Der Key ist zu lang.")
  .nullish()
  .transform((s) => (s ? s : null))
  .refine((s) => s === null || /^[\x21-\x7e]+$/.test(s), "Der Key darf nur sichtbare Zeichen ohne Leerzeichen enthalten.");

const anAus = z
  .union([z.boolean(), z.string()])
  .nullish()
  .transform((w) => w === true || w === "on" || w === "true" || w === "ja");

const eingabeSchema = z.object({
  name: pflichtText("Bitte einen Namen angeben, z. B. „Ollama im Keller“.", 100),
  art: artSchema,
  basisUrl: z.string().nullish(),
  modell: pflichtText("Bitte das Modell angeben, z. B. „llama3.2“ oder „claude-opus-5-5“.", 200),
  apiKey: apiKeySchema,
  keyEntfernen: anAus,
  kannDateien: anAus,
});

type Eingabe = z.output<typeof eingabeSchema>;

/** Prüft Art-abhängige Felder; Ergebnis passt für Prisma (ohne Key). */
function felderFuerArt(d: Eingabe) {
  if (d.art === "ANTHROPIC") return { name: d.name, art: d.art, basisUrl: null, modell: d.modell, kannDateien: true };
  const url = pruefeBasisUrl(d.basisUrl ?? "");
  if (!url.ok) throw new EingabeFehler({ basisUrl: url.meldung });
  return { name: d.name, art: d.art, basisUrl: url.url, modell: d.modell, kannDateien: d.kannDateien };
}

function verschluessele(key: string): string {
  try {
    return verschluesseleKiKey(key);
  } catch {
    throw new RegelFehler("Der Key kann nicht gespeichert werden: AUTH_SECRET ist auf dem Server nicht gesetzt.");
  }
}

/** Was ins AuditLog darf (nie der Key, nur ob er sich geändert hat). */
function auditDetails(e: { name: string; art: string; basisUrl: string | null; modell: string; kannDateien: boolean }, zugang?: string) {
  return {
    name: e.name,
    art: e.art,
    adresse: e.basisUrl,
    modell: e.modell,
    kannDateien: e.kannDateien,
    ...(zugang ? { zugangsdaten: zugang } : {}),
  };
}

/** Alle Endpunkte, aktiver zuerst; ohne Key. */
export async function listeKiEndpunkte(akteur: Akteur): Promise<KiEndpunktAnsicht[]> {
  verlangeVerwalten(akteur);
  const zeilen = await db.kiEndpunkt.findMany({
    select: { ...AUSWAHL, apiKeyVerschluesselt: true },
    orderBy: [{ aktiv: "desc" }, { name: "asc" }, { erstelltAm: "asc" }],
  });
  return zeilen.map(ansicht);
}

/** Zustand in einem Satz und Quelle (für den Abschnitt in den Einstellungen). */
export async function kiZustand(akteur: Akteur): Promise<{ satz: string; quelle: WirksamerEndpunkt["quelle"] }> {
  verlangeVerwalten(akteur);
  const w = await wirksamerEndpunkt();
  return { satz: zustandsSatz(w), quelle: w.quelle };
}

export async function legeKiEndpunktAn(akteur: Akteur, eingabe: unknown): Promise<KiEndpunktAnsicht> {
  verlangeVerwalten(akteur);
  const d = pruefe(eingabeSchema, eingabe);
  const felder = felderFuerArt(d);
  if (felder.art === "ANTHROPIC" && !d.apiKey) throw new EingabeFehler({ apiKey: "Für Anthropic bitte den API-Key angeben." });
  const box = d.apiKey ? verschluessele(d.apiKey) : null;
  return db.$transaction(async (tx) => {
    if ((await tx.kiEndpunkt.count()) >= MAX_KI_ENDPUNKTE) {
      throw new RegelFehler(`Höchstens ${MAX_KI_ENDPUNKTE} KI-Endpunkte. Bitte zuerst einen löschen.`);
    }
    const e = await tx.kiEndpunkt.create({
      data: { ...felder, apiKeyVerschluesselt: box, aktiv: false },
      select: { ...AUSWAHL, apiKeyVerschluesselt: true },
    });
    await auditEintrag(tx, akteur, "anlegen", "KiEndpunkt", e.id, auditDetails(e, box ? "hinterlegt" : undefined));
    return ansicht(e);
  });
}

/**
 * Ändert einen Endpunkt. Leeres Key-Feld → Key bleibt; `keyEntfernen` → Key weg. Ändert sich der Ursprung
 * der Adresse (Schema, Host, Port) oder die Art, muss ein vorhandener Key neu eingegeben werden, damit er
 * nicht unbemerkt an eine andere Gegenstelle geht.
 */
export async function aendereKiEndpunkt(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<KiEndpunktAnsicht> {
  verlangeVerwalten(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(eingabeSchema, eingabe);
  const felder = felderFuerArt(d);
  const neueBox = d.apiKey ? verschluessele(d.apiKey) : null;
  return db.$transaction(async (tx) => {
    const alt = await tx.kiEndpunkt.findUnique({ where: { id }, select: { art: true, basisUrl: true, apiKeyVerschluesselt: true } });
    if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
    let box: string | null;
    let zugang: string | undefined;
    if (neueBox) {
      box = neueBox;
      zugang = "neu hinterlegt";
    } else if (d.keyEntfernen) {
      box = null;
      zugang = alt.apiKeyVerschluesselt ? "entfernt" : undefined;
    } else {
      box = alt.apiKeyVerschluesselt;
      const anderesZiel = alt.art !== felder.art || ursprung(alt.basisUrl) !== ursprung(felder.basisUrl);
      if (box && anderesZiel) {
        throw new EingabeFehler({
          apiKey: "Art oder Adresse haben sich geändert: Bitte den Key neu eingeben (oder „Key entfernen“ wählen).",
        });
      }
    }
    if (felder.art === "ANTHROPIC" && !box) throw new EingabeFehler({ apiKey: "Für Anthropic bitte den API-Key angeben." });
    const { count } = await tx.kiEndpunkt.updateMany({
      where: { id, version },
      data: { ...felder, apiKeyVerschluesselt: box, version: { increment: 1 }, ...(zugang || felder.basisUrl !== alt.basisUrl ? testZurueck : {}) },
    });
    await pruefeAktualisiert(count, () => tx.kiEndpunkt.findUnique({ where: { id }, select: { id: true } }), UNBEKANNT);
    const e = await tx.kiEndpunkt.findUniqueOrThrow({ where: { id }, select: { ...AUSWAHL, apiKeyVerschluesselt: true } });
    await auditEintrag(tx, akteur, "aendern", "KiEndpunkt", id, auditDetails(e, zugang));
    return ansicht(e);
  });
}

/** Nach Änderung von Adresse oder Key gilt der letzte Test nicht mehr. */
const testZurueck = { letzterTestAm: null, letzterTestOk: null, letzterTestMeldung: null };

export async function loescheKiEndpunkt(akteur: Akteur, id: string): Promise<void> {
  verlangeVerwalten(akteur);
  await db.$transaction(async (tx) => {
    const e = await tx.kiEndpunkt.findUnique({ where: { id }, select: { name: true, art: true, modell: true, aktiv: true } });
    if (!e) throw new NichtGefundenFehler(UNBEKANNT);
    await tx.kiEndpunkt.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "KiEndpunkt", id, { name: e.name, art: e.art, modell: e.modell, warAktiv: e.aktiv });
  });
}

/** Sperrt die Endpunkt-Tabelle für das Umschalten (gleichzeitiges Aktivieren nacheinander). */
async function sperreAktivierung(tx: Tx) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('ki-endpunkt:aktiv'))`;
}

/** Aktiviert einen Endpunkt (der bisher aktive wird in derselben Transaktion deaktiviert) oder deaktiviert ihn. */
export async function schalteKiEndpunkt(akteur: Akteur, id: string, aktiv: boolean): Promise<KiEndpunktAnsicht> {
  verlangeVerwalten(akteur);
  return db.$transaction(async (tx) => {
    await sperreAktivierung(tx);
    const e = await tx.kiEndpunkt.findUnique({ where: { id }, select: { name: true, aktiv: true } });
    if (!e) throw new NichtGefundenFehler(UNBEKANNT);
    if (e.aktiv !== aktiv) {
      let vorher: { id: string; name: string } | null = null;
      if (aktiv) {
        vorher = await tx.kiEndpunkt.findFirst({ where: { aktiv: true }, select: { id: true, name: true } });
        if (vorher) {
          await tx.kiEndpunkt.update({ where: { id: vorher.id }, data: { aktiv: false, version: { increment: 1 } } });
          await auditEintrag(tx, akteur, "deaktivieren", "KiEndpunkt", vorher.id, { name: vorher.name, grund: `„${e.name}“ aktiviert` });
        }
      }
      await tx.kiEndpunkt.update({ where: { id }, data: { aktiv, version: { increment: 1 } } });
      await auditEintrag(tx, akteur, aktiv ? "aktivieren" : "deaktivieren", "KiEndpunkt", id, { name: e.name });
    }
    return ansicht(await tx.kiEndpunkt.findUniqueOrThrow({ where: { id }, select: { ...AUSWAHL, apiKeyVerschluesselt: true } }));
  });
}

/** Verbindung testen: kleine echte Anfrage, Ergebnis am Endpunkt vermerkt. */
export async function testeKiEndpunkt(akteur: Akteur, id: string): Promise<{ ok: boolean; meldung: string; dauerMs: number }> {
  verlangeVerwalten(akteur);
  const e = await db.kiEndpunkt.findUnique({
    where: { id },
    select: { id: true, name: true, art: true, basisUrl: true, modell: true, apiKeyVerschluesselt: true, kannDateien: true },
  });
  if (!e) throw new NichtGefundenFehler(UNBEKANNT);
  let ergebnis: { ok: boolean; meldung: string; dauerMs: number };
  try {
    const endpunkt = aufrufEndpunkt({ quelle: "datenbank", endpunkt: e })!;
    ergebnis = await testeVerbindung(endpunkt);
  } catch (fehler) {
    if (!(fehler instanceof KeyNichtLesbarFehler)) throw fehler;
    ergebnis = { ok: false, meldung: fehler.message, dauerMs: 0 };
  }
  const meldung = ergebnis.meldung.slice(0, 500);
  await db.$transaction(async (tx) => {
    await tx.kiEndpunkt.updateMany({
      where: { id },
      data: { letzterTestAm: new Date(), letzterTestOk: ergebnis.ok, letzterTestMeldung: meldung },
    });
    await auditEintrag(tx, akteur, "testen", "KiEndpunkt", id, { name: e.name, ok: ergebnis.ok, dauerMs: ergebnis.dauerMs });
  });
  return { ...ergebnis, meldung };
}
