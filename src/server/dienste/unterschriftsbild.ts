// Unterschriftsbild eines Eigentümers pflegen (Paket „unterschrift“): ansehen, hinterlegen, ersetzen, löschen, Vorgaben je Schreibenart.
//
// Regeln:
// - Nur in der Web-Oberfläche und nur Administratoren und Personen, deren Zugang mit dem Eigentümer verknüpft ist (`verlangeFuerEigentuemer`,
//   wie bei den Versandwegen). Alle anderen erfahren nicht einmal, ob ein Bild hinterlegt ist.
// - Das Bild liegt als PNG in der Ablage und geht nur als eingebettetes Bild an die Karte des Eigentümers: Eine eigene Adresse dafür gibt es
//   nicht, der Hash steht in keiner Antwort und nicht im AuditLog.
// - Gespeichert wird nur, was die Vorschau gezeigt hat: Das Formular schickt deren Prüfwert mit, der Dienst rechnet das Bild neu und vergleicht.
// - Welche Schreiben das Bild tragen dürfen, steht in src/lib/unterschrift/arten.ts; eingesetzt wird es über ./unterschrift-einsetzen.ts.
//
// Nutzt sharp, und die Schnittstellen haben hier nichts verloren: Worker, REST und MCP laden diese Datei nicht (Wächter
// src/server/unterschrift/wege.test.ts).

import { z } from "zod";
import { bildErlaubt, SCHREIBEN_ARTEN, type SchreibenArt } from "@/lib/unterschrift/arten";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeWeb } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { darfFuerEigentuemer, verlangeFuerEigentuemer } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { plaetze } from "@/server/last/plaetze";
import { dateiVorhanden, legeDateiAb, leseAbgelegteDatei, sha256 } from "@/server/speicher";
import { bereiteUnterschriftVor } from "@/server/unterschrift/bild";
import { raeumeDateiAuf, sperreDatei } from "./dokument-ablage";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";

const EIGENTUEMER_UNBEKANNT = "Diesen Eigentümer gibt es nicht.";
const UNBEKANNT = "Für diesen Eigentümer ist kein Unterschriftsbild hinterlegt.";
export const MELDUNG_VORSCHAU = "Bitte zuerst die Vorschau ansehen; gespeichert wird genau das gezeigte Bild.";

const alsDatenUrl = (png: Uint8Array) => `data:image/png;base64,${Buffer.from(png).toString("base64")}`;

async function verlangePflege(akteur: Akteur, eigentuemerId: string): Promise<void> {
  verlangeWeb(akteur);
  verlangeSchreiben(akteur);
  await verlangeFuerEigentuemer(akteur, eigentuemerId, EIGENTUEMER_UNBEKANNT);
  if (!(await db.eigentuemer.findUnique({ where: { id: eigentuemerId }, select: { id: true } }))) throw new NichtGefundenFehler(EIGENTUEMER_UNBEKANNT);
}

/** Stand für die Karte am Eigentümer; null, wenn die Person ihn nicht verwaltet (die Karte entfällt). */
export async function holeUnterschriftsbild(akteur: Akteur, eigentuemerId: string) {
  verlangeLesen(akteur);
  if (!(await darfFuerEigentuemer(akteur, eigentuemerId))) return null;
  const u = await db.unterschriftsbild.findUnique({ where: { eigentuemerId } });
  if (!u) return { hinterlegt: false as const };
  return {
    hinterlegt: true as const,
    /** Daten-Adresse des PNG; null, wenn die Datei in der Ablage fehlt */
    bild: (await dateiVorhanden(u.sha256)) ? alsDatenUrl(await leseAbgelegteDatei(u.sha256)) : null,
    breite: u.breite,
    hoehe: u.hoehe,
    vorgaben: u.vorgaben.filter(bildErlaubt),
    geaendertAm: u.geaendertAm,
    version: u.version,
  };
}

export interface UnterschriftEingabe {
  datei: Uint8Array | null;
  /** Papier durchsichtig machen und den Rand beschneiden */
  ohneHintergrund: boolean;
}

