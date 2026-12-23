// Buchen eines Vorschlags (Paket „konto“) in der Transaktion des Aufrufers: legt die Buchungen über die vorhandenen
// Dienste an (Mietzahlung Monat für Monat, sonst `legeBuchungAnInTx`), führt die Restschuld eines Darlehens nach
// und sucht vorhandene, von Hand erfasste Buchungen zum Verknüpfen. Rechte am Ort prüft jede Funktion selbst
// (`verlangeOrt` bzw. `verlangeFinanzOrt`); das AuditLog trägt die Herkunft „kontoabgleich“ mit Import-Id.
//
// Regeln:
// - Buchungen bekommen nur eine kurze, bereinigte Beschreibung (`buchungsText`), nie Freitext aus der Datei.
// - Darlehen: Zins und Tilgung als zwei Ausgaben am Ort des Darlehens. Die Restschuld wird auf den Saldo laut
//   Verwendungszweck gesetzt, wenn der Umsatz neuer ist als der bisherige Stand (Stand = Buchungsdatum); eine ältere
//   Zeile überschreibt nie.
// - Schon gebucht? (Paket „konto2“): Regeln in `src/lib/kontoabgleich/vorhanden.ts` (selber Monat, Jahresbetrag,
//   Doppelzahlung der Miete); `pruefeSchonGebucht` lädt dafür die noch nicht verknüpften Buchungen am fachlichen Ort.

import type { BuchungsKategorie } from "@/lib/finanzen";
import { kategoriePasstZuArt, KATEGORIE_BEZEICHNUNG } from "@/lib/finanzen";
import { formatiereDatum, plusTage } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { aufteilText, buchungsText } from "@/lib/kontoabgleich/texte";
import type { AufteilZeile, Grund, RestschuldGesetzt, Vorschlag } from "@/lib/kontoabgleich/typen";
import { pruefeVorhanden, type Teil, type VorhErgebnis } from "@/lib/kontoabgleich/vorhanden";
import { monatText } from "@/lib/mietkonto/stufen";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { legeBuchungAnInTx } from "@/server/dienste/buchungen";
import type { FinanzOrt } from "@/server/dienste/finanz-ort";
import { erfasseKautionszahlungInTx } from "@/server/dienste/kaution";
import { aufteilungFuerMietzahlung, bucheMietzahlungInTx } from "@/server/dienste/mietkonto-schreiben";
import { ladeMvImBestand, MV_UNBEKANNT } from "@/server/mietkonto/mv";

export const MELDUNG_KEINE_BUCHUNG = "Für diesen Vorschlag gibt es keine Buchung. Bitte eine andere Zuordnung wählen oder „Nicht buchen“.";
export const MELDUNG_WEITERLEITUNG = "Eine Weiterleitung auf das Kautionskonto wird nicht gebucht – bitte „Nicht buchen“ wählen (auf Wunsch als Regel).";
const MELDUNG_ZIEL_FEHLT = "Bitte zuerst das Ziel wählen (Mietverhältnis, Darlehen bzw. Einheit).";
const DARLEHEN_UNBEKANNT = "Dieses Darlehen gibt es nicht.";

export interface UmsatzKern {
  datum: Date;
  betragCent: number;
}

export interface Gebucht {
  buchungIds: string[];
  hinweise: string[];
  /** Hausgeld: Einheit und Rücklagenanteil für den Steuer-Report */
  wohnungId: string | null;
  ruecklageCent: number | null;
  /** Kaution: erfasste Kautionsbewegung */
  kautionsbewegungId?: string;
  /** Paket „aufteilen“: gebuchte Zeilen (mit ihren Buchungen) */
  zeilen?: AufteilZeile[];
  /** Paket „konto3“: Darlehen – gesetzte Restschuld mit vorherigem Stand bzw. „unveraendert“ (für das Zurücknehmen) */
  restschuld?: RestschuldGesetzt | "unveraendert";
}

const art = (betragCent: number) => (betragCent > 0 ? ("EINNAHME" as const) : ("AUSGABE" as const));

