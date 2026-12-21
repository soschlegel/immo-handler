"use client";

// Tilgungsverlauf: Diagramm, Tabelle je Jahr zum Aufklappen und CSV zum Herunterladen (Formel-Schutz über den
// CSV-Baustein in `tilgungsplanCsv`). Die Datei entsteht im Browser; nichts wird gespeichert oder gesendet.

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { tilgungsplanCsv, type Ergebnis } from "@/lib/kaufrechner";
import { formatiereCent } from "@/lib/kaufrechner/format";
import { TilgungDiagramm } from "./tilgung-diagramm";

export function Tilgungsplan({ ergebnis, dateiname = "Tilgungsplan.csv" }: { ergebnis: Ergebnis; dateiname?: string }) {
  const f = ergebnis.finanzierung;
  if (f.jahre.length === 0) return null;
  const herunterladen = () => {
    const url = URL.createObjectURL(new Blob([tilgungsplanCsv(ergebnis)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = dateiname;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <section aria-label="Tilgungsverlauf" className="rounded-xl border border-rand bg-flaeche p-4 shadow-karte">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold tracking-tight">Tilgungsverlauf</h3>
        <Button variante="geist" groesse="klein" onClick={herunterladen}>
          <Download aria-hidden />
          CSV
        </Button>
      </div>
      <TilgungDiagramm jahre={f.jahre} startSchuldCent={ergebnis.kosten.darlehenSummeCent} />
      <details className="mt-3">
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-akzent">Tilgungsplan je Jahr ({f.jahre.length} Jahre)</summary>
        <div className="mt-2 max-h-96 overflow-auto rounded-lg border border-rand">
          <table className="w-full text-xs tabular-nums sm:text-sm">
            <thead className="sticky top-0 bg-flaeche-2">
              <tr>
                <th scope="col" className="px-2 py-1.5 text-left">Jahr</th>
                <th scope="col" className="px-2 py-1.5 text-right">Zinsen</th>
                <th scope="col" className="px-2 py-1.5 text-right">Tilgung</th>
                <th scope="col" className="px-2 py-1.5 text-right">Restschuld</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rand">
              {f.jahre.map((j) => (
                <tr key={j.jahr}>
                  <td className="px-2 py-1">{j.kalenderjahr}</td>
                  <td className="px-2 py-1 text-right">{formatiereCent(j.zinsenCent)}</td>
                  <td className="px-2 py-1 text-right">{formatiereCent(j.tilgungCent + j.sondertilgungCent)}</td>
                  <td className="px-2 py-1 text-right">{formatiereCent(j.restschuldCent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
