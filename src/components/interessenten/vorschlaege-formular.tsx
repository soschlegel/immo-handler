"use client";

// Vorschläge aus den Eingaben: bisheriger neben neuem Wert, je Feld oder alle auf einmal übernehmen (Paket „interessenten“).

import { startTransition, useActionState, useRef } from "react";
import { markiereGeprueftAktion, uebernimmVorschlaegeAktion } from "@/app/(app)/interessenten/aktionen";
import { START, type AktionsErgebnis } from "@/components/formular/typen";
import { Button } from "@/components/ui/button";
import { Meldung } from "@/components/ui/meldung";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";

export interface VorschlagZeile {
  schluessel: string;
  gruppe: string;
  bezeichnung: string;
  bisher: string;
  neu: string;
}

const mitMeldung = (aktion: (v: AktionsErgebnis, d: FormData) => Promise<AktionsErgebnis>, text: string) => async (v: AktionsErgebnis, d: FormData) => {
  const r = await aktion(v, d);
  if (r.status === "ok") zeigeRueckmeldung(text);
  return r;
};
const uebernehmen = mitMeldung(uebernimmVorschlaegeAktion, "Übernommen");
const geprueft = mitMeldung(markiereGeprueftAktion, "Als geprüft markiert");

export function VorschlaegeFormular({ id, gezeigt, vorschlaege, neu }: { id: string; gezeigt: string; vorschlaege: VorschlagZeile[]; /** ungeprüfte Eingaben */ neu: boolean }) {
  const formular = useRef<HTMLFormElement>(null);
  const [zustand, ausloesen, laeuft] = useActionState(uebernehmen, START);
  const [pruefStand, pruefe, prueft] = useActionState(geprueft, START);
  const gruppen = [...new Set(vorschlaege.map((v) => v.gruppe))];
  const sende = (alle: boolean) => {
    const daten = new FormData(formular.current!);
    if (alle) {
      daten.delete("vorschlag");
      for (const v of vorschlaege) daten.append("vorschlag", v.schluessel);
    }
    startTransition(() => ausloesen(daten));
  };
  const nurGeprueft = () => {
    const daten = new FormData();
    daten.set("id", id);
    startTransition(() => pruefe(daten));
  };
  return (
    <div className="flex flex-col gap-4" data-testid="vorschlaege">
      {zustand.status === "fehler" && <Meldung>{zustand.meldung}</Meldung>}
      {pruefStand.status === "fehler" && <Meldung>{pruefStand.meldung}</Meldung>}
      {vorschlaege.length > 0 && (
        <form
          method="post"
          ref={formular}
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            sende(false);
          }}
        >
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="gezeigt" value={gezeigt} />
          {gruppen.map((g) => (
            <fieldset key={g} className="min-w-0">
              <legend className="mb-1.5 text-sm font-semibold break-words">{g}</legend>
              <ul className="@container divide-y divide-rand rounded-lg border border-rand text-sm">
                {vorschlaege
                  .filter((v) => v.gruppe === g)
                  .map((v) => (
                    <li key={v.schluessel}>
                      <label className="flex cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-flaeche-2/50">
                        <input type="checkbox" name="vorschlag" value={v.schluessel} className="mt-0.5 size-4 shrink-0 accent-akzent" />
                        <span className="grid min-w-0 flex-1 gap-x-4 gap-y-0.5 @lg:grid-cols-[10rem_minmax(0,1fr)_minmax(0,1fr)]">
                          <span className="text-gedaempft">{v.bezeichnung}</span>
                          <span className="min-w-0 break-words text-gedaempft">
                            <span className="text-xs">bisher: </span>
                            {v.bisher || "–"}
                          </span>
                          <span className="min-w-0 font-medium break-words">
                            <span className="text-xs font-normal text-gedaempft">neu: </span>
                            {v.neu}
                          </span>
                        </span>
                      </label>
                    </li>
                  ))}
              </ul>
            </fieldset>
          ))}
        </form>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        {neu && (
          <Button variante="geist" onClick={nurGeprueft} disabled={prueft || laeuft}>
            Nur als geprüft markieren
          </Button>
        )}
        {vorschlaege.length > 0 && (
          <>
            <Button variante="sekundaer" onClick={() => sende(false)} disabled={laeuft}>
              Ausgewählte übernehmen
            </Button>
            <Button onClick={() => sende(true)} disabled={laeuft}>
              Alle übernehmen
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
