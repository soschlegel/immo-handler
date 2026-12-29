import { Link2 } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Abschnitt, Abschnitte } from "@/components/einstellungen/abschnitt";
import { LinkListe } from "@/components/interessenten/linkliste";
import { LinkErzeugen } from "@/components/mieter-zugang/zugang-steuerung";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Meldung } from "@/components/ui/meldung";
import { Verweis, ZeilenLink } from "@/components/ui/verweis";
import { formatiereZeitpunkt } from "@/lib/datum";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten } from "@/server/access/regeln";
import { listeEinladungslinks } from "@/server/dienste/interessenten-linkliste";
import { holeMieterAdresse, type MieterAdresseStand } from "@/server/dienste/mieteradresse";

export const metadata: Metadata = { title: "Mieter-Adresse · Einstellungen" };

type Mieter = MieterAdresseStand["alteFaktoren"][number];

function MieterZeile({ m, text, children }: { m: Mieter; text: string; children?: ReactNode }) {
  return (
    <li data-linkzeile className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3.5 text-sm">
      <span className="min-w-0">
        <ZeilenLink href={`/mietverhaeltnisse/${m.mietverhaeltnisId}`}>{m.name}</ZeilenLink>
        <span className="block text-xs text-gedaempft">
          {m.mietverhaeltnis.wohnung.wohnobjekt.name} · {m.mietverhaeltnis.wohnung.bezeichnung}
        </span>
        <span className="block text-xs text-gedaempft">{text}</span>
      </span>
      {children}
    </li>
  );
}

const LISTE = "max-w-3xl divide-y divide-rand rounded-xl border border-rand bg-flaeche";

/** Bereich „Mieter-Adresse“ (Paket „mieteradresse“, nur ADMIN in der Web-Sitzung): Adresse und was nach der Umstellung neu zu verschicken ist. */
export default async function MieterAdresseEinstellungen() {
  const akteur = await akteurFuerSeite();
  if (!darfVerwalten(akteur)) notFound();
  const [{ adresse, einladungen, alteFaktoren }, links] = await Promise.all([holeMieterAdresse(akteur), listeEinladungslinks(akteur, { proSeite: 200 })]);
  return (
    <Abschnitte>
      <Abschnitt id="adresse" titel="Mieter-Adresse" beschreibung="Unter welcher Adresse Mieter und Interessenten arbeiten. Eingestellt wird sie auf dem Server (MIETER_URL).">
        {adresse ? (
          <Meldung ton="hinweis">
            Mieter und Interessenten nutzen <strong className="break-all">{adresse}</strong>. Neue Links zeigen dorthin; hier können sie sich nicht mehr anmelden.
          </Meldung>
        ) : (
          <Meldung ton="hinweis">Keine eigene Adresse eingestellt: Mieterbereich und Links für Interessenten laufen unter der Adresse der Verwaltung.</Meldung>
        )}
      </Abschnitt>

      <Abschnitt
        id="einladungen"
        titel={`Offene Einladungslinks für Mieter (${einladungen.length})`}
        beschreibung="Ein Link lässt sich nicht noch einmal anzeigen. Neu erzeugen und verschicken; der alte wird damit ungültig."
      >
        {einladungen.length === 0 ? (
          <LeererZustand kompakt icon={Link2} titel="Keine offenen Einladungslinks." />
        ) : (
          <ul className={LISTE} aria-label="Offene Einladungslinks für Mieter">
            {einladungen.map((e) => (
              // Schlüssel ist der Mieter, nicht die Einladung: Der neue Link ersetzt sie, und das Popup mit dem Link muss offen bleiben.
              <MieterZeile key={e.mieter.id} m={e.mieter} text={`${e.zuruecksetzen ? "Passwort zurücksetzen" : "Zugang einrichten"}, erzeugt ${formatiereZeitpunkt(e.erstelltAm)} Uhr, gilt bis ${formatiereZeitpunkt(e.laeuftAbAm)} Uhr`}>
                {e.mieter.email && <LinkErzeugen mieterId={e.mieter.id} beschriftung="Neuen Link erzeugen" zweiterFaktor={e.zweiterFaktor} />}
              </MieterZeile>
            ))}
          </ul>
        )}
      </Abschnitt>

      {alteFaktoren.length > 0 && (
        <Abschnitt
          id="zweiter-faktor"
          titel={`Zweiter Faktor von früher (${alteFaktoren.length})`}
          beschreibung="Diese Mieter haben ihren zweiten Faktor noch unter der alten Adresse eingerichtet. Unter der Mieter-Adresse gelten nur noch ihre Wiederherstellungscodes; danach richten sie ihn neu ein. Hat jemand keine Codes mehr, hilft am Mietverhältnis „Passwort zurücksetzen“ mit dem Haken „Zweiten Faktor entfernen“."
        >
          <ul className={LISTE} aria-label="Zweiter Faktor von früher">
            {alteFaktoren.map((m) => (
              <MieterZeile key={m.id} m={m} text={m.email ?? "ohne E-Mail-Adresse"} />
            ))}
          </ul>
        </Abschnitt>
      )}

      <Abschnitt
        id="interessenten"
        titel={`Offene Links für Interessenten (${links.gesamt})`}
        beschreibung="Neu erzeugen führt an den Vorgang, an dem der Link entstanden ist."
        aktionen={links.seiten > 1 && <Verweis href="/interessenten/links">Alle offenen Links</Verweis>}
      >
        <LinkListe links={links.eintraege} jetzt={new Date()} mitOrt leerText="Keine offenen Links für Interessenten." />
      </Abschnitt>
    </Abschnitte>
  );
}
