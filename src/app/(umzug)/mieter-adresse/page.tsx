import { Building } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { RechtlicheLinks } from "@/components/rechtliches/rechtliche-links";
import { buttonKlassen } from "@/components/ui/button";
import { Karte } from "@/components/ui/karte";
import { mieterAdresse, zielUnterMieterAdresse } from "@/lib/mieter-eingang";

export const metadata: Metadata = { title: "Neue Adresse", referrer: "no-referrer", robots: { index: false, follow: false } };

/**
 * Steht mit gesetzter Mieter-Adresse an der Stelle des Mieterbereichs, der Einladungen und der Links für Interessenten (src/proxy.ts). Sie sagt
 * für jeden Weg dasselbe und prüft nichts: Ob ein Link gilt, zeigt erst die neue Adresse.
 */
export default async function MieterAdresseSeite() {
  const adresse = mieterAdresse();
  if (!adresse) notFound();
  const ziel = zielUnterMieterAdresse(adresse, (await headers()).get("x-mieterweg") ?? "/");
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="mb-4 flex size-12 items-center justify-center rounded-xl bg-akzent text-akzent-text shadow-karte">
            <Building className="size-6" aria-hidden />
          </span>
          <h1 className="text-xl font-semibold tracking-tight">Diese Seite hat eine neue Adresse</h1>
        </div>
        <Karte className="flex flex-col gap-4 p-6 text-sm">
          <p>
            Mieterinnen, Mieter und Mietinteressenten nutzen jetzt <strong className="break-all">{new URL(adresse).host}</strong>. Bitte dort weitermachen und ein Lesezeichen neu setzen.
          </p>
          <a href={ziel} rel="noreferrer" className={buttonKlassen("primaer")}>
            Zur neuen Adresse
          </a>
        </Karte>
        <RechtlicheLinks className="mt-6 justify-center" />
      </div>
    </main>
  );
}
