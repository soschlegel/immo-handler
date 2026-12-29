"use client";

import { useEffect, useSyncExternalStore } from "react";
import { alsAppGestartet } from "@/components/pwa/install-zustand";
import { pdfEinbettbar } from "@/lib/datei-ansicht";
import { NichtAnzeigbar } from "./nicht-anzeigbar";
import { nimmGeradeErzeugt } from "./rueckweg";

const ohneAbo = () => () => {};
const einbettbar = () => pdfEinbettbar({ pdfBetrachter: navigator.pdfViewerEnabled, userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints ?? 0 });

/**
 * PDF im Betrachter des Browsers, wo das sicher geht (`pdfEinbettbar`), sonst der Leerzustand. Der Server weiß es nicht und lässt die Fläche frei.
 * Ein gerade erzeugtes PDF (Paket „luecken“) öffnet der Leerzustand am Handy von selbst, wie ein Tipp auf „Anzeigen“: im selben Fenster, die
 * Ansicht bleibt im Verlauf. Nicht in der installierten App: Dort füllt das PDF das Fenster ohne sichtbaren Rückweg, das bleibt ein bewusster Tipp.
 */
export function PdfAnzeige({ mimeTyp, ...datei }: { api: string; download: string; dateiname: string; mimeTyp: string }) {
  const zeigen = useSyncExternalStore<boolean | null>(ohneAbo, einbettbar, () => null);
  const { api } = datei;
  useEffect(() => {
    if (zeigen === false && nimmGeradeErzeugt(api) && !alsAppGestartet()) window.location.assign(api);
  }, [zeigen, api]);
  if (zeigen === null) return null;
  if (zeigen) return <iframe src={datei.api} title={datei.dateiname} className="min-h-0 w-full flex-1 border-0" />;
  return <NichtAnzeigbar {...datei} mimeTyp={mimeTyp} anzeigen text="Ihr Browser zeigt PDF-Dateien nicht innerhalb dieser Seite. „Anzeigen“ öffnet die Datei im ganzen Fenster; mit der Zurück-Geste kommen Sie wieder hierher." />;
}
