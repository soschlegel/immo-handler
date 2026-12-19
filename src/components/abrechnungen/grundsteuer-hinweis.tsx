"use client";

// Hinweis an einer Nebenkostenabrechnung: Grundsteuer der Wohnung als Posten übernehmen bzw. den Posten aktualisieren.
// Übernommen wird erst auf Knopfdruck (Vorschlag, Entscheidung des Eigentümers).

import { Landmark } from "lucide-react";
import { startTransition, useActionState } from "react";
import { uebernimmGrundsteuerAktion } from "@/app/(app)/abrechnungen/aktionen";
import { START } from "@/components/formular/typen";
import { Button } from "@/components/ui/button";
import { formatiereEuro } from "@/lib/geld";

export interface GrundsteuerHinweisDaten {
  jahr: number;
  jahresbetragCent: number;
  betragCent: number;
  voll: boolean;
  schluessel: string;
  /** Betrag des vorhandenen Postens (nur beim Aktualisieren) */
  postenCent: number | null;
  aktion: "uebernehmen" | "aktualisieren";
}

export function GrundsteuerHinweis({ daten, versteckt }: { daten: GrundsteuerHinweisDaten; versteckt: { id: string; baseVersion: string } }) {
  const [zustand, ausloesen, laeuft] = useActionState(uebernimmGrundsteuerAktion, START);
  const anteil = daten.voll ? "" : ` – ${daten.schluessel}: ${formatiereEuro(daten.betragCent)}`;
  const text =
    daten.aktion === "uebernehmen"
      ? `Grundsteuer ${daten.jahr}: ${formatiereEuro(daten.jahresbetragCent)}${anteil}`
      : `Grundsteuer ${daten.jahr} geändert: Der Posten steht auf ${formatiereEuro(daten.postenCent)}, nach der erfassten Grundsteuer wären es ${formatiereEuro(daten.betragCent)}${daten.voll ? "" : ` (${daten.schluessel})`}.`;

  return (
    <div role="region" aria-label="Grundsteuer" className="flex flex-col gap-3 rounded-xl border border-akzent/30 bg-akzent-weich/40 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <Landmark className="mt-0.5 size-4 shrink-0 text-akzent" aria-hidden />
        <div className="min-w-0">
          <p className="font-medium break-words">{text}</p>
          <p className="mt-0.5 text-xs text-gedaempft">
            {daten.aktion === "uebernehmen"
              ? "Als umlagefähiger Posten „Grundsteuer“; Summen und Ergebnis werden danach neu berechnet."
              : "„Aktualisieren“ setzt den Betrag des Postens neu; Summen und Ergebnis werden danach neu berechnet."}
          </p>
          {zustand.status === "fehler" && (
            <p role="alert" className="mt-1 text-xs font-medium text-fehler">
              {zustand.meldung}
            </p>
          )}
        </div>
      </div>
      <Button
        variante="sekundaer"
        groesse="klein"
        disabled={laeuft}
        className="self-start sm:self-center"
        onClick={() => {
          const f = new FormData();
          f.set("id", versteckt.id);
          f.set("baseVersion", versteckt.baseVersion);
          startTransition(() => ausloesen(f));
        }}
      >
        {laeuft ? "Bitte warten …" : daten.aktion === "uebernehmen" ? "Als Posten übernehmen" : "Aktualisieren"}
      </Button>
    </div>
  );
}
