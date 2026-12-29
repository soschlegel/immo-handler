"use server";

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { anmeldeBegrenzung } from "@/server/anmeldung/begrenzung";
import { absender } from "@/server/anmeldung/cookie";
import { loeseMieterEinladungEin, MELDUNG_LINK_UNGUELTIG } from "@/server/anmeldung/mieter-einladung";
import { MELDUNG_ZU_VIELE } from "@/server/anmeldung/passwort-anmeldung";
import { text } from "@/server/aktion";

/** Passwort setzen und den Link einlösen. Das Token kommt gebunden aus der Seite (steht ohnehin in der Adresse). */
export async function loeseEinladungEinAktion(token: string, _: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  if (!(await anmeldeBegrenzung.einladungJeAbsender.pruefe(await absender())).erlaubt) {
    return { status: "fehler", meldung: MELDUNG_ZU_VIELE };
  }
  const r = await loeseMieterEinladungEin(token, text(daten, "passwort"), text(daten, "wiederholung"));
  if (r.status === "ungueltig") return { status: "fehler", meldung: MELDUNG_LINK_UNGUELTIG };
  if (r.status === "passwort") return { status: "fehler", meldung: "Bitte das Passwort prüfen.", feldFehler: r.feldFehler };
  redirect("/anmelden?eingerichtet=1");
}
