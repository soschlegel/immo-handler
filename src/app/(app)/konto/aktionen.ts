"use server";

// Eigenes Konto (zweiter Faktor, Passwort). Für Verwalter (/konto) und Mieter (/mein/konto) gleichermaßen;
// die Dienste prüfen, dass es eine Web-Sitzung ist.

import type { AktionsErgebnis } from "@/components/formular/typen";
import { verlangeSitzungsAkteur } from "@/server/access/akteur";
import { EingabeFehler, ZugriffsFehler } from "@/server/access/fehler";
import { leseSitzungsToken } from "@/server/anmeldung/cookie";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import {
  aenderePasswort,
  bestaetigeTotpEinrichtung,
  brichTotpEinrichtungAb,
  schalteTotpAb,
  starteTotpEinrichtung,
} from "@/server/dienste/konto";

export async function starteTotpAktion(): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((a) => starteTotpEinrichtung(a), verlangeSitzungsAkteur));
}

export async function brichTotpAbAktion(): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((a) => brichTotpEinrichtungAb(a), verlangeSitzungsAkteur));
}

/** Ergebnis der Bestätigung: Die Wiederherstellungscodes stehen nur in dieser einen Antwort. */
export type CodesErgebnis = AktionsErgebnis | { status: "codes"; codes: string[] };

/** Ohne Neuladen der Seite, damit die Codes sichtbar bleiben, bis „Fertig“ geklickt wird. */
export async function bestaetigeTotpAktion(_: CodesErgebnis, daten: FormData): Promise<CodesErgebnis> {
  try {
    const akteur = await verlangeSitzungsAkteur();
    const codes = await bestaetigeTotpEinrichtung(akteur, text(daten, "code"), await leseSitzungsToken());
    return { status: "codes", codes };
  } catch (fehler) {
    if (fehler instanceof EingabeFehler) return { status: "fehler", meldung: fehler.message, feldFehler: fehler.feldFehler };
    if (fehler instanceof ZugriffsFehler) return { status: "fehler", meldung: fehler.message };
    console.error(fehler);
    return { status: "fehler", meldung: "Das hat nicht geklappt. Bitte erneut versuchen." };
  }
}

export async function schalteTotpAbAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((a) => schalteTotpAb(a, text(daten, "code")), verlangeSitzungsAkteur));
}

export async function aenderePasswortAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const token = await leseSitzungsToken();
  return ergebnis(
    await fuehreAus(
      (a) =>
        aenderePasswort(a, { alt: text(daten, "alt"), neu: text(daten, "neu"), wiederholung: text(daten, "wiederholung") }, token),
      verlangeSitzungsAkteur,
    ),
  );
}
