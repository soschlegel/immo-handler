"use client";

// Kaufrechner für ein Szenario: Eingaben links bzw. oben, Ergebnis rechts bzw. unten. Das Ergebnis rechnet beim
// Tippen mit (reine Funktionen aus `src/lib/kaufrechner/` im Browser); gespeichert wird ausdrücklich.

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { speichereSzenarioAktion } from "@/app/(app)/kaufkandidaten/aktionen";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Meldung } from "@/components/ui/meldung";
import { cn } from "@/lib/cn";
import {
  passeDarlehen1An,
  rechneBestandWirkung,
  rechneSzenario,
  type BestandSummen,
  type Eingaben,
  type ObjektRahmen,
  type SzenarioNutzung,
  type UebernahmeAusSchaetzung,
} from "@/lib/kaufrechner";
import { RechnerEingaben } from "./rechner-eingaben";
import { KurzLeiste } from "./kurz-leiste";
import { RechnerErgebnis } from "./rechner-ergebnis";
import { SanierungEingaben } from "./sanierung-eingaben";

export interface RechnerSzenario {
  id: string;
  version: number;
  name: string;
  nutzung: SzenarioNutzung;
  eingaben: Eingaben;
}

export function Rechner({
  szenario,
  rahmen,
  schreiben,
  stichtag,
  sanierung = null,
  bestand = null,
}: {
  szenario: RechnerSzenario;
  rahmen: ObjektRahmen;
  schreiben: boolean;
  stichtag: string;
  /** Paket „kauf3“: Übernahme aus „Zustand und Sanierung“ (null ohne fällige Maßnahmen) */
  sanierung?: UebernahmeAusSchaetzung | null;
  /** Paket „kauf3“: Summen des Bestands für „Mit diesem Kauf“ */
  bestand?: BestandSummen | null;
}) {
  const router = useRouter();
  const [eingaben, setEingabenRoh] = useState(szenario.eingaben);
  const [nutzung, setNutzungRoh] = useState(szenario.nutzung);
  const [name, setNameRoh] = useState(szenario.name);
  const [version, setVersion] = useState(szenario.version);
  const [geaendert, setGeaendert] = useState(false);
  const [meldung, setMeldung] = useState<{ ton: "fehler" | "hinweis"; text: string } | null>(null);
  const [laeuft, starte] = useTransition();
  const tag = useMemo(() => new Date(`${stichtag}T12:00:00`), [stichtag]);
  const ergebnis = useMemo(() => rechneSzenario(eingaben, nutzung, rahmen, tag), [eingaben, nutzung, rahmen, tag]);
  const wirkung = useMemo(() => (bestand ? rechneBestandWirkung(bestand, eingaben, nutzung, ergebnis) : null), [bestand, eingaben, nutzung, ergebnis]);

  const markiere = () => {
    setGeaendert(true);
    setMeldung(null);
  };
  const setEingaben = (e: Eingaben) => {
    setEingabenRoh(e);
    markiere();
  };

  const speichern = () =>
    starte(async () => {
      const r = await speichereSzenarioAktion(szenario.id, version, { name, nutzung, eingaben });
      if (r.ok) {
        setVersion(r.version);
        setGeaendert(false);
        setMeldung({ ton: "hinweis", text: "Gespeichert." });
        router.refresh();
      } else {
        setMeldung({ ton: "fehler", text: r.meldung });
      }
    });

  return (
    <div className="flex flex-col gap-4 pb-20 lg:pb-0">
      <KurzLeiste ergebnis={ergebnis} />
      <div className="flex flex-col gap-3 rounded-xl border border-rand bg-flaeche p-4 shadow-karte sm:flex-row sm:items-end">
        <Formularfeld id="szenario-name" beschriftung="Szenario" className="min-w-0 flex-1">
          <Eingabefeld
            className="h-11"
            value={name}
            maxLength={100}
            disabled={!schreiben}
            onChange={(e) => {
              setNameRoh(e.target.value);
              markiere();
            }}
          />
        </Formularfeld>
        <div role="radiogroup" aria-label="Nutzung" className="flex rounded-lg border border-rand p-0.5">
          {(["VERMIETUNG", "EIGENNUTZUNG"] as const).map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={nutzung === n}
              disabled={!schreiben && nutzung !== n}
              onClick={() => {
                setNutzungRoh(n);
                markiere();
              }}
              className={cn("min-h-10 flex-1 rounded-md px-3 text-sm", nutzung === n ? "bg-akzent text-akzent-text" : "text-gedaempft hover:text-text")}
            >
              {n === "VERMIETUNG" ? "Vermietung" : "Eigennutzung"}
            </button>
          ))}
        </div>
        {schreiben && (
          <Button onClick={speichern} disabled={laeuft || !geaendert} className="min-h-11">
            {laeuft ? "Speichert …" : geaendert ? "Speichern" : "Gespeichert"}
          </Button>
        )}
      </div>
      {meldung && <Meldung ton={meldung.ton}>{meldung.text}</Meldung>}
      {geaendert && !meldung && schreiben && <p className="text-xs text-gedaempft">Ungespeicherte Änderungen – das Ergebnis rechnet schon mit.</p>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:items-start min-[144rem]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] min-[200rem]:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <RechnerEingaben eingaben={eingaben} setEingaben={setEingaben} nutzung={nutzung} rahmen={rahmen} nurLesen={!schreiben} />
          <SanierungEingaben eingaben={eingaben} setEingaben={setEingaben} nutzung={nutzung} uebernahme={sanierung} stichtag={stichtag} nurLesen={!schreiben} />
        </div>
        <div id="ergebnis" className="scroll-mt-4 lg:sticky lg:top-4">
          <RechnerErgebnis ergebnis={ergebnis} bestand={wirkung} onDarlehenAnpassen={schreiben ? () => setEingaben(passeDarlehen1An(eingaben, rahmen)) : undefined} />
        </div>
      </div>
    </div>
  );
}
