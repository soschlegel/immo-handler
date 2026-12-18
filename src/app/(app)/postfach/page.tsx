import type { Metadata } from "next";
import { Platzhalter } from "@/components/platzhalter";

export const metadata: Metadata = { title: "Postfach" };

export default function PostfachSeite() {
  return <Platzhalter titel="Postfach" paket={4} beschreibung="E-Mails der Hausverwaltungen aus Gmail, Zuordnung und Regeln." />;
}
