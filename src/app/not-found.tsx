import type { Metadata } from "next";
import { NichtGefunden } from "@/components/ui/nicht-gefunden";

export const metadata: Metadata = { title: "Nicht gefunden", robots: { index: false, follow: false } };

/** Unbekannte Adressen (ohne Anmeldung erreichbar): kein Rahmen, Rückweg zur Startseite. */
export default function NichtGefundenSeite() {
  return (
    <main className="min-h-dvh">
      <NichtGefunden zurueck="/" zurueckText="Zur Startseite" />
    </main>
  );
}
