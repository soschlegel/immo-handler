// Prüfliste des Kontoabgleichs (Paket „konto“): offene Vorschläge der Person ansehen, buchen (einzeln oder
// gesammelt), mit vorhandener Buchung verknüpfen, anders zuordnen und nicht buchen (auf Wunsch als Regel). Rechte wie
// Buchungen (ab EDITOR, auch per Schreib-Key). Nur eigene Umsätze; fremde gelten als nicht vorhanden. Zurücknehmen
// bestätigter Umsätze: `kontoabgleich-zuruecknehmen.ts` (Paket „konto3“).
//
// Nach der Erledigung bleiben nur Fingerabdruck, Datum, Betrag, Status, Buchungen und (Hausgeld) Einheit und
// Rücklagenanteil; Gegenseite, Verwendungszweck und IBAN werden im selben Schritt gelöscht.

import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { BUCHUNGS_KATEGORIEN } from "@/lib/finanzen";
import { VORSCHLAG_ARTEN, type Vorschlag, type VorschlagArt, type Ziel } from "@/lib/kontoabgleich/typen";
import { schluesselNormal } from "@/lib/kontoabgleich/muster";
import { NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { anteileFuer, zieleFuer } from "@/server/kontoabgleich/anzeige";
import { schreibeVolleAnteileInTx } from "@/server/kontoabgleich/anteile";
import { bucheVorschlagInTx, fuehreRestschuldNachInTx } from "@/server/kontoabgleich/buchen";
import { merkeZuordnungInTx, type Gemerkt } from "@/server/kontoabgleich/merken";
import { bewerteOffeneNeu, merkeNeubewertungVorInTx } from "@/server/kontoabgleich/neu-bewerten";
import { pruefeSchonGebucht } from "@/server/kontoabgleich/schon-gebucht";
import { ruecklageAusVerknuepfung, verknuepfeInTx } from "@/server/kontoabgleich/verknuepfen";
import { regelTrifft } from "@/server/kontoabgleich/regeln";
import { gekuerzterVorschlag } from "@/server/kontoabgleich/speichern";
import { blattAbfrage, zaehleFuerBlatt, type Blatt } from "./blatt";
import { vorauszahlungsHinweise } from "./versand-mietzeit";
import { pruefe } from "./gemeinsam";
import { euroOpt, optText } from "./schemata";

export const UMSATZ_UNBEKANNT = "Diesen Umsatz gibt es nicht.";
export const MELDUNG_ERLEDIGT = "Dieser Umsatz ist schon erledigt.";

/** Felder, die nach der Erledigung gelöscht werden. */
const INHALT_LEER = { gegenseite: null, verwendungszweck: null, ibanHash: null, ibanMaske: null, gegenseiteHash: null } as const;

/** Paket „konto3“: beim Bestätigen gemerkte Zuordnung am Vorschlag festhalten (Zurücknehmen bietet das Löschen an). */
const gemerktFelder = (m: Gemerkt | null): Pick<Ziel, "gemerktZuordnungId" | "gemerktNeu"> => (m ? { gemerktZuordnungId: m.id, gemerktNeu: m.neu } : {});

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

/** Zahl der offenen Umsätze der Person, wie die Prüfliste ohne Filter (Startseite, „Was steht an“). */
export async function zaehleKontoVorschlaege(akteur: Akteur): Promise<number> {
  verlangeLesen(akteur);
  return db.kontoumsatz.count({ where: { nutzerId: akteur.nutzer.id, status: "OFFEN" } });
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
  return { ...u, vorschlag: anzeige.vorschlag, ziele: anzeige.ziele, anteile: (await anteileFuer(akteur, [u.id])).get(u.id) ?? [] };
}

// ---------------------------------------------------------------------------
// Buchen
// ---------------------------------------------------------------------------

const BUCHBAR = VORSCHLAG_ARTEN.filter((a) => a !== "KAUTION_WEITERLEITUNG" && a !== "OHNE_BEZUG" && a !== "UNBEKANNT" && a !== "AUFTEILUNG") as [VorschlagArt, ...VorschlagArt[]];

/** Paket „aufteilen“: eine Aufteilung bucht nur `teileKontoumsatzAuf` (Zeilen, „schon gebucht?“ je Zeile). */
export const MELDUNG_AUFTEILEN =
  "Dieser Umsatz wird auf mehrere Orte aufgeteilt – bitte „Aufteilen“ verwenden (die vorgeschlagenen Zeilen stehen in der Aufteilung des Vorschlags).";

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
  "Möglicherweise schon gebucht (Buchung derselben Art im selben Monat, Buchung mit gleichem Betrag, Jahresbetrag erfasst bzw. Monat schon bezahlt). Bitte verknüpfen oder nach Prüfung „trotzdem buchen“ bestätigen.";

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
  if (v.art === "AUFTEILUNG") throw new RegelFehler(MELDUNG_AUFTEILEN);
  // Paket „konto2“: vor dem Buchen frisch prüfen, ob es schon gebucht ist; dann nur mit ausdrücklicher Bestätigung
  const schon = await pruefeSchonGebucht(u, v, { akteur });
  if (schon?.befund && e.trotzdem !== true) throw new RegelFehler(MELDUNG_SCHON_GEBUCHT);
  const herkunft = { herkunft: "kontoabgleich", importId: u.importId };
  let zuordnungGeaendert = false;
  const ergebnis = await db.$transaction(async (tx) => {
    const { count } = await tx.kontoumsatz.updateMany({ where: { id, status: "OFFEN" }, data: { status: "GEBUCHT", erledigtAm: new Date() } });
    if (count !== 1) throw new RegelFehler(MELDUNG_ERLEDIGT);
    const g = await bucheVorschlagInTx(tx, akteur, u, v, herkunft);
    await schreibeVolleAnteileInTx(tx, id, g.buchungIds);
    const m = e.merken ? await merkeZuordnungInTx(tx, akteur, v, u) : null;
    const gemerkt = m !== null;
    if (m?.geaendert) {
      zuordnungGeaendert = true;
      await merkeNeubewertungVorInTx(tx, akteur);
    }
    await tx.kontoumsatz.update({
      where: { id },
      data: {
        ...INHALT_LEER,
        buchungIds: g.buchungIds,
        // Paket „konto3“: gesetzte Restschuld und beim Bestätigen gemerkte Zuordnung (für das Zurücknehmen)
        vorschlag: gekuerzterVorschlag({ ...v, ziel: { ...v.ziel, kautionsbewegungId: g.kautionsbewegungId, restschuld: g.restschuld, ...gemerktFelder(m) } }) as unknown as Prisma.InputJsonObject,
        wohnungId: g.wohnungId,
        ruecklageCent: g.ruecklageCent,
      },
    });
    await auditEintrag(tx, akteur, "buchen", "Kontoumsatz", id, { art: v.art, buchungen: g.buchungIds, gemerkt, ...(schon?.befund ? { trotzdem: schon.befund } : {}), ...herkunft });
    return { buchungIds: g.buchungIds, hinweise: g.hinweise, gemerkt };
  });
  if (zuordnungGeaendert) await bewerteOffeneNeu(akteur);
  // Paket „kaution2“: Vorauszahlung im Zeitraum einer schon versendeten Abrechnung (Hinweis, kein Verbot)
  return { ...ergebnis, hinweise: [...ergebnis.hinweise, ...(await vorauszahlungsHinweise(akteur, ergebnis.buchungIds))] };
}

