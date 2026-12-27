import { Download, Eye, FileText } from "lucide-react";
import { buttonKlassen } from "@/components/ui/button";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { cn } from "@/lib/cn";
import { TeilenKnopf } from "./teilen-knopf";

const GROSS = "h-12 px-6 text-base";

/**
 * Leerzustand der Dateiansicht. Ruft selbst nichts ab; jeder Knopf ist ein bewusster Abruf. `anzeigen`: Der Browser kann die Datei als ganze
 * Seite zeigen. Dann führt „Anzeigen“ im selben Fenster zur Datei-Route: Die Ansicht bleibt im Verlauf, und die Zurück-Geste führt zu ihr
 * zurück. Deshalb ein gewöhnlicher Link, nie ein neues Fenster.
 */
export function NichtAnzeigbar({ api, download, dateiname, mimeTyp, text, anzeigen = false }: { api: string; download: string; dateiname: string; mimeTyp: string; text: string; anzeigen?: boolean }) {
  return (
    <div className="m-auto w-full max-w-xl p-4">
      <LeererZustand
        icon={FileText}
        titel="Diese Datei lässt sich hier nicht anzeigen"
        text={text}
        className="bg-flaeche"
        aktion={
          <div className="flex flex-wrap justify-center gap-3">
            {anzeigen && (
              <a href={api} className={cn(buttonKlassen("primaer"), GROSS, "max-sm:w-full")}>
                <Eye aria-hidden />
                Anzeigen
              </a>
            )}
            <TeilenKnopf api={api} dateiname={dateiname} mimeTyp={mimeTyp} />
            <a href={download} download className={cn(buttonKlassen(anzeigen ? "sekundaer" : "primaer"), GROSS)}>
              <Download aria-hidden />
              Herunterladen
            </a>
          </div>
        }
      />
    </div>
  );
}
