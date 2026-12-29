// Mietkonto aus der Datenbank (Paket „mietkonto“): lädt für viele Mietverhältnisse gesammelt (eine Abfrage je
// Tabelle, nie je Eintrag) Stufen, Monats-Anpassungen, versendete Abrechnungen und Zahlungen und rechnet mit
// `berechneKonto` (`src/lib/mietkonto/`). Ohne Akteur: Die Dienste prüfen Rechte und Sicht vorher und geben nur
// sichtbare Ids herein. Ergebnisse werden nie gespeichert.

import { stufenBisEnde } from "@/lib/mieterhoehung/mietende";
import { heute, plusTage } from "@/lib/datum";
import type { KontoGrundlage } from "@/lib/mietkonto/forderungen";
import { berechneKonto } from "@/lib/mietkonto/konto";
import type { Stufe } from "@/lib/mietkonto/stufen";
import { SCHONFRIST_VORGABE, type Kontostand, type Zahlung } from "@/lib/mietkonto/verrechnung";
import { db } from "@/server/db";

/** Kategorien, die im Mietkonto als Zahlung zählen (Einnahme positiv, Ausgabe = Erstattung negativ). */
export const KONTO_KATEGORIEN = ["MIETE", "NEBENKOSTEN_VORAUSZAHLUNG", "NEBENKOSTEN_ABRECHNUNG"] as const;
/** Abrechnungen im Konto: ab „versendet“. */
export const KONTO_ABRECHNUNGS_STATUS = ["VERSENDET", "ERLEDIGT"] as const;
/** Ergebnis einer versendeten Abrechnung fällig nach so vielen Tagen. */
export const ABRECHNUNG_FRIST_TAGE = 30;

const SCHLUESSEL_EINSTELLUNGEN = "mietkonto";

/** Schonfrist in Tagen (Einstellungen, Vorgabe 7). */
export async function ladeSchonfrist(): Promise<number> {
  const z = await db.systemzustand.findUnique({ where: { schluessel: SCHLUESSEL_EINSTELLUNGEN }, select: { daten: true } });
  const wert = (z?.daten as { schonfristTage?: unknown } | null)?.schonfristTage;
  return typeof wert === "number" && Number.isInteger(wert) && wert >= 0 && wert <= 60 ? wert : SCHONFRIST_VORGABE;
}

export async function speichereSchonfrist(tx: Pick<typeof db, "systemzustand">, tage: number): Promise<void> {
  const daten = { schonfristTage: tage };
  await tx.systemzustand.upsert({ where: { schluessel: SCHLUESSEL_EINSTELLUNGEN }, create: { schluessel: SCHLUESSEL_EINSTELLUNGEN, daten }, update: { daten } });
}

/** Fälligkeit des Ergebnisses einer versendeten Abrechnung: eingetragen, sonst Versand + 30 Tage. */
export function abrechnungFaelligAm(a: { versendetAm: Date | null; ergebnisFaelligAm: Date | null; geaendertAm: Date }): Date {
  if (a.ergebnisFaelligAm) return a.ergebnisFaelligAm;
  return plusTage(a.versendetAm ?? heute(a.geaendertAm), ABRECHNUNG_FRIST_TAGE);
}

export interface KontoZahlung extends Zahlung {
  id: string;
  art: "EINNAHME" | "AUSGABE";
  kategorie: string;
  beschreibung: string | null;
  /** Buchung vor „Konto geführt ab“ (zählt nicht) */
  vorKonto: boolean;
}

export interface Mietkonto extends Kontostand {
  kontoAb: Date;
  zahlungen: KontoZahlung[];
  schonfristTage: number;
  /** Grundlage der Rechnung (für die Aufteilung einer Mietzahlung) */
  grundlage: KontoGrundlage;
  stichtag: Date;
}

/**
 * Konten der Mietverhältnisse (Ids vorher auf die Sicht geprüft). Mietverhältnisse an Kaufkandidaten haben kein
 * Konto (fehlen in der Antwort).
 */
