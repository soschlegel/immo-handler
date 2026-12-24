import type { Rechenschritt } from "@/lib/mieterhoehung/regeln";

/** Rechenweg: je Schritt Ergebnis, Begründung in Worten und Vorschrift. */
export function RechenwegListe({ schritte }: { schritte: Rechenschritt[] }) {
  return (
    <dl className="divide-y divide-rand rounded-lg border border-rand text-sm" aria-label="Rechenweg">
      {schritte.map((s) => (
        <div key={s.titel} className="px-3 py-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
            <dt className="font-medium">{s.titel}</dt>
            <dd className="font-semibold tabular-nums">{s.wert}</dd>
          </div>
          <dd className="mt-0.5 text-xs text-gedaempft">
            {s.erklaerung} ({s.vorschrift})
          </dd>
        </div>
      ))}
    </dl>
  );
}