/** Eine Buchung am Ort (Kategorie passend zur Richtung, Recht „ändern“ am Ort); auch für die Aufteilung. */
export async function einzelBuchung(
  tx: Tx,
  akteur: Akteur,
  ort: FinanzOrt,
  u: UmsatzKern,
  kategorie: BuchungsKategorie,
  beschreibung: string,
  herkunft: Record<string, string>,
  p: { betragCent?: number; mietverhaeltnisId?: string | null; art?: "EINNAHME" | "AUSGABE" } = {},
) {
  const a = p.art ?? art(u.betragCent);
  if (!kategoriePasstZuArt(kategorie, a)) {
    throw new EingabeFehler({ kategorie: `„${KATEGORIE_BEZEICHNUNG[kategorie]}“ passt nicht zu einem ${a === "EINNAHME" ? "Eingang" : "Ausgang"}.` });
  }
  await verlangeOrt(akteur, ort.art === "wohnung" ? { wohnungId: ort.id } : { wohnobjektId: ort.id }, "aendern", "Diesen Ort gibt es nicht.");
  return legeBuchungAnInTx(
    tx,
    akteur,
    ort,
    {
      art: a,
      kategorie,
      betragCent: p.betragCent ?? Math.abs(u.betragCent),
      datum: u.datum,
      beschreibung,
      steuerrelevant: undefined,
      mietverhaeltnisId: p.mietverhaeltnisId ?? null,
      dokumentId: null,
      steuerermaessigung: null,
      lohnanteilCent: null,
      verteilungJahre: null,
      restAnsetzenJahr: null,
    },
    herkunft,
  );
}

async function mietzahlung(tx: Tx, akteur: Akteur, mvId: string, u: UmsatzKern, betragCent: number, herkunft: Record<string, string>, artText: Vorschlag["art"]) {
  await verlangeOrt(akteur, { mietverhaeltnisId: mvId }, "aendern", MV_UNBEKANNT);
  await ladeMvImBestand(tx, mvId);
  const teile = await aufteilungFuerMietzahlung(mvId, betragCent);
  const beschreibung = buchungsText(artText, { datum: u.datum, monat: teile.monate.find((m) => m.schluessel !== "anfang")?.schluessel, betragCent, teil: "miete" });
  const r = await bucheMietzahlungInTx(tx, akteur, mvId, { datum: u.datum, betrag: betragCent, beschreibung }, teile, herkunft);
  return r.buchungen.map((b) => b.id);
}

async function wohnungVonMv(tx: Tx, mvId: string): Promise<string> {
  const mv = await tx.mietverhaeltnis.findUnique({ where: { id: mvId }, select: { wohnungId: true } });
  if (!mv) throw new NichtGefundenFehler(MV_UNBEKANNT);
  return mv.wohnungId;
}