export async function ladeMietkonten(
  ids: readonly string[],
  p: {
    stichtag?: Date;
    schonfristTage?: number;
    /** Mieterbereich: Notizen, Gründe und Beschreibungen gar nicht erst laden */
    fuerMieter?: boolean;
    /** Vorschau mit anderem Kontobeginn (nichts wird gespeichert) */
    abweichend?: { kontoAb: Date | null; anfangssaldoCent: number };
  } = {},
): Promise<Map<string, Mietkonto>> {
  const ergebnis = new Map<string, Mietkonto>();
  if (ids.length === 0) return ergebnis;
  const stichtag = p.stichtag ?? heute();
  const [schonfristTage, mvs, stufen, anpassungen, abrechnungen, buchungen] = await Promise.all([
    p.schonfristTage ?? ladeSchonfrist(),
    db.mietverhaeltnis.findMany({
      where: { id: { in: [...ids] }, wohnung: { wohnobjekt: { status: "BESTAND" } } },
      select: { id: true, beginn: true, ende: true, kaltmieteCent: true, nebenkostenVorauszahlungCent: true, kontoAb: true, kontoAnfangssaldoCent: true },
    }),
    db.mietstufe.findMany({ where: { mietverhaeltnisId: { in: [...ids] } }, omit: { notiz: p.fuerMieter, grund: p.fuerMieter }, orderBy: { gueltigAb: "asc" } }),
    db.mietkontoAnpassung.findMany({ where: { mietverhaeltnisId: { in: [...ids] } }, omit: { grund: p.fuerMieter } }),
    db.abrechnung.findMany({
      where: { art: "NEBENKOSTEN", mietverhaeltnisId: { in: [...ids] }, status: { in: [...KONTO_ABRECHNUNGS_STATUS] }, ergebnisCent: { not: null } },
      select: { id: true, jahr: true, mietverhaeltnisId: true, status: true, ergebnisCent: true, versendetAm: true, ergebnisFaelligAm: true, geaendertAm: true },
    }),
    db.buchung.findMany({
      where: { mietverhaeltnisId: { in: [...ids] }, kategorie: { in: [...KONTO_KATEGORIEN] } },
      select: { id: true, mietverhaeltnisId: true, art: true, kategorie: true, betragCent: true, datum: true, beschreibung: !p.fuerMieter },
      orderBy: [{ datum: "desc" }, { id: "asc" }],
    }),
  ]);
  const gruppe = <T extends { mietverhaeltnisId: string | null }>(liste: T[]) => {
    const m = new Map<string, T[]>();
    for (const x of liste) if (x.mietverhaeltnisId) m.set(x.mietverhaeltnisId, [...(m.get(x.mietverhaeltnisId) ?? []), x]);
    return m;
  };
  const stufenVon = gruppe(stufen);
  const anpassungenVon = gruppe(anpassungen);
  const abrechnungenVon = gruppe(abrechnungen);
  const buchungenVon = gruppe(buchungen);
  for (const mv of mvs) {
    // Mietverhältnisse ohne Stufe (nur, wenn sie nicht über den Dienst entstanden sind): heutige Miete ab Beginn.
    const eigene: Stufe[] = stufenVon.get(mv.id) ?? [
      { gueltigAb: mv.beginn, kaltmieteCent: mv.kaltmieteCent, nebenkostenVorauszahlungCent: mv.nebenkostenVorauszahlungCent },
    ];
    const roh = buchungenVon.get(mv.id) ?? [];
    const zahlungen: KontoZahlung[] = roh.map((b) => ({
      id: b.id,
      art: b.art,
      kategorie: b.kategorie,
      beschreibung: b.beschreibung ?? null,
      datum: b.datum,
      betragCent: b.art === "AUSGABE" ? -b.betragCent : b.betragCent,
      abrechnung: b.kategorie === "NEBENKOSTEN_ABRECHNUNG",
      vorKonto: false,
    }));
    const grundlage: KontoGrundlage = {
        beginn: mv.beginn,
        ende: mv.ende,
        // Staffeln nach dem Mietende wirken nicht (src/lib/mieterhoehung/mietende.ts)
        stufen: stufenBisEnde(eigene, mv.ende),
        anpassungen: (anpassungenVon.get(mv.id) ?? []).map((a) => ({ ...a, grund: a.grund ?? "" })),
        abrechnungen: (abrechnungenVon.get(mv.id) ?? []).map((a) => ({
          id: a.id,
          jahr: a.jahr,
          ergebnisCent: a.ergebnisCent!,
          faelligAm: abrechnungFaelligAm(a),
          erledigt: a.status === "ERLEDIGT",
        })),
        kontoAb: p.abweichend ? p.abweichend.kontoAb : mv.kontoAb,
        anfangssaldoCent: p.abweichend ? p.abweichend.anfangssaldoCent : mv.kontoAnfangssaldoCent,
    };
    const konto = berechneKonto(grundlage, zahlungen, { stichtag, schonfristTage });
    if (p.abweichend ? p.abweichend.kontoAb : mv.kontoAb) for (const z of zahlungen) z.vorKonto = z.datum.getTime() < konto.kontoAb.getTime();
    ergebnis.set(mv.id, { ...konto, zahlungen, schonfristTage, grundlage, stichtag });
  }
  return ergebnis;
}

/** Kurzfassung für Listen, REST und MCP. */
export function kontoKurz(k: Mietkonto) {
  const aelteste = k.aeltesteOffene;
  return {
    saldoCent: k.saldoCent,
    rueckstandCent: k.rueckstandCent,
    rueckstandSeit: k.rueckstandSeit,
    nichtFaelligCent: k.nichtFaelligCent,
    guthabenCent: k.guthabenCent,
    aeltesteOffene: aelteste ? { schluessel: aelteste.schluessel, art: aelteste.art, offenCent: aelteste.offenCent, faelligAm: aelteste.faelligAm } : null,
    kontoAb: k.kontoAb,
  };
}
export type KontoKurz = ReturnType<typeof kontoKurz>;
