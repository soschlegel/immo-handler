"use client";

// Formulare des Mieterbereichs (Paket „schaeden“): Schaden melden und eine Meldung ergänzen. Bei „Notfall“ steht sofort der
// Hinweis, zusätzlich anzurufen – die App ist kein Notruf, die Meldung wird womöglich erst später gelesen.

import { Phone } from "lucide-react";
import { useId } from "react";
import { DatenFormular } from "@/components/formular/daten-formular";
import { useFeldWert } from "@/components/formular/feld-wert";
import type { Aktion, FeldDefinition } from "@/components/formular/typen";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Meldung } from "@/components/ui/meldung";
import { MAX_FOTOS_MELDUNG } from "@/lib/schaeden/arten";
import { FotosFeld } from "./fotos-feld";

export interface Rufnummer {
  name: string;
  telefon: string;
}

const FELDER: FeldDefinition[] = [
  { name: "titel", beschriftung: "Was ist beschädigt?", pflicht: true, breit: true, platzhalter: "z. B. Wasserhahn tropft" },
  { name: "raum", beschriftung: "Wo in der Wohnung?", platzhalter: "z. B. Küche" },
  {
    name: "dringlichkeit",
    beschriftung: "Wie eilig ist es?",
    typ: "auswahl",
    optionen: [
      { wert: "NORMAL", text: "Normal" },
      { wert: "BALD", text: "Bald – es wird schlimmer oder stört sehr" },
      { wert: "NOTFALL", text: "Notfall – z. B. Wasser läuft, Heizung im Winter aus" },
    ],
  },
  { name: "beschreibung", beschriftung: "Beschreibung", typ: "textbereich", pflicht: true, breit: true, hinweis: "Seit wann, was genau passiert, wann Sie gut erreichbar sind." },
];

function Notfall({ rufnummern }: { rufnummern: Rufnummer[] }) {
  const [ref, wert] = useFeldWert("dringlichkeit");
  return (
    <div ref={ref} aria-live="assertive">
      {wert === "NOTFALL" && (
        <Meldung>
          <p>Bitte rufen Sie Ihren Vermieter zusätzlich direkt an. Diese Meldung ist kein Notruf und wird vielleicht erst später gelesen. Bei Gefahr für Menschen, Feuer oder Gasgeruch: 112.</p>
          {rufnummern.length > 0 ? (
            <ul className="mt-2 flex flex-col gap-1">
              {rufnummern.map((r) => (
                <li key={`${r.name}${r.telefon}`}>
                  <a href={`tel:${r.telefon.replace(/[^\d+]/g, "")}`} className="inline-flex min-h-11 items-center gap-2 underline underline-offset-4">
                    <Phone className="size-4 shrink-0" aria-hidden />
                    {r.name}: {r.telefon}
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2">Eine Telefonnummer ist hier nicht hinterlegt. Bitte nutzen Sie die Nummer aus Ihrem Mietvertrag.</p>
          )}
        </Meldung>
      )}
    </div>
  );
}

function Fotos({ fehler }: { fehler?: string }) {
  const id = useId();
  return (
    <Formularfeld id={id} beschriftung="Fotos" fehler={fehler} hinweis={`Bis zu ${MAX_FOTOS_MELDUNG} Bilder. Angaben zu Ort und Gerät entfernt die App.`}>
      <FotosFeld name="fotos" max={MAX_FOTOS_MELDUNG} />
    </Formularfeld>
  );
}

export function MeldeFormular({ mietverhaeltnisId, rufnummern, aktion }: { mietverhaeltnisId: string; rufnummern: Rufnummer[]; aktion: Aktion }) {
  return (
    <DatenFormular
      bezeichnung="Schaden melden"
      aktion={aktion}
      felder={FELDER}
      werte={{ dringlichkeit: "NORMAL" }}
      versteckt={{ mietverhaeltnisId }}
      absenden="Meldung senden"
      zusatz={(fehler) => (
        <>
          <Notfall rufnummern={rufnummern} />
          <Fotos fehler={fehler.fotos} />
        </>
      )}
    />
  );
}

export function ErgaenzungFormular({ mietverhaeltnisId, id, aktion }: { mietverhaeltnisId: string; id: string; aktion: Aktion }) {
  return (
    <DatenFormular
      bezeichnung="Meldung ergänzen"
      aktion={aktion}
      felder={[{ name: "text", beschriftung: "Ergänzung", typ: "textbereich", breit: true }]}
      versteckt={{ mietverhaeltnisId, id }}
      absenden="Ergänzung senden"
      rueckmeldung="Gesendet"
      zusatz={(fehler) => <Fotos fehler={fehler.fotos} />}
    />
  );
}
