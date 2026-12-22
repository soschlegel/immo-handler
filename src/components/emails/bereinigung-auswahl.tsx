"use client";

// Auswahlliste der Bereinigung (Postfach › Bereinigen): Kandidaten mit Vorschau, alle/keine wählen, Löschen erst
// nach Bestätigung im Dialog. Gelöscht wird serverseitig nur, was dann noch Kandidat ist.

import { FileText, Trash2 } from "lucide-react";
import Link from "next/link";
import { useActionState, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Meldung } from "@/components/ui/meldung";

export type BereinigungsErgebnis = { status: "start" } | { status: "ok"; text: string } | { status: "fehler"; meldung: string };

export interface BereinigungsEintrag {
  id: string;
  titel: string;
  /** Bild-Vorschau über /api/dokumente/{id}/datei */
  bild: boolean;
  zeilen: string[];
  /** Link unter dem Titel, z. B. zur E-Mail */
  link: { text: string; href: string } | null;
  /** Hinweis rechts, z. B. „behalten: …“ */
  zusatz?: string;
}

export function BereinigungsAuswahl({
  art,
  eintraege,
  aktion,
  was,
}: {
  art: "bilder" | "doppelte";
  eintraege: BereinigungsEintrag[];
  aktion: (vorher: BereinigungsErgebnis, daten: FormData) => Promise<BereinigungsErgebnis>;
  /** Mehrzahl für Texte, z. B. „Bilder“ */
  was: string;
}) {
  const formId = useId();
  const [gewaehlt, setGewaehlt] = useState<Set<string>>(() => new Set(eintraege.map((e) => e.id)));
  const [frage, setFrage] = useState(false);
  const [ergebnis, ausfuehren, laeuft] = useActionState(async (vorher: BereinigungsErgebnis, daten: FormData) => {
    const r = await aktion(vorher, daten);
    setFrage(false);
    return r;
  }, { status: "start" } as BereinigungsErgebnis);

  const umschalten = (id: string) =>
    setGewaehlt((alt) => {
      const neu = new Set(alt);
      if (neu.has(id)) neu.delete(id);
      else neu.add(id);
      return neu;
    });
  // Nach dem Löschen fallen Einträge weg; nur noch vorhandene zählen.
  const anzahl = eintraege.filter((e) => gewaehlt.has(e.id)).length;

  return (
    <form id={formId} action={ausfuehren} className="flex flex-col gap-3">
      <input type="hidden" name="art" value={art} />
      {ergebnis.status === "fehler" && <Meldung>{ergebnis.meldung}</Meldung>}
      {ergebnis.status === "ok" && <Meldung ton="hinweis">{ergebnis.text}</Meldung>}
      <div className="flex flex-wrap items-center gap-2 px-5 pt-1 text-sm">
        <Button variante="geist" groesse="klein" onClick={() => setGewaehlt(new Set(eintraege.map((e) => e.id)))}>
          Alle wählen
        </Button>
        <Button variante="geist" groesse="klein" onClick={() => setGewaehlt(new Set())}>
          Keine
        </Button>
        <span className="text-gedaempft" aria-live="polite">
          {anzahl} von {eintraege.length} gewählt
        </span>
        <Button variante="gefahr" groesse="klein" className="ml-auto" disabled={anzahl === 0 || laeuft} onClick={() => setFrage(true)}>
          <Trash2 aria-hidden />
          Auswahl löschen …
        </Button>
      </div>
      <ul className="divide-y divide-rand border-t border-rand">
        {eintraege.map((e) => (
          <li key={e.id} className="flex items-start gap-3 px-5 py-3 text-sm">
            <input
              type="checkbox"
              name="ids"
              value={e.id}
              checked={gewaehlt.has(e.id)}
              onChange={() => umschalten(e.id)}
              aria-label={`${e.titel} auswählen`}
              className="mt-1 size-4 shrink-0 accent-[var(--color-akzent)]"
            />
            {e.bild ? (
              // eslint-disable-next-line @next/next/no-img-element -- Datei aus der eigenen Ablage, Größe unbekannt
              <img
                src={`/api/dokumente/${e.id}/datei?klein=1`}
                alt=""
                loading="lazy"
                className="size-14 shrink-0 rounded-md border border-rand bg-white object-contain"
              />
            ) : (
              <span className="flex size-14 shrink-0 items-center justify-center rounded-md border border-rand bg-flaeche-2 text-gedaempft">
                <FileText className="size-5" aria-hidden />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <Link href={`/dokumente/${e.id}`} className="block truncate font-medium underline-offset-4 hover:text-akzent hover:underline">
                {e.titel}
              </Link>
              {e.zeilen.map((z, i) => (
                <span key={i} className="block text-xs break-words text-gedaempft">
                  {z}
                </span>
              ))}
              {e.link && (
                <Link href={e.link.href} className="block truncate text-xs text-akzent underline-offset-4 hover:underline">
                  {e.link.text}
                </Link>
              )}
              {e.zusatz && <span className="block text-xs break-words text-gedaempft">{e.zusatz}</span>}
            </div>
          </li>
        ))}
      </ul>
      <Dialog
        offen={frage}
        onSchliessen={() => setFrage(false)}
        titel={`${was} löschen: ${anzahl} ausgewählt`}
        beschreibung="Die Dokumente werden endgültig gelöscht; an der E-Mail bleibt ein Vermerk. Die Datei bleibt, solange ein anderes Dokument sie nutzt. Was inzwischen verwendet oder bearbeitet wurde, bleibt."
        aktionen={
          <>
            <Button variante="geist" onClick={() => setFrage(false)}>
              Abbrechen
            </Button>
            <Button type="submit" form={formId} variante="gefahr" disabled={laeuft}>
              Endgültig löschen
            </Button>
          </>
        }
      />
    </form>
  );
}
