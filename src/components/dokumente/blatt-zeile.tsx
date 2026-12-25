"use client";

/* eslint-disable @next/next/no-img-element -- Kacheln aus dem Speicher des Browsers. */
// Zuschnitt eines Fotos in der Seitenliste (Paket „scan“): Vorher mit eingezeichnetem Blatt, Nachher, was gespeichert wird,
// und die Wege zum Ändern. Ein Vorschlag der App ist als solcher benannt, erst eine Entscheidung heißt „Zugeschnitten“.

import { ArrowRight, Crop, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { BlattStand, Zuschnitt } from "@/lib/scan/wahl";

const TEXT: Record<BlattStand, string> = {
  vorschlag: "Vorschlag: auf das Blatt zugeschnitten und entzerrt.",
  zugeschnitten: "Zugeschnitten.",
  original: "Das Original bleibt.",
  erkannt: "Blatt erkannt. Das Original bleibt, bis Sie zuschneiden.",
  unsicher: "Blatt nicht sicher erkannt – Ecken selbst setzen. Sonst bleibt das Original.",
};

export function BlattZeile({
  name,
  stand,
  zuschnitt,
  vorher,
  nachher,
  erkannt,
  zuschneidbar,
  misslungen,
  onOeffnen,
  onOriginal,
  onVorschlag,
}: {
  /** „Seite 2“ */
  name: string;
  stand: BlattStand;
  zuschnitt: Zuschnitt | null;
  vorher: string | null;
  nachher: string | null;
  erkannt: boolean;
  zuschneidbar: boolean;
  misslungen: boolean;
  onOeffnen: () => void;
  onOriginal: () => void;
  onVorschlag: () => void;
}) {
  if (!vorher) return null;
  if (!zuschneidbar) return <p className="mt-1.5 text-xs text-gedaempft">Dieser Browser kann Fotos nicht zuschneiden. Das Original bleibt.</p>;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2" data-blatt={stand}>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onOeffnen}
          aria-label={`${name}: Zuschneiden öffnen`}
          title="Zuschneiden"
          className="relative overflow-hidden rounded border border-rand bg-flaeche-2 hover:border-rand-stark"
        >
          <img src={vorher} alt="" className="block h-24 max-w-32 object-contain" />
          {zuschnitt && (
            <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden className="absolute inset-0 size-full">
              <polygon
                points={zuschnitt.ecken.map((p) => `${p.x},${p.y}`).join(" ")}
                className="fill-akzent/15 stroke-akzent"
                strokeWidth={2.5}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          )}
        </button>
        {zuschnitt && nachher && (
          <>
            <ArrowRight className="size-4 shrink-0 text-gedaempft" aria-label="wird zu" />
            <img src={nachher} alt={`${name} nach dem Zuschneiden`} className="block h-24 max-w-32 rounded border border-rand bg-flaeche-2 object-contain" />
          </>
        )}
      </div>
      <div className="min-w-0 flex-1 basis-44">
        <p className="text-xs text-gedaempft">{misslungen ? "Das Zuschneiden ist nicht gelungen. Das Original bleibt." : TEXT[stand]}</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <Button variante="sekundaer" groesse="klein" onClick={onOeffnen} aria-label={`${zuschnitt ? "Ecken ändern" : "Zuschneiden"}: ${name}`}>
            <Crop aria-hidden />
            {zuschnitt ? "Ecken ändern" : "Zuschneiden"}
          </Button>
          {zuschnitt && (
            <Button variante="geist" groesse="klein" onClick={onOriginal} aria-label={`Original behalten: ${name}`}>
              <Undo2 aria-hidden />
              Original behalten
            </Button>
          )}
          {(stand === "original" || stand === "erkannt") && erkannt && (
            <Button variante="geist" groesse="klein" onClick={onVorschlag} aria-label={`Vorschlag übernehmen: ${name}`}>
              Vorschlag übernehmen
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