/** Rechnet das Bild, wie es gespeichert würde; ändert nichts. `gezeigt` geht beim Speichern zurück an `speichereUnterschriftsbild`. */
export async function zeigeUnterschriftVorschau(akteur: Akteur, eigentuemerId: string, e: UnterschriftEingabe) {
  await verlangePflege(akteur, eigentuemerId);
  const f = await plaetze.fotos.mit(() => bereiteUnterschriftVor(e.datei, e.ohneHintergrund));
  return { bild: alsDatenUrl(f.png), breite: f.breite, hoehe: f.hoehe, gezeigt: sha256(f.png) };
}

/** Hinterlegt oder ersetzt das Bild; die Vorgaben bleiben beim Ersetzen. `baseVersion` 0 = es gibt noch keins. */
export async function speichereUnterschriftsbild(akteur: Akteur, eigentuemerId: string, baseVersion: unknown, e: UnterschriftEingabe & { gezeigt: string }): Promise<void> {
  await verlangePflege(akteur, eigentuemerId);
  const f = await plaetze.fotos.mit(() => bereiteUnterschriftVor(e.datei, e.ohneHintergrund));
  const hash = sha256(f.png);
  if (e.gezeigt !== hash) throw new EingabeFehler({ datei: MELDUNG_VORSCHAU }, MELDUNG_VORSCHAU);
  let vorher: string | null = null;
  try {
    vorher = await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`unterschriftsbild:${eigentuemerId}`}))`;
      const alt = await tx.unterschriftsbild.findUnique({ where: { eigentuemerId }, select: { sha256: true, version: true } });
      if (String(baseVersion ?? "") !== String(alt?.version ?? 0)) throw new KonfliktFehler();
      await sperreDatei(tx, hash);
      await legeDateiAb(f.png);
      const daten = { sha256: hash, breite: f.breite, hoehe: f.hoehe };
      await tx.unterschriftsbild.upsert({ where: { eigentuemerId }, create: { eigentuemerId, ...daten }, update: { ...daten, version: { increment: 1 } } });
      await auditEintrag(tx, akteur, alt ? "aendern" : "anlegen", "Unterschriftsbild", eigentuemerId, { ...(alt ? { bild: "ersetzt" } : {}), breite: f.breite, hoehe: f.hoehe, ohneHintergrund: e.ohneHintergrund });
      return alt?.sha256 ?? null;
    });
  } catch (fehler) {
    await raeumeDateiAuf(hash);
    throw fehler;
  }
  if (vorher && vorher !== hash) await raeumeDateiAuf(vorher);
}

const vorgabenSchema = z.object({
  vorgaben: z
    .array(z.object({ wert: z.enum(SCHREIBEN_ARTEN as [SchreibenArt, ...SchreibenArt[]], { error: "Für dieses Schreiben ist kein Unterschriftsbild vorgesehen." }) }))
    .default([]),
});

/** Für welche Schreiben der Haken im Dialog vorbelegt ist (nur Arten, die das Bild tragen dürfen). */
export async function setzeUnterschriftVorgaben(akteur: Akteur, eigentuemerId: string, baseVersion: unknown, eingabe: unknown): Promise<void> {
  await verlangePflege(akteur, eigentuemerId);
  const version = pruefeVersion(baseVersion);
  const gewaehlt = new Set(pruefe(vorgabenSchema, eingabe).vorgaben.map((x) => x.wert));
  const vorgaben = SCHREIBEN_ARTEN.filter((a) => gewaehlt.has(a));
  await db.$transaction(async (tx) => {
    const { count } = await tx.unterschriftsbild.updateMany({ where: { eigentuemerId, version }, data: { vorgaben, version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.unterschriftsbild.findUnique({ where: { eigentuemerId }, select: { eigentuemerId: true } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "Unterschriftsbild", eigentuemerId, { vorgaben });
  });
}

/** Löscht Bild, Datei und Vorgaben. Schon erzeugte Schreiben bleiben, wie sie sind. */
export async function loescheUnterschriftsbild(akteur: Akteur, eigentuemerId: string): Promise<void> {
  await verlangePflege(akteur, eigentuemerId);
  const hash = await db.$transaction(async (tx) => {
    const u = await tx.unterschriftsbild.findUnique({ where: { eigentuemerId }, select: { sha256: true } });
    if (!u) throw new NichtGefundenFehler(UNBEKANNT);
    await tx.unterschriftsbild.delete({ where: { eigentuemerId } });
    await auditEintrag(tx, akteur, "loeschen", "Unterschriftsbild", eigentuemerId);
    return u.sha256;
  });
  await raeumeDateiAuf(hash);
}
