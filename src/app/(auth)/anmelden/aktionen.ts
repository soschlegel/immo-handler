"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { erstelleTestSitzung, sitzungsCookieName } from "@/server/anmeldung/test-anmeldung";
import { signIn } from "@/server/auth";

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
