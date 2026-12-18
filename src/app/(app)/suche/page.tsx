import type { Metadata } from "next";
import { Platzhalter } from "@/components/platzhalter";
import { akteurFuerSeite } from "@/server/access/akteur";

export const metadata: Metadata = { title: "Suche" };

export default async function SucheSeite() {
  await akteurFuerSeite();
  return <Platzhalter titel="Suche" beschreibung="Volltextsuche über Dokumente und E-Mails." />;
}
