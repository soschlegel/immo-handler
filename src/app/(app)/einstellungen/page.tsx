import type { Metadata } from "next";
import { Platzhalter } from "@/components/platzhalter";

export const metadata: Metadata = { title: "Einstellungen" };

export default function EinstellungenSeite() {
  return <Platzhalter titel="Einstellungen" beschreibung="API-Keys, Gmail-Verbindung, Nutzer und Einladungen, Änderungsprotokoll." />;
}
