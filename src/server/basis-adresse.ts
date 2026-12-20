import { headers } from "next/headers";

/** Öffentliche Adresse der App für Seiten (Beispiele, Weiterleitungs-URI): AUTH_URL, sonst aus der Anfrage. */
export async function basisAdresse(): Promise<string> {
  if (process.env.AUTH_URL) return process.env.AUTH_URL.replace(/\/+$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