/** Bucht mehrere offene Vorschläge nacheinander (je eine Transaktion); Fehler einzelner Umsätze werden gemeldet. */
export async function bestaetigeKontoVorschlaege(akteur: Akteur, ids: unknown, merken: unknown) {
  verlangeSchreiben(akteur);
  const liste = pruefe(z.array(z.string().min(1).max(50)).min(1, "Bitte Umsätze wählen.").max(200, "Höchstens 200 auf einmal."), ids);
  const ergebnisse: { id: string; ok: boolean; meldung?: string; hinweise?: string[] }[] = [];
  for (const id of liste) {
    try {
      const { buchungIds } = await bestaetigeKontoVorschlag(akteur, id, { merken: merken === true });
      // Paket „kaution2“: nur der Hinweis zu versendeten Abrechnungen (je Umsatz der Stand nach seiner Buchung)
      const hinweise = await vorauszahlungsHinweise(akteur, buchungIds);
      ergebnisse.push({ id, ok: true, ...(hinweise.length > 0 ? { hinweise } : {}) });
    } catch (fehler) {
      ergebnisse.push({ id, ok: false, meldung: fehler instanceof Error ? fehler.message : "Fehler" });
    }
  }
  return ergebnisse;
}

export const verknuepfenSchema = z.object({
  merken: z.boolean().nullish(),
  /** Paket „abgleich“: von Hand gewählte Buchungen, je Buchung optional der Anteil in Cent (fehlt = die App rechnet) */
  buchungen: z
    .array(z.object({ buchungId: z.string().min(1).max(50), betragCent: z.number().int("Bitte ganze Cent angeben.").min(1, "Jeder Anteil muss größer als 0 sein.").nullish() }))
    .min(1, "Bitte mindestens eine Buchung wählen.")
    .max(50, "Höchstens 50 Buchungen.")
    .nullish(),
  /** ausdrücklich: ein Teil des Umsatzes bleibt ohne Buchung (z. B. nur die Zinsen sind erfasst) */
  restOhneBuchung: z.boolean().nullish(),
});

