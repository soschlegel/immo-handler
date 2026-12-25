"use server";

// Server Actions der öffentlichen Formulare (Paket „interessenten“): ohne Sitzung. Alle Prüfungen stehen in interessentenportal.ts; das
// Token kommt gebunden aus der Seite (es steht ohnehin in der Adresse). Fehler gehen nur als feste Texte hinaus, das Protokoll nennt
// weder Token noch Eingaben.

import { revalidatePath } from "next/cache";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { EingabeFehler, ZugriffsFehler } from "@/server/access/fehler";
import { absender } from "@/server/anmeldung/cookie";
import { text } from "@/server/aktion";
import { entferneNachweis, ladeNachweisHoch, speichereAngaben } from "@/server/dienste/interessentenportal";
import { dateienAus } from "@/server/formular-dateien";

async function fuehreOeffentlichAus(arbeit: (von: string) => Promise<void>): Promise<AktionsErgebnis> {
  try {
    await arbeit(await absender());
    revalidatePath("/angaben/[token]", "page");
    return { status: "ok", zeitpunkt: Date.now() };
  } catch (fehler) {
    if (fehler instanceof EingabeFehler) return { status: "fehler", meldung: fehler.message, feldFehler: fehler.feldFehler };
    if (fehler instanceof ZugriffsFehler) return { status: "fehler", meldung: fehler.message };
    console.error("Öffentliches Formular:", fehler instanceof Error ? fehler.name : "unbekannter Fehler");
    return { status: "fehler", meldung: "Das hat nicht geklappt. Bitte erneut versuchen." };
  }
}

export async function speichereAngabenAktion(token: string, _: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreOeffentlichAus((von) => speichereAngaben(token, von, formularDaten(daten)));
}

export async function ladeNachweisHochAktion(token: string, _: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreOeffentlichAus((von) => ladeNachweisHoch(token, von, text(daten, "art"), dateienAus(daten, "datei")));
}

export async function entferneNachweisAktion(token: string, _: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return fuehreOeffentlichAus((von) => entferneNachweis(token, von, text(daten, "id")));
}
