// Zurücknehmen bestätigter Umsätze des Kontoabgleichs (Paket „konto3“, Entscheidung des Eigentümers „Ja, für alle
// bestätigten Umsätze“): automatisch gebuchte, von Hand bestätigte, verknüpfte, aufgeteilte und „nur Restschuld
// nachgeführt“-Umsätze. Rechte wie beim Bestätigen (ab EDITOR, auch per Schreib-Key) und Recht „ändern“ an jedem Ort
// der betroffenen Buchungen; nur eigene Umsätze.
//
// Regeln:
// - Angelegt oder nur verknüpft? Der Umsatz unterscheidet das zuverlässig ohne neue Spalte: Status GEBUCHT = alle
//   Buchungen von diesem Umsatz angelegt (Bestätigen und Einlesen legen immer neu an), Status VERKNUEPFT = alle nur
//   verknüpft (vorher vorhanden), Aufteilung = je Zeile (`verknuepft`). Gelöscht werden nur angelegte Buchungen;
//   verknüpfte bleiben und sind danach wieder frei. Passt eine Aufteilung nicht zu den Buchungen des Umsatzes (ältere
//   Daten), wird abgelehnt.
// - Gesperrt (Paket „sperre“, Entscheidung des Eigentümers vom 23.12.2026, Regeln in `src/lib/buchung-sperre.ts`): Steht
//   eine angelegte Buchung in einer versendeten bzw. erledigten Nebenkostenabrechnung oder ist sie steuerlich verteilt
//   und das erste Jahr abgelaufen, wird abgelehnt – auch mit Bestätigung (wie beim Löschen einer Buchung). Der Plan
//   nennt die Sperre je Buchung (`sperre`) und insgesamt (`gesperrt`).
// - Nicht still löschen: Eine angelegte Buchung, die seitdem geändert wurde (Version > 1), einen Beleg hat, in einer
//   nicht versendeten Abrechnung oder in Hauskosten steht, im laufenden Jahr auf Jahre verteilt ist oder an einem
//   Kautions-Einbehalt hängt, wird nur nach ausdrücklicher Bestätigung (`bestaetigt`) gelöscht; die Rückfrage nennt
//   jede mit Grund.
// - Mietzahlung: Die Buchungen (Miete, Vorauszahlung, Nachzahlung) werden gelöscht; das Mietkonto rechnet seine
//   Forderungen neu (nie gespeichert). Kaution: Die erfasste Kautionsbewegung wird gelöscht (geändert → Bestätigung).
// - Darlehen: Die Restschuld wird nur zurückgesetzt, wenn dieser Umsatz den aktuellen Stand gesetzt hat (Betrag und
//   Stand unverändert) und der vorherige Stand am Umsatz vermerkt ist; sonst Hinweis „Restschuld bitte prüfen“.
//   Beispiel: 80.000,00 € (Stand 01.01.2026), Rate setzt 79.149,95 € (30.11.2026) → zurück auf 80.000,00 €.
// - Gemerkte Zuordnungen bleiben. Wurde beim Bestätigen eine Zuordnung neu angelegt, lässt sie sich mit
//   `zuordnungLoeschen` im selben Schritt löschen (Recht wie `loescheKontoZuordnung`).
// - Danach liegt der Umsatz offen in der Prüfliste (ohne die gelöschten Angaben aus der Datei) und wird neu bewertet:
//   „schon gebucht?“ mit dem bisherigen Vorschlag – frei gewordene Buchungen kommen als „verknüpfen“.

