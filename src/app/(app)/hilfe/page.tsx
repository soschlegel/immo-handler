import type { Metadata } from "next";
import { HilfeAnleitung } from "@/components/hilfe/hilfe-anleitung";
import { Karte, KarteInhalt } from "@/components/ui/karte";
import { Reiter } from "@/components/ui/reiter";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { textAusInhalt } from "@/lib/hilfe/gliederung";
import { EinfachesMarkdown } from "@/lib/markdown";
import { akteurFuerSeite } from "@/server/access/akteur";
import { ladeAenderungsprotokoll } from "@/server/aenderungsprotokoll";
import { VERSION } from "@/version";
import { HILFE_ABSCHNITTE, HILFE_START_OFFEN } from "./abschnitte";

export const metadata: Metadata = { title: "Hilfe" };

export default async function HilfeSeite({ searchParams }: PageProps<"/hilfe">) {
  await akteurFuerSeite();
  const { reiter } = await searchParams;
  const protokoll = await ladeAenderungsprotokoll();
  const abschnitte = HILFE_ABSCHNITTE.map((a) => ({
    id: a.id,
    gruppe: a.gruppe,
    titel: a.titel,
    kurz: a.kurz,
    text: textAusInhalt(a.inhalt),
    klasse: a.klasse,
    inhalt: a.inhalt,
  }));
  return (
    <>
      <Seitenkopf titel="Hilfe" beschreibung={`Anleitung und Änderungsprotokoll · Version ${VERSION}`} />
      <Reiter
        start={reiter === "protokoll" ? "protokoll" : "anleitung"}
        reiter={[
          {
            id: "anleitung",
            titel: "Anleitung",
            inhalt: <HilfeAnleitung abschnitte={abschnitte} startOffen={HILFE_START_OFFEN} />,
          },
          {
            id: "protokoll",
            titel: "Änderungsprotokoll",
            inhalt: (
              <Karte className="max-w-4xl">
                <KarteInhalt className="sm:px-6 sm:py-5">
                  {protokoll ? (
                    <div className="max-w-[80ch]">
                      <EinfachesMarkdown text={protokoll} ohneErsteUeberschrift />
                    </div>
                  ) : (
                    <p className="text-sm text-gedaempft">Das Änderungsprotokoll ist nicht verfügbar.</p>
                  )}
                </KarteInhalt>
              </Karte>
            ),
          },
        ]}
      />
    </>
  );
}
