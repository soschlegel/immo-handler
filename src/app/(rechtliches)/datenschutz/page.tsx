import type { Metadata } from "next";
import { Abschnitte, RechtsSeite } from "@/components/rechtliches/rechts-seite";
import { datenschutzAbschnitte } from "@/lib/rechtliches/datenschutz";
import { ladeRechtlichenKontext } from "@/server/rechtliches";

// Öffentlich (src/lib/kopfzeilen.ts, brauchtAnmeldung). Private Installation: nicht in Suchmaschinen.
export const metadata: Metadata = { title: "Datenschutzerklärung", robots: { index: false, follow: false } };
// Hängt vom Stand ab (Betreiber, Anmeldewege, Gmail, KI) – nie zur Bauzeit festschreiben.
export const dynamic = "force-dynamic";

export default async function DatenschutzSeite() {
  return (
    <RechtsSeite titel="Datenschutzerklärung" pfad="/datenschutz">
      <Abschnitte abschnitte={datenschutzAbschnitte(await ladeRechtlichenKontext())} />
    </RechtsSeite>
  );
}
