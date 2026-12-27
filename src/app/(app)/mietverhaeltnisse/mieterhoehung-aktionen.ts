"use server";

// Server Actions der Mieterhöhung (Paket „mieterhoehung“): rufen nur die Dienste.

import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import type { Akteur } from "@/server/access/regeln";
import { ergebnis, ergebnisMitHinweis, fuehreAus, text } from "@/server/aktion";
import { legeStaffelnAn, setzeDaempfung, setzeMietanpassung } from "@/server/dienste/mietanpassung";
import { erstelleIndexerklaerung, erstelleVerlangen, nimmErhoehungErgebnisZurueck, setzeErhoehungErgebnis, uebernimmMieterhoehung, vermerkeErhoehungVersand } from "@/server/dienste/mieterhoehungen";
import { einsetzerAusWerten } from "@/server/dienste/unterschrift-einsetzen";

export async function setzeMietanpassungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((a) => setzeMietanpassung(a, text(daten, "mietverhaeltnisId"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function setzeDaempfungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((a) => setzeDaempfung(a, formularDaten(daten))));
}

const hinweis = (r: { hinweise: string[] }) => r.hinweise.join(" ") || undefined;

export async function vermerkeErhoehungVersandAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnisMitHinweis(await fuehreAus((a) => vermerkeErhoehungVersand(a, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))), hinweis);
}

export async function uebernimmMieterhoehungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  // Schalter: „ja“ gewinnt gegen das versteckte „nein“ davor.
  const stufeAnlegen = daten.getAll("stufeAnlegen").includes("ja") ? "ja" : "nein";
  return ergebnisMitHinweis(await fuehreAus((a) => uebernimmMieterhoehung(a, text(daten, "id"), text(daten, "baseVersion"), { ...formularDaten(daten), stufeAnlegen })), hinweis);
}

export async function setzeErhoehungErgebnisAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((a) => setzeErhoehungErgebnis(a, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function nimmErhoehungErgebnisZurueckAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((a) => nimmErhoehungErgebnisZurueck(a, text(daten, "id"), text(daten, "baseVersion"))));
}

/** Ergebnis für die Formularseiten (einfache Werte). */
export type SeitenErgebnis = { ok: true; hinweise: string[] } | { ok: false; meldung: string; feldFehler: Record<string, string> };

async function fuerSeite(dienst: (a: Akteur) => Promise<string[]>): Promise<SeitenErgebnis> {
  const a = await fuehreAus(dienst);
  if (a.ok) return { ok: true, hinweise: a.wert };
  return a.ergebnis.status === "fehler" ? { ok: false, meldung: a.ergebnis.meldung, feldFehler: a.ergebnis.feldFehler ?? {} } : { ok: false, meldung: "", feldFehler: {} };
}

export async function erstelleVerlangenAktion(mietverhaeltnisId: string, eingabe: Record<string, unknown>): Promise<SeitenErgebnis> {
  return fuerSeite(async (a) => {
    await erstelleVerlangen(a, mietverhaeltnisId, eingabe, einsetzerAusWerten(a, eingabe));
    return [];
  });
}

export async function erstelleIndexerklaerungAktion(mietverhaeltnisId: string, eingabe: Record<string, unknown>): Promise<SeitenErgebnis> {
  return fuerSeite(async (a) => {
    await erstelleIndexerklaerung(a, mietverhaeltnisId, eingabe, einsetzerAusWerten(a, eingabe));
    return [];
  });
}

export async function legeStaffelnAnAktion(mietverhaeltnisId: string, staffeln: { gueltigAb: string; kaltmiete: string }[]): Promise<SeitenErgebnis> {
  return fuerSeite(async (a) => (await legeStaffelnAn(a, mietverhaeltnisId, { staffeln })).warnungen);
}
