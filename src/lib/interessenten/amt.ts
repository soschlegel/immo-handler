// Ablauf, wenn eine öffentliche Stelle die Miete übernimmt (Paket „neuvermietung“). Reine Funktionen und Texte.
//
// Die Zusicherung bzw. Kostenübernahme gibt es erst, nachdem die Stelle die Daten der Wohnung kennt, und vor dem Vertrag (§ 22 Abs. 4 SGB II,
// § 35a Abs. 2 SGB XII; Fundstellen in src/lib/schreiben/mietangebot.ts). Deshalb zuerst Mietangebot oder Vertragsentwurf, dann der Nachweis,
// dann der Vertrag. Die App sagt nichts darüber, ob eine Stelle zustimmt.

import type { InteressentStand } from "./arten";

export const AMT_HINWEIS =
  "Es gibt noch kein Mietangebot und keinen Vertragsentwurf für diese Person. Die Stelle entscheidet in der Regel erst, wenn sie die Daten der Wohnung kennt. Erzeugen Sie zuerst ein Mietangebot und geben Sie es der Person mit.";

export interface AmtSchritt {
  titel: string;
  text: string;
  erledigt: boolean;
}

export function amtSchritte(o: { schreibenVorhanden: boolean; kostenuebernahmeVorhanden: boolean; stand: InteressentStand }): AmtSchritt[] {
  return [
    { titel: "Mietangebot oder Vertragsentwurf mitgeben", text: "Damit beantragt die Person die Übernahme der Miete. Unterschrieben wird noch nichts.", erledigt: o.schreibenVorhanden },
    {
      titel: "Kostenübernahme oder Zusicherung erhalten",
      text: "Über den Link „Nachweise und Vertragsdaten“ (Stand „ausgewählt“) lädt die Person den Bescheid hoch.",
      erledigt: o.kostenuebernahmeVorhanden || o.stand === "VERTRAG",
    },
    { titel: "Als Mieter übernehmen", text: "Erst danach entsteht der Mietvertrag zum Unterschreiben.", erledigt: o.stand === "VERTRAG" },
  ];
}
