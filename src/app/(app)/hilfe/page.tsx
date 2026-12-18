import type { Metadata } from "next";
import { Fragment } from "react";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { EinfachesMarkdown } from "@/lib/markdown";
import { akteurFuerSeite } from "@/server/access/akteur";
import { ladeAenderungsprotokoll } from "@/server/aenderungsprotokoll";
import { VERSION } from "@/version";
import { HILFE_ABSCHNITTE } from "./abschnitte";

export const metadata: Metadata = { title: "Hilfe" };

export default async function HilfeSeite() {
  await akteurFuerSeite();
  const protokoll = await ladeAenderungsprotokoll();
  return (
    <>
      <Seitenkopf titel="Hilfe" beschreibung={`Kurzanleitung und Änderungsprotokoll · Version ${VERSION}`} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Karte className="self-start">
          {HILFE_ABSCHNITTE.map((a, i) => (
            <Fragment key={a.titel}>
              <KarteKopf titel={a.titel} className={i > 0 ? "border-t" : undefined} />
              <KarteInhalt className={a.klasse}>{a.inhalt}</KarteInhalt>
            </Fragment>
          ))}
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
