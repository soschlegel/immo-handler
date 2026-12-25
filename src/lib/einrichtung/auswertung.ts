// Auswertung der Liste „Was noch fehlt“ (Paket „einstieg“): Fortschritt, Ausblenden je Person und die Karte der
// Übersicht. Reine Funktionen.
//
// Regeln:
// 1. Fortschritt zählt Prüfungen der Wichtigkeit „nötig“, die für die Person gelten und nicht ausgeblendet sind;
//    erledigt ist eine Prüfung ohne Fund. Beispiel: 9 nötige Prüfungen, eine ausgeblendet, zwei mit Funden →
//    „6 von 8 nötigen Punkten erledigt“.
// 2. Eine ausgeblendete Prüfung („brauche ich nicht“) zeigt keine Funde mehr, zählt nicht im Fortschritt und nicht für
//    die Karte; sie steht unter „Ausgeblendet“ und lässt sich wieder einblenden.
//    `ohne` (Paket „ansicht“) lässt Prüfungen ganz weg, die in der Ansicht der Person nichts zu suchen haben.
// 3. Die Karte der Übersicht erscheint, solange nötige Funde offen sind. Weggeklickt merkt sie sich die Schlüssel der
//    nötigen Funde in diesem Moment und kehrt zurück, sobald ein nötiger Fund offen ist, der damals nicht dabei war.

import { BEREICHE, geltendePruefungen, type BereichId } from "./pruefungen";
import type { Fund, Wichtigkeit } from "./typen";

export interface PruefungsStand {
  id: string;
  bereich: BereichId;
  titel: string;
  erledigt: string;
  wichtigkeit: Wichtigkeit;
  nutzen: string;
  funde: Fund[];
  ausgeblendet: boolean;
}

export interface EinrichtungsStand {
  /** sichtbare Prüfungen je Bereich (ohne ausgeblendete); leere Bereiche fehlen */
  bereiche: { id: BereichId; titel: string; pruefungen: PruefungsStand[] }[];
  ausgeblendet: PruefungsStand[];
  fortschritt: { erledigt: number; gesamt: number };
  /** offene Funde nötiger, nicht ausgeblendeter Prüfungen */
  offeneNoetige: Fund[];
  /** alle offenen Funde nicht ausgeblendeter Prüfungen */
  offen: Fund[];
}

export function werteAus(funde: ReadonlyMap<string, Fund[]>, verwalten: boolean, ausgeblendet: ReadonlySet<string>, ohne: (id: string) => boolean = () => false): EinrichtungsStand {
  const staende: PruefungsStand[] = geltendePruefungen(verwalten).filter((p) => !ohne(p.id)).map((p) => ({
    id: p.id,
    bereich: p.bereich,
    titel: p.titel,
    erledigt: p.erledigt,
    wichtigkeit: p.wichtigkeit,
    nutzen: p.nutzen,
    funde: funde.get(p.id) ?? [],
    ausgeblendet: ausgeblendet.has(p.id),
  }));
  const sichtbar = staende.filter((p) => !p.ausgeblendet);
  const noetig = sichtbar.filter((p) => p.wichtigkeit === "noetig");
  return {
    bereiche: BEREICHE.map((b) => ({ id: b.id, titel: b.titel, pruefungen: sichtbar.filter((p) => p.bereich === b.id) })).filter((b) => b.pruefungen.length > 0),
    ausgeblendet: staende.filter((p) => p.ausgeblendet),
    fortschritt: { erledigt: noetig.filter((p) => p.funde.length === 0).length, gesamt: noetig.length },
    offeneNoetige: noetig.flatMap((p) => p.funde),
    offen: sichtbar.flatMap((p) => p.funde),
  };
}

/** Regel 3: Karte zeigen? `weggeklickt` = gemerkte Schlüssel beim Wegklicken, null = nie weggeklickt. */
export function karteZeigen(offeneNoetige: readonly Pick<Fund, "schluessel">[], weggeklickt: readonly string[] | null): boolean {
  if (offeneNoetige.length === 0) return false;
  if (weggeklickt === null) return true;
  const damals = new Set(weggeklickt);
  return offeneNoetige.some((f) => !damals.has(f.schluessel));
}

/** Text des Fortschritts: „7 von 10 nötigen Punkten erledigt“. */
export function fortschrittText(f: { erledigt: number; gesamt: number }): string {
  return `${f.erledigt} von ${f.gesamt} nötigen ${f.gesamt === 1 ? "Punkt" : "Punkten"} erledigt`;
}
