import type { Metadata } from "next";
import { Abschnitt, Abschnitte } from "@/components/einstellungen/abschnitt";
import { AnkerWeiche } from "@/components/einstellungen/anker-weiche";
import { BetreiberHinweis, VermieterListe, VermieterZustand } from "@/components/einstellungen/vermieter-abschnitt";
import { AppInstallation } from "@/components/pwa/app-installation";
import { Karte, KarteInhalt } from "@/components/ui/karte";
import { Verweis } from "@/components/ui/verweis";
import { sichtbarFuer } from "@/lib/ansicht/bereiche";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten } from "@/server/access/regeln";
import { listeVermieterangaben, vermieterZustand } from "@/server/dienste/vermieterangaben";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { SCHONFRIST_FELDER } from "@/components/mietkonto/felder";
import { DAEMPFUNG_FELDER } from "@/components/mieterhoehung/felder";
import { datumZuEingabe, formatiereDatum } from "@/lib/datum";
import { HINWEIS_DAEMPFUNG } from "@/lib/mieterhoehung/indexmiete";
import { holeDaempfung } from "@/server/dienste/mietanpassung";
import { setzeDaempfungAktion } from "../mietverhaeltnisse/mieterhoehung-aktionen";
import { holeMietkontoEinstellungen } from "@/server/dienste/mietkonto";
import { setzeSchonfristAktion } from "../mietverhaeltnisse/mietkonto-aktionen";

export const metadata: Metadata = { title: "Einstellungen" };

/** Bereich „Allgemein“ (alle Rollen): Betreiber (Anker „vermieter“) und App. Ändern der Angaben nur ADMIN. */
export default async function EinstellungenAllgemeinSeite() {
  const akteur = await akteurFuerSeite();
  // Verwaltung nur in der Web-Sitzung als ADMIN (Dienste prüfen das ebenfalls).
  const istAdmin = darfVerwalten(akteur);
  const sichtbar = sichtbarFuer(akteur);
  const [vermieter, vermieterStand, mietkonto, indexmiete] = await Promise.all([
    istAdmin ? listeVermieterangaben(akteur) : null,
    istAdmin ? null : vermieterZustand(akteur),
    holeMietkontoEinstellungen(akteur),
    holeDaempfung(akteur),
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
            <Verweis imText href="/eigentuemer">Eigentümern</Verweis>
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

      {/* Paket „einstieg“: fester Einstieg zur Liste „Was noch fehlt“ (kein eigener Menüpunkt) */}
      <Abschnitt
        id="einrichten"
        titel="Einrichten"
        beschreibung="Was für Abrechnungen, Mietkonto und Steuer-Report noch fehlt – je Punkt mit Link zur Stelle, an der Sie es nachtragen."
      >
        <Karte>
          <KarteInhalt className="text-sm">
            <Verweis href="/einrichten">Was noch fehlt</Verweis>
          </KarteInhalt>
        </Karte>
      </Abschnitt>

      {sichtbar("mietkonto") && (
      <Abschnitt
        id="mietkonto"
        titel="Mietkonto"
        beschreibung={
          <>
            Die Miete ist am dritten Werktag des Monats fällig. Als Rückstand (Übersicht, Mieterliste) zählt ein offener
            Betrag erst nach der Schonfrist.{" "}
            <Verweis imText href="/hilfe#miete-mietkonto">Mehr in der Hilfe</Verweis>
            .
          </>
        }
      >
        <Karte>
          <KarteInhalt className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <span>
              Schonfrist: <strong>{mietkonto.schonfristTage === 1 ? "1 Tag" : `${mietkonto.schonfristTage} Tage`}</strong> nach der Fälligkeit
            </span>
            {istAdmin && (
              <FormularDialog
                knopf="Ändern"
                icon="stift"
                titel="Schonfrist ändern"
                aktion={setzeSchonfristAktion}
                felder={SCHONFRIST_FELDER}
                werte={{ schonfristTage: String(mietkonto.schonfristTage) }}
              />
            )}
          </KarteInhalt>
        </Karte>
      </Abschnitt>
      )}

      {/* Paket „mieterhoehung“: beschlossene, noch nicht verkündete Begrenzung; ohne Datum abgeschaltet */}
      {sichtbar("mietanpassung") && (
      <Abschnitt id="indexmiete" titel="Indexmiete" beschreibung={HINWEIS_DAEMPFUNG}>
        <Karte>
          <KarteInhalt className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <span>
              Dämpfung der Indexmiete gilt ab: <strong>{indexmiete.daempfungAb ? formatiereDatum(indexmiete.daempfungAb) : "gilt nicht (kein Datum)"}</strong>
            </span>
            {istAdmin && (
              <FormularDialog
                knopf="Datum ändern"
                icon="stift"
                titel="Dämpfung der Indexmiete"
                beschreibung="Gilt für Schreiben, die ab diesem Tag zugehen, und nur an Objekten, die als Gebiet mit abgesenkter Kappungsgrenze (15 %) eingetragen sind."
                aktion={setzeDaempfungAktion}
                felder={DAEMPFUNG_FELDER}
                werte={{ daempfungAb: datumZuEingabe(indexmiete.daempfungAb) }}
              />
            )}
          </KarteInhalt>
        </Karte>
      </Abschnitt>
      )}

      {/* Paket „ansicht“: Persönliches steht unter Konto; hier nur der Weg dorthin */}
      <Abschnitt id="persoenlich" titel="Nur für Sie" beschreibung="Ansicht (Eigenheim, Vermietung oder beides) und ob die App beim Fotografieren einen Zuschnitt vorschlägt. Gilt nur für Ihre Anmeldung.">
        <Karte>
          <KarteInhalt className="text-sm">
            <Verweis href="/konto#ansicht">Persönliche Einstellungen unter Konto</Verweis>
          </KarteInhalt>
        </Karte>
      </Abschnitt>

      <Abschnitt
        id="app"
        titel="App"
        beschreibung={
          <>
            Die Immobilienverwaltung als App auf dem Startbildschirm oder Desktop: eigenes Symbol, eigenes Fenster.
            Anleitung für alle Geräte in der{" "}
            <Verweis imText href="/hilfe#app-installieren">Hilfe</Verweis>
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
