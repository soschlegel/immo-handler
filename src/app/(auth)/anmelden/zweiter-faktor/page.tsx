import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DatenFormular } from "@/components/formular/daten-formular";
import { ThemaUmschalter } from "@/components/rahmen/thema-umschalter";
import { RechtlicheLinks } from "@/components/rechtliches/rechtliche-links";
import { Button } from "@/components/ui/button";
import { Meldung } from "@/components/ui/meldung";
import { istEingangFuerMieter } from "@/lib/mieter-eingang";
import { faktorFremd } from "@/server/anmeldung/zweiter-faktor";
import { Karte } from "@/components/ui/karte";
import { ladeSitzungsStand } from "@/server/access/akteur";
import { abbrechenAktion, bestaetigeZweitenFaktorAktion } from "../aktionen";

export const metadata: Metadata = { title: "Zweiter Faktor" };

export default async function ZweiterFaktorSeite() {
  const stand = await ladeSitzungsStand();
  if (stand.stand === "ok") redirect("/");
  if (stand.stand !== "zweiter-faktor") redirect("/anmelden");
  const fremd = istEingangFuerMieter() && (await faktorFremd(stand.userId));

  return (
    <main className="relative flex min-h-screen items-center justify-center px-4 py-12">
      <div className="absolute top-4 right-4">
        <ThemaUmschalter />
      </div>
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="mb-4 flex size-12 items-center justify-center rounded-xl bg-akzent text-akzent-text shadow-karte">
            <ShieldCheck className="size-6" aria-hidden />
          </span>
          <h1 className="text-xl font-semibold tracking-tight">Zweiter Faktor</h1>
          <p className="mt-1 text-sm text-gedaempft">
            Bitte den 6-stelligen Code aus Ihrer Authenticator-App eingeben – oder einen Wiederherstellungscode.
          </p>
        </div>
        <Karte className="p-6">
          {fremd && (
            <Meldung ton="hinweis" className="mb-5">
              Ihr zweiter Faktor stammt noch von der früheren Adresse: Codes der App gelten hier nicht. Bitte geben Sie einen Wiederherstellungscode ein und richten Sie den zweiten Faktor danach unter „Konto“ neu ein. Ohne Wiederherstellungscode bitten Sie Ihren Vermieter, den zweiten Faktor zurückzusetzen.
            </Meldung>
          )}
          <DatenFormular
            aktion={bestaetigeZweitenFaktorAktion}
            felder={[
              {
                name: "code",
                beschriftung: "Code",
                breit: true,
                autoVervollstaendigen: "one-time-code",
                platzhalter: "123456",
              },
            ]}
            absenden="Bestätigen"
          />
          <form action={abbrechenAktion} className="mt-4 text-center">
            <Button type="submit" variante="geist" groesse="klein">
              Abbrechen und abmelden
            </Button>
          </form>
        </Karte>
        <RechtlicheLinks className="mt-6 justify-center" />
      </div>
    </main>
  );
}
