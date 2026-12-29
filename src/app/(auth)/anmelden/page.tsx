import { Building, FlaskConical, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DatenFormular } from "@/components/formular/daten-formular";
import { Button } from "@/components/ui/button";
import { Meldung } from "@/components/ui/meldung";
import { Karte } from "@/components/ui/karte";
import { Verweis } from "@/components/ui/verweis";
import { ThemaUmschalter } from "@/components/rahmen/thema-umschalter";
import { RechtlicheLinks } from "@/components/rechtliches/rechtliche-links";
import { istEingangFuerMieter, mieterAdresse } from "@/lib/mieter-eingang";
import { ladeAkteur } from "@/server/access/akteur";
import { adminEmails, istTestAnmeldungAktiv } from "@/server/umgebung";
import { aktiveAnbieter } from "@/server/auth";
import { TEST_PERSON_EMAIL } from "@/server/anmeldung/test-anmeldung";
import { anmeldenMit, meldeMieterAnAktion, testAnmelden, testAnmeldenAlsPerson } from "./aktionen";
import { AnbieterIcon } from "./anbieter-icon";

export const metadata: Metadata = { title: "Anmelden" };

const MELDUNGEN: Record<string, string> = {
  "nicht-freigeschaltet":
    "Diese E-Mail-Adresse ist nicht freigeschaltet. Bitten Sie eine Administratorin oder einen Administrator um eine Einladung.",
  "nicht-verifiziert":
    "Ihre E-Mail-Adresse ist beim Anbieter nicht bestätigt. Bitte bestätigen Sie sie dort und versuchen Sie es erneut.",
  "keine-email": "Der Anbieter hat keine E-Mail-Adresse übermittelt. Bitte geben Sie sie dort frei.",
  AccessDenied: "Die Anmeldung wurde abgelehnt. Ihre E-Mail-Adresse ist nicht freigeschaltet.",
  OAuthAccountNotLinked: "Diese E-Mail-Adresse ist bereits mit einem anderen Anbieter verknüpft.",
  Configuration: "Die Anmeldung ist auf dem Server nicht richtig eingerichtet. Bitte wenden Sie sich an den Betreiber.",
  "mieter-konto": "Mieter melden sich unten mit E-Mail-Adresse und Passwort an, nicht über GitHub oder Google.",
  "zweiter-faktor": "Zu viele falsche Codes. Bitte melden Sie sich erneut an.",
  "teilen-abgemeldet":
    "Sie waren nicht angemeldet – das Geteilte ist dabei verloren gegangen. Bitte melden Sie sich an und teilen Sie die Dateien noch einmal.",
};

function meldung(fehler: string | undefined): string | null {
  if (!fehler) return null;
  return MELDUNGEN[fehler] ?? "Die Anmeldung ist fehlgeschlagen. Bitte versuchen Sie es erneut.";
}