export interface VerknuepfErgebnis extends BuchErgebnis {
  anteile: { buchungId: string; betragCent: number }[];
  /** Teil des Umsatzes ohne Buchung (0 = ganz gedeckt) */
  ungedecktCent: number;
}

/**
 * Verknüpft einen offenen Umsatz mit vorhandenen Buchungen (bucht nichts neu; Regeln in
 * `src/server/kontoabgleich/verknuepfen.ts`): mit den gewählten oder – ohne Angabe – mit denen des Vorschlags. Ohne Angabe
 * gilt wie bisher: Decken die vorgeschlagenen Buchungen den Betrag nicht ganz, wird trotzdem verknüpft und die Antwort nennt
 * die Lücke (`ungedecktCent`, Hinweis).
 */
export async function verknuepfeKontoumsatz(akteur: Akteur, id: string, eingabe: unknown): Promise<VerknuepfErgebnis> {
  verlangeSchreiben(akteur);
  const e = pruefe(verknuepfenSchema, eingabe ?? {});
  const u = await ladeEigenen(akteur, id);
  if (u.status !== "OFFEN") throw new RegelFehler(MELDUNG_ERLEDIGT);
  const v = (u.vorschlag ?? { art: "UNBEKANNT", sicher: false, ziel: {}, gruende: [] }) as unknown as Vorschlag;
  const wunsch = e.buchungen?.map((b) => ({ buchungId: b.buchungId, cent: b.betragCent })) ?? (v.vorhandene ?? []).map((buchungId) => ({ buchungId }));
  if (wunsch.length === 0) throw new RegelFehler("Zu diesem Umsatz gibt es keine passende vorhandene Buchung. Bitte die Buchung selbst wählen.");
  if (!e.buchungen && v.ortUnsicher && wunsch.length > 1) throw new RegelFehler("Mehrere vorhandene Buchungen kommen in Frage und der Ort ist offen – bitte die Buchungen selbst wählen.");
  let zuordnungGeaendert = false;
  const ergebnis = await db.$transaction(async (tx) => {
    const { count } = await tx.kontoumsatz.updateMany({ where: { id, status: "OFFEN" }, data: { status: "VERKNUEPFT", erledigtAm: new Date() } });
    if (count !== 1) throw new RegelFehler(MELDUNG_ERLEDIGT);
    const r = await verknuepfeInTx(tx, akteur, u, v, wunsch, { restOhneBuchung: !e.buchungen || e.restOhneBuchung === true });
    const m = e.merken ? await merkeZuordnungInTx(tx, akteur, v, u) : null;
    const gemerkt = m !== null;
    if (m?.geaendert) {
      zuordnungGeaendert = true;
      await merkeNeubewertungVorInTx(tx, akteur);
    }
    // Paket „konto2“: Darlehensrate verknüpft → Restschuld trotzdem nachführen
    const hinweise = [...r.hinweise];
    let restschuld: Ziel["restschuld"];
    if (v.art === "DARLEHEN" && v.ziel.darlehenId) {
      const s = await fuehreRestschuldNachInTx(tx, akteur, v.ziel.darlehenId, v.ziel.saldoCent, u.datum, { herkunft: "kontoabgleich", importId: u.importId });
      if (s.hinweis) hinweise.push(s.hinweis);
      restschuld = s.gesetzt ?? "unveraendert";
    }
    const ids = r.buchungen.map((b) => b.id);
    await tx.kontoumsatz.update({
      where: { id },
      data: {
        ...INHALT_LEER,
        buchungIds: ids,
        vorschlag: gekuerzterVorschlag({ ...v, ziel: { ...v.ziel, restschuld, ...gemerktFelder(m) } }) as unknown as Prisma.InputJsonObject,
        ...ruecklageAusVerknuepfung(v, r.buchungen),
      },
    });
    await auditEintrag(tx, akteur, "verknuepfen", "Kontoumsatz", id, {
      art: v.art,
      buchungen: ids,
      anteile: r.anteile.map((a) => a.cent),
      ...(r.ungedecktCent ? { ungedecktCent: r.ungedecktCent } : {}),
      gemerkt,
      importId: u.importId,
    });
    return { buchungIds: ids, hinweise, gemerkt, anteile: r.anteile.map((a) => ({ buchungId: a.buchungId, betragCent: a.cent })), ungedecktCent: r.ungedecktCent };
  });
  // der Rest der Buchungen hat sich geändert: offene Umsätze, die sie nennen, neu prüfen (nach neu Gemerktem alle)
  await bewerteOffeneNeu(akteur, zuordnungGeaendert ? {} : { mitBuchungen: ergebnis.buchungIds });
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
