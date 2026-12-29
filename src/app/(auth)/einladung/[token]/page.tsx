import { KeyRound } from "lucide-react";
import type { Metadata } from "next";
import { DatenFormular } from "@/components/formular/daten-formular";
import { ThemaUmschalter } from "@/components/rahmen/thema-umschalter";
import { RechtlicheLinks } from "@/components/rechtliches/rechtliche-links";
import { Karte } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { anmeldeBegrenzung } from "@/server/anmeldung/begrenzung";
import { absender } from "@/server/anmeldung/cookie";
import { MELDUNG_LINK_UNGUELTIG, pruefeMieterEinladung } from "@/server/anmeldung/mieter-einladung";
import { PASSWORT_MIN } from "@/server/anmeldung/passwort";
import { MELDUNG_ZU_VIELE } from "@/server/anmeldung/passwort-anmeldung";
import { loeseEinladungEinAktion } from "./aktionen";

// Kein Referrer: Die Adresse enthält das Token.
export const metadata: Metadata = { title: "Zugang einrichten", referrer: "no-referrer", robots: { index: false } };

export default async function EinladungSeite({ params }: PageProps<"/einladung/[token]">) {
  const { token } = await params;
  const begrenzt = !(await anmeldeBegrenzung.einladungJeAbsender.pruefe(await absender())).erlaubt;
  const einladung = begrenzt ? null : await pruefeMieterEinladung(token);

  return (
    <main className="relative flex min-h-screen items-center justify-center px-4 py-12">
      <div className="absolute top-4 right-4">
        <ThemaUmschalter />
      </div>
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="mb-4 flex size-12 items-center justify-center rounded-xl bg-akzent text-akzent-text shadow-karte">
            <KeyRound className="size-6" aria-hidden />
          </span>
          <h1 className="text-xl font-semibold tracking-tight">
            {einladung?.zuruecksetzen ? "Neues Passwort setzen" : "Zugang für Mieter einrichten"}
          </h1>
        </div>
        <Karte className="p-6">
          {!einladung ? (
            <Meldung>{begrenzt ? MELDUNG_ZU_VIELE : MELDUNG_LINK_UNGUELTIG}</Meldung>
          ) : (
            <>
              <p className="mb-5 text-sm text-gedaempft">
                Dieser Link gilt für <strong className="break-all text-text">{einladung.email}</strong>. Mit dieser
                Adresse und dem neuen Passwort melden Sie sich danach an. Der Link funktioniert nur einmal.
              </p>
              <DatenFormular
                aktion={loeseEinladungEinAktion.bind(null, token)}
                felder={[
                  {
                    name: "passwort",
                    beschriftung: "Neues Passwort",
                    typ: "passwort",
                    breit: true,
                    pflicht: true,
                    autoVervollstaendigen: "new-password",
                    hinweis: `Mindestens ${PASSWORT_MIN} Zeichen. Ein Satz aus mehreren Wörtern ist gut zu merken.`,
                  },
                  {
                    name: "wiederholung",
                    beschriftung: "Passwort wiederholen",
                    typ: "passwort",
                    breit: true,
                    pflicht: true,
                    autoVervollstaendigen: "new-password",
                  },
                ]}
                absenden="Passwort speichern"
              />
            </>
          )}
        </Karte>
        <RechtlicheLinks className="mt-6 justify-center" />
      </div>
    </main>
  );
}
