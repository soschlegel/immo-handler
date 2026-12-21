import type { Metadata } from "next";
import Link from "next/link";
import { Abschnitt, Abschnitte } from "@/components/einstellungen/abschnitt";
import { AnkerWeiche } from "@/components/einstellungen/anker-weiche";
import { BetreiberHinweis, VermieterListe, VermieterZustand } from "@/components/einstellungen/vermieter-abschnitt";
import { AppInstallation } from "@/components/pwa/app-installation";
import { Karte, KarteInhalt } from "@/components/ui/karte";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten } from "@/server/access/regeln";
import { listeVermieterangaben, vermieterZustand } from "@/server/dienste/vermieterangaben";

export const metadata: Metadata = { title: "Einstellungen" };

/** Bereich „Allgemein“ (alle Rollen): Betreiber (Anker „vermieter“) und App. Ändern der Angaben nur ADMIN. */
export default async function EinstellungenAllgemeinSeite() {
  const akteur = await akteurFuerSeite();
  // Verwaltung nur in der Web-Sitzung als ADMIN (Dienste prüfen das ebenfalls).
  const istAdmin = darfVerwalten(akteur);
  const [vermieter, vermieterStand] = await Promise.all([
    istAdmin ? listeVermieterangaben(akteur) : null,
    istAdmin ? null : vermieterZustand(akteur),
  ]);

  return (
    <Abschnitte>
      <AnkerWeiche verwalten={istAdmin} />
      <Abschnitt
        id="vermieter"
        titel="Betreiber"
        beschreibung={
          <>
            Angaben für die Installation: Impressum, Datenschutzerklärung und Rückfall für Mietverträge und andere
            Dokumente, wenn einem Objekt kein Eigentümer zugeordnet ist. Wem die Objekte gehören, steht bei den{" "}
            <Link href="/eigentuemer" className="underline underline-offset-4 hover:text-akzent">
              Eigentümern
            </Link>
            .
          </>
        }
      >
        <BetreiberHinweis admin={Boolean(vermieter)} standard={vermieter?.[0] ?? null} />
        {vermieter ? (
          <VermieterListe angaben={vermieter} />
        ) : (
          vermieterStand && <VermieterZustand zustand={vermieterStand} />
        )}
      </Abschnitt>

      <Abschnitt
        id="app"
        titel="App"
        beschreibung={
          <>
            Die Immobilienverwaltung als App auf dem Startbildschirm oder Desktop: eigenes Symbol, eigenes Fenster.
            Anleitung für alle Geräte in der{" "}
            <Link href="/hilfe#app-installieren" className="underline underline-offset-4 hover:text-akzent">
              Hilfe
            </Link>
            .
          </>
        }
      >
        <Karte>
          <KarteInhalt>
            <AppInstallation />
          </KarteInhalt>
        </Karte>
      </Abschnitt>
    </Abschnitte>
  );
}
