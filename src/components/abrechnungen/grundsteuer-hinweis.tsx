"use client";

// Hinweis an einer Nebenkostenabrechnung: Grundsteuer der Wohnung als Posten übernehmen, einen von Hand angelegten
// Posten „Grundsteuer“ mit ihr verknüpfen oder den Posten aktualisieren. Geändert wird erst nach einer Rückfrage, die
// die Beträge nennt (Vorschlag, Entscheidung des Eigentümers).

import { Landmark } from "lucide-react";
import { uebernimmGrundsteuerAktion } from "@/app/(app)/abrechnungen/aktionen";
import { GesperrtKnopf } from "@/components/formular/gesperrt-knopf";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { formatiereEuro } from "@/lib/geld";

export interface GrundsteuerHinweisDaten {
  jahr: number;
  jahresbetragCent: number;
  betragCent: number;
  voll: boolean;
  schluessel: string;
  /** Betrag des vorhandenen Postens (beim Verknüpfen und Aktualisieren) */
  postenCent: number | null;
  /** Bezeichnung des vorhandenen Postens (beim Verknüpfen) */
  postenBezeichnung: string | null;
  aktion: "uebernehmen" | "verknuepfen" | "aktualisieren";
}

const KNOPF = {
  uebernehmen: { knopf: "Als Posten übernehmen", absenden: "Übernehmen", titel: "Grundsteuer als Posten übernehmen?" },
  verknuepfen: {
    knopf: "Vorhandenen Posten mit der Grundsteuer verknüpfen",
    absenden: "Verknüpfen",
    titel: "Posten mit der Grundsteuer verknüpfen?",
  },
  aktualisieren: { knopf: "Aktualisieren", absenden: "Aktualisieren", titel: "Posten „Grundsteuer“ aktualisieren?" },
} as const;

export function GrundsteuerHinweis({
  daten,
  versteckt,
  gesperrt,
}: {
  daten: GrundsteuerHinweisDaten;
  versteckt: { id: string; baseVersion: string };
  /** Paket „sperre2“: Grund und Weg an einer versendeten Abrechnung */
  gesperrt?: string;
}) {
  const anteil = daten.voll ? "" : ` – ${daten.schluessel}: ${formatiereEuro(daten.betragCent)}`;
  const neu = `${formatiereEuro(daten.betragCent)}${daten.voll ? "" : ` (${daten.schluessel})`}`;
  const text = {
    uebernehmen: `Grundsteuer ${daten.jahr}: ${formatiereEuro(daten.jahresbetragCent)}${anteil}`,
    verknuepfen: `Grundsteuer ${daten.jahr}: ${formatiereEuro(daten.jahresbetragCent)}${anteil}. Der Posten „${daten.postenBezeichnung}“ (${formatiereEuro(daten.postenCent)}) ist von Hand angelegt und noch nicht mit ihr verknüpft.`,
    aktualisieren: `Grundsteuer ${daten.jahr} geändert: Der Posten steht auf ${formatiereEuro(daten.postenCent)}, nach der erfassten Grundsteuer wären es ${neu}.`,
  }[daten.aktion];
  const erklaerung = {
    uebernehmen: "Als umlagefähiger Posten „Grundsteuer“; Summen und Ergebnis werden danach neu berechnet.",
    verknuepfen: "Statt eines zweiten Postens: Der vorhandene Posten wird mit der erfassten Grundsteuer verknüpft, damit sie nicht doppelt zählt.",
    aktualisieren: "„Aktualisieren“ setzt den Betrag des Postens neu; Summen und Ergebnis werden danach neu berechnet.",
  }[daten.aktion];
  const gleich = daten.postenCent === daten.betragCent;
  const rueckfrage = {
    uebernehmen: `Ein neuer umlagefähiger Posten „Grundsteuer“ über ${neu} kommt hinzu.`,
    verknuepfen: gleich
      ? `Der Posten „${daten.postenBezeichnung}“ wird mit der Grundsteuer ${daten.jahr} verknüpft; sein Betrag bleibt ${formatiereEuro(daten.betragCent)}.`
      : `Der Posten „${daten.postenBezeichnung}“ wird mit der Grundsteuer ${daten.jahr} verknüpft; sein Betrag ändert sich von ${formatiereEuro(daten.postenCent)} auf ${neu}.`,
    aktualisieren: `Der Betrag des Postens „Grundsteuer“ ändert sich von ${formatiereEuro(daten.postenCent)} auf ${neu}.`,
  }[daten.aktion];
  const k = KNOPF[daten.aktion];

  return (
    <div role="region" aria-label="Grundsteuer" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-akzent/30 bg-akzent-weich/40 px-4 py-3 text-sm">
      <div className="lesebreite flex min-w-0 flex-[1_1_20rem] items-start gap-3">
        <Landmark className="mt-0.5 size-4 shrink-0 text-akzent" aria-hidden />
        <div className="min-w-0">
          <p className="font-medium break-words">{text}</p>
          <p className="mt-0.5 text-xs text-gedaempft">{erklaerung}</p>
        </div>
      </div>
      <div className="max-w-full min-w-0 [&>button]:h-auto [&>button]:min-h-8 [&>button]:py-1">
        {gesperrt ? (
          <GesperrtKnopf knopf={k.knopf} titel="Posten lassen sich nicht ändern" meldung={gesperrt} />
        ) : (
          <FormularDialog
            knopf={k.knopf}
            titel={k.titel}
            aktion={uebernimmGrundsteuerAktion}
            felder={[]}
            versteckt={versteckt}
            absenden={k.absenden}
            rueckmeldung={daten.aktion === "verknuepfen" ? "Verknüpft" : undefined}
            vorspann={
              <div className="flex flex-col gap-2">
                <p>{rueckfrage}</p>
                <p className="text-gedaempft">Summen und Ergebnis der Abrechnung werden danach aus den Posten neu berechnet.</p>
              </div>
            }
          />
        )}
      </div>
    </div>
  );
}
