"use client";

import { useSyncExternalStore } from "react";
import { pdfEinbettbar } from "@/lib/datei-ansicht";
import { NichtAnzeigbar } from "./nicht-anzeigbar";

const ohneAbo = () => () => {};
const einbettbar = () => pdfEinbettbar({ pdfBetrachter: navigator.pdfViewerEnabled, userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints ?? 0 });

/** PDF im Betrachter des Browsers, wo das sicher geht (`pdfEinbettbar`), sonst der Leerzustand. Der Server weiß es nicht und lässt die Fläche frei. */
export function PdfAnzeige({ mimeTyp, ...datei }: { api: string; download: string; dateiname: string; mimeTyp: string }) {
  const zeigen = useSyncExternalStore<boolean | null>(ohneAbo, einbettbar, () => null);
  if (zeigen === null) return null;
  if (zeigen) return <iframe src={datei.api} title={datei.dateiname} className="min-h-0 w-full flex-1 border-0" />;
  return <NichtAnzeigbar {...datei} mimeTyp={mimeTyp} anzeigen text="Ihr Browser zeigt PDF-Dateien nicht innerhalb dieser Seite. „Anzeigen“ öffnet die Datei im ganzen Fenster; mit der Zurück-Geste kommen Sie wieder hierher." />;
}
