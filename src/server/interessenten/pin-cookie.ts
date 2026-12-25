// Cookie der PIN-Freigabe (Paket „interessenten“): technisch notwendig, nur für Links mit PIN, nur unter der Adresse dieses Links, für
// Skripte nicht lesbar, nie von fremden Seiten mitgeschickt. Setzen geht nur in Server Actions; geprüft wird im Dienst.

import { cookies } from "next/headers";
import { sitzungsCookieName } from "@/server/anmeldung/test-anmeldung";
import type { Freigabe } from "./pin";
import { linkPfad } from "./token";

const sicher = () => sitzungsCookieName().startsWith("__Secure-");
const name = () => `${sicher() ? "__Secure-" : ""}angaben-freigabe`;

export async function leseFreigabe(): Promise<string | null> {
  return (await cookies()).get(name())?.value ?? null;
}

export async function setzeFreigabe(token: string, f: Freigabe): Promise<void> {
  (await cookies()).set(name(), f.wert, { httpOnly: true, sameSite: "strict", secure: sicher(), path: linkPfad(token), maxAge: f.dauerSekunden });
}
