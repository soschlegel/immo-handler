import type { Metadata } from "next";
import { Platzhalter } from "@/components/platzhalter";

export const metadata: Metadata = { title: "Wohnobjekte" };

export default function WohnobjekteSeite() {
  return <Platzhalter titel="Wohnobjekte" paket={1} beschreibung="Wohnobjekte mit Hausverwaltung und Wohnungen." />;
}