/** Bucht den Vorschlag (siehe Dateikopf). Wirft bei Arten ohne Buchung oder fehlendem Ziel. */
export async function bucheVorschlagInTx(tx: Tx, akteur: Akteur, u: UmsatzKern, v: Vorschlag, herkunft: Record<string, string>): Promise<Gebucht> {
  const z = v.ziel;
  const ergebnis: Gebucht = { buchungIds: [], hinweise: [], wohnungId: null, ruecklageCent: null };
  const text = (teil?: "zins" | "tilgung" | "miete" | "nachzahlung") => buchungsText(v.art, { datum: u.datum, betragCent: u.betragCent, monat: z.monat, jahr: z.jahr, teil });
  switch (v.art) {
    case "MIETE": {
      if (!z.mietverhaeltnisId) throw new RegelFehler(MELDUNG_ZIEL_FEHLT);
      if (u.betragCent <= 0) throw new RegelFehler("Eine Mietzahlung ist ein Eingang.");
      ergebnis.buchungIds = await mietzahlung(tx, akteur, z.mietverhaeltnisId, u, u.betragCent, herkunft, "MIETE");
      return ergebnis;
    }
    case "MIETE_MIT_NACHZAHLUNG": {
      if (!z.mietverhaeltnisId || z.mieteCent === undefined || z.nachzahlungCent === undefined) throw new RegelFehler(MELDUNG_ZIEL_FEHLT);
      if (u.betragCent <= 0 || z.mieteCent < 0 || z.nachzahlungCent < 0 || z.mieteCent + z.nachzahlungCent !== u.betragCent) {
        throw new EingabeFehler({ mieteCent: "Miete und Nachzahlung müssen zusammen den Betrag ergeben." });
      }
      const ids = z.mieteCent > 0 ? await mietzahlung(tx, akteur, z.mietverhaeltnisId, u, z.mieteCent, herkunft, "MIETE_MIT_NACHZAHLUNG") : [];
      if (z.nachzahlungCent > 0) {
        const wohnungId = await wohnungVonMv(tx, z.mietverhaeltnisId);
        const b = await einzelBuchung(tx, akteur, { art: "wohnung", id: wohnungId }, u, "NEBENKOSTEN_ABRECHNUNG", text("nachzahlung"), herkunft, {
          betragCent: z.nachzahlungCent,
          mietverhaeltnisId: z.mietverhaeltnisId,
          art: "EINNAHME",
        });
        ids.push(b.id);
      }
      ergebnis.buchungIds = ids;
      return ergebnis;
    }
    case "NK_ABRECHNUNG": {
      if (!z.mietverhaeltnisId) throw new RegelFehler(MELDUNG_ZIEL_FEHLT);
      await verlangeOrt(akteur, { mietverhaeltnisId: z.mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
      const wohnungId = await wohnungVonMv(tx, z.mietverhaeltnisId);
      const b = await einzelBuchung(tx, akteur, { art: "wohnung", id: wohnungId }, u, "NEBENKOSTEN_ABRECHNUNG", text(), herkunft, { mietverhaeltnisId: z.mietverhaeltnisId });
      ergebnis.buchungIds = [b.id];
      return ergebnis;
    }
    case "DARLEHEN": {
      if (!z.darlehenId) throw new RegelFehler(MELDUNG_ZIEL_FEHLT);
      if (u.betragCent >= 0) throw new RegelFehler("Eine Darlehensrate ist ein Ausgang.");
      if (z.zinsCent === undefined || z.tilgungCent === undefined || z.zinsCent < 0 || z.tilgungCent < 0 || z.zinsCent + z.tilgungCent !== -u.betragCent) {
        throw new EingabeFehler({ zinsCent: "Zins und Tilgung müssen zusammen den Betrag ergeben." });
      }
      const d = await tx.darlehen.findUnique({ where: { id: z.darlehenId }, select: { id: true, wohnobjektId: true, wohnungId: true, restschuldStand: true } });
      if (!d) throw new NichtGefundenFehler(DARLEHEN_UNBEKANNT);
      await verlangeOrt(akteur, d, "aendern", DARLEHEN_UNBEKANNT);
      const ort: FinanzOrt = d.wohnungId ? { art: "wohnung", id: d.wohnungId } : { art: "wohnobjekt", id: d.wohnobjektId! };
      if (z.zinsCent > 0) ergebnis.buchungIds.push((await einzelBuchung(tx, akteur, ort, u, "DARLEHENSZINSEN", text("zins"), herkunft, { betragCent: z.zinsCent })).id);
      if (z.tilgungCent > 0) ergebnis.buchungIds.push((await einzelBuchung(tx, akteur, ort, u, "TILGUNG", text("tilgung"), herkunft, { betragCent: z.tilgungCent })).id);
      const r = await fuehreRestschuldNachInTx(tx, akteur, d.id, z.saldoCent, u.datum, herkunft);
      if (r.hinweis) ergebnis.hinweise.push(r.hinweis);
      ergebnis.restschuld = r.gesetzt ?? "unveraendert";
      return ergebnis;
    }
    case "HAUSGELD": {
      if (!z.wohnungId) throw new RegelFehler(MELDUNG_ZIEL_FEHLT);
      if (u.betragCent >= 0) throw new RegelFehler("Hausgeld ist ein Ausgang. Eine Erstattung ist ein Abrechnungsergebnis.");
      const b = await einzelBuchung(tx, akteur, { art: "wohnung", id: z.wohnungId }, u, "HAUSGELD", text(), herkunft);
      ergebnis.buchungIds = [b.id];
      ergebnis.wohnungId = z.wohnungId;
      ergebnis.ruecklageCent = z.ruecklageCent ?? null;
      return ergebnis;
    }
    case "SONDERUMLAGE":
    case "WEG_ERGEBNIS":
    case "GRUNDSTEUER": {
      if (!z.wohnungId) throw new RegelFehler(MELDUNG_ZIEL_FEHLT);
      const kategorie: BuchungsKategorie = v.art === "GRUNDSTEUER" ? "GRUNDSTEUER" : v.art === "SONDERUMLAGE" ? (z.kategorie === "HAUSGELD" ? "HAUSGELD" : "INSTANDHALTUNG") : "HAUSGELD";
      const b = await einzelBuchung(tx, akteur, { art: "wohnung", id: z.wohnungId }, u, kategorie, text(), herkunft);
      ergebnis.buchungIds = [b.id];
      return ergebnis;
    }
    case "BUCHUNG": {
      if (!z.kategorie || (!z.wohnungId && !z.wohnobjektId)) throw new RegelFehler("Bitte Ort und Kategorie wählen.");
      const ort: FinanzOrt = z.wohnungId ? { art: "wohnung", id: z.wohnungId } : { art: "wohnobjekt", id: z.wohnobjektId! };
      const b = await einzelBuchung(tx, akteur, ort, u, z.kategorie, `${KATEGORIE_BEZEICHNUNG[z.kategorie]} (Kontoabgleich)`, herkunft, { mietverhaeltnisId: z.mietverhaeltnisId ?? null });
      ergebnis.buchungIds = [b.id];
      return ergebnis;
    }
    case "KAUTION": {
      // Paket „kaution“: Kautionsbewegung statt Buchung (kein Mietkonto, kein Steuer-Report)
      if (!z.mietverhaeltnisId) throw new RegelFehler(MELDUNG_ZIEL_FEHLT);
      await verlangeOrt(akteur, { mietverhaeltnisId: z.mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
      const b = await erfasseKautionszahlungInTx(tx, akteur, {
        mietverhaeltnisId: z.mietverhaeltnisId,
        datum: u.datum,
        betragCent: Math.abs(u.betragCent),
        richtung: u.betragCent > 0 ? "EINGANG" : "AUSGANG",
        text: u.betragCent > 0 ? "Einzahlung laut Kontoauszug" : "Rückzahlung laut Kontoauszug",
        quelle: "kontoabgleich",
      });
      ergebnis.kautionsbewegungId = b.id;
      return ergebnis;
    }
    case "AUFTEILUNG": {
      // Paket „aufteilen“: gemerkte Aufteilung mit ausgerechneten Zeilen (alle neu; verknüpfen nur über den Dienst)
      const a = v.aufteilung;
      if (!a?.zeilen || a.zeilen.length < 2) throw new RegelFehler("Bitte die Aufteilung prüfen und die Beträge angeben.");
      if (a.zeilen.some((x) => x.betragCent <= 0) || a.zeilen.reduce((s, x) => s + x.betragCent, 0) !== Math.abs(u.betragCent)) {
        throw new EingabeFehler({ zeilen: "Die Zeilen müssen zusammen genau den Betrag des Umsatzes ergeben." });
      }
      const zeilen: AufteilZeile[] = [];
      for (const x of a.zeilen) {
        const ort: FinanzOrt = x.wohnungId ? { art: "wohnung", id: x.wohnungId } : { art: "wohnobjekt", id: x.wohnobjektId! };
        const b = await einzelBuchung(tx, akteur, ort, u, a.kategorie, aufteilText(a.kategorie, { datum: u.datum, jahr: z.jahr }), herkunft, { betragCent: x.betragCent });
        ergebnis.buchungIds.push(b.id);
        zeilen.push({ ...(x.wohnungId ? { wohnungId: x.wohnungId } : { wohnobjektId: x.wohnobjektId }), betragCent: x.betragCent, buchungIds: [b.id] });
      }
      ergebnis.zeilen = zeilen;
      return ergebnis;
    }
    case "KAUTION_WEITERLEITUNG":
      throw new RegelFehler(MELDUNG_WEITERLEITUNG);
    default:
      throw new RegelFehler(MELDUNG_KEINE_BUCHUNG);
  }
}

/**
 * Einheit samt ihrem Wohnobjekt (Entscheidung des Eigentümers vom 23.12.2026): Buchungen, die am Objekt selbst stehen
 * (ohne Einheit), zählen für jede Einheit des Objekts mit – z. B. Jahreszinsen am Objekt, Rate an der Einheit.
 */
async function einheitMitObjekt(wohnungId: string): Promise<object> {
  const w = await db.wohnung.findUnique({ where: { id: wohnungId }, select: { wohnobjektId: true } });
  return w ? { OR: [{ wohnungId }, { wohnungId: null, wohnobjektId: w.wohnobjektId }] } : { wohnungId };
}

/** Ort einer Handbuchung, die zum Vorschlag passen würde (Paket „konto2“: fachlicher Ort, siehe vorhanden.ts). */
async function suchOrt(v: Vorschlag): Promise<object | null> {
  const z = v.ziel;
  switch (v.art) {
    case "MIETE":
    case "MIETE_MIT_NACHZAHLUNG":
    case "NK_ABRECHNUNG": {
      if (!z.mietverhaeltnisId) return null;
      const wohnungId = z.wohnungId ?? (await db.mietverhaeltnis.findUnique({ where: { id: z.mietverhaeltnisId }, select: { wohnungId: true } }))?.wohnungId;
      if (!wohnungId) return null;
      // dasselbe Mietverhältnis bzw. Handbuchungen an der Einheit ohne Mietverhältnis
      return { wohnungId, OR: [{ mietverhaeltnisId: z.mietverhaeltnisId }, { mietverhaeltnisId: null }] };
    }
    case "DARLEHEN": {
      if (!z.darlehenId) return null;
      const d = await db.darlehen.findUnique({ where: { id: z.darlehenId }, select: { wohnobjektId: true, wohnungId: true } });
      if (!d) return null;
      return d.wohnungId ? einheitMitObjekt(d.wohnungId) : { wohnobjektId: d.wohnobjektId };
    }
    case "HAUSGELD":
    case "SONDERUMLAGE":
    case "WEG_ERGEBNIS":
    case "GRUNDSTEUER":
      return z.wohnungId ? einheitMitObjekt(z.wohnungId) : null;
    case "BUCHUNG":
      return z.wohnungId ? einheitMitObjekt(z.wohnungId) : z.wohnobjektId ? { wohnobjektId: z.wohnobjektId } : null;
    default:
      return null;
  }
}

/** Teile des Umsatzes je Kategorie (vorhanden.ts). */
export function teileVon(u: UmsatzKern, v: Vorschlag): Teil[] {
  const z = v.ziel;
  const betrag = Math.abs(u.betragCent);
  switch (v.art) {
    case "MIETE":
      return [{ kategorie: "MIETE", betragCent: betrag }, { kategorie: "NEBENKOSTEN_VORAUSZAHLUNG", betragCent: 0 }];
    case "MIETE_MIT_NACHZAHLUNG":
      return [
        { kategorie: "MIETE", betragCent: z.mieteCent ?? betrag },
        { kategorie: "NEBENKOSTEN_VORAUSZAHLUNG", betragCent: 0 },
        { kategorie: "NEBENKOSTEN_ABRECHNUNG", betragCent: z.nachzahlungCent ?? 0 },
      ];
    case "NK_ABRECHNUNG":
      return [{ kategorie: "NEBENKOSTEN_ABRECHNUNG", betragCent: betrag }];
    case "DARLEHEN":
      return z.zinsCent !== undefined && z.tilgungCent !== undefined
        ? [{ kategorie: "DARLEHENSZINSEN", betragCent: z.zinsCent }, { kategorie: "TILGUNG", betragCent: z.tilgungCent }]
        : [{ kategorie: "DARLEHENSZINSEN", betragCent: betrag }, { kategorie: "TILGUNG", betragCent: betrag }];
    case "HAUSGELD":
    case "WEG_ERGEBNIS":
      return [{ kategorie: "HAUSGELD", betragCent: betrag }];
    case "SONDERUMLAGE":
      return [{ kategorie: z.kategorie === "HAUSGELD" ? "HAUSGELD" : "INSTANDHALTUNG", betragCent: betrag }];
    case "GRUNDSTEUER":
      return [{ kategorie: "GRUNDSTEUER", betragCent: betrag }];
    case "BUCHUNG":
      return z.kategorie ? [{ kategorie: z.kategorie, betragCent: betrag }] : [];
    default:
      return [];
  }
}

/**
 * Schon gebucht? (Paket „konto2“; Regeln in `src/lib/kontoabgleich/vorhanden.ts`): lädt die noch nicht verknüpften
 * Buchungen am fachlichen Ort im Kalenderjahr des Umsatzes und – bei Miete – den Monat, auf den die Zahlung nach dem
 * Mietkonto fiele. Null, wenn der Vorschlag kein Ziel hat.
 */
export async function pruefeSchonGebucht(u: UmsatzKern, v: Vorschlag, p: { jahresCent?: number } = {}): Promise<VorhErgebnis | null> {
  const ort = await suchOrt(v);
  const jahr = u.datum.getUTCFullYear();
  // Regel 3 mit der Viertelrate des Jahresbetrags: Paket „konto3“ für eine Zeile einer Grundsteuer-Aufteilung
  // (`p.jahresCent`), Paket „sperre“ auch für einen nicht aufgeteilten Grundsteuer-Umsatz an einer Einheit mit erfasster
  // Jahres-Grundsteuer des Umsatzjahres. Ohne erfassten Jahresbetrag und für andere Kategorien bleibt die Regel.
  let jahresCent = p.jahresCent;
  const ohneJahr = teileVon(u, v);
  if (jahresCent === undefined && v.ziel.wohnungId && ohneJahr.some((t) => t.kategorie === "GRUNDSTEUER")) {
    const g = await db.grundsteuer.findUnique({ where: { wohnungId_jahr: { wohnungId: v.ziel.wohnungId, jahr } }, select: { betragCent: true } });
    if (g && g.betragCent > 0) jahresCent = g.betragCent;
  }
  const teile = ohneJahr.map((t) => (jahresCent !== undefined && t.kategorie === "GRUNDSTEUER" ? { ...t, jahresCent } : t));
  if (!ort || teile.length === 0) return null;
  const roh = await db.buchung.findMany({
    where: {
      ...ort,
      kategorie: { in: teile.map((t) => t.kategorie) as BuchungsKategorie[] },
      art: art(u.betragCent),
      // Kalenderjahr plus ±3 Tage über den Jahreswechsel
      datum: { gte: plusTage(new Date(Date.UTC(jahr, 0, 1)), -3), lte: plusTage(new Date(Date.UTC(jahr, 11, 31)), 3) },
    },
    select: { id: true, betragCent: true, datum: true, kategorie: true, beschreibung: true },
    orderBy: [{ datum: "asc" }, { id: "asc" }],
  });
  const verknuepft = new Set(
    roh.length === 0 ? [] : (await db.kontoumsatz.findMany({ where: { buchungIds: { hasSome: roh.map((k) => k.id) } }, select: { buchungIds: true } })).flatMap((x) => x.buchungIds),
  );
  const frei = roh.filter((k) => !verknuepft.has(k.id) && (k.datum.getUTCFullYear() === jahr || Math.abs(k.datum.getTime() - u.datum.getTime()) <= 3 * 86_400_000));
  let miete: { ersterMonat: string | null } | undefined;
  const mvId = v.ziel.mietverhaeltnisId;
  if ((v.art === "MIETE" || v.art === "MIETE_MIT_NACHZAHLUNG") && mvId && u.betragCent > 0) {
    try {
      const t = await aufteilungFuerMietzahlung(mvId, v.art === "MIETE" ? u.betragCent : (v.ziel.mieteCent ?? u.betragCent));
      miete = { ersterMonat: t.monate.find((m) => m.schluessel !== "anfang")?.schluessel ?? null };
    } catch {
      miete = undefined;
    }
  }
  return pruefeVorhanden(u, teile, frei, miete);
}

/** Vorschlag um den Befund ergänzen: nie sicher, Begründung vorn, Kandidaten zum Verknüpfen. */
export function mitBefund(v: Vorschlag, r: VorhErgebnis | null, datum: Date): Vorschlag {
  if (!r || (!r.befund && r.kandidaten.length === 0)) return v;
  const gruende: Grund[] = [];
  const mm = (d: Date) => `${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
  const monatName = (k: string) => monatText(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1);
  if (r.doppelzahlung) gruende.push({ code: "doppelzahlung", wert: `${monatName(r.doppelzahlung.grenzMonat)}|${monatName(r.doppelzahlung.ersterMonat)}` });
  if (r.monat) gruende.push({ code: "schon_gebucht_monat", wert: mm(datum), cent: r.monat.betragCent });
  if (r.jahresbetrag) {
    gruende.push({ code: "jahresbetrag", jahr: datum.getUTCFullYear(), cent: r.jahresbetrag.betragCent, wert: KATEGORIE_BEZEICHNUNG[r.jahresbetrag.kategorie as BuchungsKategorie] ?? r.jahresbetrag.kategorie });
  }
  return {
    ...v,
    sicher: r.befund ? false : v.sicher,
    ...(r.befund ? { befund: r.befund } : {}),
    vorhandene: r.kandidaten.length > 0 ? r.kandidaten : v.vorhandene,
    gruende: [...gruende, ...v.gruende],
  };
}

const isoTag = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Darlehen: Restschuld auf den Saldo laut Kontoauszug setzen, wenn der Umsatz neuer ist als der bisherige Stand.
 * Paket „konto3“: liefert den gesetzten Stand mit dem vorherigen (für das Zurücknehmen); ohne Änderung kein `gesetzt`.
 */
export async function fuehreRestschuldNachInTx(
  tx: Tx,
  akteur: Akteur,
  darlehenId: string,
  saldoCent: number | undefined,
  datum: Date,
  herkunft: Record<string, string>,
): Promise<{ hinweis: string | null; gesetzt?: RestschuldGesetzt }> {
  if (saldoCent === undefined || saldoCent < 0) return { hinweis: null };
  const d = await tx.darlehen.findUnique({ where: { id: darlehenId }, select: { id: true, wohnobjektId: true, wohnungId: true, restschuldCent: true, restschuldStand: true } });
  if (!d) throw new NichtGefundenFehler(DARLEHEN_UNBEKANNT);
  await verlangeOrt(akteur, d, "aendern", DARLEHEN_UNBEKANNT);
  if (d.restschuldStand && datum.getTime() <= d.restschuldStand.getTime()) {
    return { hinweis: `Restschuld nicht geändert: Der Stand vom ${formatiereDatum(d.restschuldStand)} ist neuer.` };
  }
  await tx.darlehen.update({ where: { id: d.id }, data: { restschuldCent: saldoCent, restschuldStand: datum, version: { increment: 1 } } });
  await auditEintrag(tx, akteur, "aendern", "Darlehen", d.id, { felder: ["restschuldCent", "restschuldStand"], restschuldCent: saldoCent, ...herkunft });
  return {
    hinweis: `Restschuld auf ${euroText(saldoCent)} (Stand ${formatiereDatum(datum)}) gesetzt.`,
    gesetzt: { cent: saldoCent, stand: isoTag(datum), vorherCent: d.restschuldCent, vorherStand: d.restschuldStand ? isoTag(d.restschuldStand) : null },
  };
}
