import type { Metadata } from "next";
import { Platzhalter } from "@/components/platzhalter";

export const metadata: Metadata = { title: "Hausverwaltungen" };

export default function HausverwaltungenSeite() {
  return <Platzhalter titel="Hausverwaltungen" paket={1} beschreibung="Hausverwaltungen mit Ansprechpartnern und Wohnobjekten." />;
}
