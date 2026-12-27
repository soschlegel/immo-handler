"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { hatRueckweg } from "@/lib/datei-ansicht";
import { kamUeberLink } from "./rueckweg";

/** Navigation API; ältere Browser kennen sie nicht. Zählt nur Einträge der App selbst. */
const kannZurueck = () => (window as { navigation?: { canGoBack?: boolean } }).navigation?.canGoBack;

/** „Zurück“ zur Herkunft über den Verlauf (mit Bildlauf und Filtern dort), ohne Verlauf in der App zum Ersatzziel. Bekommt den Fokus. */
export function ZurueckKnopf({ ersatz }: { ersatz: string }) {
  const router = useRouter();
  const knopf = useRef<HTMLButtonElement>(null);
  useEffect(() => knopf.current?.focus({ preventScroll: true }), []);
  return (
    <Button
      ref={knopf}
      variante="sekundaer"
      className="min-h-11"
      onClick={() => (hatRueckweg({ ueberLink: kamUeberLink(), verlauf: kannZurueck() }) ? router.back() : router.replace(ersatz))}
    >
      <ArrowLeft aria-hidden />
      Zurück
    </Button>
  );
}
