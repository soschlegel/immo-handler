import type { Metadata } from "next";
import { Platzhalter } from "@/components/platzhalter";

export const metadata: Metadata = { title: "Abrechnungen" };

export default function AbrechnungenSeite() {
  return <Platzhalter titel="Abrechnungen" paket={2} beschreibung="Hausgeld- und Nebenkostenabrechnungen nach Jahr." />;
}
