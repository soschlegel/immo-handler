"use client";

// „Anfahrt erfassen“ an der Einheit (Paket „steuer2“): Tag, Grund, Strecke; der Betrag ergibt sich aus Strecke und Satz des
// Jahres und wird vor dem Buchen gezeigt (dieselben Funktionen wie im Dienst `anfahrten.ts`).

import { useId, useState } from "react";
import { erfasseAnfahrtAktion } from "@/app/(app)/finanzen/aktionen";
import { useFeldWert } from "@/components/formular/feld-wert";
import { FormularDialog } from "@/components/formular/formular-dialog";
import type { FeldDefinition } from "@/components/formular/typen";
import { ANFAHRT_GRUENDE, ANFAHRT_GRUND_TEXT, anfahrtBetragCent, anfahrtRechenweg, leseKilometer, teileAnfahrt } from "@/lib/fahrten/anfahrt";
import { HINWEIS_KILOMETERSATZ, hinweisUebernommen, kilometersatzFuer, meldungOhneSatz } from "@/lib/fahrten/kilometersatz";
import { euroText } from "@/lib/geld";

export interface AnfahrtVorgabe {
  objektName: string;
  /** Entfernung am Objekt als Text („23“), leer = keine hinterlegt */
  entfernung: string;
  /** darf die Entfernung am Objekt speichern */
  entfernungSpeicherbar: boolean;
  andereEinheiten: { id: string; bezeichnung: string }[];
  /** Jahr → Cent je Kilometer */
  eigeneSaetze: Record<number, number>;
}

function felder(v: AnfahrtVorgabe): FeldDefinition[] {
  return [
    { name: "datum", beschriftung: "Tag der Fahrt", typ: "datum", pflicht: true },
    { name: "grund", beschriftung: "Grund", typ: "auswahl", optionen: ANFAHRT_GRUENDE.map((g) => ({ wert: g, text: ANFAHRT_GRUND_TEXT[g] })), leer: "Bitte wählen", pflicht: true },
    { name: "naeheres", beschriftung: "Näheres", platzhalter: "z. B. Heizung entlüftet", hinweis: "Optional; bei „Sonstiges“ bitte angeben.", breit: true },
    {
      name: "entfernung",
      beschriftung: "Entfernung (einfach, km)",
      typ: "zahl",
      pflicht: true,
      platzhalter: "z. B. 23",
      hinweis: v.entfernung ? `Vorgabe vom Objekt „${v.objektName}“.` : `Am Objekt „${v.objektName}“ ist noch keine Entfernung hinterlegt.`,
    },
    {
      name: "hinUndZurueck",
      beschriftung: "Strecke",
      typ: "auswahl",
      optionen: [
        { wert: "ja", text: "Hin- und Rückfahrt (× 2)" },
        { wert: "nein", text: "nur einfache Strecke" },
      ],
    },
    ...(v.entfernungSpeicherbar && !v.entfernung
      ? [{ name: "entfernungSpeichern", beschriftung: "Entfernung am Objekt speichern", typ: "schalter", hinweis: "Dann ist sie bei der nächsten Anfahrt vorbelegt.", breit: true } satisfies FeldDefinition]
      : []),
  ];
}

function Rechnung({ v, einheit, fehler }: { v: AnfahrtVorgabe; einheit: string; fehler: Record<string, string> }) {
  const id = useId();
  const [datumRef, datum] = useFeldWert("datum");
  const [kmRef, km] = useFeldWert("entfernung");
  const [hinRef, hin] = useFeldWert("hinUndZurueck");
  const [gewaehlt, setGewaehlt] = useState<string[]>([]);
  const zehntelKm = leseKilometer(km);
  const jahr = /^(\d{4})-\d{2}-\d{2}$/.exec(datum)?.[1];
  const satz = jahr ? kilometersatzFuer(Number(jahr), v.eigeneSaetze) : null;
  const strecke = zehntelKm !== null && satz ? { zehntelKm, hinUndZurueck: hin !== "nein", satzCent: satz.cent } : null;
  const hinweis = satz && hinweisUebernommen(satz);
  const teile = strecke && gewaehlt.length > 0 ? teileAnfahrt(anfahrtBetragCent(strecke), gewaehlt.length + 1) : [];
  const namen = [einheit, ...gewaehlt.map((g) => v.andereEinheiten.find((e) => e.id === g)?.bezeichnung ?? "")];
  return (
    <div ref={datumRef} className="text-sm">
    <div ref={kmRef} className="flex flex-col gap-4">
      {v.andereEinheiten.length > 0 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 font-medium">Auch für andere Einheit am selben Objekt</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {v.andereEinheiten.map((e) => (
              <label key={e.id} htmlFor={`${id}-${e.id}`} className="flex min-h-6 items-center gap-2">
                <input
                  id={`${id}-${e.id}`}
                  type="checkbox"
                  name="weitereEinheiten"
                  value={e.id}
                  checked={gewaehlt.includes(e.id)}
                  onChange={(x) => setGewaehlt(x.target.checked ? [...gewaehlt, e.id] : gewaehlt.filter((g) => g !== e.id))}
                  className="size-4 shrink-0 accent-akzent"
                />
                {e.bezeichnung}
              </label>
            ))}
          </div>
          <p className="text-xs text-gedaempft">Der Betrag wird gleichmäßig aufgeteilt, nicht doppelt gezählt.</p>
          {fehler.weitereEinheiten && (
            <p role="alert" className="text-xs font-medium text-fehler">
              {fehler.weitereEinheiten}
            </p>
          )}
        </fieldset>
      )}
      <div ref={hinRef} aria-live="polite" className="rounded-lg border border-rand bg-flaeche-2/60 px-3 py-2" data-testid="anfahrt-rechnung">
        {strecke ? (
          <>
            <p className="font-semibold tabular-nums">{anfahrtRechenweg(strecke)}</p>
            {teile.length > 0 && <p className="mt-1 tabular-nums">{teile.map((t, i) => `${namen[i]}: ${euroText(t)}`).join(" · ")}</p>}
          </>
        ) : jahr && !satz ? (
          <p className="text-fehler">{meldungOhneSatz(Number(jahr))}</p>
        ) : (
          <p className="text-gedaempft">Tag und Entfernung angeben, dann steht hier der Betrag.</p>
        )}
        {hinweis && <p className="mt-1 font-medium text-warnung">{hinweis} (Einstellungen › Steuer).</p>}
        <p className="mt-1.5 text-xs text-gedaempft">{HINWEIS_KILOMETERSATZ}</p>
      </div>
    </div>
    </div>
  );
}

export function AnfahrtDialog({ wohnungId, einheit, heute, vorgabe }: { wohnungId: string; einheit: string; heute: string; vorgabe: AnfahrtVorgabe }) {
  const f = felder(vorgabe);
  return (
    <FormularDialog
      adresse="anfahrt-neu"
      mindestens="mittel"
      feldzahl={f.length + vorgabe.andereEinheiten.length}
      knopf="Anfahrt erfassen"
      titel="Anfahrt erfassen"
      beschreibung="Wird als normale Buchung der Kategorie Fahrtkosten gespeichert und steht unter Buchungen."
      aktion={erfasseAnfahrtAktion}
      felder={f}
      werte={{ datum: heute, entfernung: vorgabe.entfernung, hinUndZurueck: "ja", entfernungSpeichern: "ja" }}
      versteckt={{ wohnungId }}
      zusatz={(fehler) => <Rechnung v={vorgabe} einheit={einheit} fehler={fehler} />}
      absenden="Buchen"
    />
  );
}
