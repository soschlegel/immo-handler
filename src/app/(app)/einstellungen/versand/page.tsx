import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { sendeTestnachrichtAktion } from "@/app/(app)/postfach/gesendet/aktionen";
import { Abschnitt, Abschnitte } from "@/components/einstellungen/abschnitt";
import { GmailMeldung } from "@/components/einstellungen/gmail-abschnitt";
import { MailEinstellungKarte, SendenErlauben } from "@/components/einstellungen/mail-einstellung";
import { MailKnopf } from "@/components/mail/mail-knopf";
import { Karte, KarteInhalt } from "@/components/ui/karte";
import { Verweis } from "@/components/ui/verweis";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten } from "@/server/access/regeln";
import { basisAdresse } from "@/server/basis-adresse";
import { callbackAdresse } from "@/server/dienste/gmail-verbindung";
import { holeMailEinstellung } from "@/server/dienste/mail-einstellung";

export const metadata: Metadata = { title: "E-Mail-Versand · Einstellungen" };

/** Bereich „E-Mail-Versand“ (nur ADMIN in der Web-Sitzung, Paket „mailversand“). */
export default async function EinstellungenVersandSeite({ searchParams }: PageProps<"/einstellungen/versand">) {
  const akteur = await akteurFuerSeite();
  if (!darfVerwalten(akteur)) notFound();
  const { gmail } = await searchParams;
  const [e, basis] = await Promise.all([holeMailEinstellung(akteur), basisAdresse()]);
  return (
    <Abschnitte>
      <Abschnitt
        id="versand"
        titel="E-Mail-Versand"
        beschreibung={
          <>
            Worüber die App E-Mails sendet: Schreiben an Mieter, Aufträge an Handwerker, Antworten. Jede E-Mail geht erst nach Vorschau und Klick auf „Jetzt senden“ hinaus, nie von selbst.{" "}
            <Verweis imText href="/hilfe#mail-versand">Hilfe</Verweis>
          </>
        }
      >
        <GmailMeldung meldung={typeof gmail === "string" ? gmail : null} callback={callbackAdresse(basis)} />
        <MailEinstellungKarte e={e} />
        {e.stand.bereit && (
          <Karte>
            <KarteInhalt className="flex flex-col gap-3 text-sm">
              <p>Eine kurze Nachricht an {e.testAn} zeigt, ob der Versand klappt.</p>
              <MailKnopf aktion={sendeTestnachrichtAktion} versteckt={{}} text="Testnachricht an mich senden" laeuftText="Wird gesendet …" senden okText={`Gesendet an ${e.testAn}. Bitte im Posteingang nachsehen, auch im Spam-Ordner.`} />
            </KarteInhalt>
          </Karte>
        )}
      </Abschnitt>
      <Abschnitt id="gmail-senden" titel="Senden über Gmail erlauben" beschreibung="Das verbundene Postfach darf zunächst nur gelesen werden. Fürs Senden fragt Google Sie noch einmal um Zustimmung; der Abruf läuft unverändert weiter.">
        <SendenErlauben e={e} />
      </Abschnitt>
    </Abschnitte>
  );
}
