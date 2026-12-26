import { Sparkles } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Abschnitt, Abschnitte } from "@/components/einstellungen/abschnitt";
import { AblageAbschnitt } from "@/components/einstellungen/ablage-abschnitt";
import { GmailAbschnittInhalt } from "@/components/einstellungen/gmail-abschnitt";
import { KiEndpunktListe } from "@/components/einstellungen/ki-abschnitt";
import { KiEndpunktDialog } from "@/components/einstellungen/ki-endpunkte";
import { TexterkennungAbschnittInhalt } from "@/components/einstellungen/texterkennung-abschnitt";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Meldung } from "@/components/ui/meldung";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten } from "@/server/access/regeln";
import { basisAdresse } from "@/server/basis-adresse";
import { listeUnbestaetigteEmails } from "@/server/dienste/email-bestaetigung";
import { callbackAdresse, gmailZustand } from "@/server/dienste/gmail-verbindung";
import { kiZustand, listeKiEndpunkte } from "@/server/dienste/ki-endpunkte";
import { texterkennungStand } from "@/server/dienste/texterkennung";

export const metadata: Metadata = { title: "Automatik · Einstellungen" };

/** Bereich „Automatik“ (nur ADMIN in der Web-Sitzung): Gmail-Abruf, KI-Auswertung und Texterkennung. */
export default async function EinstellungenAutomatikSeite({ searchParams }: PageProps<"/einstellungen/automatik">) {
  const akteur = await akteurFuerSeite();
  // Für Nicht-Admins gibt es diesen Bereich nicht (404 wie beim AuditLog, nichts offenlegen).
  if (!darfVerwalten(akteur)) notFound();
  const { gmail: gmailMeldung } = await searchParams;
  const [gmail, kiEndpunkte, ki, basis, ocr, unbestaetigt] = await Promise.all([
    gmailZustand(akteur),
    listeKiEndpunkte(akteur),
    kiZustand(akteur),
    basisAdresse(),
    texterkennungStand(akteur),
    listeUnbestaetigteEmails(akteur),
  ]);

  return (
    <Abschnitte>
      <Abschnitt
        id="gmail"
        titel="Gmail"
        beschreibung="Ein Administrator verbindet sein Gmail-Postfach nur lesend. Abgerufen werden ausschließlich Mails der hinterlegten Adressen; andere Mails werden nie gelesen oder gespeichert. Nichts wird markiert oder gelöscht. Das Senden erlauben Sie getrennt davon mit „Senden erlauben“."
      >
        <GmailAbschnittInhalt
          zustand={gmail}
          meldung={typeof gmailMeldung === "string" ? gmailMeldung : null}
          callback={callbackAdresse(basis)}
          unbestaetigt={unbestaetigt}
        />
      </Abschnitt>

      <Abschnitt
        id="ki"
        titel="KI"
        beschreibung="Welche KI Dokumente auswertet: Anthropic mit API-Key oder ein lokales bzw. anderes Modell über eine OpenAI-kompatible Adresse (Ollama, LM Studio). Höchstens ein Endpunkt ist aktiv."
        aktionen={<KiEndpunktDialog primaer={kiEndpunkte.length === 0} />}
      >
        <Meldung ton="hinweis">
          {ki.satz}
          {ki.quelle === "umgebung" && (
            <span className="mt-0.5 block text-xs font-normal">
              Gilt, solange hier kein Endpunkt eingerichtet ist (ANTHROPIC_API_KEY und ANTHROPIC_MODEL auf dem Server).
            </span>
          )}
        </Meldung>
        {kiEndpunkte.length > 0 ? (
          <KiEndpunktListe endpunkte={kiEndpunkte} />
        ) : (
          <LeererZustand
            icon={Sparkles}
            titel="Noch kein KI-Endpunkt"
            text="Ohne Endpunkt gilt ANTHROPIC_API_KEY aus der Umgebung, falls gesetzt; sonst ist „An die KI senden“ ausgeschaltet."
          />
        )}
        <p className="max-w-3xl text-xs text-gedaempft">
          An die KI geht nur das Dokument, für das jemand „An die KI senden“ wählt – die Datei (PDF oder Bild) bzw. bei
          Endpunkten ohne Dateien der ausgelesene Text (bei Scans und Fotos der per Texterkennung gelesene Text; TIFF
          immer so) –, dazu eine feste Anweisung. Keine anderen Daten, keine Werkzeuge;
          das Ergebnis ist nur ein Vorschlag. Der API-Key wird verschlüsselt gespeichert und nie wieder angezeigt. Adressen
          im eigenen Netz und localhost sind bewusst erlaubt, weil nur Administratoren sie einstellen.
        </p>
      </Abschnitt>

      <Abschnitt
        id="texterkennung"
        titel="Texterkennung"
        beschreibung="Gescannte PDFs ohne Textebene und Fotos von Schriftstücken werden lokal mit Tesseract (Deutsch) gelesen, damit Suche und KI ihren Text finden. Die Originaldatei bleibt unverändert."
      >
        <TexterkennungAbschnittInhalt stand={ocr} />
      </Abschnitt>
      <AblageAbschnitt akteur={akteur} />
    </Abschnitte>
  );
}
