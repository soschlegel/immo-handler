"use client";

import { BellRing, Send, Smartphone, Trash2 } from "lucide-react";
import { startTransition, useActionState } from "react";
import {
  entferneGeraetAktion,
  meldeGeraetAnAktion,
  sendeProbemitteilungAktion,
  type ProbeErgebnis,
} from "@/app/(app)/einstellungen/erinnerungen/aktionen";
import { START } from "@/components/formular/typen";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Button } from "@/components/ui/button";
import { Meldung } from "@/components/ui/meldung";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { formatiereZeitpunkt } from "@/lib/datum";
import { ZUSTAND_TEXT, type GeraetAnzeige } from "@/lib/erinnerungen/geraet";
import { useGeraetPush } from "./geraet-push";

function EntfernenKnopf({ id }: { id: string }) {
  const [zustand, ausloesen, laeuft] = useActionState(entferneGeraetAktion, START);
  return (
    <form action={(d) => startTransition(() => ausloesen(d))}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variante="geist" groesse="klein" disabled={laeuft} aria-label="Gerät entfernen">
        <Trash2 aria-hidden />
        Entfernen
      </Button>
      {zustand.status === "fehler" && (
        <p role="alert" className="text-xs text-fehler">
          {zustand.meldung}
        </p>
      )}
    </form>
  );
}

/**
 * Mitteilungen auf diesem Gerät (Paket „erinnerungen“): Zustand mit nächstem Schritt, Ein- und Ausschalten
 * (Erlaubnis des Browsers, Abonnement beim Push-Dienst, Anmelden bei der App), Probemitteilung, Liste der Geräte.
 */
export function GeraetMitteilungen({ erlaubt, schluessel, geraete }: { erlaubt: boolean; schluessel: string | null; geraete: GeraetAnzeige[] }) {
  const { zustand, kennung, laeuft, fehler, einschalten, ausschalten } = useGeraetPush({ schluessel, geraete, anmelden: meldeGeraetAnAktion, entfernen: entferneGeraetAktion });
  const [probe, probeAusloesen, probeLaeuft] = useActionState(async (): Promise<ProbeErgebnis> => {
    const e = await sendeProbemitteilungAktion();
    if (e.status === "gesendet") zeigeRueckmeldung(e.ok > 0 ? `An ${e.ok} ${e.ok === 1 ? "Gerät" : "Geräte"} gesendet` : "Nicht zugestellt");
    return e;
  }, START);

  return (
    <div className="flex flex-col gap-4">
      {!erlaubt ? (
        <Meldung ton="hinweis">Mitteilungen am Gerät sind für diese Installation ausgeschaltet. Hinweise stehen weiter unter „Was steht an“.</Meldung>
      ) : (
        <div className="flex flex-col gap-3 rounded-xl border border-rand bg-flaeche p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Smartphone className="mt-0.5 size-5 shrink-0 text-gedaempft" aria-hidden />
            <div>
              <p className="text-sm font-medium">Dieses Gerät</p>
              <p className="text-sm text-gedaempft" data-geraete-zustand={zustand ?? "pruefe"}>
                {zustand ? ZUSTAND_TEXT[zustand] : "Wird geprüft …"}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {zustand === "aus" && (
              <Button groesse="klein" onClick={einschalten} disabled={laeuft}>
                <BellRing aria-hidden />
                {laeuft ? "Bitte warten …" : "Auf diesem Gerät einschalten"}
              </Button>
            )}
            {zustand === "an" && (
              <Button variante="sekundaer" groesse="klein" onClick={ausschalten} disabled={laeuft}>
                Auf diesem Gerät ausschalten
              </Button>
            )}
            {geraete.length > 0 && (
              <Button variante="sekundaer" groesse="klein" disabled={probeLaeuft} onClick={() => startTransition(() => probeAusloesen())}>
                <Send aria-hidden />
                Probemitteilung senden
              </Button>
            )}
          </div>
        </div>
      )}
      {fehler && <Meldung>{fehler}</Meldung>}
      {probe.status === "fehler" && <Meldung>{probe.meldung}</Meldung>}

      <div>
        <h3 className="mb-2 text-sm font-medium">Angemeldete Geräte</h3>
        {geraete.length === 0 ? (
          <p className="text-sm text-gedaempft">Noch kein Gerät. Mitteilungen gehen an jedes Gerät, auf dem Sie sie einschalten.</p>
        ) : (
          <ul className="divide-y divide-rand rounded-xl border border-rand bg-flaeche">
            {geraete.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {g.name}
                    {kennung === g.kennung && <Abzeichen ton="akzent">dieses Gerät</Abzeichen>}
                  </p>
                  <p className="text-xs text-gedaempft">
                    über {g.dienst} · angemeldet {formatiereZeitpunkt(g.erstelltAm)} · zuletzt benutzt {g.zuletztAm ? formatiereZeitpunkt(g.zuletztAm) : "noch nie"}
                  </p>
                </div>
                <EntfernenKnopf id={g.id} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
