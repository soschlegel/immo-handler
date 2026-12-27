// Dateiansicht (Paket „dateiansicht“): Kopfzeile mit „Zurück“, Name, „Herunterladen“ und – außerhalb der installierten App – „In neuem
// Fenster öffnen“; darunter die Datei. Je Ansicht ruft genau ein Element die Datei ab (Bild oder Rahmen), damit das Protokoll der
// geschützten Dateien stimmt; der Leerzustand ruft nichts ab.

import { Download } from "lucide-react";
import type { ReactNode } from "react";
import { buttonKlassen } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { DateiAdressen } from "@/lib/datei-ansicht";
import { imBrowserAnzeigbar } from "@/lib/dateitypen";
import { BildAnzeige } from "./bild-anzeige";
import { NeuesFensterKnopf } from "./neues-fenster-knopf";
import { NichtAnzeigbar } from "./nicht-anzeigbar";
import { PdfAnzeige } from "./pdf-anzeige";
import { ZurueckKnopf } from "./zurueck-knopf";

export function DateiAnsicht({ adressen, dateiname, mimeTyp, aktion }: { adressen: DateiAdressen; dateiname: string; mimeTyp: string; /** weiterer Knopf im Kopf, nur in der Verwaltung (Paket „pdfversand“) */ aktion?: ReactNode }) {
  const { api, download, ersatz } = adressen;
  const datei = { api, download, dateiname, mimeTyp };
  const anzeigbar = imBrowserAnzeigbar(mimeTyp);
  return (
    <div className="flex h-dvh flex-col">
      <header className="flex items-center gap-2 border-b border-rand bg-flaeche px-3 py-2 sm:gap-3 sm:px-4">
        <ZurueckKnopf ersatz={ersatz} />
        <h1 className="min-w-0 flex-1 truncate text-sm font-semibold sm:text-base" title={dateiname}>
          {dateiname}
        </h1>
        {aktion}
        {anzeigbar && <NeuesFensterKnopf href={api} />}
        <a href={download} download className={cn(buttonKlassen("sekundaer"), "min-h-11 min-w-11 max-sm:px-0")}>
          <Download aria-hidden />
          <span className="max-sm:sr-only">Herunterladen</span>
        </a>
      </header>
      <main className="flex min-h-0 flex-1 flex-col bg-flaeche-2">
        {!anzeigbar ? (
          <NichtAnzeigbar {...datei} text="Der Browser kann diesen Dateityp nicht zeigen. Laden Sie die Datei herunter und öffnen Sie sie mit einem passenden Programm." />
        ) : mimeTyp === "application/pdf" ? (
          <PdfAnzeige {...datei} />
        ) : (
          <BildAnzeige {...datei} />
        )}
      </main>
    </div>
  );
}
