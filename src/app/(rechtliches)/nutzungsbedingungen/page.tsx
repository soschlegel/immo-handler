import type { Metadata } from "next";
import { Abschnitte, RechtsSeite } from "@/components/rechtliches/rechts-seite";
import { nutzungsAbschnitte } from "@/lib/rechtliches/nutzungsbedingungen";
import { ladeRechtlichenKontext } from "@/server/rechtliches";

// Öffentlich (src/lib/kopfzeilen.ts, brauchtAnmeldung). Private Installation: nicht in Suchmaschinen.
export const metadata: Metadata = { title: "Nutzungsbedingungen", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function NutzungsbedingungenSeite() {
  return (
    <RechtsSeite titel="Nutzungsbedingungen" pfad="/nutzungsbedingungen">
      <Abschnitte abschnitte={nutzungsAbschnitte(await ladeRechtlichenKontext())} />
    </RechtsSeite>
  );
}
