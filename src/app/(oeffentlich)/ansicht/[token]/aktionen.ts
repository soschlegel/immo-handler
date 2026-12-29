"use server";

// Einlösen des Links „Mieterbereich ansehen“ (Paket „mieteradresse“). Ohne Anmeldung: Ausweis ist das Token (src/server/mieteransicht.ts).

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { anmeldeBegrenzung } from "@/server/anmeldung/begrenzung";
import { absender, setzeAnsichtCookie } from "@/server/anmeldung/cookie";
import { MELDUNG_ZU_VIELE } from "@/server/anmeldung/passwort-anmeldung";
import { loeseAnsichtEin } from "@/server/mieteransicht";

export async function oeffneAnsichtAktion(token: string): Promise<AktionsErgebnis> {
  if (!(await anmeldeBegrenzung.einladungJeAbsender.pruefe(await absender())).erlaubt) return { status: "fehler", meldung: MELDUNG_ZU_VIELE };
  const a = await loeseAnsichtEin(String(token));
  if (!a) return { status: "fehler", meldung: "Dieser Link ist abgelaufen oder schon benutzt. Bitte in der Verwaltung neu öffnen." };
  await setzeAnsichtCookie(a.sitzung, a.bis);
  redirect(`/mein/${a.mietverhaeltnisId}`);
}
