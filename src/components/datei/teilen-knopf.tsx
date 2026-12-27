"use client";

import { Share2 } from "lucide-react";
import { useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Meldung } from "@/components/ui/meldung";
import { kannTeilen, ladeZumTeilen, teile, TEILEN_GESCHEITERT, type TeilenApi } from "@/lib/datei-teilen";

const ohneAbo = () => () => {};

/**
 * „Teilen“: gibt die Datei an ein anderes Programm des Geräts. Fehlt ganz, wenn der Browser keine Dateien dieses Typs teilt. Geladen wird
 * erst beim Klick, höchstens einmal je geöffneter Ansicht.
 */
export function TeilenKnopf({ api, dateiname, mimeTyp }: { api: string; dateiname: string; mimeTyp: string }) {
  const moeglich = useSyncExternalStore(ohneAbo, () => kannTeilen(navigator as TeilenApi, { dateiname, mimeTyp }), () => false);
  const geladen = useRef<File | null>(null);
  const [stand, setStand] = useState<"bereit" | "laedt" | "nochmal">("bereit");
  const [meldung, setMeldung] = useState<string | null>(null);
  if (!moeglich) return null;

  const klick = async () => {
    setMeldung(null);
    if (!geladen.current) {
      setStand("laedt");
      const r = await ladeZumTeilen((adresse, optionen) => fetch(adresse, optionen), { adresse: api, dateiname, mimeTyp });
      if (!r.ok) {
        setMeldung(r.meldung);
        setStand("bereit");
        return;
      }
      geladen.current = r.datei;
    }
    // Zweimal „nochmal“ hintereinander: Der Browser verbietet das Teilen hier, ein weiterer Klick hülfe nicht.
    const ergebnis = await teile(navigator as TeilenApi, geladen.current);
    const erneut = ergebnis === "nochmal" && stand !== "nochmal";
    setStand(erneut ? "nochmal" : "bereit");
    if (ergebnis === "gescheitert" || (ergebnis === "nochmal" && !erneut)) setMeldung(TEILEN_GESCHEITERT);
  };

  return (
    <>
      <Button variante="sekundaer" className="h-12 px-6 text-base" disabled={stand === "laedt"} onClick={klick}>
        <Share2 aria-hidden />
        {stand === "laedt" ? "Wird geladen …" : "Teilen"}
      </Button>
      {stand === "nochmal" && (
        <Meldung ton="hinweis" className="order-last text-left">
          Die Datei ist geladen. Tippen Sie noch einmal auf „Teilen“.
        </Meldung>
      )}
      {meldung && <Meldung className="order-last text-left">{meldung}</Meldung>}
    </>
  );
}
