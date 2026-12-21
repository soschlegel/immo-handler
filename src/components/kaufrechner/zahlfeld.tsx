"use client";

// Zahlenfelder des Kaufrechners: Euro (ganze Cent), Prozent (Basispunkte, zwei Nachkommastellen) und ganze Zahlen.
// Der Text bleibt beim Tippen, wie er ist; gültige Eingaben gehen sofort in die Rechnung, beim Verlassen wird der
// Wert im deutschen Format neu geschrieben. Leere Eingabe bei Feldern mit „Vorgabe“ heißt: Vorgabe nehmen (null).

import { useId, useState, type ReactNode } from "react";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { centZuEingabe, leseEuro } from "@/lib/geld";
import { bpZuEingabe, leseProzentBp } from "@/lib/kaufrechner/format";

type Art = "euro" | "prozent" | "ganz";

function alsText(art: Art, wert: number | null): string {
  if (wert === null) return "";
  if (art === "euro") return centZuEingabe(wert);
  if (art === "prozent") return bpZuEingabe(wert);
  return String(wert);
}

function lese(art: Art, text: string, max: number): number | null {
  if (art === "euro") return leseEuro(text);
  if (art === "prozent") return leseProzentBp(text, max);
  return /^\d+$/.test(text.trim()) && Number(text) <= max ? Number(text) : null;
}

const EINHEIT: Record<Art, string> = { euro: "€", prozent: "%", ganz: "" };

export function Zahlfeld({
  beschriftung,
  art,
  wert,
  onWert,
  max = art === "prozent" ? 10_000 : 10_000_000_000,
  vorgabe,
  einheit,
  hinweis,
  deaktiviert,
}: {
  beschriftung: ReactNode;
  art: Art;
  wert: number | null;
  /** null nur, wenn `vorgabe` gesetzt ist (leeres Feld) */
  onWert: (wert: number | null) => void;
  max?: number;
  /** Wert, der bei leerem Feld gilt (als Platzhalter gezeigt); ohne Vorgabe ist leer = 0 */
  vorgabe?: number;
  einheit?: string;
  hinweis?: ReactNode;
  deaktiviert?: boolean;
}) {
  const id = useId();
  const [text, setText] = useState(() => alsText(art, wert));
  const [fokus, setFokus] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  // Von außen geänderter Wert (z. B. „Darlehen 1 anpassen“) ersetzt den Text, solange das Feld nicht bearbeitet wird.
  const anzeige = fokus ? text : alsText(art, wert);

  const aendern = (neu: string) => {
    setText(neu);
    if (neu.trim() === "") {
      setFehler(null);
      onWert(vorgabe !== undefined ? null : 0);
      return;
    }
    const zahl = lese(art, neu, max);
    setFehler(zahl === null ? (art === "prozent" ? "Bitte wie 3,75 angeben." : art === "euro" ? "Bitte wie 1.234,56 angeben." : "Bitte eine ganze Zahl.") : null);
    if (zahl !== null) onWert(zahl);
  };

  return (
    <Formularfeld
      id={id}
      beschriftung={
        <>
          {beschriftung}
          {(einheit ?? EINHEIT[art]) && <span className="font-normal text-gedaempft"> ({einheit ?? EINHEIT[art]})</span>}
        </>
      }
      hinweis={hinweis}
      fehler={fehler}
    >
      <Eingabefeld
        inputMode={art === "ganz" ? "numeric" : "decimal"}
        autoComplete="off"
        value={anzeige}
        placeholder={vorgabe !== undefined ? alsText(art, vorgabe) : undefined}
        disabled={deaktiviert}
        onFocus={() => {
          setText(alsText(art, wert));
          setFokus(true);
        }}
        onBlur={() => {
          setFokus(false);
          setFehler(null);
        }}
        onChange={(e) => aendern(e.target.value)}
        className="h-11 text-right tabular-nums"
      />
    </Formularfeld>
  );
}
