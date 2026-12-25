"use server";

// Server Actions der öffentlichen Formulare (Paket „interessenten“): ohne Sitzung. Alle Prüfungen stehen in interessentenportal.ts; das
// Token kommt gebunden aus der Seite (es steht ohnehin in der Adresse). Fehler gehen nur als feste Texte hinaus, das Protokoll nennt
// weder Token noch Eingaben.
//
// Links mit PIN: Die Freigabe liegt in einem Cookie (interessenten/pin-cookie.ts) und geht an jeden Dienstaufruf mit. Nach jedem Erfolg
// wird sie verlängert. Links ohne PIN setzen und lesen kein Cookie.

import { revalidatePath } from "next/cache";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { EingabeFehler, ZugriffsFehler } from "@/server/access/fehler";
import { absender } from "@/server/anmeldung/cookie";
import { text } from "@/server/aktion";
import { entferneNachweis, ladeNachweisHoch, LinkGesperrtFehler, LinkUngueltigFehler, pruefeLinkPin, speichereAngaben, verlaengereFreigabe } from "@/server/dienste/interessentenportal";
import { dateienAus } from "@/server/formular-dateien";
import { leseFreigabe, setzeFreigabe } from "@/server/interessenten/pin-cookie";

const SEITE = "/angaben/[token]";

async function fuehreOeffentlichAus(token: string, arbeit: (von: string, freigabe: string | null) => Promise<void>): Promise<AktionsErgebnis> {
  try {
    const von = await absender();
    const freigabe = await leseFreigabe();
    await arbeit(von, freigabe);
    if (freigabe) await verlaengere(token, null, freigabe);
    revalidatePath(SEITE, "page");
    return { status: "ok", zeitpunkt: Date.now() };
  } catch (fehler) {
    return alsFehler(fehler);
  }
}

function alsFehler(fehler: unknown): AktionsErgebnis {
  if (fehler instanceof EingabeFehler) return { status: "fehler", meldung: fehler.message, feldFehler: fehler.feldFehler };
  if (fehler instanceof ZugriffsFehler) return { status: "fehler", meldung: fehler.message };
  console.error("Öffentliches Formular:", fehler instanceof Error ? fehler.name : "unbekannter Fehler");
  return { status: "fehler", meldung: "Das hat nicht geklappt. Bitte erneut versuchen." };
}

async function verlaengere(token: string, von: string | null, freigabe: string): Promise<void> {
  try {
    const neu = await verlaengereFreigabe(token, von, freigabe);
    if (neu) await setzeFreigabe(token, neu);
  } catch (fehler) {
    // Gespeichert ist schon; ohne Verlängerung fragt die Seite beim nächsten Mal wieder nach der PIN.
    if (!(fehler instanceof ZugriffsFehler)) throw fehler;
  }
}

/** Prüft die PIN und merkt sich die Freigabe im Cookie; danach zeigt die Seite das Formular. */
export async function pruefePinAktion(token: string, _: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  try {
    const freigabe = await pruefeLinkPin(token, await absender(), text(daten, "pin"));
    if (freigabe) await setzeFreigabe(token, freigabe);
    revalidatePath(SEITE, "page");
    return { status: "ok", zeitpunkt: Date.now() };
  } catch (fehler) {
    if (fehler instanceof LinkGesperrtFehler || fehler instanceof LinkUngueltigFehler) revalidatePath(SEITE, "page");
    return alsFehler(fehler);
  }
}

/** Beim Ausfüllen: hält die Freigabe am Leben (gleitend). */
export async function verlaengereFreigabeAktion(token: string): Promise<void> {
  const freigabe = await leseFreigabe();
  if (freigabe) await verlaengere(token, await absender(), freigabe);
}

export async function speichereAngabenAktion(token: string, _: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreOeffentlichAus(token, (von, freigabe) => speichereAngaben(token, von, formularDaten(daten), freigabe));
}

export async function ladeNachweisHochAktion(token: string, _: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreOeffentlichAus(token, (von, freigabe) => ladeNachweisHoch(token, von, text(daten, "art"), dateienAus(daten, "datei"), freigabe));
}

export async function entferneNachweisAktion(token: string, _: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreOeffentlichAus(token, (von, freigabe) => entferneNachweis(token, von, text(daten, "id"), freigabe));
}
