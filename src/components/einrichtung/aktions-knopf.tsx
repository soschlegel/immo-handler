"use client";

import { EyeOff, Eye, X } from "lucide-react";
import { startTransition, useActionState } from "react";
import { START, type Aktion, type AktionsErgebnis } from "@/components/formular/typen";
import { Button } from "@/components/ui/button";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";

const SYMBOLE = { aus: EyeOff, ein: Eye, schliessen: X } as const;

/** Kleiner Knopf für eine Aktion ohne Dialog (Ausblenden, Einblenden, Karte wegklicken) mit Rückmeldung. */
export function AktionsKnopf({
  aktion,
  felder = {},
  text,
  label,
  symbol,
  rueckmeldung,
  nurSymbol = false,
}: {
  aktion: Aktion;
  felder?: Record<string, string>;
  text: string;
  /** zugänglicher Name, wenn er vom Text abweicht */
  label?: string;
  symbol: keyof typeof SYMBOLE;
  rueckmeldung: string;
  nurSymbol?: boolean;
}) {
  const mitRueckmeldung = async (vorher: AktionsErgebnis, daten: FormData) => {
    const e = await aktion(vorher, daten);
    if (e.status === "ok") zeigeRueckmeldung(rueckmeldung);
    return e;
  };
  const [zustand, ausloesen, laeuft] = useActionState(mitRueckmeldung, START);
  const Icon = SYMBOLE[symbol];
  return (
    <form action={(daten) => startTransition(() => ausloesen(daten))} className="shrink-0">
      {Object.entries(felder).map(([name, wert]) => (
        <input key={name} type="hidden" name={name} value={wert} />
      ))}
      <Button type="submit" variante="geist" groesse={nurSymbol ? "icon" : "klein"} className={nurSymbol ? "min-h-10 min-w-10" : undefined} disabled={laeuft} aria-label={label ?? (nurSymbol ? text : undefined)} title={nurSymbol ? text : undefined}>
        <Icon aria-hidden />
        {!nurSymbol && text}
      </Button>
      {zustand.status === "fehler" && (
        <p role="alert" className="text-xs text-fehler">
          {zustand.meldung}
        </p>
      )}
    </form>
  );
}
