import { Download, FileText } from "lucide-react";
import { buttonKlassen } from "@/components/ui/button";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { cn } from "@/lib/cn";
import { NeuesFensterKnopf } from "./neues-fenster-knopf";

/** Leerzustand der Dateiansicht mit großem Download; `fenster`: Adresse, die der Browser außerhalb der Ansicht zeigen könnte. */
export function NichtAnzeigbar({ download, text, fenster }: { download: string; text: string; fenster?: string }) {
  return (
    <div className="m-auto w-full max-w-xl p-4">
      <LeererZustand
        icon={FileText}
        titel="Diese Datei lässt sich hier nicht anzeigen"
        text={text}
        className="bg-flaeche"
        aktion={
          <div className="flex flex-wrap justify-center gap-3">
            <a href={download} download className={cn(buttonKlassen("primaer"), "h-12 px-6 text-base")}>
              <Download aria-hidden />
              Herunterladen
            </a>
            {fenster && <NeuesFensterKnopf href={fenster} />}
          </div>
        }
      />
    </div>
  );
}
