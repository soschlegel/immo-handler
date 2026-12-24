// Wer ein Wohnobjekt oder einen Kaufkandidaten anlegen darf und ob dabei ein Eigentümer zu wählen ist (Paket „zugang“):
// Bei eingeschränkter Sicht gehören neue Objekte dem eigenen Eigentümer – ohne keiner, bei mehreren wählen. Nur für die
// Oberfläche; geprüft wird im Dienst.

import type { FeldDefinition } from "@/components/formular/typen";
import { darfSchreiben, type Akteur } from "./regeln";
import { istEingeschraenkt } from "./sicht";

export function objektAnlegen(akteur: Akteur, eigentuemer: { id: string; name: string; nurName?: boolean }[]): { darf: boolean; felder: FeldDefinition[] } {
  const eingeschraenkt = istEingeschraenkt(akteur);
  const eigene = eingeschraenkt ? eigentuemer.filter((e) => !e.nurName) : [];
  return {
    darf: darfSchreiben(akteur) && (!eingeschraenkt || eigene.length > 0),
    felder:
      eigene.length > 1
        ? [
            {
              name: "eigentuemerId",
              beschriftung: "Gehört",
              typ: "auswahl",
              pflicht: true,
              breit: true,
              abschnitt: "Eigentümer",
              optionen: eigene.map((e) => ({ wert: e.id, text: e.name })),
            },
          ]
        : [],
  };
}
