"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { absender, leseAnsichtCookie, leseSitzungsToken, loescheAnsichtCookie, loescheSitzungsCookie, setzeSitzungsCookie } from "@/server/anmeldung/cookie";
import { meldeMieterAn } from "@/server/anmeldung/passwort-anmeldung";
import { erstelleTestSitzung, erstelleTestSitzungFuer, sitzungsCookieName } from "@/server/anmeldung/test-anmeldung";
import { bestaetigeSitzung } from "@/server/anmeldung/zweiter-faktor";
import { text } from "@/server/aktion";
import { signIn, signOut } from "@/server/auth";

export async function anmeldenMit(anbieter: "github" | "google") {
  await signIn(anbieter, { redirectTo: "/" });
}

/** Entwicklungs-Anmeldung: nur wirksam, wenn der Test-Schalter es erlaubt (prüft erstelleTestSitzung). */
export async function testAnmelden() {
  const { sessionToken, expires } = await erstelleTestSitzung();
  const speicher = await cookies();
  speicher.set(sitzungsCookieName(), sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: sitzungsCookieName().startsWith("__Secure-"),
    expires,
  });
  redirect("/");
}

/** Entwicklungs-Anmeldung als freigeschaltete Person (z. B. mit eingeschränkter Sicht); gleicher Schalter. */
export async function testAnmeldenAlsPerson(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  let sitzung: { sessionToken: string; expires: Date };
  try {
    sitzung = await erstelleTestSitzungFuer(text(daten, "email"));
  } catch (fehler) {
    return { status: "fehler", meldung: fehler instanceof Error ? fehler.message : "Anmeldung nicht möglich." };
  }
  const speicher = await cookies();
  speicher.set(sitzungsCookieName(), sitzung.sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: sitzungsCookieName().startsWith("__Secure-"),
    expires: sitzung.expires,
  });
  redirect("/");
}

/** Passwort-Anmeldung für Mieter. Immer dieselbe Meldung bei Fehlern; Eingaben werden nicht zurückgegeben. */
export async function meldeMieterAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const e = await meldeMieterAn({ email: text(daten, "email"), passwort: text(daten, "passwort") }, await absender());
  if (!e.ok) return { status: "fehler", meldung: e.meldung };
  await setzeSitzungsCookie(e.sessionToken, e.expires);
  if (await leseAnsichtCookie()) await loescheAnsichtCookie();
  redirect(e.zweiterFaktor ? "/anmelden/zweiter-faktor" : "/mein");
}

/** Zweiter Faktor: Code aus der App oder Wiederherstellungscode. Nach zu vielen Versuchen ist die Sitzung weg. */
export async function bestaetigeZweitenFaktorAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const r = await bestaetigeSitzung(await leseSitzungsToken(), text(daten, "code"));
  if (r.status === "falsch") {
    return { status: "fehler", meldung: "Der Code stimmt nicht.", feldFehler: { code: "Bitte den aktuellen Code prüfen." } };
  }
  if (r.status === "verworfen") {
    await loescheSitzungsCookie();
    redirect("/anmelden?fehler=zweiter-faktor");
  }
  if (r.status === "keine") redirect("/anmelden");
  redirect("/");
}

/** Anmeldung abbrechen (beim zweiten Faktor): Sitzung beenden. */
export async function abbrechenAktion() {
  await signOut({ redirectTo: "/anmelden" });
}
