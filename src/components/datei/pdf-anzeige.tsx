"use client";

import { useSyncExternalStore } from "react";
import { pdfEinbettbar } from "@/lib/datei-ansicht";
import { NichtAnzeigbar } from "./nicht-anzeigbar";

const ohneAbo = () => () => {};
const einbettbar = () => pdfEinbettbar({ pdfBetrachter: navigator.pdfViewerEnabled, userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints ?? 0 });

/** PDF im Betrachter des Browsers, wo das sicher geht (`pdfEinbettbar`), sonst der Leerzustand. Der Server weiß es nicht und lässt die Fläche frei. */
export function PdfAnzeige({ api, download, dateiname }: { api: string; download: string; dateiname: string }) {
  const zeigen = useSyncExternalStore<boolean | null>(ohneAbo, einbettbar, () => null);
  if (zeigen === null) return null;
  if (zeigen) return <iframe src={api} title={dateiname} className="min-h-0 w-full flex-1 border-0" />;
  return <NichtAnzeigbar download={download} fenster={api} text="Ihr Browser zeigt PDF-Dateien nicht innerhalb der App. Laden Sie die Datei herunter; dann öffnet sie sich in der PDF-Anzeige Ihres Geräts." />;
}
