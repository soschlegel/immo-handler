"use server";

// Server Actions des Mietkontos (Paket „mietkonto“): rufen nur die Dienste.

import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import type { Akteur } from "@/server/access/regeln";
import { ergebnis, ergebnisMitHinweis, fuehreAus, text } from "@/server/aktion";
import { vorauszahlungsHinweise } from "@/server/dienste/versand-mietzeit";
import { setzeSchonfrist } from "@/server/dienste/mietkonto";
import { setzeKontoAb, setzeMietkontoFuerMieter, vorschauKontoAb } from "@/server/dienste/mietkonto-altbestand";
import { aendereMonatsAnpassung, erfasseMietzahlung, legeMonatsAnpassungAn, loescheMonatsAnpassung } from "@/server/dienste/mietkonto-schreiben";
import { aendereMietstufe, legeMietstufeAn, loescheMietstufe } from "@/server/dienste/mietstufen";
import { ordneMietbuchungenZu } from "@/server/dienste/mietkonto-zuordnen";
import { vorschauMietzahlung } from "@/server/dienste/mietkonto-schreiben";
import { monatText } from "@/lib/mietkonto/stufen";

/** Paket „kaution2“: Hinweis, wenn eine Vorauszahlung in eine schon versendete Abrechnung fällt. */
const hinweisAus = async (a: Akteur, ids: string[], getan: string) => {
  const h = await vorauszahlungsHinweise(a, ids);
  return h.length > 0 ? `${getan}. ${h.join(" ")}` : undefined;
};

export async function ordneMietbuchungenZuAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnisMitHinweis(
    await fuehreAus(async (a) => hinweisAus(a, (await ordneMietbuchungenZu(a, text(daten, "mietverhaeltnisId"))).buchungIds, "Zugeordnet")),
    (h) => h,
  );
}

/** Vorschau der Aufteilung einer Mietzahlung (nur einfache Werte für die Client-Komponente). */
export async function vorschauMietzahlungAktion(mietverhaeltnisId: string, eingabe: { datum: string; betrag: string }) {
  const a = await fuehreAus((akteur) => vorschauMietzahlung(akteur, mietverhaeltnisId, eingabe));
  if (!a.ok) return { ok: false as const, meldung: a.ergebnis.status === "fehler" ? a.ergebnis.meldung : "", feldFehler: a.ergebnis.status === "fehler" ? (a.ergebnis.feldFehler ?? {}) : {} };
  const v = a.wert;
  return {
    ok: true as const,
    mieteCent: v.mieteCent,
    vorauszahlungCent: v.vorauszahlungCent,
    ueberschussCent: v.ueberschussCent,
    monate: v.monate.map((m) => ({
      text: m.schluessel === "anfang" ? "Übertrag" : monatText(Number(m.schluessel.slice(0, 4)), Number(m.schluessel.slice(5, 7)) - 1),
      kaltCent: m.kaltCent,
      nkCent: m.nkCent,
    })),
  };
}

export async function legeMietstufeAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((a) => legeMietstufeAn(a, text(daten, "mietverhaeltnisId"), formularDaten(daten))));
}

export async function aendereMietstufeAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((a) => aendereMietstufe(a, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function loescheMietstufeAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((a) => loescheMietstufe(a, text(daten, "id"))));
}

export async function erfasseMietzahlungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnisMitHinweis(
    await fuehreAus(async (a) => hinweisAus(a, (await erfasseMietzahlung(a, text(daten, "mietverhaeltnisId"), formularDaten(daten))).buchungen.map((b) => b.id), "Erfasst")),
    (h) => h,
  );
}

export async function legeMonatsAnpassungAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((a) => legeMonatsAnpassungAn(a, text(daten, "mietverhaeltnisId"), formularDaten(daten))));
}

export async function aendereMonatsAnpassungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((a) => aendereMonatsAnpassung(a, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function loescheMonatsAnpassungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((a) => loescheMonatsAnpassung(a, text(daten, "id"))));
}

export async function setzeKontoAbAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((a) => setzeKontoAb(a, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))));
}

/** Vorschau für die Rückfrage: was sich am Saldo ändert (nur einfache Werte für die Client-Komponente). */
export async function vorschauKontoAbAktion(mietverhaeltnisId: string, eingabe: { kontoAb: string; anfangssaldo: string }) {
  const a = await fuehreAus((akteur) => vorschauKontoAb(akteur, mietverhaeltnisId, eingabe));
  if (!a.ok) return { ok: false as const, meldung: a.ergebnis.status === "fehler" ? a.ergebnis.meldung : "", feldFehler: a.ergebnis.status === "fehler" ? (a.ergebnis.feldFehler ?? {}) : {} };
  const v = a.wert;
  return {
    ok: true as const,
    kontoAb: v.kontoAb ? v.kontoAb.toISOString().slice(0, 10) : null,
    anfangssaldoCent: v.anfangssaldoCent,
    vorherSaldoCent: v.vorher.saldoCent,
    vorherRueckstandCent: v.vorher.rueckstandCent,
    nachherSaldoCent: v.nachher.saldoCent,
    nachherRueckstandCent: v.nachher.rueckstandCent,
    entfallendeForderungen: v.entfallendeForderungen,
  };
}

export async function setzeMietkontoFuerMieterAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((a) => setzeMietkontoFuerMieter(a, text(daten, "id"), text(daten, "baseVersion"), text(daten, "sichtbar") === "ja")),
  );
}

export async function setzeSchonfristAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((a) => setzeSchonfrist(a, formularDaten(daten))));
}
