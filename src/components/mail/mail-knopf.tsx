"use client";

// Knöpfe rund um ausgehende E-Mails (Paket „mailversand“): einen Entwurf öffnen und – nur in der Vorschau – „Jetzt senden“.

import { Mail, Send } from "lucide-react";
import { startTransition, useActionState } from "react";
import { START, type Aktion } from "@/components/formular/typen";
import { Button, type ButtonVariante } from "@/components/ui/button";

export function MailKnopf({
  aktion,
  versteckt,
  text,
  laeuftText = "Wird geöffnet …",
  variante = "sekundaer",
  senden = false,
  ohneSymbol = false,
  okText,
}: {
  aktion: Aktion;
  versteckt: Record<string, string>;
  text: string;
  laeuftText?: string;
  variante?: ButtonVariante;
  /** löst einen Versand aus (Symbol) */
  senden?: boolean;
  ohneSymbol?: boolean;
  okText?: string;
}) {
  const [zustand, ausloesen, laeuft] = useActionState(aktion, START);
  const Icon = senden ? Send : Mail;
  return (
    <div className="flex min-w-0 flex-col items-start gap-1.5">
      <Button
        variante={variante}
        groesse="klein"
        disabled={laeuft}
        onClick={() => {
          const daten = new FormData();
          for (const [k, v] of Object.entries(versteckt)) daten.set(k, v);
          startTransition(() => ausloesen(daten));
        }}
      >
        {!ohneSymbol && <Icon aria-hidden />}
        {laeuft ? laeuftText : text}
      </Button>
      {zustand.status === "fehler" && (
        <p role="alert" className="lesebreite text-xs font-medium text-fehler">
          {zustand.meldung}
        </p>
      )}
      {zustand.status === "ok" && okText && (
        <p role="status" className="lesebreite text-xs font-medium text-erfolg">
          {okText}
        </p>
      )}
    </div>
  );
}