export default async function AnmeldenSeite({ searchParams }: PageProps<"/anmelden">) {
  if (await ladeAkteur()) redirect("/");

  const parameter = await searchParams;
  const roh = parameter.fehler ?? parameter.error;
  const fehler = meldung(Array.isArray(roh) ? roh[0] : roh);
  const eingerichtet = parameter.eingerichtet !== undefined;
  const anbieter = aktiveAnbieter();
  const testAktiv = istTestAnmeldungAktiv();
  const nurMieter = istEingangFuerMieter();
  const adresseMieter = mieterAdresse();

  return (
    <main className="relative flex min-h-screen items-center justify-center px-4 py-12">
      <div className="absolute top-4 right-4">
        <ThemaUmschalter />
      </div>
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="mb-4 flex size-12 items-center justify-center rounded-xl bg-akzent text-akzent-text shadow-karte">
            <Building className="size-6" aria-hidden />
          </span>
          <h1 className="text-xl font-semibold tracking-tight">Immobilienverwaltung</h1>
          <p className="mt-1 text-sm text-gedaempft">
            {nurMieter ? "Zugang für Mieterinnen und Mieter." : "Melden Sie sich mit einem freigeschalteten Konto an."}
          </p>
        </div>

        <Karte className="p-6">
          {eingerichtet && (
            <Meldung ton="hinweis" className="mb-5">
              Ihr Passwort ist gespeichert. Melden Sie sich jetzt unten als Mieter an.
            </Meldung>
          )}
          {fehler && (
            <div
              role="alert"
              className="mb-5 flex gap-2.5 rounded-lg border border-fehler/30 bg-fehler-weich px-3 py-2.5 text-sm text-fehler"
            >
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>{fehler}</span>
            </div>
          )}

          {!nurMieter && (
            <div className="flex flex-col gap-3">
              {anbieter.map((a) => (
                <form key={a.id} action={anmeldenMit.bind(null, a.id)}>
                  <Button type="submit" variante="sekundaer" className="w-full">
                    <AnbieterIcon id={a.id} />
                    Mit {a.name} anmelden
                  </Button>
                </form>
              ))}
              {anbieter.length === 0 && (
                <p className="text-center text-sm text-gedaempft">
                  Es ist noch kein Anmeldeanbieter eingerichtet. Siehe README, Abschnitt „OAuth-Apps anlegen“.
                </p>
              )}
            </div>
          )}

          <div className={nurMieter ? undefined : "mt-6 border-t border-rand pt-5"}>
            {adresseMieter ? (
              <p className="text-sm text-gedaempft">
                Mieterinnen und Mieter melden sich unter{" "}
                <Verweis imText href={adresseMieter}>
                  {new URL(adresseMieter).host}
                </Verweis>{" "}
                an.
              </p>
            ) : (
              <>
                <h2 className="mb-3 text-sm font-semibold">Als Mieter anmelden</h2>
                <DatenFormular
                  aktion={meldeMieterAnAktion}
                  felder={[
                    { name: "email", beschriftung: "E-Mail-Adresse", typ: "email", breit: true, autoVervollstaendigen: "username" },
                    { name: "passwort", beschriftung: "Passwort", typ: "passwort", breit: true, autoVervollstaendigen: "current-password" },
                  ]}
                  absenden="Anmelden"
                  absendenVariante="sekundaer"
                />
                <p className="mt-3 text-xs text-gedaempft">
                  Den Zugang richtet Ihre Vermieterin oder Ihr Vermieter mit einem Einladungslink ein. Passwort vergessen?
                  Bitte dort einen neuen Link anfordern.
                </p>
              </>
            )}
          </div>

          {testAktiv && (
            <div className="mt-6 rounded-lg border border-dashed border-warnung/60 bg-warnung-weich p-4">
              <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-warnung">
                <FlaskConical className="size-4" aria-hidden />
                Entwicklungs-Anmeldung
              </div>
              <p className="mb-3 text-xs text-gedaempft">
                Nur in der Entwicklung verfügbar. Meldet ohne OAuth als {adminEmails()[0]} (Administrator) an.
              </p>
              <form action={testAnmelden}>
                <Button type="submit" variante="sekundaer" groesse="klein" className="w-full">
                  Als Test-Admin anmelden
                </Button>
              </form>
              <div className="mt-4 border-t border-dashed border-warnung/40 pt-3">
                <p className="mb-2 text-xs text-gedaempft">
                  Oder als eingeladene Person (Betrachter oder Bearbeiter, z. B. mit eingeschränktem Zugriff):
                </p>
                <DatenFormular
                  aktion={testAnmeldenAlsPerson}
                  felder={[{ name: "email", beschriftung: "Test-Adresse", typ: "email", breit: true }]}
                  werte={{ email: TEST_PERSON_EMAIL }}
                  absenden="Als Testperson anmelden"
                  absendenVariante="sekundaer"
                />
              </div>
            </div>
          )}
        </Karte>
        <RechtlicheLinks className="mt-6 justify-center" />
      </div>
    </main>
  );
}
