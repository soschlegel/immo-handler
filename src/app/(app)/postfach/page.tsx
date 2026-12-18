import type { Metadata } from "next";
import { Platzhalter } from "@/components/platzhalter";

export const metadata: Metadata = { title: "Postfach" };

export default function PostfachSeite() {
  return <Platzhalter titel="Postfach" beschreibung="E-Mails der Hausverwaltungen aus Gmail, Zuordnung und Regeln." />;
}
