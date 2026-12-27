"use client";

import { useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { NichtAnzeigbar } from "./nicht-anzeigbar";

/** Bild eingepasst; Antippen vergrößert auf das 2,5-Fache um die angetippte Stelle, noch einmal passt es wieder ein. Zwei-Finger-Zoom geht zusätzlich. */
export function BildAnzeige({ api, download, dateiname, mimeTyp }: { api: string; download: string; dateiname: string; mimeTyp: string }) {
  const flaeche = useRef<HTMLDivElement>(null);
  const [gross, setGross] = useState(false);
  const [fehler, setFehler] = useState(false);

  if (fehler) return <NichtAnzeigbar api={api} download={download} dateiname={dateiname} mimeTyp={mimeTyp} text="Das Bild konnte nicht geladen werden. Laden Sie die Datei herunter oder öffnen Sie sie später noch einmal." />;

  const tippe = (e: React.MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    // Über die Tastatur ausgelöst: Mitte
    const [x, y] = e.detail === 0 ? [0.5, 0.5] : [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
    setGross(!gross);
    if (gross) return;
    requestAnimationFrame(() => {
      const f = flaeche.current;
      f?.scrollTo(f.scrollWidth * x - f.clientWidth / 2, f.scrollHeight * y - f.clientHeight / 2);
    });
  };

  return (
    <div ref={flaeche} className="min-h-0 flex-1 overflow-auto">
      <button
        type="button"
        onClick={tippe}
        aria-pressed={gross}
        aria-label={`${dateiname} vergrößern`}
        className={cn("block", gross ? "h-[250%] w-[250%] cursor-zoom-out" : "size-full cursor-zoom-in p-2 sm:p-4")}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- geschützte Datei-Route, kein next/image */}
        <img
          src={api}
          alt={dateiname}
          className="size-full object-contain"
          onError={() => setFehler(true)}
          // Schon vor der Hydrierung gescheitert: `onError` kam dann nie an.
          ref={(bild) => {
            if (bild?.complete && bild.naturalWidth === 0) setFehler(true);
          }}
        />
      </button>
    </div>
  );
}