import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { formatiereDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import type { Vorschlag } from "@/lib/kontoabgleich/typen";
import { NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { ladeSicht, objektOderWohnungBedingung, undBereich, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { zieleFuer } from "@/server/kontoabgleich/anzeige";
import { mitAufteilBefund } from "@/server/kontoabgleich/aufteilen";
import { mitBefund, pruefeSchonGebucht } from "@/server/kontoabgleich/buchen";
import { ladeBuchungsSperren, sperreAbrechnungenZuBuchungen, SPERR_AUSWAHL, vermerkeHerkunftsverlust } from "./buchung-sperre";
import { loescheKautionsbewegungInTx } from "./kaution";
import { pruefe } from "./gemeinsam";

const UMSATZ_UNBEKANNT = "Diesen Umsatz gibt es nicht.";
const BUCHUNG_UNBEKANNT = "Diese Buchung gibt es nicht.";
export const MELDUNG_NICHT_BESTAETIGT = "Zurücknehmen lässt sich nur ein gebuchter bzw. verknüpfter Umsatz.";
export const MELDUNG_UNKLAR = "Bei diesem Umsatz ist nicht eindeutig vermerkt, welche Buchungen er angelegt und welche er nur verknüpft hat – bitte die Buchungen von Hand prüfen.";
export const MELDUNG_RESTSCHULD_PRUEFEN = "Restschuld bitte prüfen: Sie lässt sich nicht sicher auf den Stand vor diesem Umsatz zurücksetzen.";

export const zuruecknehmenSchema = z.object({
  /** ausdrücklich bestätigt: auch geänderte Buchungen bzw. eine geänderte Kautionsbewegung löschen */
  bestaetigt: z.boolean().nullish(),
  /** die beim Bestätigen neu gemerkte Zuordnung mit löschen */
  zuordnungLoeschen: z.boolean().nullish(),
});

export interface PlanBuchung {
  id: string;
  datum: Date;
  betragCent: number;
  kategorie: string;
  /** Kategorie und Ort (nur im Bereich) */
  text: string;
  href: string | null;
  /** Gründe, warum das Löschen bestätigt werden muss (leer = unverändert) */
  gruende: string[];
  /** Paket „sperre“: Grund und Weg, wenn die Buchung nicht gelöscht werden darf (nur bei `loeschen`) */
  sperre: string | null;
}

export interface ZuruecknehmPlan {
  id: string;
  status: string;
  art: Vorschlag["art"] | null;
  /** von diesem Umsatz angelegt → werden gelöscht */
  loeschen: PlanBuchung[];
  /** vorher vorhanden, nur verknüpft → bleiben und werden wieder frei */
  loesen: PlanBuchung[];
  /** angelegte Buchungen, die es schon nicht mehr gibt */
  fehlen: number;
  kaution: { id: string; betragCent: number; gruende: string[] } | null;
  restschuld: { art: "zuruecksetzen"; cent: number | null; stand: string | null } | { art: "pruefen" } | null;
  /** beim Bestätigen neu angelegte, noch vorhandene Zuordnung (löschen wird angeboten) */
  zuordnung: { id: string } | null;
  /** ausdrückliche Bestätigung nötig */
  bestaetigen: boolean;
  /** Paket „sperre“: mindestens eine angelegte Buchung ist gesperrt → Zurücknehmen geht nicht */
  gesperrt: boolean;
}

type Umsatz = NonNullable<Awaited<ReturnType<typeof db.kontoumsatz.findFirst>>>;

async function ladeEigenen(akteur: Akteur, id: string): Promise<Umsatz> {
  const u = await db.kontoumsatz.findFirst({ where: { id, nutzerId: akteur.nutzer.id } });
  if (!u) throw new NichtGefundenFehler(UMSATZ_UNBEKANNT);
  return u;
}

/** Welche Buchungen hat der Umsatz angelegt, welche nur verknüpft? (siehe Dateikopf) */
function angelegtUndVerknuepft(u: { status: string; buchungIds: string[]; vorschlag: unknown }): { angelegt: string[]; verknuepft: string[] } {
  const v = u.vorschlag as Vorschlag | null;
  if (u.status !== "GEBUCHT" && u.status !== "VERKNUEPFT") throw new RegelFehler(MELDUNG_NICHT_BESTAETIGT);
  if (v?.art === "AUFTEILUNG") {
    const zeilen = v.aufteilung?.zeilen ?? [];
    const angelegt = zeilen.filter((z) => !z.verknuepft).flatMap((z) => z.buchungIds ?? []);
    const verknuepft = zeilen.filter((z) => z.verknuepft).flatMap((z) => z.buchungIds ?? []);
    const alle = new Set([...angelegt, ...verknuepft]);
    if (zeilen.some((z) => !z.buchungIds) || alle.size !== u.buchungIds.length || u.buchungIds.some((b) => !alle.has(b))) throw new RegelFehler(MELDUNG_UNKLAR);
    return { angelegt, verknuepft };
  }
  return u.status === "GEBUCHT" ? { angelegt: [...u.buchungIds], verknuepft: [] } : { angelegt: [], verknuepft: [...u.buchungIds] };
}

const tag = (d: Date) => d.toISOString().slice(0, 10);

/** Gründe für die Rückfrage und Sperren (Paket „sperre“) der angelegten Buchungen. */
async function buchungsGruende(tx: Tx | typeof db, akteur: Akteur, ids: string[]) {
  if (ids.length === 0) return { gruende: new Map<string, string[]>(), sperren: new Map<string, string>() };
  const bs = await tx.buchung.findMany({ where: { id: { in: ids } }, select: { ...SPERR_AUSWAHL, version: true, dokumentId: true } });
  const gesperrt = await ladeBuchungsSperren(tx, akteur, bs);
  const posten = await tx.abrechnungsposten.findMany({ where: { buchungId: { in: ids } }, select: { buchungId: true } });
  const hk = await tx.hauskostenposten.findMany({ where: { buchungId: { in: ids } }, select: { buchungId: true } });
  const kb = await tx.kautionsbewegung.findMany({ where: { buchungId: { in: ids } }, select: { buchungId: true } });
  const aus = new Map<string, string[]>();
  const sperren = new Map<string, string>();
  for (const b of bs) {
    const g: string[] = [];
    const sperre = gesperrt.get(b.id);
    if (sperre) sperren.set(b.id, sperre.meldung);
    if (b.version > 1) g.push("seitdem geändert");
    if (b.dokumentId) g.push("hat einen Beleg");
    if (b.verteilungJahre && sperre?.grund !== "verteilung") g.push(`steuerlich auf ${b.verteilungJahre} Jahre verteilt`);
    // versendete bzw. erledigte Nebenkostenabrechnung → Sperre; sonst (Entwurf, Hausgeld) nur Rückfrage
    if (sperre?.grund !== "abrechnung" && posten.some((x) => x.buchungId === b.id)) g.push("steht in einer Abrechnung");
    if (sperre?.grund !== "abrechnung" && hk.some((x) => x.buchungId === b.id)) g.push("steht in den Hauskosten");
    if (kb.some((x) => x.buchungId === b.id)) g.push("gehört zu einem Kautions-Einbehalt");
    aus.set(b.id, g);
  }
  return { gruende: aus, sperren };
}

async function plane(akteur: Akteur, u: Umsatz): Promise<ZuruecknehmPlan> {
  const v = u.vorschlag as unknown as Vorschlag | null;
  const { angelegt, verknuepft } = angelegtUndVerknuepft(u);
  const roh = await db.buchung.findMany({
    where: { id: { in: [...angelegt, ...verknuepft] } },
    select: { id: true, datum: true, betragCent: true, kategorie: true, wohnungId: true, wohnobjektId: true },
    orderBy: [{ datum: "asc" }, { id: "asc" }],
  });
  // Recht „ändern“ an jedem Ort (auch bei nur verknüpften: nichts über fremde Buchungen verraten)
  for (const b of roh) await verlangeOrt(akteur, b, "aendern", BUCHUNG_UNBEKANNT);
  const { gruende, sperren } = await buchungsGruende(db, akteur, angelegt);
  const anzeige = await zieleFuer(
    akteur,
    roh.map((b): Vorschlag => ({ art: "BUCHUNG", sicher: false, gruende: [], ziel: b.wohnungId ? { wohnungId: b.wohnungId } : { wohnobjektId: b.wohnobjektId ?? undefined }, vorhandene: [b.id] })),
  );
  const eintrag = (b: (typeof roh)[number], i: number): PlanBuchung => {
    const z = anzeige[i].ziele;
    const ort = z.wohnung ?? z.wohnobjekt;
    const verweis = z.vorhandene[0];
    return {
      id: b.id,
      datum: b.datum,
      betragCent: b.betragCent,
      kategorie: b.kategorie,
      text: [verweis?.text ?? b.kategorie, ort?.text].filter(Boolean).join(" · "),
      href: verweis?.href ?? null,
      gruende: gruende.get(b.id) ?? [],
      sperre: sperren.get(b.id) ?? null,
    };
  };
  const liste = roh.map(eintrag);
  const loeschen = liste.filter((b) => angelegt.includes(b.id));
  const loesen = liste.filter((b) => verknuepft.includes(b.id)).map((b) => ({ ...b, sperre: null }));

  let kaution: ZuruecknehmPlan["kaution"] = null;
  const kbId = v?.ziel.kautionsbewegungId;
  if (kbId) {
    const kb = await db.kautionsbewegung.findUnique({ where: { id: kbId }, select: { id: true, mietverhaeltnisId: true, betragCent: true, version: true } });
    if (kb) {
      await verlangeOrt(akteur, { mietverhaeltnisId: kb.mietverhaeltnisId }, "aendern", "Diese Kautionsbewegung gibt es nicht.");
      kaution = { id: kb.id, betragCent: kb.betragCent, gruende: kb.version > 1 ? ["seitdem geändert"] : [] };
    }
  }

  let restschuld: ZuruecknehmPlan["restschuld"] = null;
  if (v?.art === "DARLEHEN" && v.ziel.darlehenId && v.ziel.restschuld !== "unveraendert" && (v.ziel.restschuld || v.ziel.saldoCent !== undefined)) {
    const g = v.ziel.restschuld;
    const d = await db.darlehen.findUnique({ where: { id: v.ziel.darlehenId }, select: { id: true, wohnobjektId: true, wohnungId: true, restschuldCent: true, restschuldStand: true } });
    if (d) {
      await verlangeOrt(akteur, d, "aendern", "Dieses Darlehen gibt es nicht.");
      const unveraendert = !!g && d.restschuldCent === g.cent && !!d.restschuldStand && tag(d.restschuldStand) === g.stand;
      restschuld = g && unveraendert ? { art: "zuruecksetzen", cent: g.vorherCent, stand: g.vorherStand } : { art: "pruefen" };
    }
  }

  let zuordnung: ZuruecknehmPlan["zuordnung"] = null;
  if (v?.ziel.gemerktZuordnungId && v.ziel.gemerktNeu) {
    const s = await ladeSicht(akteur);
    const z = await db.kontoZuordnung.findFirst({ where: undBereich({ id: v.ziel.gemerktZuordnungId }, objektOderWohnungBedingung(s, "aendern")), select: { id: true } });
    if (z) zuordnung = { id: z.id };
  }

  return {
    id: u.id,
    status: u.status,
    art: v?.art ?? null,
    loeschen,
    loesen,
    fehlen: angelegt.length - loeschen.length,
    kaution,
    restschuld,
    zuordnung,
    bestaetigen: loeschen.some((b) => b.gruende.length > 0) || (kaution?.gruende.length ?? 0) > 0,
    gesperrt: loeschen.some((b) => b.sperre !== null),
  };
}

/** Was Zurücknehmen löschen, lösen bzw. zurücksetzen würde (schreibt nichts; für die Rückfrage). */
export async function planeKontoumsatzZuruecknehmen(akteur: Akteur, id: string): Promise<ZuruecknehmPlan> {
  verlangeSchreiben(akteur);
  return plane(akteur, await ladeEigenen(akteur, id));
}

/** Paket „sperre“: Text der Ablehnung (nennt jede gesperrte Buchung mit Grund und Weg). */
function sperrText(p: ZuruecknehmPlan): string {
  const teile = p.loeschen.filter((b) => b.sperre).map((b) => `${formatiereDatum(b.datum)} ${b.text} ${euroText(b.betragCent)}: ${b.sperre}`);
  return `Zurücknehmen geht nicht – ${teile.length === 1 ? "eine angelegte Buchung ist" : "angelegte Buchungen sind"} gesperrt. ${teile.join(" ")}`;
}

/** Text der Rückfrage bzw. der Ablehnung ohne Bestätigung (nennt jede betroffene Buchung). */
function bestaetigungsText(p: ZuruecknehmPlan): string {
  const teile = p.loeschen.filter((b) => b.gruende.length > 0).map((b) => `${formatiereDatum(b.datum)} ${b.text} ${euroText(b.betragCent)} (${b.gruende.join(", ")})`);
  if (p.kaution && p.kaution.gruende.length > 0) teile.push(`Kautionsbewegung ${euroText(p.kaution.betragCent)} (${p.kaution.gruende.join(", ")})`);
  return `Bitte ausdrücklich bestätigen – folgende Einträge würden gelöscht: ${teile.join("; ")}.`;
}

export interface ZuruecknehmErgebnis {
  geloescht: number;
  geloest: number;
  hinweise: string[];
  zuordnungGeloescht: boolean;
}

/** Nimmt einen bestätigten Umsatz zurück (siehe Dateikopf). */
export async function nimmKontoumsatzZurueck(akteur: Akteur, id: string, eingabe?: unknown): Promise<ZuruecknehmErgebnis> {
  // Entscheidung des Eigentümers vom 23.12.2026: Zurücknehmen löscht Buchungen und folgt deshalb der Regel fürs Löschen –
  // ab Bearbeiter und nur in der Web-Oberfläche, nie über REST oder MCP (dort nur `nurPruefen`).
  verlangeUnterangabeLoeschen(akteur);
  const e = pruefe(zuruecknehmenSchema, eingabe ?? {});
  const u = await ladeEigenen(akteur, id);
  const p = await plane(akteur, u);
  if (p.gesperrt) throw new RegelFehler(sperrText(p));
  if (p.bestaetigen && e.bestaetigt !== true) throw new RegelFehler(bestaetigungsText(p));
  const v = u.vorschlag as unknown as Vorschlag | null;
  const herkunft = { herkunft: "kontoabgleich", importId: u.importId };
  const hinweise: string[] = [];
  const ergebnis = await db.$transaction(async (tx) => {
    const { count } = await tx.kontoumsatz.updateMany({ where: { id, status: u.status, erledigtAm: u.erledigtAm }, data: { status: "OFFEN", automatisch: false, erledigtAm: null } });
    if (count !== 1) throw new RegelFehler("Dieser Umsatz wurde inzwischen geändert bzw. schon zurückgenommen. Bitte neu laden.");
    // Stand der Buchungen in derselben Transaktion erneut prüfen (gleichzeitige Änderung)
    const abrechnungen = await sperreAbrechnungenZuBuchungen(tx, p.loeschen.map((b) => b.id));
    const jetzt = await buchungsGruende(tx, akteur, p.loeschen.map((b) => b.id));
    if (jetzt.sperren.size > 0) throw new RegelFehler("Eine Buchung ist inzwischen gesperrt (Abrechnung versendet bzw. Verteilung). Bitte neu laden.");
    if (e.bestaetigt !== true && [...jetzt.gruende.values()].some((g) => g.length > 0)) throw new RegelFehler("Eine Buchung wurde inzwischen geändert. Bitte neu laden.");
    if (p.kaution) await loescheKautionsbewegungInTx(tx, akteur, p.kaution.id, herkunft);
    for (const b of p.loeschen) {
      const alt = await tx.buchung.findUnique({ where: { id: b.id } });
      if (!alt) continue;
      await tx.buchung.delete({ where: { id: b.id } });
      await auditEintrag(tx, akteur, "loeschen", "Buchung", b.id, {
        ...(alt.wohnungId ? { wohnungId: alt.wohnungId } : { wohnobjektId: alt.wohnobjektId }),
        kategorie: alt.kategorie,
        betragCent: alt.betragCent,
        ...herkunft,
      });
    }
    await vermerkeHerkunftsverlust(tx, abrechnungen);
    const gesetzt = typeof v?.ziel.restschuld === "object" ? v.ziel.restschuld : null;
    if (p.restschuld?.art === "zuruecksetzen" && v?.ziel.darlehenId && gesetzt) {
      // nur, wenn der Stand in dieser Transaktion noch der von diesem Umsatz gesetzte ist
      const { count: n } = await tx.darlehen.updateMany({
        where: { id: v.ziel.darlehenId, restschuldCent: gesetzt.cent, restschuldStand: new Date(`${gesetzt.stand}T00:00:00Z`) },
        data: { restschuldCent: p.restschuld.cent, restschuldStand: p.restschuld.stand ? new Date(`${p.restschuld.stand}T00:00:00Z`) : null, version: { increment: 1 } },
      });
      if (n !== 1) throw new RegelFehler("Die Restschuld wurde inzwischen geändert. Bitte neu laden.");
      await auditEintrag(tx, akteur, "aendern", "Darlehen", v.ziel.darlehenId, { felder: ["restschuldCent", "restschuldStand"], restschuldCent: p.restschuld.cent, zurueckgenommen: id, ...herkunft });
      hinweise.push(
        p.restschuld.cent === null ? "Restschuld auf „nicht erfasst“ zurückgesetzt." : `Restschuld auf ${euroText(p.restschuld.cent)}${p.restschuld.stand ? ` (Stand ${formatiereDatum(new Date(`${p.restschuld.stand}T00:00:00Z`))})` : ""} zurückgesetzt.`,
      );
    } else if (p.restschuld?.art === "pruefen") {
      hinweise.push(MELDUNG_RESTSCHULD_PRUEFEN);
    }
    let zuordnungGeloescht = false;
    if (e.zuordnungLoeschen === true && p.zuordnung) {
      const z = await tx.kontoZuordnung.findUnique({ where: { id: p.zuordnung.id }, select: { id: true, art: true, wohnobjektId: true, wohnungId: true } });
      if (z) {
        await verlangeOrt(akteur, z, "aendern", "Diese Zuordnung gibt es nicht.");
        for (const t of await tx.kontoZuordnungTeil.findMany({ where: { zuordnungId: z.id }, select: { wohnobjektId: true, wohnungId: true } })) {
          await verlangeOrt(akteur, t, "aendern", "Diese Zuordnung gibt es nicht.");
        }
        await tx.kontoZuordnung.delete({ where: { id: z.id } });
        await auditEintrag(tx, akteur, "loeschen", "KontoZuordnung", z.id, { art: z.art, ...(z.wohnungId ? { wohnungId: z.wohnungId } : { wohnobjektId: z.wohnobjektId }), zurueckgenommen: id });
        zuordnungGeloescht = true;
      }
    }
    await tx.kontoumsatz.update({
      where: { id },
      data: { buchungIds: [], wohnungId: null, ruecklageCent: null, vorschlag: offenerVorschlag(v) as unknown as Prisma.InputJsonObject },
    });
    await auditEintrag(tx, akteur, "zuruecknehmen", "Kontoumsatz", id, {
      status: u.status,
      geloescht: p.loeschen.map((b) => b.id),
      geloest: p.loesen.map((b) => b.id),
      ...(p.kaution ? { kautionsbewegung: p.kaution.id } : {}),
      ...(p.restschuld ? { restschuld: p.restschuld.art } : {}),
      ...(e.bestaetigt && p.bestaetigen ? { bestaetigt: true } : {}),
      zuordnungGeloescht,
      ...herkunft,
    });
    return { geloescht: p.loeschen.length, geloest: p.loesen.length, hinweise, zuordnungGeloescht };
  });
  await bewerteZurueckgenommenNeu(id);
  return ergebnis;
}

/** Vorschlag nach dem Zurücknehmen: ohne Buchungen, Restschuld- und Merk-Vermerke; nie sicher. */
function offenerVorschlag(v: Vorschlag | null): Vorschlag {
  if (!v) return { art: "UNBEKANNT", sicher: false, ziel: {}, gruende: [{ code: "zurueckgenommen" }] };
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { kautionsbewegungId, restschuld, gemerktZuordnungId, gemerktNeu, ...ziel } = v.ziel;
  const aufteilung = v.aufteilung
    ? { ...v.aufteilung, zeilen: v.aufteilung.zeilen?.map((z) => ({ ...(z.wohnungId ? { wohnungId: z.wohnungId } : { wohnobjektId: z.wohnobjektId }), betragCent: z.betragCent })) ?? null }
    : undefined;
  return { art: v.art, sicher: false, ziel, gruende: [{ code: "zurueckgenommen" }], ...(aufteilung ? { aufteilung } : {}) };
}

/** Neu bewerten: „schon gebucht?“ mit dem bisherigen Vorschlag (frei gewordene Buchungen kommen zum Verknüpfen). */
async function bewerteZurueckgenommenNeu(id: string): Promise<void> {
  const u = await db.kontoumsatz.findUnique({ where: { id }, select: { datum: true, betragCent: true, status: true, vorschlag: true } });
  if (!u || u.status !== "OFFEN" || !u.vorschlag) return;
  const v = u.vorschlag as unknown as Vorschlag;
  let neu = v.art === "AUFTEILUNG" ? await mitAufteilBefund(u, v) : mitBefund(v, await pruefeSchonGebucht(u, v), u.datum);
  neu = { ...neu, gruende: [{ code: "zurueckgenommen" }, ...neu.gruende.filter((g) => g.code !== "zurueckgenommen")] };
  await db.kontoumsatz.updateMany({ where: { id, status: "OFFEN" }, data: { vorschlag: neu as unknown as Prisma.InputJsonObject } });
}
