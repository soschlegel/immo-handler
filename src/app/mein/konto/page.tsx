import type { Metadata } from "next";
import { PasswortKarte, ZweiterFaktorKarte } from "@/components/konto/konto-karten";
import { MieterMitteilungen } from "@/components/erinnerungen/mieter-mitteilungen";
import { AppInstallation } from "@/components/pwa/app-installation";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { MieterSeitenkopf as Seitenkopf } from "@/components/ui/mieter-seitenkopf";
import { mieterFuerSeite } from "@/server/access/akteur";
import { ladeKontoStand } from "@/server/dienste/konto";
import { holeMeineMitteilungen } from "@/server/dienste/mieterportal-mitteilungen";

export const metadata: Metadata = { title: "Konto" };

export default async function MeinKontoSeite() {
  const akteur = await mieterFuerSeite();
  // Die Ansicht der Verwaltung hat kein Konto.
  if (akteur.nurAnsicht) {
    return (
      <>
        <Seitenkopf titel="Konto" />
        <Meldung ton="hinweis">Hier verwaltet der Mieter Passwort, zweiten Faktor und Mitteilungen aufs Gerät. In der Ansicht der Verwaltung ist das nicht zu sehen.</Meldung>
      </>
    );
  }
  const [stand, mitteilungen] = await Promise.all([ladeKontoStand(akteur), holeMeineMitteilungen(akteur)]);
  return (
    <>
      <Seitenkopf titel="Konto" beschreibung={`Anmeldung mit ${akteur.nutzer.email}`} />
      <div className="raster-karte items-start">
        <PasswortKarte />
        <div className="flex flex-col gap-4 self-start">
          {stand.totpFremd && (
            <Meldung ton="hinweis">
              Ihr zweiter Faktor stammt noch von der früheren Adresse, die Codes der App gelten hier nicht. Bitte schalten Sie ihn mit einem weiteren Wiederherstellungscode ab und richten Sie ihn danach neu ein. Haben Sie keinen Code mehr, kann Ihr Vermieter ihn zurücksetzen.
            </Meldung>
          )}
          <ZweiterFaktorKarte stand={stand} />
        </div>
        <Karte id="mitteilungen" className="scroll-mt-6 self-start" data-testid="mieter-mitteilungen">
          <KarteKopf titel="Mitteilungen aufs Gerät" beschreibung="Auf Wunsch meldet sich dieses Gerät, wenn es Neues zu einer Ihrer Schadensmeldungen gibt." />
          <KarteInhalt>
            <MieterMitteilungen erlaubt={mitteilungen.erlaubt} schluessel={mitteilungen.schluessel} geraete={mitteilungen.geraete} />
          </KarteInhalt>
        </Karte>
        <Karte id="app" className="scroll-mt-6 self-start">
          <KarteKopf
            titel="App"
            beschreibung="Den Mieter-Bereich auf den Startbildschirm legen. Es werden keine Daten auf dem Gerät gespeichert."
          />
          <KarteInhalt>
            <AppInstallation />
          </KarteInhalt>
        </Karte>
      </div>
    </>
  );
}
