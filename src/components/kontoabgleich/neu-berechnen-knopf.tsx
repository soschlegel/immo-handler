"use client";

// Knopf „Vorschläge neu berechnen“ in der Prüfliste (Paket „abgleich“): rechnet mit dem heutigen Stand der Stammdaten und
// Buchungen neu; bucht und verknüpft nichts, deshalb ohne Rückfrage.

import { RefreshCw } from "lucide-react";
import { useState, useTransition } from "react";
import { neuBerechnenAktion } from "@/app/(app)/kontoabgleich/aktionen";
import { Button } from "@/components/ui/button";
import { Meldung } from "@/components/ui/meldung";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";

export function NeuBerechnenKnopf({ importId }: { importId?: string }) {
  const [laeuft, starte] = useTransition();
  const [fehler, setFehler] = useState<string | null>(null);
  return (
    <>
      <Button
        variante="sekundaer"
        groesse="klein"
        disabled={laeuft}
        title="Mit dem heutigen Stand der Stammdaten und Buchungen; es wird nichts gebucht oder verknüpft"
        onClick={() =>
          starte(async () => {
            setFehler(null);
            const r = await neuBerechnenAktion(importId ?? null);
            if (r.status === "fehler") setFehler(r.meldung);
            else zeigeRueckmeldung(r.hinweis);
          })
        }
      >
        <RefreshCw className={laeuft ? "motion-safe:animate-spin" : undefined} aria-hidden />
        {laeuft ? "Wird berechnet …" : "Vorschläge neu berechnen"}
      </Button>
      {fehler && <Meldung>{fehler}</Meldung>}
    </>
  );
}
