"use client";

// Knopf für eine Server Action ohne Formularfelder (Paket „kauf2“: Exposé auslesen, Vergleichsmiete vorschlagen,
// Anzeige abrufen, Vorschlag verwerfen). Versteckte Werte gehen mit; Meldungen der Aktion stehen darunter.

import { Download, Sparkles, X } from "lucide-react";
import { startTransition, useActionState } from "react";
import { START, type Aktion } from "@/components/formular/typen";
import { Button, type ButtonVariante } from "@/components/ui/button";

const ICONS = { ki: Sparkles, abruf: Download, verwerfen: X };

export function AktionsKnopf({
  aktion,
  versteckt,
  text,
  laeuftText,
  icon,
  variante = "sekundaer",
  gesperrt,
  okText,
}: {
  aktion: Aktion;
  versteckt: Record<string, string>;
  text: string;
  laeuftText: string;
  icon?: keyof typeof ICONS;
  variante?: ButtonVariante;
  /** Grund, warum der Knopf nicht geht (wird darunter gezeigt) */
  gesperrt?: string | null;
  /** Meldung nach Erfolg (ohne Weiterleitung) */
  okText?: string;
}) {
  const [zustand, ausloesen, laeuft] = useActionState(aktion, START);
  const Icon = icon ? ICONS[icon] : null;
  return (
    <div className="flex flex-col items-start gap-1.5">
      <Button
        variante={variante}
        groesse="klein"
        disabled={laeuft || !!gesperrt}
        onClick={() => {
          const daten = new FormData();
          for (const [k, v] of Object.entries(versteckt)) daten.set(k, v);
          startTransition(() => ausloesen(daten));
        }}
      >
        {Icon && <Icon aria-hidden />}
        {laeuft ? laeuftText : text}
      </Button>
      {gesperrt && <p className="text-xs text-gedaempft">{gesperrt}</p>}
      {zustand.status === "fehler" && (
        <p role="alert" className="max-w-prose text-xs font-medium text-fehler">
          {zustand.meldung}
        </p>
      )}
      {zustand.status === "ok" && okText && (
        <p role="status" className="text-xs font-medium text-erfolg">
          {okText}
        </p>
      )}
    </div>
  );
}
