// Hilfe-Abschnitt „Ansicht und Links“ (Paket „ansicht“; Liste und Reihenfolge: ./index.ts). Die Tabelle kommt aus der Regel selbst.

import { Verweis } from "@/components/ui/verweis";
import { ANSICHT_BEREICHE } from "@/lib/ansicht/bereiche";
import type { HilfeAbschnitt } from "./typ";

const BEREICHE = Object.entries(ANSICHT_BEREICHE);

export const AnsichtUndLinks: HilfeAbschnitt = {
  id: "ansicht",
  gruppe: "erste-schritte",
  titel: "Ansicht: Eigenheim, Vermietung oder beides",
  kurz: "Ausblenden, was Sie nicht brauchen – nur für Sie, ohne Daten zu ändern. Woran Sie Links und Knöpfe erkennen.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Wer nur das eigene Haus verwaltet, braucht kein Mietkonto; wer nur vermietet, keine Selbstnutzung. Im Menü unter Ihrem Namen (am Handy
        über das Menü-Symbol oben links) stellen Sie die <strong>Ansicht</strong> jederzeit um; dieselbe Wahl steht unter{" "}
        <Verweis imText href="/konto#ansicht">Konto</Verweis>. Vorgabe ist „Beides“.
      </p>
      <p>
        Die Ansicht gilt nur für Sie und blendet nur aus: Daten, Rechte, Erinnerungen und Schnittstellen bleiben, wie sie sind. Links und Suche führen
        weiter überallhin; über einer ausgeblendeten Seite steht dann ein Hinweis mit <strong>Beides anzeigen</strong>. Ausgeblendete Felder in Formularen
        behalten ihren Wert.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className="font-medium">In „Eigenheim“ ausgeblendet</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {BEREICHE.filter(([, b]) => !b.eigenheim).map(([id, b]) => (
              <li key={id}>{b.titel}</li>
            ))}
          </ul>
        </div>
        <div>
          <p className="font-medium">In „Vermietung“ ausgeblendet</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {BEREICHE.filter(([, b]) => !b.vermietung).map(([id, b]) => (
              <li key={id}>{b.titel}</li>
            ))}
          </ul>
        </div>
      </div>
      <p>
        <strong>Links erkennen.</strong> Links sind farbig, mit kleinem Pfeil dahinter; mitten im Satz nur farbig. Zeilen und Karten mit Pfeil am
        rechten Rand lassen sich als Ganzes antippen. Symbole zeigen Telefon, E-Mail, ein neues Fenster und Herunterladen. Was etwas ändert, ist
        immer ein Knopf.
      </p>
    </>
  ),
};
