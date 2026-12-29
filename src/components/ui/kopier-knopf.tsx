"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "./button";

/** Kopier-Knopf mit kurzer Bestätigung. */
export function KopierKnopf({ text, beschriftung = "Kopieren" }: { text: string; beschriftung?: string }) {
  const [kopiert, setKopiert] = useState(false);
  return (
    <Button
      variante="sekundaer"
      groesse="klein"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setKopiert(true);
        setTimeout(() => setKopiert(false), 2000);
      }}
    >
      {kopiert ? <Check aria-hidden /> : <Copy aria-hidden />}
      {kopiert ? "Kopiert" : beschriftung}
    </Button>
  );
}
