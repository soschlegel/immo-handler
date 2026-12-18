"use server";

import { signOut } from "@/server/auth";

export async function abmelden() {
  await signOut({ redirectTo: "/anmelden" });
}
