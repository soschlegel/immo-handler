"use client";

/* eslint-disable @next/next/no-img-element -- gespeicherte Unterschrift über die Datei-Route mit Rechteprüfung. */
import { Check, Eraser } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { GROSS, GrosseEingabe, GrossesFeld } from "./aufnahme-teile";
import { Zeichenfeld, type ZeichenfeldGriff } from "./zeichenfeld";

export type Rolle = "vermieter" | "mieter";

export interface UnterschriftStand {
  name: string;
  vorhanden: boolean;
}

/**
 * Ein Unterschriftsfeld mit Namen. Gespeichert wird nach jedem Strich (kurz verzögert) und beim Verlassen des
 * Namensfelds; „Löschen“ entfernt die gespeicherte Unterschrift.
 */
export function UnterschriftFeld({
  protokollId,
  version,
  rolle,
  titel,
  stand,
  speichern,
}: {
  protokollId: string;
  version: number;
  rolle: Rolle;
  titel: string;
  stand: UnterschriftStand;
  /** `bild` undefined = nur den Namen ändern. Liefert eine Fehlermeldung oder null. */
  speichern: (rolle: Rolle, name: string, bild: string | null | undefined) => Promise<string | null>;
}) {
  const id = useId();
  const griff = useRef<ZeichenfeldGriff>(null);
  const [name, setName] = useState(stand.name);
  const [gezeichnet, setGezeichnet] = useState(false);
  const [zustand, setZustand] = useState<"leer" | "speichert" | "gespeichert" | string>(stand.vorhanden ? "gespeichert" : "leer");
  const zeitgeber = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function sichern(bild: string | null | undefined) {
    setZustand("speichert");
    const fehler = await speichern(rolle, name, bild);
    setZustand(fehler ?? (bild === null ? "leer" : "gespeichert"));
  }

  const zeigeGespeichertes = stand.vorhanden && !gezeichnet;

  return (
    <div className="rounded-xl border border-rand bg-flaeche p-4">
      <p className="mb-2 font-semibold">{titel}</p>
      <GrossesFeld id={`${id}-name`} beschriftung="Name">
        <GrosseEingabe
          id={`${id}-name`}
          value={name}
          autoComplete="off"
          onChange={(e) => setName(e.target.value)}
          onBlur={() => {
            const bild = griff.current?.bild() ?? null;
            if (bild) void sichern(bild);
            else if (stand.vorhanden && name !== stand.name) void sichern(undefined);
          }}
        />
      </GrossesFeld>
      <div className="mt-3">
        <p className="mb-1.5 text-sm font-medium">Unterschrift</p>
        {zeigeGespeichertes ? (
          <div className="flex h-48 items-center justify-center rounded-lg border border-rand-stark bg-white">
            <img src={`/api/uebergaben/${protokollId}/unterschrift/${rolle}?v=${version}`} alt={`Unterschrift ${titel}`} className="max-h-full max-w-full object-contain" />
          </div>
        ) : (
          <Zeichenfeld
            griff={griff}
            beschriftung={`Unterschrift ${titel} – mit dem Finger zeichnen`}
            onStrichEnde={() => {
              setGezeichnet(true);
              if (zeitgeber.current) clearTimeout(zeitgeber.current);
              zeitgeber.current = setTimeout(() => {
                const bild = griff.current?.bild() ?? null;
                if (bild) void sichern(bild);
              }, 700);
            }}
          />
        )}
      </div>
      <div className="mt-2 flex items-center justify-between gap-3">
        <p role="status" className={cn("text-sm", zustand.length > 12 ? "font-medium text-fehler" : "text-gedaempft")}>
          {zustand === "gespeichert" ? (
            <span className="inline-flex items-center gap-1 text-erfolg">
              <Check className="size-4" aria-hidden /> gespeichert
            </span>
          ) : zustand === "speichert" ? (
            "wird gespeichert …"
          ) : zustand === "leer" ? (
            "noch nicht unterschrieben"
          ) : (
            zustand
          )}
        </p>
        <Button
          variante="sekundaer"
          className={cn(GROSS, "shrink-0")}
          onClick={() => {
            if (zeitgeber.current) clearTimeout(zeitgeber.current);
            griff.current?.leeren();
            setGezeichnet(false);
            if (stand.vorhanden) void sichern(null);
            else setZustand("leer");
          }}
        >
          <Eraser aria-hidden /> Löschen
        </Button>
      </div>
    </div>
  );
}
