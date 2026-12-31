// Kontoabgleich (Paket „konto“): Kontoauszug als CSV einlesen, sichere Treffer sofort buchen, den Rest als Vorschlag in
// die Prüfliste legen. Kein Bankzugang. Rechte wie Buchungen schreiben (ab EDITOR, auch per Schreib-Key); gebucht wird
// nur an Orten im Bereich der Person. Importe und offene Vorschläge gehören der Person, die eingelesen hat.
//
// Regeln:
// - Die Datei wird nicht abgelegt; gespeichert werden nur Dateiname, Zeitpunkt, Zahlen, Zeitraum und SHA-256.
// - Je Umsatz ein Fingerabdruck (HMAC, `src/server/kontoabgleich/schluessel.ts`). Bekannte Umsätze (auch aus anderen
//   Importen, auch anderer Personen) werden übersprungen und gezählt – nichts wird doppelt gebucht.
// - Reihenfolge: Regeln „nicht buchen“ der Person → Erkenner (Paket „aufteilen“: gemerkte Aufteilung mit „schon
//   gebucht?“ je Zeile) (`src/lib/kontoabgleich/erkenner/`) → schon gebucht?
//   (Paket „konto2“: selber Monat, Jahresbetrag, Doppelzahlung; Paket „abgleich“: gleicher Betrag – dann nur Vorschlag mit
//   „verknüpfen“) → sicherer Treffer wird gebucht, eine eindeutig vorhandene Miete verknüpft (Paket „abgleich“,
//   `src/server/kontoabgleich/bewerten.ts`; bucht nichts), sonst Vorschlag. Umsätze werden
//   nach Datum aufsteigend verarbeitet (Mietzahlungen füllen das Mietkonto Monat für Monat).
// - Gespeichert für erledigte Umsätze nur Fingerabdruck, Datum, Betrag, Status, Buchungen (Hausgeld: Einheit und
//   Rücklagenanteil); für offene zusätzlich Vorschlag, Gegenseite, Verwendungszweck, IBAN als Hash und Maske.
// - Paket „nacharbeit3“: Das Ergebnis nennt je versendeter Abrechnung (Grundlage „gezahlt“), deren Vorauszahlungen durch die
//   automatisch gebuchten Umsätze abweichen, einen Hinweis (Regel 9 in `src/lib/buchung-sperre.ts`).
// - Begrenzung: höchstens 20 Importe je Stunde und Person (AuditLog, Advisory-Lock).

import { createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { leseKontoauszug, type EinleseErgebnis, type Vorgaben } from "@/lib/kontoabgleich/einlesen";
import { CsvFehler, MAX_BYTES } from "@/lib/kontoabgleich/csv-leser";
import { FELDER, type Zuordnung } from "@/lib/kontoabgleich/spalten";
import type { ErkennUmsatz, Vorschlag } from "@/lib/kontoabgleich/typen";
import type { Befund } from "@/lib/kontoabgleich/vorhanden";
import { fingerabdruckGrundlagen, nameNormal } from "@/lib/kontoabgleich/umsatz";
import { BETRAGS_FORMATE, DATUMS_FORMATE } from "@/lib/kontoabgleich/werte";
import { AnfrageZuGrossFehler, EingabeFehler, NichtGefundenFehler, ZuVieleAnfragenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { schreibeVolleAnteileInTx } from "@/server/kontoabgleich/anteile";
import { anteileFuer, zieleFuer } from "@/server/kontoabgleich/anzeige";
import { bewerte, zaehleKonkurrenz } from "@/server/kontoabgleich/bewerten";
import { bucheVorschlagInTx } from "@/server/kontoabgleich/buchen";
import { grundsteuerGebuchtFuer } from "@/server/kontoabgleich/aufteilen";
import { ladeKontext } from "@/server/kontoabgleich/kontext";
import { regelTrifft, ladeRegeln } from "@/server/kontoabgleich/regeln";
import { fingerabdruck, ibanHash, maskiereIban, nameHash } from "@/server/kontoabgleich/schluessel";
import { gekuerzterVorschlag } from "@/server/kontoabgleich/speichern";
import { verknuepfeInTx } from "@/server/kontoabgleich/verknuepfen";
import { blattAbfrage, zaehleFuerBlatt, type Blatt } from "./blatt";
import { vorauszahlungsHinweiseZumImport, type ImportHinweis } from "./versand-mietzeit";

export const IMPORTE_JE_STUNDE = 20;
const AKTION_IMPORT = "kontoauszug_einlesen";
const IMPORT_UNBEKANNT = "Diesen Import gibt es nicht.";

export interface ImportEingabe {
  dateiname: string;
  inhalt: Uint8Array;
  /** Spaltenzuordnung von Hand (Index je Feld); wird als Profil zur Kopfzeile gemerkt */
  zuordnung?: unknown;
  datumsformat?: unknown;
  betragsformat?: unknown;
}

export type ImportErgebnis =
  | { art: "ok"; importId: string; zahlen: ImportZahlen; /** ohne Rückfrage verknüpfte Umsätze (eindeutige Mieten) */ verknuepft: ImportVerknuepft[]; fehler: { nr: number; meldung: string }[]; hinweise: ImportHinweis[] }
  | Exclude<EinleseErgebnis, { art: "ok" }>;

/** Paket „abgleich“: beim Einlesen mit vorhandenen Buchungen verknüpfter Umsatz. */
export interface ImportVerknuepft {
  id: string;
  datum: Date;
  betragCent: number;
  buchungIds: string[];
}

export interface ImportZahlen {
  umsaetze: number;
  gebucht: number;
  /** Paket „abgleich“: automatisch mit vorhandenen Buchungen verknüpft */
  verknuepft: number;
  bekannt: number;
  pruefung: number;
  uebergangen: number;
  fehlerhaft: number;
}

function leseVorgaben(e: ImportEingabe): Vorgaben {
  const v: Vorgaben = {};
  if (e.zuordnung !== undefined && e.zuordnung !== null && e.zuordnung !== "") {
    if (typeof e.zuordnung !== "object" || Array.isArray(e.zuordnung)) throw new EingabeFehler({ zuordnung: "Bitte die Spalten zuordnen." });
    const z: Zuordnung = {};
    for (const [feld, wert] of Object.entries(e.zuordnung as Record<string, unknown>)) {
      if (!(FELDER as readonly string[]).includes(feld)) continue;
      if (wert === "" || wert === null || wert === undefined) continue;
      const n = Number(wert);
      if (!Number.isInteger(n) || n < 0 || n > 200) throw new EingabeFehler({ zuordnung: "Ungültige Spalte." });
      z[feld as keyof Zuordnung] = n;
    }
    v.zuordnung = z;
  }
  if (e.datumsformat) {
    if (!(DATUMS_FORMATE as readonly unknown[]).includes(e.datumsformat)) throw new EingabeFehler({ datumsformat: "Bitte ein Datumsformat wählen." });
    v.datum = e.datumsformat as Vorgaben["datum"];
  }
  if (e.betragsformat) {
    if (!(BETRAGS_FORMATE as readonly unknown[]).includes(e.betragsformat)) throw new EingabeFehler({ betragsformat: "Bitte ein Betragsformat wählen." });
    v.betrag = e.betragsformat as Vorgaben["betrag"];
  }
  return v;
}

function dateiname(name: string): string {
  const n = name.replace(/[\u0000-\u001f\u007f/\\]/g, "_").trim().slice(0, 200);
  return n || "kontoauszug.csv";
}

async function begrenze(akteur: Akteur, importId: string, details: Prisma.InputJsonObject) {
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`kontoimport:${akteur.nutzer.id}`}))`;
    const zahl = await tx.auditLog.count({ where: { aktion: AKTION_IMPORT, nutzerId: akteur.nutzer.id, zeitpunkt: { gt: new Date(Date.now() - 60 * 60 * 1000) } } });
    if (zahl >= IMPORTE_JE_STUNDE) throw new ZuVieleAnfragenFehler(600, "In der letzten Stunde wurden schon viele Kontoauszüge eingelesen. Bitte später erneut versuchen.");
    await auditEintrag(tx, akteur, AKTION_IMPORT, "Kontoimport", importId, details);
  });
}

/** Liest einen Kontoauszug ein (siehe Dateikopf). Ohne passende Spalten bzw. Formate: was zu wählen ist. */
export async function importiereKontoauszug(akteur: Akteur, eingabe: ImportEingabe): Promise<ImportErgebnis> {
  verlangeSchreiben(akteur);
  if (eingabe.inhalt.length > MAX_BYTES) throw new AnfrageZuGrossFehler(`Die Datei ist zu groß (höchstens ${MAX_BYTES / 1024 / 1024} MB).`);
  const vorgaben = leseVorgaben(eingabe);
  let gelesen: EinleseErgebnis;
  try {
    gelesen = leseKontoauszug(eingabe.inhalt, vorgaben);
    if (gelesen.art !== "ok" && !vorgaben.zuordnung) {
      const profil = await db.kontoProfil.findUnique({ where: { nutzerId_signatur: { nutzerId: akteur.nutzer.id, signatur: gelesen.signatur } } });
      if (profil) {
        const f = (profil.formate ?? {}) as { datum?: Vorgaben["datum"]; betrag?: Vorgaben["betrag"] };
        gelesen = leseKontoauszug(eingabe.inhalt, { zuordnung: profil.zuordnung as Zuordnung, datum: vorgaben.datum ?? f.datum, betrag: vorgaben.betrag ?? f.betrag });
      }
    }
  } catch (fehler) {
    if (fehler instanceof CsvFehler) throw new EingabeFehler({ datei: fehler.message });
    throw fehler;
  }
  if (gelesen.art !== "ok") return gelesen;
  if (gelesen.umsaetze.length === 0) throw new EingabeFehler({ datei: "Die Datei enthält keine lesbaren Umsätze." });

  // Profil merken, wenn von Hand zugeordnet bzw. ein Format gewählt wurde
  if (vorgaben.zuordnung || vorgaben.datum || vorgaben.betrag) {
    const daten = { zuordnung: gelesen.zuordnung as Prisma.InputJsonObject, formate: gelesen.formate as unknown as Prisma.InputJsonObject };
    await db.kontoProfil.upsert({
      where: { nutzerId_signatur: { nutzerId: akteur.nutzer.id, signatur: gelesen.signatur } },
      create: { nutzerId: akteur.nutzer.id, signatur: gelesen.signatur, ...daten },
      update: daten,
    });
  }

  const umsaetze = gelesen.umsaetze;
  const grundlagen = fingerabdruckGrundlagen(umsaetze);
  const daten = umsaetze.map((u) => u.datum.getTime());
  const konto = umsaetze.find((u) => u.konto)?.konto ?? null;
  const imp = await db.kontoimport.create({
    data: {
      nutzerId: akteur.nutzer.id,
      dateiname: dateiname(eingabe.dateiname),
      dateiSha256: createHash("sha256").update(eingabe.inhalt).digest("hex"),
      kontoMaske: konto ? maskiereIban(konto) : null,
      zeilen: umsaetze.length + gelesen.fehler.length,
      vonDatum: new Date(Math.min(...daten)),
      bisDatum: new Date(Math.max(...daten)),
      fehlerhaft: gelesen.fehler.length,
    },
  });
  try {
    await begrenze(akteur, imp.id, { dateiname: imp.dateiname, zeilen: imp.zeilen });
  } catch (fehler) {
    await db.kontoimport.delete({ where: { id: imp.id } });
    throw fehler;
  }
  const herkunft = { herkunft: "kontoabgleich", importId: imp.id };
  const zahlen: ImportZahlen = { umsaetze: umsaetze.length, gebucht: 0, verknuepft: 0, bekannt: 0, pruefung: 0, uebergangen: 0, fehlerhaft: gelesen.fehler.length };

  const fps = grundlagen.map((g) => fingerabdruck(g));
  const bekannt = new Set((await db.kontoumsatz.findMany({ where: { fingerabdruck: { in: fps } }, select: { fingerabdruck: true } })).map((x) => x.fingerabdruck));
  const [ctx, regeln] = await Promise.all([ladeKontext(akteur), ladeRegeln(akteur)]);
  const gebuchteIds: string[] = [];
  const verknuepft: ImportVerknuepft[] = [];
  // Zwei gleiche Zahlungen für denselben Monat (in dieser Datei oder schon offen) werden nie von selbst verknüpft
  const mitHash = (u: (typeof umsaetze)[number]) => ({ datum: u.datum, betragCent: u.betragCent, ibanHash: u.iban ? ibanHash(u.iban) : null, gegenseite: u.gegenseite || null });
  const offene = await db.kontoumsatz.findMany({ where: { nutzerId: akteur.nutzer.id, status: "OFFEN" }, select: { datum: true, betragCent: true, ibanHash: true, gegenseite: true } });
  const konkurrenz = zaehleKonkurrenz([...umsaetze.filter((_, i) => !bekannt.has(fps[i])).map(mitHash), ...offene]);
  const reihenfolge = umsaetze.map((_, i) => i).sort((a, b) => daten[a] - daten[b] || a - b);

  for (const i of reihenfolge) {
    const roh = umsaetze[i];
    const fp = fps[i];
    if (bekannt.has(fp)) {
      zahlen.bekannt++;
      continue;
    }
    bekannt.add(fp);
    const u: ErkennUmsatz = { ...roh, ibanHash: roh.iban ? ibanHash(roh.iban) : null };
    const gegenseiteHash = roh.gegenseite ? nameHash(nameNormal(roh.gegenseite)) : null;
    const basis = { importId: imp.id, nutzerId: akteur.nutzer.id, fingerabdruck: fp, datum: roh.datum, betragCent: roh.betragCent };
    try {
      if (regelTrifft(regeln, { ibanHash: u.ibanHash, gegenseiteHash, zweck: roh.zweck })) {
        await db.kontoumsatz.create({ data: { ...basis, status: "UEBERGANGEN", erledigtAm: new Date() } });
        zahlen.uebergangen++;
        continue;
      }
      // Paket „konto2“: sofort gebucht nur, wenn am selben Ort für denselben Zeitraum nichts derselben Art gebucht ist
      // (Paket „aufteilen“: bei einer gemerkten Aufteilung gilt das je Zeile)
      const v: Vorschlag = await bewerte(akteur, u, ctx, konkurrenz(mitHash(roh)));
      if (v.eindeutig && v.vorhandene) {
        const ids = v.vorhandene;
        const um = await db
          .$transaction(async (tx) => {
            const neu = await tx.kontoumsatz.create({
              data: { ...basis, status: "VERKNUEPFT", automatisch: true, buchungIds: ids, vorschlag: gekuerzterVorschlag(v) as unknown as Prisma.InputJsonObject, erledigtAm: new Date() },
            });
            const r = await verknuepfeInTx(tx, akteur, neu, v, ids.map((buchungId) => ({ buchungId })));
            await auditEintrag(tx, akteur, "verknuepfen", "Kontoumsatz", neu.id, { art: v.art, automatisch: true, buchungen: ids, anteile: r.anteile.map((a) => a.cent), importId: imp.id });
            return neu;
          })
          .catch((fehler) => {
            // nicht (mehr) verknüpfbar → Prüfliste; ein gleichzeitiger Import desselben Umsatzes zählt unten als bekannt
            if ((fehler as { code?: string }).code === "P2002") throw fehler;
            return null;
          });
        if (um) {
          zahlen.verknuepft++;
          verknuepft.push({ id: um.id, datum: um.datum, betragCent: um.betragCent, buchungIds: ids });
          continue;
        }
        v.eindeutig = false;
      }
      if (v.sicher) {
        const gebucht = await db
          .$transaction(async (tx) => {
            const g = await bucheVorschlagInTx(tx, akteur, roh, v, herkunft);
            const um = await tx.kontoumsatz.create({
              data: {
                ...basis,
                status: "GEBUCHT",
                automatisch: true,
                buchungIds: g.buchungIds,
                vorschlag: gekuerzterVorschlag({
                  ...v,
                  ziel: { ...v.ziel, kautionsbewegungId: g.kautionsbewegungId, restschuld: g.restschuld },
                  ...(v.aufteilung && g.zeilen ? { aufteilung: { ...v.aufteilung, zeilen: g.zeilen } } : {}),
                }) as unknown as Prisma.InputJsonObject,
                wohnungId: g.wohnungId,
                ruecklageCent: g.ruecklageCent,
                erledigtAm: new Date(),
              },
            });
            // (eine Aufteilung schreibt hier ebenfalls nur neue Buchungen)
            await schreibeVolleAnteileInTx(tx, um.id, g.buchungIds);
            await auditEintrag(tx, akteur, "buchen", "Kontoumsatz", um.id, { art: v.art, automatisch: true, buchungen: g.buchungIds, ...herkunft });
            return g.buchungIds;
          })
          .catch(() => null);
        if (gebucht) {
          zahlen.gebucht++;
          gebuchteIds.push(...gebucht);
          // Paket „aufteilen“: die nächste Rate rechnet mit dem, was jetzt gebucht ist
          // Paket „konto3“: ebenso die gemeinsame Lastschrift (alle Einheiten mit erfasster Grundsteuer)
          if (v.art === "GRUNDSTEUER" || v.aufteilung?.kategorie === "GRUNDSTEUER") {
            ctx.grundsteuerGebucht = await grundsteuerGebuchtFuer([
              ...(ctx.aufteilungen ?? []).flatMap((a) => a.teile.flatMap((t) => (t.wohnungId ? [t.wohnungId] : []))),
              ...ctx.grundsteuern.map((g) => g.wohnungId),
            ]);
          }
          continue;
        }
        v.sicher = false;
      }
      await db.kontoumsatz.create({
        data: {
          ...basis,
          status: "OFFEN",
          vorschlag: v as unknown as Prisma.InputJsonObject,
          gegenseite: roh.gegenseite || null,
          verwendungszweck: roh.zweck || null,
          ibanHash: u.ibanHash,
          ibanMaske: roh.iban ? maskiereIban(roh.iban) : null,
          gegenseiteHash,
        },
      });
      zahlen.pruefung++;
    } catch (fehler) {
      // gleichzeitiger Import desselben Umsatzes: als bekannt zählen
      if ((fehler as { code?: string }).code === "P2002") {
        zahlen.bekannt++;
        continue;
      }
      throw fehler;
    }
  }
  await db.kontoimport.update({
    where: { id: imp.id },
    data: { gebucht: zahlen.gebucht, verknuepft: zahlen.verknuepft, bekannt: zahlen.bekannt, pruefung: zahlen.pruefung, uebergangen: zahlen.uebergangen },
  });
  return { art: "ok", importId: imp.id, zahlen, verknuepft, fehler: gelesen.fehler.slice(0, 50), hinweise: await vorauszahlungsHinweiseZumImport(akteur, gebuchteIds) };
}

const IMPORT_FELDER = {
  id: true,
  dateiname: true,
  kontoMaske: true,
  zeilen: true,
  vonDatum: true,
  bisDatum: true,
  gebucht: true,
  bekannt: true,
  pruefung: true,
  uebergangen: true,
  verknuepft: true,
  fehlerhaft: true,
  erstelltAm: true,
} as const;

/** Protokoll der eigenen Importe, neueste zuerst. */
export async function listeKontoimporte(akteur: Akteur, blatt?: Blatt) {
  verlangeLesen(akteur);
  const where = { nutzerId: akteur.nutzer.id };
  await zaehleFuerBlatt(blatt, () => db.kontoimport.count({ where }));
  return db.kontoimport.findMany({ where, select: IMPORT_FELDER, orderBy: [{ erstelltAm: "desc" }, { id: "asc" }], ...blattAbfrage(blatt) });
}

/**
 * Ein eigener Import mit seinen automatisch gebuchten Umsätzen und (Paket „konto3“) allen erledigten – gebucht bzw.
 * verknüpft, automatisch oder von Hand – zum Ansehen und Zurücknehmen.
 */
export async function holeKontoimport(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const imp = await db.kontoimport.findFirst({ where: { id, nutzerId: akteur.nutzer.id }, select: IMPORT_FELDER });
  if (!imp) throw new NichtGefundenFehler(IMPORT_UNBEKANNT);
  const alle = await db.kontoumsatz.findMany({
    where: { importId: id, OR: [{ automatisch: true }, { status: { in: ["GEBUCHT", "VERKNUEPFT"] } }] },
    select: { id: true, datum: true, betragCent: true, status: true, automatisch: true, vorschlag: true, buchungIds: true },
    orderBy: [{ datum: "asc" }, { id: "asc" }],
  });
  const anzeigeAlle = await zieleFuer(akteur, alle.map((a) => a.vorschlag as unknown as Vorschlag | null));
  // Paket „abgleich“: automatisch gebucht und automatisch verknüpft getrennt; dazu die Anteile je Umsatz
  const anteile = await anteileFuer(akteur, alle.map((a) => a.id));
  const erledigteMit = (f: (a: (typeof alle)[number]) => boolean) =>
    alle.flatMap((a, i) => (f(a) ? [{ ...a, vorschlag: anzeigeAlle[i].vorschlag, ziele: anzeigeAlle[i].ziele, anteile: anteile.get(a.id) ?? [] }] : []));
  // Paket „konto2“: Zahl der Umsätze mit „möglicherweise schon gebucht“, „Jahresbetrag erfasst“ bzw. „Doppelzahlung?“
  // (nur, was noch offen ist oder von Hand entschieden wurde – nicht die eindeutig verknüpften)
  const befunde: Record<Befund, number> = { monat: 0, jahresbetrag: 0, doppelzahlung: 0, gleicher_betrag: 0 };
  for (const x of await db.kontoumsatz.findMany({ where: { importId: id, NOT: { status: "VERKNUEPFT", automatisch: true } }, select: { vorschlag: true } })) {
    const b = (x.vorschlag as unknown as Vorschlag | null)?.befund;
    if (b) befunde[b]++;
  }
  const erledigt = erledigteMit((a) => a.status === "GEBUCHT" || a.status === "VERKNUEPFT");
  return {
    ...imp,
    befunde,
    // Paket „nacharbeit3“: versendete Abrechnungen, zu denen die gebuchten Vorauszahlungen (noch) nicht passen
    hinweise: await vorauszahlungsHinweiseZumImport(akteur, erledigt.flatMap((u) => u.buchungIds)),
    automatisch: erledigteMit((a) => a.automatisch && a.status !== "VERKNUEPFT"),
    /** Paket „abgleich“: beim Einlesen ohne Rückfrage verknüpft (noch nicht zurückgenommen) */
    automatischVerknuepft: erledigteMit((a) => a.automatisch && a.status === "VERKNUEPFT"),
    erledigt,
  };
}
