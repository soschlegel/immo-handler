"use client";

import { BellRing, Trash2 } from "lucide-react";
import { startTransition, useActionState } from "react";
import { entferneMeinGeraetAktion, meldeMeinGeraetAnAktion } from "@/app/mein/konto/aktionen";
import { START } from "@/components/formular/typen";
import { Button } from "@/components/ui/button";
import { Meldung } from "@/components/ui/meldung";
import { formatiereZeitpunkt } from "@/lib/datum";
import { MIETER_ZUSTAND_TEXT, type GeraetAnzeige } from "@/lib/erinnerungen/geraet";
import { MIETER_ANLASS } from "@/lib/erinnerungen/mieter-anlaesse";
import { useGeraetPush } from "./geraet-push";

const ANLASS = MIETER_ANLASS["schaden-neues"];

function AnderesGeraet({ g }: { g: GeraetAnzeige }) {
  const [zustand, ausloesen, laeuft] = useActionState(entferneMeinGeraetAktion, START);
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2">
      <span className="min-w-0 text-sm">
        <span className="block break-words">{g.name}</span>
        <span className="block text-xs text-gedaempft">eingeschaltet am {formatiereZeitpunkt(g.erstelltAm)}</span>
        {zustand.status === "fehler" && (
          <span role="alert" className="block text-xs text-fehler">
            {zustand.meldung}
          </span>
        )}
      </span>
      <form action={(d) => startTransition(() => ausloesen(d))}>
        <input type="hidden" name="id" value={g.id} />
        <Button type="submit" variante="geist" groesse="klein" disabled={laeuft} aria-label={`Mitteilungen ausschalten: ${g.name}`}>
          <Trash2 aria-hidden />
          Ausschalten
        </Button>
      </form>
    </li>
  );
}

/** Mitteilungen aufs Gerät im Mieterbereich (Paket „nacharbeit7“): Erklärung, Zustand dieses Geräts, ein- und ausschalten, andere Geräte. */
export function MieterMitteilungen({ erlaubt, schluessel, geraete }: { erlaubt: boolean; schluessel: string | null; geraete: GeraetAnzeige[] }) {
  const { zustand, kennung, laeuft, fehler, einschalten, ausschalten } = useGeraetPush({ schluessel, geraete, anmelden: meldeMeinGeraetAnAktion, entfernen: entferneMeinGeraetAktion });
  // Dieses Gerät steht nur dann nicht in der Liste, wenn der Knopf oben es ausschaltet.
  const hierAusschaltbar = erlaubt && zustand === "an";
  const andere = geraete.filter((g) => !hierAusschaltbar || g.kennung !== kennung);
  return (
    <div className="flex flex-col gap-4">
      {erlaubt ? (
        <>
          <div className="flex flex-col gap-3">
            <p className="text-sm font-medium" data-geraete-zustand={zustand ?? "pruefe"} aria-live="polite">
              {zustand ? MIETER_ZUSTAND_TEXT[zustand] : "Wird geprüft …"}
            </p>
            {zustand === "aus" && (
              <div>
                <Button onClick={einschalten} disabled={laeuft}>
                  <BellRing aria-hidden />
                  {laeuft ? "Bitte warten …" : "Auf diesem Gerät einschalten"}
                </Button>
              </div>
            )}
            {zustand === "an" && (
              <div>
                <Button variante="sekundaer" onClick={ausschalten} disabled={laeuft}>
                  Auf diesem Gerät ausschalten
                </Button>
              </div>
            )}
          </div>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-gedaempft">
            <li>
              Sie bekommen nur diesen einen Satz: „{ANLASS.text}“ Was es Neues gibt, steht erst hier in Ihrem Bereich, nicht auf dem Sperrbildschirm.
            </li>
            <li>
              Zwischen {ANLASS.ruheVon} und {ANLASS.ruheBis} Uhr kommt nichts, die Mitteilung folgt am Morgen.
            </li>
            <li>Andere Nachrichten, Werbung oder E-Mails schickt die App nicht.</li>
            <li>Ausschalten können Sie hier jederzeit. Auf einem Gerät, das andere mitbenutzen, lassen Sie es besser aus.</li>
          </ul>
        </>
      ) : (
        <p className="text-sm text-gedaempft">Mitteilungen aufs Gerät sind hier nicht eingeschaltet. Neues zu Ihren Meldungen steht weiter auf Ihrer Übersicht.</p>
      )}
      {fehler && <Meldung>{fehler}</Meldung>}
      {andere.length > 0 && (
        <div>
          <h3 className="text-sm font-medium">{hierAusschaltbar ? "Weitere Geräte" : "Ihre angemeldeten Geräte"}</h3>
          <ul className="mt-1 divide-y divide-rand">
            {andere.map((g) => (
              <AnderesGeraet key={g.id} g={g} />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
