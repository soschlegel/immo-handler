"use client";

// Knöpfe rund um ausgehende E-Mails (Paket „mailversand“): einen Entwurf öffnen und – nur in der Vorschau – „Jetzt senden“.

import { Mail, Send } from "lucide-react";
import { startTransition, useActionState, useContext } from "react";
import { START, type Aktion } from "@/components/formular/typen";
import { Button, type ButtonVariante } from "@/components/ui/button";
import { ImSeitenkopf } from "@/components/ui/im-seitenkopf";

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
  const teile = (
    <>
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
        <p role="alert" className="lesebreite order-2 w-full text-xs font-medium text-fehler">
          {zustand.meldung}
        </p>
      )}
      {zustand.status === "ok" && okText && (
        <p role="status" className="lesebreite order-2 w-full text-xs font-medium text-erfolg">
          {okText}
        </p>
      )}
    </>
  );
  // Im Seitenkopf ohne Hülle; eine Meldung steht dort in eigener Zeile unter den Knöpfen.
  return useContext(ImSeitenkopf) ? teile : <div className="flex min-w-0 flex-col items-start gap-1.5">{teile}</div>;
}
