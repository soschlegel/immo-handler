"use client";

import { CheckCheck, RefreshCw } from "lucide-react";
import { startTransition, useActionState } from "react";
import { jetztPruefenAktion, markiereAlleGelesenAktion, type GelesenErgebnis } from "@/app/(app)/was-steht-an/aktionen";
import { zeigeGelesenMitRueckgaengig } from "./rueckgaengig";
import { START, type AktionsErgebnis } from "@/components/formular/typen";
import { Button } from "@/components/ui/button";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";

function mitRueckmeldung(aktion: () => Promise<AktionsErgebnis>, text: string) {
  return async (): Promise<AktionsErgebnis> => {
    const e = await aktion();
    if (e.status === "ok") zeigeRueckmeldung(text);
    return e;
  };
}

async function alleGelesenMitRueckgaengig(): Promise<GelesenErgebnis> {
  const e = await markiereAlleGelesenAktion();
  if (e.status === "ok") zeigeGelesenMitRueckgaengig("Alle als gelesen markiert", e.ids);
  return e;
}

/** Knöpfe oben auf „Was steht an“: alle gelesen (nur mit Ungelesenen) und „Jetzt prüfen“. */
export function ListenKnoepfe({ ungelesen }: { ungelesen: number }) {
  const [alle, alleAusloesen, alleLaeuft] = useActionState(alleGelesenMitRueckgaengig, START as GelesenErgebnis);
  const [pruefen, pruefenAusloesen, pruefenLaeuft] = useActionState(mitRueckmeldung(jetztPruefenAktion, "Geprüft"), START);
  const fehler = [alle, pruefen].find((z) => z.status === "fehler");
  return (
    <>
      {ungelesen > 0 && (
        <Button variante="sekundaer" groesse="klein" disabled={alleLaeuft} onClick={() => startTransition(() => alleAusloesen())}>
          <CheckCheck aria-hidden />
          Alle gelesen
        </Button>
      )}
      <Button variante="sekundaer" groesse="klein" disabled={pruefenLaeuft} onClick={() => startTransition(() => pruefenAusloesen())}>
        <RefreshCw aria-hidden />
        {pruefenLaeuft ? "Wird geprüft …" : "Jetzt prüfen"}
      </Button>
      {fehler?.status === "fehler" && (
        <p role="alert" className="w-full text-xs font-medium text-fehler">
          {fehler.meldung}
        </p>
      )}
    </>
  );
}
