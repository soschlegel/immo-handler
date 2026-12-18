import type { Metadata } from "next";
import { Platzhalter } from "@/components/platzhalter";
import { akteurFuerSeite } from "@/server/access/akteur";

export const metadata: Metadata = { title: "Postfach" };

export default async function PostfachSeite() {
  await akteurFuerSeite();
  return <Platzhalter titel="Postfach" beschreibung="E-Mails der Hausverwaltungen aus Gmail, Zuordnung und Regeln." />;
}
