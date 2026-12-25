"use client";

// Karte „Ansicht und Fotos“ unter Konto (Paket „ansicht“): persönliche Einstellungen der Oberfläche, wirken sofort.

import { useOptimistic, useTransition } from "react";
import { setzeZuschnittVorschlagenAktion } from "@/app/(app)/konto/ansicht-aktionen";
import { useAnsichtWechsel } from "@/components/ansicht/ansicht-wahl";
import { usePersoenlich } from "@/components/ansicht/persoenlich";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { ANSICHT_TEXT, ANSICHT_TITEL, type Ansicht } from "@/lib/ansicht/bereiche";

const REIHENFOLGE: Ansicht[] = ["EIGENHEIM", "VERMIETUNG", "BEIDES"];

export function AnsichtKarte() {
  const { ansicht, wechsle } = useAnsichtWechsel();
  const { zuschnittVorschlagen } = usePersoenlich();
  const [an, zeige] = useOptimistic(zuschnittVorschlagen);
  const [, starte] = useTransition();
  const setzeZuschnitt = (neu: boolean) =>
    starte(async () => {
      zeige(neu);
      const r = await setzeZuschnittVorschlagenAktion(neu);
      zeigeRueckmeldung(r.status === "fehler" ? r.meldung : "Gespeichert");
    });

  return (
    <Karte id="ansicht" className="scroll-mt-20 self-start">
      <KarteKopf titel="Ansicht" beschreibung="Nur für Sie und nur zum Anzeigen: Daten und Rechte ändern sich nicht. Links und Suche führen weiter überallhin. Schnell umstellen lässt sie sich auch im Menü unter Ihrem Namen." />
      <KarteInhalt className="flex flex-col gap-5 text-sm">
        <fieldset className="flex flex-col gap-1">
          <legend className="sr-only">Ansicht</legend>
          {REIHENFOLGE.map((a) => (
            <label key={a} className="flex min-h-11 items-start gap-2.5 rounded-lg py-1.5">
              <input type="radio" name="ansicht" value={a} checked={ansicht === a} onChange={() => wechsle(a)} className="mt-0.5 size-4 shrink-0 accent-akzent" />
              <span>
                <span className="font-medium">{ANSICHT_TITEL[a]}</span>
                <span className="mt-0.5 block text-xs text-gedaempft">{ANSICHT_TEXT[a]}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <label className="flex items-start gap-2.5 border-t border-rand pt-4">
          <input type="checkbox" checked={an} onChange={(e) => setzeZuschnitt(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-akzent" />
          <span>
            <span className="font-medium">Zuschneiden vorschlagen</span>
            <span className="mt-0.5 block text-xs text-gedaempft">
              Beim Fotografieren von Blättern den erkannten Zuschnitt vorauswählen. Ohne Haken bleibt jedes Foto, wie es ist; zuschneiden können Sie weiterhin selbst.
            </span>
          </span>
        </label>
      </KarteInhalt>
    </Karte>
  );
}
