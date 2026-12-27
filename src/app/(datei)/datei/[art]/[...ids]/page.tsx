// Dateiansicht der Verwaltung (Paket „dateiansicht“): eigene Seite ohne Menü, damit die Datei den Platz bekommt und „Zurück“ immer da ist.
// Die Datei selbst liefert die Datei-Route mit ihrer Rechteprüfung; hier stehen nur Name und Typ.

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { DateiAnsicht } from "@/components/datei/datei-ansicht";
import { MailSymbolKnopf } from "@/components/mail/mail-symbol-knopf";
import { dateiAdressen } from "@/lib/datei-ansicht";
import { akteurFuerSeite } from "@/server/access/akteur";
import { ladeDateiAngaben } from "@/server/datei-ansicht";
import { holeDokumentMailBereit } from "@/server/dienste/mail-listen";

const lade = cache(async (art: string, pfad: string) => {
  const ids = pfad.split("/");
  const adressen = dateiAdressen("verwaltung", art, ids);
  const akteur = await akteurFuerSeite();
  if (!adressen) notFound();
  return { adressen, ...(await ladeDateiAngaben(akteur, "verwaltung", art, ids)) };
});

export async function generateMetadata({ params }: PageProps<"/datei/[art]/[...ids]">): Promise<Metadata> {
  const { art, ids } = await params;
  return { title: (await lade(art, ids.join("/"))).dateiname };
}

export default async function DateiSeite({ params }: PageProps<"/datei/[art]/[...ids]">) {
  const { art, ids } = await params;
  const datei = await lade(art, ids.join("/"));
  // Paket „pdfversand“: abgelegte Dokumente und Schreiben an Interessenten; Eingang, Fotos und Nachweise nicht. Die Dienste prüfen selbst.
  let aktion = null;
  if (art === "schreiben") aktion = <MailSymbolKnopf ziel={{ interessentId: ids[0], schreibenId: ids[1] }} name="Per E-Mail senden" mitText />;
  else if ((art === "dokument" || art === "vorschau") && (await holeDokumentMailBereit(await akteurFuerSeite(), ids[0]))?.schreibbar) aktion = <MailSymbolKnopf ziel={{ dokumentId: ids[0] }} name="Per E-Mail senden" mitText />;
  return <DateiAnsicht {...datei} aktion={aktion} />;
}
