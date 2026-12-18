import type { Metadata } from "next";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { EinfachesMarkdown } from "@/lib/markdown";
import { ladeAenderungsprotokoll } from "@/server/aenderungsprotokoll";
import { VERSION } from "@/version";

export const metadata: Metadata = { title: "Hilfe" };

export default async function HilfeSeite() {
  const protokoll = await ladeAenderungsprotokoll();
  return (
    <>
      <Seitenkopf titel="Hilfe" beschreibung={`Kurzanleitung und Änderungsprotokoll · Version ${VERSION}`} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Karte className="self-start">
          <KarteKopf titel="Kurzanleitung" />
          <KarteInhalt className="space-y-3 text-sm leading-relaxed">
            <p>
              Die Immobilienverwaltung bündelt Wohnobjekte, Wohnungen, Mietverhältnisse, Abrechnungen,
              Dokumente und die E-Mails der Hausverwaltung an einem Ort.
            </p>
            <p>
              Links in der Seitenleiste finden Sie alle Bereiche. Bereiche, die noch entstehen, sind als
              „kommt mit Paket …“ gekennzeichnet.
            </p>
            <p>
              Unten in der Seitenleiste, neben der Versionsnummer, wählen Sie helles oder dunkles Erscheinungsbild;
              abmelden können Sie über Ihren Namen unten in der Seitenleiste.
            </p>
            <p>
              Rollen: <strong>Betrachter</strong> sehen alles, <strong>Bearbeiter</strong> dürfen zusätzlich anlegen
              und ändern, <strong>Administratoren</strong> verwalten außerdem Nutzer und Einstellungen.
            </p>
          </KarteInhalt>
        </Karte>
        <Karte>
          <KarteKopf titel="Änderungsprotokoll" />
          <KarteInhalt>
            {protokoll ? (
              <EinfachesMarkdown text={protokoll} ohneErsteUeberschrift />
            ) : (
              <p className="text-sm text-gedaempft">Das Änderungsprotokoll ist nicht verfügbar.</p>
            )}
          </KarteInhalt>
        </Karte>
      </div>
    </>
  );
}
