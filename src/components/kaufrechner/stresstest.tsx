// Stresstest neben dem Ergebnis: feste Varianten mit den wichtigsten Kennzahlen, jeweils vorher → nachher.

import type { StressVariante } from "@/lib/kaufrechner";
import { formatiereCent, formatiereDauer, formatiereProzent } from "@/lib/kaufrechner/format";

function zahl(einheit: StressVariante["werte"][number]["einheit"], wert: number | null): string {
  if (einheit === "cent") return formatiereCent(wert);
  if (einheit === "bp") return formatiereProzent(wert);
  if (wert === null) return einheit === "laufzeit" ? "nie / über 100 Jahre" : "–";
  return formatiereDauer(wert);
}

export function Stresstest({ varianten, annahme }: { varianten: StressVariante[]; annahme?: string }) {
  if (varianten.length === 0) return null;
  return (
    <section aria-label="Stresstest" className="rounded-xl border border-rand bg-flaeche p-4 shadow-karte">
      <h3 className="text-sm font-semibold tracking-tight">Stresstest</h3>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        {varianten.map((v) => (
          <div key={v.schluessel} className="rounded-lg border border-rand p-3">
            <h4 className="text-sm font-medium">{v.titel}</h4>
            <dl className="mt-2 flex flex-col gap-1.5 text-sm">
              {v.werte.map((w) => (
                <div key={w.bezeichnung}>
                  <dt className="text-xs text-gedaempft">{w.bezeichnung}</dt>
                  <dd className="tabular-nums">
                    <span className="text-gedaempft">{zahl(w.einheit, w.vorher)} → </span>
                    <span className="font-medium">{zahl(w.einheit, w.wert)}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
      {annahme && <p className="mt-3 text-xs text-gedaempft">So gerechnet: {annahme}</p>}
    </section>
  );
}
