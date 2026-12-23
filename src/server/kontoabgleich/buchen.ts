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
// - Vorhandene Buchung: gleicher Ort bzw. gleiches Mietverhältnis, passende Kategorie, gleicher Betrag (einzeln oder als
//   Summe aller Buchungen eines Tages), Datum ± 3 Tage, noch mit keinem anderen Umsatz verknüpft.

import type { BuchungsKategorie } from "@/lib/finanzen";
import { kategoriePasstZuArt, KATEGORIE_BEZEICHNUNG } from "@/lib/finanzen";
import { formatiereDatum, plusTage } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { buchungsText } from "@/lib/kontoabgleich/texte";
import type { Vorschlag } from "@/lib/kontoabgleich/typen";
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
}

const art = (betragCent: number) => (betragCent > 0 ? ("EINNAHME" as const) : ("AUSGABE" as const));

async function einzelBuchung(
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
      if (z.saldoCent !== undefined && z.saldoCent >= 0) {
        if (!d.restschuldStand || u.datum.getTime() > d.restschuldStand.getTime()) {
          await tx.darlehen.update({ where: { id: d.id }, data: { restschuldCent: z.saldoCent, restschuldStand: u.datum, version: { increment: 1 } } });
          await auditEintrag(tx, akteur, "aendern", "Darlehen", d.id, { felder: ["restschuldCent", "restschuldStand"], restschuldCent: z.saldoCent, ...herkunft });
          ergebnis.hinweise.push(`Restschuld auf ${euroText(z.saldoCent)} (Stand ${formatiereDatum(u.datum)}) gesetzt.`);
        } else {
          ergebnis.hinweise.push(`Restschuld nicht geändert: Der Stand vom ${formatiereDatum(d.restschuldStand)} ist neuer.`);
        }
      }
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
    case "KAUTION_WEITERLEITUNG":
      throw new RegelFehler(MELDUNG_WEITERLEITUNG);
    default:
      throw new RegelFehler(MELDUNG_KEINE_BUCHUNG);
  }
}

/** Ort und Kategorien, unter denen eine Handbuchung zum Vorschlag passen würde. */
async function suchBedingung(v: Vorschlag): Promise<{ where: object; kategorien: BuchungsKategorie[] } | null> {
  const z = v.ziel;
  switch (v.art) {
    case "MIETE":
    case "MIETE_MIT_NACHZAHLUNG":
    case "NK_ABRECHNUNG": {
      if (!z.mietverhaeltnisId) return null;
      const kategorien: BuchungsKategorie[] =
        v.art === "NK_ABRECHNUNG" ? ["NEBENKOSTEN_ABRECHNUNG"] : v.art === "MIETE" ? ["MIETE", "NEBENKOSTEN_VORAUSZAHLUNG"] : ["MIETE", "NEBENKOSTEN_VORAUSZAHLUNG", "NEBENKOSTEN_ABRECHNUNG"];
      const wohnungId = z.wohnungId ?? (await db.mietverhaeltnis.findUnique({ where: { id: z.mietverhaeltnisId }, select: { wohnungId: true } }))?.wohnungId;
      if (!wohnungId) return null;
      // auch Handbuchungen an der Einheit ohne Mietverhältnis
      return { where: { wohnungId, OR: [{ mietverhaeltnisId: z.mietverhaeltnisId }, { mietverhaeltnisId: null }] }, kategorien };
    }
    case "DARLEHEN": {
      if (!z.darlehenId) return null;
      const d = await db.darlehen.findUnique({ where: { id: z.darlehenId }, select: { wohnobjektId: true, wohnungId: true } });
      if (!d) return null;
      return { where: d.wohnungId ? { wohnungId: d.wohnungId } : { wohnobjektId: d.wohnobjektId }, kategorien: ["DARLEHENSZINSEN", "TILGUNG"] };
    }
    case "HAUSGELD":
    case "SONDERUMLAGE":
    case "WEG_ERGEBNIS":
      return z.wohnungId ? { where: { wohnungId: z.wohnungId }, kategorien: ["HAUSGELD", "INSTANDHALTUNG"] } : null;
    case "GRUNDSTEUER":
      return z.wohnungId ? { where: { wohnungId: z.wohnungId }, kategorien: ["GRUNDSTEUER"] } : null;
    default:
      return null;
  }
}

/** Vorhandene, noch nicht verknüpfte Buchungen, die zum Umsatz passen (siehe Dateikopf); leer = keine. */
export async function findeVorhandene(u: UmsatzKern, v: Vorschlag): Promise<string[]> {
  const b = await suchBedingung(v);
  if (!b) return [];
  const kandidaten = await db.buchung.findMany({
    where: {
      ...b.where,
      kategorie: { in: b.kategorien },
      art: art(u.betragCent),
      datum: { gte: plusTage(u.datum, -3), lte: plusTage(u.datum, 3) },
    },
    select: { id: true, betragCent: true, datum: true },
    orderBy: [{ datum: "asc" }, { id: "asc" }],
  });
  if (kandidaten.length === 0) return [];
  const verknuepft = new Set(
    (await db.kontoumsatz.findMany({ where: { buchungIds: { hasSome: kandidaten.map((k) => k.id) } }, select: { buchungIds: true } })).flatMap((x) => x.buchungIds),
  );
  const frei = kandidaten.filter((k) => !verknuepft.has(k.id));
  const betrag = Math.abs(u.betragCent);
  const einzeln = frei.find((k) => k.betragCent === betrag);
  if (einzeln) return [einzeln.id];
  const jeTag = new Map<number, typeof frei>();
  for (const k of frei) jeTag.set(k.datum.getTime(), [...(jeTag.get(k.datum.getTime()) ?? []), k]);
  for (const liste of jeTag.values()) if (liste.length > 1 && liste.reduce((s, k) => s + k.betragCent, 0) === betrag) return liste.map((k) => k.id);
  return [];
}
