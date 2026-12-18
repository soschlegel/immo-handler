import type { ReactNode } from "react";
import { loescheKiEndpunktAktion } from "@/app/(app)/einstellungen/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte } from "@/components/ui/karte";
import { cn } from "@/lib/cn";
import type { KiEndpunktAnsicht } from "@/server/dienste/ki-endpunkte";
import { ART_BEZEICHNUNG } from "@/server/ki/endpunkt";
import { KiEndpunktDialog, KiEndpunktSchalten, KiEndpunktTesten } from "./ki-endpunkte";

const ZEIT = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", dateStyle: "medium", timeStyle: "short" });

function Wert({ titel, children, className }: { titel: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-xs font-medium text-gedaempft">{titel}</dt>
      <dd className="mt-0.5 break-words">{children}</dd>
    </div>
  );
}

function KeyText({ e }: { e: KiEndpunktAnsicht }) {
  if (e.keyNichtLesbar) return <Abzeichen ton="warnung">nicht lesbar – neu eingeben</Abzeichen>;
  if (!e.keyHinterlegt) return <span className="text-gedaempft">kein Key</span>;
  return <>Key hinterlegt{e.keyEnde && <span className="font-mono text-xs text-gedaempft"> …{e.keyEnde}</span>}</>;
}

function Test({ e }: { e: KiEndpunktAnsicht }) {
  if (!e.letzterTestAm) return <span className="text-gedaempft">noch nicht getestet</span>;
  return (
    <span className="flex flex-col gap-0.5">
      <span>
        <Abzeichen ton={e.letzterTestOk ? "erfolg" : "fehler"}>{e.letzterTestOk ? "ok" : "fehlgeschlagen"}</Abzeichen>{" "}
        <span className="text-xs text-gedaempft">{ZEIT.format(e.letzterTestAm)}</span>
      </span>
      {e.letzterTestMeldung && <span className="text-xs text-gedaempft">{e.letzterTestMeldung}</span>}
    </span>
  );
}

function Loeschen({ e }: { e: KiEndpunktAnsicht }) {
  return (
    <FormularDialog
      knopf="Löschen"
      knopfVariante="geist"
      icon="loeschen"
      titel={`KI-Endpunkt „${e.name}“ löschen?`}
      aktion={loescheKiEndpunktAktion}
      felder={[]}
      versteckt={{ id: e.id }}
      absenden="Endgültig löschen"
      absendenVariante="gefahr"
      vorspann={
        <p className="text-gedaempft">
          {e.aktiv
            ? "Dieser Endpunkt ist aktiv. Danach wertet keine KI mehr aus, bis ein anderer aktiviert ist (gibt es keinen Endpunkt mehr, gilt wieder ANTHROPIC_API_KEY aus der Umgebung, falls gesetzt). "
            : ""}
          Der hinterlegte Key wird mitgelöscht. Bereits ausgewertete Dokumente bleiben unverändert.
        </p>
      }
    />
  );
}

/** Liste der KI-Endpunkte als Karten (passt auch auf schmale Bildschirme). */
export function KiEndpunktListe({ endpunkte }: { endpunkte: KiEndpunktAnsicht[] }) {
  return (
    <Karte>
      <ul className="divide-y divide-rand">
        {endpunkte.map((e) => (
          <li key={e.id} className="flex flex-col gap-4 px-5 py-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium break-words">{e.name}</span>
                  {e.aktiv ? <Abzeichen ton="erfolg">Aktiv</Abzeichen> : <Abzeichen>Inaktiv</Abzeichen>}
                </div>
                <div className="mt-0.5 text-sm text-gedaempft">
                  {ART_BEZEICHNUNG[e.art]} · <span className="font-mono text-xs">{e.modell}</span>
                </div>
              </div>
              <div className="flex flex-wrap items-start gap-1">
                <KiEndpunktSchalten id={e.id} aktiv={e.aktiv} />
                <KiEndpunktDialog endpunkt={e} />
                <Loeschen e={e} />
              </div>
            </div>
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <Wert titel="Adresse" className="sm:col-span-2">
                {e.basisUrl ? <span className="font-mono text-xs break-all">{e.basisUrl}</span> : <span className="text-gedaempft">api.anthropic.com</span>}
              </Wert>
              <Wert titel="API-Key">
                <KeyText e={e} />
              </Wert>
              <Wert titel="Dateien">{e.kannDateien ? "kann Dateien lesen" : "nur ausgelesener Text"}</Wert>
              <Wert titel="Letzter Test" className="sm:col-span-2">
                <Test e={e} />
              </Wert>
              <div className="sm:col-span-2 lg:self-end">
                <KiEndpunktTesten id={e.id} />
              </div>
            </dl>
          </li>
        ))}
      </ul>
    </Karte>
  );
}
