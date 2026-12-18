import type { Metadata } from "next";
import { Platzhalter } from "@/components/platzhalter";

export const metadata: Metadata = { title: "Einstellungen" };

export default function EinstellungenSeite() {
  return <Platzhalter titel="Einstellungen" paket={5} beschreibung="API-Keys, Gmail-Verbindung, Nutzer und Einladungen, Änderungsprotokoll." />;
}
