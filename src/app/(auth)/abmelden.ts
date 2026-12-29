"use server";

// Abmelden für Verwaltung und Mieterbereich; liegt bei der Anmeldung, damit der Eingang der Mieter ohne Code der Verwaltung auskommt.

import { redirect } from "next/navigation";
import { leseAnsichtCookie, loescheAnsichtCookie } from "@/server/anmeldung/cookie";
import { signOut } from "@/server/auth";
import { ansichtAkteur, beendeAnsicht } from "@/server/mieteransicht";

export async function abmelden() {
  // Eine Ansicht der Verwaltung beenden, ohne eine eigene Anmeldung in diesem Browser anzutasten
  const ansicht = await leseAnsichtCookie();
  if (await ansichtAkteur(ansicht)) {
    await beendeAnsicht(ansicht);
    await loescheAnsichtCookie();
    redirect("/anmelden");
  }
  await signOut({ redirectTo: "/anmelden" });
}
