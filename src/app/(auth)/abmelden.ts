"use server";

// Abmelden für Verwaltung und Mieterbereich; liegt bei der Anmeldung, damit der Eingang der Mieter ohne Code der Verwaltung auskommt.

import { signOut } from "@/server/auth";

export async function abmelden() {
  await signOut({ redirectTo: "/anmelden" });
}
