// Prüfliste des Kontoabgleichs (Paket „konto“): offene Vorschläge der Person ansehen, buchen (einzeln oder
// gesammelt), mit vorhandener Buchung verknüpfen, anders zuordnen, nicht buchen (auf Wunsch als Regel) und
// automatische Buchungen zurücknehmen. Rechte wie Buchungen (ab EDITOR, auch per Schreib-Key; Zurücknehmen löscht
// Buchungen und geht deshalb nur über die Web-Sitzung). Nur eigene Umsätze; fremde gelten als nicht vorhanden.
//
// Nach der Erledigung bleiben nur Fingerabdruck, Datum, Betrag, Status, Buchungen und (Hausgeld) Einheit und
// Rücklagenanteil; Gegenseite, Verwendungszweck und IBAN werden im selben Schritt gelöscht.

import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { BUCHUNGS_KATEGORIEN } from "@/lib/finanzen";
import { erkenne } from "@/lib/kontoabgleich/erkenner";
import { VORSCHLAG_ARTEN, type Vorschlag, type VorschlagArt, type Ziel } from "@/lib/kontoabgleich/typen";
import { schluesselNormal } from "@/lib/kontoabgleich/muster";
import { NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { zieleFuer } from "@/server/kontoabgleich/anzeige";
import { bucheVorschlagInTx, fuehreRestschuldNachInTx, pruefeSchonGebucht } from "@/server/kontoabgleich/buchen";
import { loescheKautionsbewegungInTx } from "./kaution";
import { ladeKontext } from "@/server/kontoabgleich/kontext";
import { merkeZuordnungInTx } from "@/server/kontoabgleich/merken";
import { regelTrifft } from "@/server/kontoabgleich/regeln";
import { gekuerzterVorschlag } from "@/server/kontoabgleich/speichern";
import { blattAbfrage, zaehleFuerBlatt, type Blatt } from "./blatt";
import { pruefe } from "./gemeinsam";
import { euroOpt, optText } from "./schemata";

export const UMSATZ_UNBEKANNT = "Diesen Umsatz gibt es nicht.";
export const MELDUNG_ERLEDIGT = "Dieser Umsatz ist schon erledigt.";

/** Felder, die nach der Erledigung gelöscht werden. */
const INHALT_LEER = { gegenseite: null, verwendungszweck: null, ibanHash: null, ibanMaske: null, gegenseiteHash: null } as const;

async function ladeEigenen(akteur: Akteur, id: string) {
  const u = await db.kontoumsatz.findFirst({ where: { id, nutzerId: akteur.nutzer.id } });
  if (!u) throw new NichtGefundenFehler(UMSATZ_UNBEKANNT);
  return u;
}

// ---------------------------------------------------------------------------
// Liste
// ---------------------------------------------------------------------------

export interface PruefFilter {
  art?: VorschlagArt;
  importId?: string;
}

/** Offene Vorschläge der Person (älteste zuerst). */
export async function listeKontoVorschlaege(akteur: Akteur, f: PruefFilter = {}, blatt?: Blatt) {
  verlangeLesen(akteur);
  const where: Prisma.KontoumsatzWhereInput = {
    nutzerId: akteur.nutzer.id,
    status: "OFFEN",
    ...(f.importId ? { importId: f.importId } : {}),
    ...(f.art ? { vorschlag: { path: ["art"], equals: f.art } } : {}),
  };
  await zaehleFuerBlatt(blatt, () => db.kontoumsatz.count({ where }));
  const liste = await db.kontoumsatz.findMany({
    where,
    select: { id: true, importId: true, datum: true, betragCent: true, gegenseite: true, verwendungszweck: true, ibanMaske: true, vorschlag: true, erstelltAm: true },
    orderBy: [{ datum: "asc" }, { id: "asc" }],
    ...blattAbfrage(blatt),
  });
  const leer: Vorschlag = { art: "UNBEKANNT", sicher: false, ziel: {}, gruende: [] };
  const anzeige = await zieleFuer(akteur, liste.map((u) => (u.vorschlag ?? leer) as unknown as Vorschlag));
  return liste.map((u, i) => ({ ...u, vorschlag: anzeige[i].vorschlag ?? leer, ziele: anzeige[i].ziele }));
}

/** Ein eigener Umsatz (offen oder erledigt) mit Anzeige der Ziele im Bereich. */
export async function holeKontoumsatz(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const u = await db.kontoumsatz.findFirst({
    where: { id, nutzerId: akteur.nutzer.id },
    select: { id: true, importId: true, datum: true, betragCent: true, status: true, automatisch: true, gegenseite: true, verwendungszweck: true, ibanMaske: true, vorschlag: true, buchungIds: true, erstelltAm: true },
  });
  if (!u) throw new NichtGefundenFehler(UMSATZ_UNBEKANNT);
  const [anzeige] = await zieleFuer(akteur, [u.vorschlag as unknown as Vorschlag | null]);
  return { ...u, vorschlag: anzeige.vorschlag, ziele: anzeige.ziele };
}

// ---------------------------------------------------------------------------
// Buchen
// ---------------------------------------------------------------------------

const BUCHBAR = VORSCHLAG_ARTEN.filter((a) => a !== "KAUTION_WEITERLEITUNG" && a !== "OHNE_BEZUG" && a !== "UNBEKANNT") as [VorschlagArt, ...VorschlagArt[]];

/** Andere Zuordnung: Art und Ziel; Beträge in Euro (Aufteilung). Fehlende Zahlen kommen aus dem Vorschlag. */
export const zuordnungSchema = z.object({
  art: z.enum(BUCHBAR, { error: "Bitte die Art der Buchung wählen." }),
  mietverhaeltnisId: optText(50),
  darlehenId: optText(50),
  wohnungId: optText(50),
  wohnobjektId: optText(50),
  kategorie: z.enum(BUCHUNGS_KATEGORIEN).nullish().or(z.literal("").transform(() => null)),
  zins: euroOpt(),
  tilgung: euroOpt(),
  nachzahlung: euroOpt(),
  vertragsnummer: optText(50),
  kassenzeichen: optText(50),
});

export const bestaetigenSchema = z.object({
  zuordnung: zuordnungSchema.nullish(),
  merken: z.boolean().nullish(),
  /** Paket „konto2“: „möglicherweise schon gebucht“ geprüft – trotzdem buchen */
  trotzdem: z.boolean().nullish(),
});

export const MELDUNG_SCHON_GEBUCHT =
  "Möglicherweise schon gebucht (Buchung derselben Art im selben Monat, Jahresbetrag erfasst bzw. Monat schon bezahlt). Bitte verknüpfen oder nach Prüfung „trotzdem buchen“ bestätigen.";

function zielAus(alt: Vorschlag, betragCent: number, w: z.output<typeof zuordnungSchema>): Vorschlag {
  const b = alt.ziel;
  const ziel: Ziel = {
    // Zahlen aus dem Verwendungszweck bleiben
    zinsCent: b.zinsCent,
    tilgungCent: b.tilgungCent,
    saldoCent: b.saldoCent,
    ruecklageCent: b.ruecklageCent,
    hausgeldCent: b.hausgeldCent,
    vertragsnummer: w.vertragsnummer ? schluesselNormal(w.vertragsnummer) : b.vertragsnummer,
    kassenzeichen: w.kassenzeichen ? schluesselNormal(w.kassenzeichen) : b.kassenzeichen,
    jahr: b.jahr,
    monat: b.monat,
    mieteCent: b.mieteCent,
    nachzahlungCent: b.nachzahlungCent,
    kategorie: w.kategorie ?? b.kategorie,
    mietverhaeltnisId: w.mietverhaeltnisId ?? undefined,
    darlehenId: w.darlehenId ?? undefined,
    wohnungId: w.wohnungId ?? undefined,
    wohnobjektId: w.wohnobjektId ?? undefined,
  };
  if (w.zins !== null) ziel.zinsCent = w.zins;
  if (w.tilgung !== null) ziel.tilgungCent = w.tilgung;
  if (w.art === "MIETE_MIT_NACHZAHLUNG" && w.nachzahlung !== null) {
    ziel.nachzahlungCent = w.nachzahlung;
    ziel.mieteCent = betragCent - w.nachzahlung;
  }
  if (w.art !== "HAUSGELD") ziel.ruecklageCent = undefined;
  return { art: w.art, sicher: false, ziel, gruende: alt.gruende };
}

export interface BuchErgebnis {
  buchungIds: string[];
  hinweise: string[];
  gemerkt: boolean;
}

/**
 * Bucht einen offenen Vorschlag (bzw. mit `zuordnung` eine andere Zuordnung); `merken` merkt die Zuordnung (IBAN →
 * Mietverhältnis usw.). Ein Umsatz wird höchstens einmal gebucht (Status-Wechsel in derselben Transaktion).
 */
export async function bestaetigeKontoVorschlag(akteur: Akteur, id: string, eingabe: unknown): Promise<BuchErgebnis> {
  verlangeSchreiben(akteur);
  const e = pruefe(bestaetigenSchema, eingabe ?? {});
  const u = await ladeEigenen(akteur, id);
  if (u.status !== "OFFEN") throw new RegelFehler(MELDUNG_ERLEDIGT);
  const alt = u.vorschlag as unknown as Vorschlag;
  const v = e.zuordnung ? zielAus(alt, u.betragCent, e.zuordnung) : alt;
  // Paket „konto2“: vor dem Buchen frisch prüfen, ob es schon gebucht ist; dann nur mit ausdrücklicher Bestätigung
  const schon = await pruefeSchonGebucht(u, v);
  if (schon?.befund && e.trotzdem !== true) throw new RegelFehler(MELDUNG_SCHON_GEBUCHT);
  const herkunft = { herkunft: "kontoabgleich", importId: u.importId };
  const ergebnis = await db.$transaction(async (tx) => {
    const { count } = await tx.kontoumsatz.updateMany({ where: { id, status: "OFFEN" }, data: { status: "GEBUCHT", erledigtAm: new Date() } });
    if (count !== 1) throw new RegelFehler(MELDUNG_ERLEDIGT);
    const g = await bucheVorschlagInTx(tx, akteur, u, v, herkunft);
    const gemerkt = e.merken ? (await merkeZuordnungInTx(tx, akteur, v, u)) !== null : false;
    await tx.kontoumsatz.update({
      where: { id },
      data: {
        ...INHALT_LEER,
        buchungIds: g.buchungIds,
        vorschlag: gekuerzterVorschlag({ ...v, ziel: { ...v.ziel, kautionsbewegungId: g.kautionsbewegungId } }) as unknown as Prisma.InputJsonObject,
        wohnungId: g.wohnungId,
        ruecklageCent: g.ruecklageCent,
      },
    });
    await auditEintrag(tx, akteur, "buchen", "Kontoumsatz", id, { art: v.art, buchungen: g.buchungIds, gemerkt, ...(schon?.befund ? { trotzdem: schon.befund } : {}), ...herkunft });
    return { buchungIds: g.buchungIds, hinweise: g.hinweise, gemerkt };
  });
  if (ergebnis.gemerkt) await bewerteOffeneNeu(akteur);
  return ergebnis;
}

/** Bucht mehrere offene Vorschläge nacheinander (je eine Transaktion); Fehler einzelner Umsätze werden gemeldet. */
export async function bestaetigeKontoVorschlaege(akteur: Akteur, ids: unknown, merken: unknown) {
  verlangeSchreiben(akteur);
  const liste = pruefe(z.array(z.string().min(1).max(50)).min(1, "Bitte Umsätze wählen.").max(200, "Höchstens 200 auf einmal."), ids);
  const ergebnisse: { id: string; ok: boolean; meldung?: string }[] = [];
  for (const id of liste) {
    try {
      await bestaetigeKontoVorschlag(akteur, id, { merken: merken === true });
      ergebnisse.push({ id, ok: true });
    } catch (fehler) {
      ergebnisse.push({ id, ok: false, meldung: fehler instanceof Error ? fehler.message : "Fehler" });
    }
  }
  return ergebnisse;
}

/** Verknüpft einen offenen Umsatz mit den vorhandenen Buchungen des Vorschlags (bucht nichts neu). */
export async function verknuepfeKontoumsatz(akteur: Akteur, id: string, eingabe: unknown): Promise<BuchErgebnis> {
  verlangeSchreiben(akteur);
  const e = pruefe(z.object({ merken: z.boolean().nullish() }), eingabe ?? {});
  const u = await ladeEigenen(akteur, id);
  if (u.status !== "OFFEN") throw new RegelFehler(MELDUNG_ERLEDIGT);
  const v = u.vorschlag as unknown as Vorschlag;
  const ids = v.vorhandene ?? [];
  if (ids.length === 0) throw new RegelFehler("Zu diesem Umsatz gibt es keine passende vorhandene Buchung.");
  const ergebnis = await db.$transaction(async (tx) => {
    const buchungen = await tx.buchung.findMany({ where: { id: { in: ids } }, select: { id: true, wohnobjektId: true, wohnungId: true, kategorie: true } });
    if (buchungen.length !== ids.length) throw new RegelFehler("Die vorhandene Buchung gibt es nicht mehr.");
    for (const b of buchungen) await verlangeOrt(akteur, b, "aendern", "Diese Buchung gibt es nicht.");
    const schon = await tx.kontoumsatz.count({ where: { buchungIds: { hasSome: ids } } });
    if (schon > 0) throw new RegelFehler("Diese Buchung ist schon mit einem anderen Umsatz verknüpft.");
    const { count } = await tx.kontoumsatz.updateMany({ where: { id, status: "OFFEN" }, data: { status: "VERKNUEPFT", erledigtAm: new Date() } });
    if (count !== 1) throw new RegelFehler(MELDUNG_ERLEDIGT);
    const gemerkt = e.merken ? (await merkeZuordnungInTx(tx, akteur, v, u)) !== null : false;
    const hausgeld = v.art === "HAUSGELD" && v.ziel.wohnungId && buchungen.every((b) => b.kategorie === "HAUSGELD");
    await tx.kontoumsatz.update({
      where: { id },
      data: {
        ...INHALT_LEER,
        buchungIds: ids,
        vorschlag: gekuerzterVorschlag(v) as unknown as Prisma.InputJsonObject,
        wohnungId: hausgeld ? v.ziel.wohnungId! : null,
        ruecklageCent: hausgeld ? (v.ziel.ruecklageCent ?? null) : null,
      },
    });
    // Paket „konto2“: Darlehensrate verknüpft → Restschuld trotzdem nachführen
    const hinweise: string[] = [];
    if (v.art === "DARLEHEN" && v.ziel.darlehenId) {
      const h = await fuehreRestschuldNachInTx(tx, akteur, v.ziel.darlehenId, v.ziel.saldoCent, u.datum, { herkunft: "kontoabgleich", importId: u.importId });
      if (h) hinweise.push(h);
    }
    await auditEintrag(tx, akteur, "verknuepfen", "Kontoumsatz", id, { art: v.art, buchungen: ids, gemerkt, importId: u.importId });
    return { buchungIds: ids, hinweise, gemerkt };
  });
  if (ergebnis.gemerkt) await bewerteOffeneNeu(akteur);
  return ergebnis;
}

// ---------------------------------------------------------------------------
// Nicht buchen
// ---------------------------------------------------------------------------

export const uebergehenSchema = z.object({
  regel: z.enum(["GEGENSEITE", "IBAN", "STICHWORT"]).nullish().or(z.literal("").transform(() => null)),
  stichwort: optText(60),
});

/** Markiert einen offenen Umsatz als „nicht buchen“; auf Wunsch als Regel für künftige Importe. */
export async function uebergeheKontoumsatz(akteur: Akteur, id: string, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const e = pruefe(uebergehenSchema, eingabe ?? {});
  const u = await ladeEigenen(akteur, id);
  if (u.status !== "OFFEN") throw new RegelFehler(MELDUNG_ERLEDIGT);
  let regel: { art: "GEGENSEITE" | "IBAN" | "STICHWORT"; wertHash: string | null; stichwort: string | null; anzeige: string } | null = null;
  if (e.regel === "IBAN") {
    if (!u.ibanHash) throw new RegelFehler("Dieser Umsatz hat keine IBAN der Gegenseite.");
    regel = { art: "IBAN", wertHash: u.ibanHash, stichwort: null, anzeige: `IBAN ${u.ibanMaske ?? ""}`.trim() };
  } else if (e.regel === "GEGENSEITE") {
    if (!u.gegenseiteHash || !u.gegenseite) throw new RegelFehler("Dieser Umsatz nennt keine Gegenseite.");
    regel = { art: "GEGENSEITE", wertHash: u.gegenseiteHash, stichwort: null, anzeige: `Gegenseite ${u.gegenseite.slice(0, 2)}…` };
  } else if (e.regel === "STICHWORT") {
    const w = e.stichwort?.trim() ?? "";
    if (w.replace(/[^\p{L}\p{N}]/gu, "").length < 3) throw new RegelFehler("Das Stichwort braucht mindestens drei Buchstaben oder Ziffern.");
    regel = { art: "STICHWORT", wertHash: null, stichwort: w, anzeige: `Stichwort „${w}“` };
  }
  await db.$transaction(async (tx) => {
    const { count } = await tx.kontoumsatz.updateMany({
      where: { id, status: "OFFEN" },
      data: { ...INHALT_LEER, status: "UEBERGANGEN", vorschlag: Prisma.DbNull, erledigtAm: new Date() },
    });
    if (count !== 1) throw new RegelFehler(MELDUNG_ERLEDIGT);
    await auditEintrag(tx, akteur, "uebergehen", "Kontoumsatz", id, { importId: u.importId, ...(regel ? { regel: regel.art } : {}) });
    if (regel) {
      const r = await tx.kontoRegel.create({ data: { nutzerId: akteur.nutzer.id, ...regel } });
      await auditEintrag(tx, akteur, "anlegen", "KontoRegel", r.id, { art: r.art });
    }
  });
  // weitere offene Umsätze, die jetzt unter die Regel fallen, gleich mit übergehen
  if (regel) {
    const offen = await db.kontoumsatz.findMany({ where: { nutzerId: akteur.nutzer.id, status: "OFFEN" }, select: { id: true, ibanHash: true, gegenseiteHash: true, verwendungszweck: true } });
    const treffer = offen.filter((o) => regelTrifft([regel!], { ibanHash: o.ibanHash, gegenseiteHash: o.gegenseiteHash, zweck: o.verwendungszweck ?? "" })).map((o) => o.id);
    if (treffer.length > 0) {
      await db.$transaction(async (tx) => {
        const { count } = await tx.kontoumsatz.updateMany({ where: { id: { in: treffer }, status: "OFFEN" }, data: { ...INHALT_LEER, status: "UEBERGANGEN", vorschlag: Prisma.DbNull, erledigtAm: new Date() } });
        await auditEintrag(tx, akteur, "uebergehen", "Kontoumsatz", id, { mitRegel: count });
      });
    }
    return { weitere: treffer.length };
  }
  return { weitere: 0 };
}

// ---------------------------------------------------------------------------
// Zurücknehmen
// ---------------------------------------------------------------------------

/**
 * Nimmt eine automatische Buchung zurück: löscht die dabei angelegten Buchungen und legt den Umsatz wieder in die
 * Prüfliste (ohne die gelöschten Angaben aus der Datei). Die Restschuld eines Darlehens bleibt (Hinweis).
 */
export async function nimmKontoumsatzZurueck(akteur: Akteur, id: string): Promise<{ hinweise: string[] }> {
  verlangeUnterangabeLoeschen(akteur);
  const u = await ladeEigenen(akteur, id);
  if (!u.automatisch || u.status !== "GEBUCHT") throw new RegelFehler("Zurücknehmen lässt sich nur eine automatische Buchung.");
  const v = u.vorschlag as unknown as Vorschlag | null;
  return db.$transaction(async (tx) => {
    const buchungen = await tx.buchung.findMany({ where: { id: { in: u.buchungIds } } });
    for (const b of buchungen) await verlangeOrt(akteur, b, "aendern", "Diese Buchung gibt es nicht.");
    // Paket „kaution“: eine automatisch erfasste Kautionszahlung wird wieder gelöscht
    const kautionId = v?.ziel.kautionsbewegungId;
    if (kautionId) {
      const kb = await tx.kautionsbewegung.findUnique({ where: { id: kautionId }, select: { mietverhaeltnisId: true } });
      if (kb) {
        await verlangeOrt(akteur, { mietverhaeltnisId: kb.mietverhaeltnisId }, "aendern", "Diese Kautionsbewegung gibt es nicht.");
        await loescheKautionsbewegungInTx(tx, akteur, kautionId, { herkunft: "kontoabgleich", importId: u.importId });
      }
    }
    const { count } = await tx.kontoumsatz.updateMany({ where: { id, status: "GEBUCHT", automatisch: true }, data: { status: "OFFEN", automatisch: false, erledigtAm: null } });
    if (count !== 1) throw new RegelFehler("Dieser Umsatz wurde schon zurückgenommen.");
    for (const b of buchungen) {
      await tx.buchung.delete({ where: { id: b.id } });
      await auditEintrag(tx, akteur, "loeschen", "Buchung", b.id, {
        ...(b.wohnungId ? { wohnungId: b.wohnungId } : { wohnobjektId: b.wohnobjektId }),
        kategorie: b.kategorie,
        betragCent: b.betragCent,
        herkunft: "kontoabgleich",
        importId: u.importId,
      });
    }
    const neu: Vorschlag = v ? { ...v, ziel: { ...v.ziel, kautionsbewegungId: undefined }, sicher: false, gruende: [{ code: "zurueckgenommen" }] } : { art: "UNBEKANNT", sicher: false, ziel: {}, gruende: [{ code: "zurueckgenommen" }] };
    await tx.kontoumsatz.update({ where: { id }, data: { buchungIds: [], wohnungId: null, ruecklageCent: null, vorschlag: neu as unknown as Prisma.InputJsonObject } });
    await auditEintrag(tx, akteur, "zuruecknehmen", "Kontoumsatz", id, { buchungen: buchungen.map((b) => b.id), importId: u.importId });
    const hinweise = v?.art === "DARLEHEN" ? ["Die Restschuld des Darlehens bleibt auf dem Stand laut Kontoauszug. Bitte bei Bedarf am Darlehen ändern."] : [];
    return { hinweise };
  });
}

// ---------------------------------------------------------------------------
// Neu bewerten (nach dem Merken einer Zuordnung)
// ---------------------------------------------------------------------------

/** Bewertet die offenen Umsätze der Person mit den gemerkten Zuordnungen neu (bucht nichts). */
async function bewerteOffeneNeu(akteur: Akteur): Promise<void> {
  const offen = await db.kontoumsatz.findMany({
    where: { nutzerId: akteur.nutzer.id, status: "OFFEN", inhaltGeloeschtAm: null, verwendungszweck: { not: null } },
    select: { id: true, datum: true, betragCent: true, gegenseite: true, verwendungszweck: true, ibanHash: true, ibanMaske: true, vorschlag: true },
    take: 500,
  });
  if (offen.length === 0) return;
  const ctx = await ladeKontext(akteur);
  for (const o of offen) {
    const alt = o.vorschlag as unknown as Vorschlag | null;
    if (alt?.gruende.some((g) => g.code === "zurueckgenommen")) continue;
    const v = erkenne(
      { nr: 0, datum: o.datum, wertstellung: null, betragCent: o.betragCent, gegenseite: o.gegenseite ?? "", zweck: o.verwendungszweck ?? "", buchungstext: "", iban: o.ibanMaske, konto: null, kategorie: null, ibanHash: o.ibanHash },
      ctx,
    );
    if (alt?.vorhandene?.length || alt?.befund) {
      v.vorhandene = alt.vorhandene;
      v.befund = alt.befund;
      v.sicher = false;
      v.gruende = [...alt.gruende.filter((g) => g.code === "vorhandene_buchung" || g.code === "schon_gebucht_monat" || g.code === "jahresbetrag" || g.code === "doppelzahlung"), ...v.gruende];
    }
    await db.kontoumsatz.updateMany({ where: { id: o.id, status: "OFFEN" }, data: { vorschlag: v as unknown as Prisma.InputJsonObject } });
  }
}
