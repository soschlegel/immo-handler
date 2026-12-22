// Hilfe-Abschnitt „Zustand, Besichtigung und Unterlagen“ (Paket „kauf3“; Liste und Reihenfolge: ./index.ts).

import type { HilfeAbschnitt } from "./typ";

export const SanierungBesichtigung: HilfeAbschnitt = {
  id: "sanierung-besichtigung",
  gruppe: "finanzen",
  titel: "Zustand, Besichtigung und Unterlagen",
  kurz: "Sanierungsschätzung je Bauteil, 15-Prozent-Grenze, Besichtigung am Handy, Unterlagenliste, Warnzeichen aus WEG-Protokollen, Wirkung auf den Bestand und PDF für die Bank.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Der Reiter <strong>Zustand</strong> am Wohnobjekt (Kandidat und Bestand) listet die Bauteile – Heizung, Fenster,
        Dach, Fassade, Bad, Küche, Elektrik, Leitungen, Böden und weitere. Je Bauteil tragen Sie den Zustand ein (gut,
        mittelfristig fällig, fällig, erneuert), optional das Jahr der letzten Erneuerung, die Menge, einen eigenen Betrag
        (z. B. aus einem Angebot) und ob es Gemeinschaftseigentum ist. Aus Baujahr bzw. Erneuerungsjahr und üblicher
        Lebensdauer schlägt die App einen Zustand vor – nur als Vorschlag. Die Kosten kommen aus <strong>groben
        Richtwerten</strong> je Bauteil (brutto, breite Spannen); oben stehen die Summen „sofort fällig“ und
        „mittelfristig“, getrennt nach dem, was Sie selbst zahlen, und dem, was die Gemeinschaft über Rücklage oder
        Sonderumlage trägt. Die Richtwerte passt ein Administrator unter Einstellungen › Kaufrechner an. Alles ist eine
        Schätzung, kein Angebot.
      </p>
      <p>
        Bei Häusern zeigt die Karte <strong>Pflichten beim Eigentümerwechsel</strong>, was nach dem Gebäudemodernisierungsgesetz
        (bis Juli 2026 Gebäudeenergiegesetz) möglicherweise greift (Dämmung der obersten Geschossdecke, Dämmung von
        Leitungen, Frist zwei Jahre; eine Austauschpflicht für alte Heizkessel gibt es nicht mehr) – als Hinweis zum Prüfen, keine Rechtsberatung.
      </p>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          <strong>Im Kaufrechner:</strong> „Aus Sanierungsschätzung übernehmen“ setzt die sofort fälligen Maßnahmen im
          Sondereigentum als Anfangsinvestition, mit Aufstellung; erneutes Übernehmen ersetzt die alte Aufstellung, von Hand
          eingetragene Beträge bleiben. Mittelfristige Maßnahmen lassen sich über 10 Jahre in die Rücklage einrechnen.
        </li>
        <li>
          <strong>15-Prozent-Grenze:</strong> Die Zeile zeigt die Grenze (15 % der Anschaffungskosten des Gebäudes,
          netto), die geplanten Ausgaben der ersten drei Jahre ohne Umsatzsteuer und eine Ampel: darunter sind sie im Jahr
          der Zahlung sofort abziehbar („im ersten Jahr abziehen“), darüber wirken sie nur über die Abschreibung.
        </li>
        <li>
          <strong>Besichtigung</strong> (Reiter am Kandidaten): am Handy je Bauteil den Zustand antippen, Notiz, Fotos mit
          der Kamera, dazu Fragen (Rücklage, Sonderumlagen, Heizung …) und eigene. Beim Abschließen wählen Sie, welche
          Zustände nach „Zustand“ übertragen werden; der Kandidat steht dann auf „Besichtigt“.
        </li>
        <li>
          <strong>Unterlagen</strong> (Reiter am Kandidaten): Liste nach Art (Eigentumswohnung, Haus, vermietet) mit Status
          und Dokument; der Fortschritt steht in der Kandidatenliste. Protokolle, Wirtschaftsplan und Hausgeldabrechnung prüft
          die KI auf Warnzeichen (Sonderumlagen, Maßnahmen, Rücklage, Streit, Rückstände) – je Fund mit Zitat. Übernommene
          Funde stehen unter „Hinweise aus den Unterlagen“: abhaken, in die Notiz übernehmen oder den Betrag ins Szenario.
        </li>
        <li>
          <strong>KI und Assistent:</strong> Aus einem Exposé oder Foto schlägt die KI Zustände vor (ohne Kosten); ein
          Assistent kann über MCP <code>create_sanierungsvorschlag</code> eintragen. Übernommen wird erst im Prüf-Dialog.
        </li>
        <li>
          <strong>Mit diesem Kauf:</strong> Im Rechner steht der heutige Bestand (Kaltmieten, Raten, Restschulden Ihrer
          Objekte, auf Wunsch je Eigentümer) neben dem Stand mit diesem Kauf.
        </li>
        <li>
          <strong>PDF für die Bank:</strong> „PDF für die Bank“ erzeugt aus dem gespeicherten Szenario eine
          Finanzierungsübersicht (Objekt, Kosten, Investition, Darlehen, Kennzahlen, Tilgungsverlauf), als eigene
          Überschlagsrechnung gekennzeichnet und am Objekt abgelegt; danach öffnet „PDF öffnen“ es direkt. Bestandsübersicht und Steuerwirkung nur, wenn Sie sie
          ankreuzen.
        </li>
      </ul>
    </>
  ),
};
