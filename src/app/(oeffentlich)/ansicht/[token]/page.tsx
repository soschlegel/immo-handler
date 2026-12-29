import { Eye } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DatenFormular } from "@/components/formular/daten-formular";
import { Karte } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { istEingangFuerMieter } from "@/lib/mieter-eingang";
import { ANSICHT_MINUTEN } from "@/lib/mieteransicht";
import { anmeldeBegrenzung } from "@/server/anmeldung/begrenzung";
import { absender } from "@/server/anmeldung/cookie";
import { ansichtLinkGilt } from "@/server/mieteransicht";
import { oeffneAnsichtAktion } from "./aktionen";

// Kein Referrer: Die Adresse enthält das Token.
export const metadata: Metadata = { title: "Mieterbereich ansehen", referrer: "no-referrer", robots: { index: false, follow: false } };

/** Ziel des Links aus der Verwaltung. Eingelöst wird erst mit dem Knopf, damit Vorschau-Abrufe den Link nicht verbrauchen. */
export default async function AnsichtSeite({ params }: PageProps<"/ansicht/[token]">) {
  // In der Verwaltung gibt es keine Ansicht.
  if (!istEingangFuerMieter()) notFound();
  const { token } = await params;
  const gilt = anmeldeBegrenzung.einladungJeAbsender.pruefe(await absender()).erlaubt && (await ansichtLinkGilt(token));
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="mb-4 flex size-12 items-center justify-center rounded-xl bg-akzent text-akzent-text shadow-karte">
            <Eye className="size-6" aria-hidden />
          </span>
          <h1 className="text-xl font-semibold tracking-tight">Mieterbereich ansehen</h1>
        </div>
        <Karte className="p-6">
          {gilt ? (
            <>
              <p className="mb-5 text-sm text-gedaempft">Sie sehen den Bereich so wie der Mieter, für {ANSICHT_MINUTEN} Minuten und nur zum Lesen. Der Link funktioniert einmal.</p>
              <DatenFormular aktion={oeffneAnsichtAktion.bind(null, token)} felder={[]} absenden="Ansicht öffnen" />
            </>
          ) : (
            <Meldung>Dieser Link ist abgelaufen oder schon benutzt. Bitte in der Verwaltung neu öffnen.</Meldung>
          )}
        </Karte>
      </div>
    </main>
  );
}
