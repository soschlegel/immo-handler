import type { Metadata } from "next";
import { Platzhalter } from "@/components/platzhalter";

export const metadata: Metadata = { title: "Suche" };

export default function SucheSeite() {
  return <Platzhalter titel="Suche" paket={5} beschreibung="Volltextsuche über Dokumente und E-Mails." />;
}
