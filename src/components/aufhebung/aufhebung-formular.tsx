"use client";

// Entwurf eines Aufhebungsvertrags bearbeiten (Paket „kuendigung“): Felder in Abschnitten, Speichern auch unfertig. Erzeugt
// wird der gespeicherte Stand; solange Eingaben ungespeichert sind, ist „Vertrag erzeugen“ deshalb gesperrt.

import { useRef, useState } from "react";
import { erzeugeAufhebungsvertragAktion, speichereAufhebungsvertragAktion } from "@/app/(app)/aufhebungsvertraege/aktionen";
import { DatenFormular } from "@/components/formular/daten-formular";
import { FormularDialog } from "@/components/formular/formular-dialog";
import type { FeldDefinition } from "@/components/formular/typen";
import { useUngespeichert } from "@/components/formular/ungespeichert";

export function AufhebungFormular({ id, version, felder, werte, offen }: { id: string; version: number; felder: FeldDefinition[]; werte: Record<string, string>; /** offene Angaben (Bezeichnungen) im gespeicherten Stand */ offen: string[] }) {
  const formular = useRef<HTMLDivElement>(null);
  const meldeAnWaechter = useUngespeichert("Aufhebungsvertrag", { bereich: formular });
  const [geaendert, setGeaendert] = useState(false);
  const melde = (ja: boolean) => {
    setGeaendert(ja);
    meldeAnWaechter(ja);
  };
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div ref={formular} onInput={() => melde(true)} onChange={() => melde(true)}>
        <DatenFormular
          aktion={speichereAufhebungsvertragAktion}
          felder={felder}
          werte={werte}
          versteckt={{ id, baseVersion: String(version) }}
          absenden="Zwischenspeichern"
          absendenVariante={geaendert ? "primaer" : "sekundaer"}
          mitAbschnitten
          bezeichnung="Aufhebungsvertrag"
          rueckmeldung="Gespeichert"
          onGespeichert={() => melde(false)}
        />
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-rand pt-4 text-sm" data-erzeugen>
        {geaendert ? (
          <p className="text-gedaempft">Ungespeicherte Änderungen – zum Erzeugen bitte zuerst zwischenspeichern.</p>
        ) : offen.length > 0 ? (
          <p className="text-gedaempft">Zum Erzeugen fehlt noch: {offen.join(", ")}.</p>
        ) : (
          <FormularDialog
            knopf="Vertrag erzeugen"
            knopfVariante="primaer"
            titel="Aufhebungsvertrag erzeugen?"
            aktion={erzeugeAufhebungsvertragAktion}
            felder={[]}
            versteckt={{ id, baseVersion: String(version) }}
            absenden="Vertrag erzeugen"
            rueckmeldung="Vertrag erzeugt"
            vorspann={
              <div className="space-y-2 text-sm">
                <p>Der Vertrag wird als PDF erzeugt und am Mietverhältnis abgelegt. Danach lässt sich dieser Entwurf nicht mehr ändern; für Änderungen kopieren Sie ihn.</p>
                <p className="font-medium">Muster ohne Rechtsberatung: Bitte vor der Verwendung prüfen lassen.</p>
              </div>
            }
          />
        )}
      </div>
    </div>
  );
}
