"use client";

// Feld „Vorgang“ (Paket „vorgang“, Feldtyp `vorgang`): freiwillig, zusätzlich zum Ort. Es folgt dem Feld „ort“ desselben Formulars, lädt dessen offene
// Vorgänge und Vorschläge und sagt vor dem Speichern, wenn der bisherige Vorgang zum neuen Ort nicht passt. Der Eintrag steht im versteckten Feld „id“.
//
// Solange nichts geladen ist (oder das Laden scheitert) und bei einem Vorgang, den die Person nicht sehen darf, fehlt das Feld in den Formulardaten:
// Der Dienst lässt den bisherigen Vorgang dann, wie er ist.

import { useEffect, useState } from "react";
import { useFeldWert } from "@/components/formular/feld-wert";
import { vorgangsOptionen, type VorgangEintragArt, type VorgangsAuswahl } from "@/lib/vorgang/auswahl";
import { Ortsauswahl } from "./ortsauswahl";
import { useVorgangSuche } from "./vorgang-suche";

interface Props {
  name: string;
  fuer: VorgangEintragArt;
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

const HINWEIS = "text-xs text-gedaempft";

export function VorgangFeld({ name, fuer, ...verknuepfung }: Props) {
  const lade = useVorgangSuche();
  const [ref, ort] = useFeldWert("ort");
  const [auchErledigte, setAuchErledigte] = useState(false);
  const [stand, setStand] = useState<{ frage: string; antwort: VorgangsAuswahl | null } | null>(null);
  /** null: noch nichts gewählt, es gilt der bisherige */
  const [wahl, setWahl] = useState<string | null>(null);
  const frage = `${ort}|${auchErledigte}`;

  useEffect(() => {
    // Nur die Antwort auf die letzte Frage zählt. Der Aufschub überspringt die Frage ohne Ort, bevor das Formular gelesen ist.
    let gilt = true;
    const id = (ref.current?.closest("form")?.elements.namedItem("id") as HTMLInputElement | null)?.value;
    const uhr = setTimeout(() => {
      void lade({ ort, eintrag: id ? { art: fuer, id } : null, auchErledigte }).then((antwort) => {
        if (gilt) setStand({ frage, antwort });
      });
    }, 0);
    return () => {
      gilt = false;
      clearTimeout(uhr);
    };
  }, [lade, frage, ort, fuer, auchErledigte, ref]);

  const antwort = stand?.antwort ?? null;
  const laedt = stand?.frage !== frage;
  const optionen = vorgangsOptionen(antwort?.optionen ?? []);
  const bisher = antwort?.bisher ?? null;
  const gibtEs = (w: string) => w === "" || optionen.some((o) => o.wert === w);
  const wert = wahl !== null && gibtEs(wahl) ? wahl : bisher?.passt ? bisher.wert : "";
  const verloren = (bisher && !bisher.passt) || (antwort?.verborgen && !antwort.verborgen.passt);
  const wartet = laedt && antwort === null;

  return (
    <div ref={ref} className="flex min-w-0 flex-col gap-2" aria-busy={laedt || undefined} data-vorgangfeld={laedt ? "laedt" : "bereit"}>
      {antwort?.verborgen?.passt ? (
        <p className={HINWEIS}>Gehört zu einem Vorgang, den Sie nicht sehen dürfen. Er bleibt, wie er ist.</p>
      ) : wartet || !ort || !antwort ? (
        // Ohne Ort gibt es keinen Vorgang; das Feld bleibt stehen, damit nichts springt.
        <Ortsauswahl optionen={[]} platzhalter={wartet ? "Wird geladen …" : !antwort ? "Zurzeit nicht verfügbar" : "Erst einen Ort wählen"} disabled {...verknuepfung} />
      ) : (
        <Ortsauswahl
          name={name}
          optionen={optionen}
          vorschlaege={antwort.vorschlaege}
          vorschlaegeName="Vorgeschlagene Vorgänge"
          leer="Kein Vorgang"
          titel="Vorgang wählen"
          suchtext="Vorgang suchen"
          value={wert}
          onWahl={setWahl}
          {...verknuepfung}
        />
      )}
      {verloren && (
        <p role="status" className="text-xs font-medium text-warnung" data-vorgang-geloest>
          {bisher ? `Bisher: ${bisher.text}. ` : "Der bisherige Vorgang "}
          {bisher ? "Der Vorgang gehört nicht zu diesem Ort und wird beim Speichern gelöst." : "gehört nicht zu diesem Ort und wird beim Speichern gelöst."}
        </p>
      )}
      {ort && antwort && !antwort.verborgen?.passt && (
        <label className="inline-flex min-h-10 items-center gap-2 self-start text-sm font-normal sm:min-h-0">
          {/* Nur eine Ansicht der Liste, keine Eingabe: ohne Namen und ohne Meldung ans Formular */}
          <input
            type="checkbox"
            checked={auchErledigte}
            onInput={(e) => e.stopPropagation()}
            onChange={(e) => {
              e.stopPropagation();
              setAuchErledigte(e.target.checked);
            }}
            className="size-4 accent-akzent"
          />
          auch erledigte zeigen
        </label>
      )}
      {antwort?.gekuerzt && <p className={HINWEIS}>Zur Wahl stehen je Art die 100 zuletzt geänderten.</p>}
    </div>
  );
}
