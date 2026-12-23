// Mietkonto im Mieterbereich (Paket „mietkonto“, Regel 8): Saldo, Monate mit Soll, Gezahlt, Offen und Zahlungen –
// nur lesend, ohne Gründe und Notizen. Erscheint nur, wenn die Verwaltung es freigegeben hat.

import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteInhalt } from "@/components/ui/karte";
import { cn } from "@/lib/cn";
import { formatiereDatum } from "@/lib/datum";
import { KATEGORIE_BEZEICHNUNG } from "@/lib/finanzen";
import { euroText } from "@/lib/geld";
import type { holeMeinMietkonto } from "@/server/dienste/mieterportal-mietkonto";
import { kontoAbSatz, postenTitel, saldoAnzeige, zustandAnzeige } from "./texte";

const HOECHSTENS = 24;

export function MeinMietkonto({ konto }: { konto: Awaited<ReturnType<typeof holeMeinMietkonto>> }) {
  const saldo = saldoAnzeige(konto);
  const posten = [...konto.posten].reverse();
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <Karte>
        <KarteInhalt className="flex flex-col gap-2">
          <p className="text-xs font-medium text-gedaempft">Kontostand</p>
          <p className={cn("text-3xl font-semibold tracking-tight tabular-nums", konto.rueckstandCent > 0 && "text-fehler")} data-saldo>
            {euroText(konto.saldoCent)}
          </p>
          <p>
            <Abzeichen ton={saldo.ton}>{saldo.text}</Abzeichen>
          </p>
          <p className="text-xs text-gedaempft">
            Negativ = noch zu zahlen, positiv = Guthaben. Die Miete ist zum dritten Werktag des Monats fällig. Stand heute;
            Zahlungen erscheinen, sobald die Verwaltung sie eingetragen hat.
          </p>
          {konto.kontoGefuehrtAb && (
            <p className="text-xs text-gedaempft" data-konto-ab={formatiereDatum(konto.kontoGefuehrtAb)}>
              {kontoAbSatz(konto.kontoGefuehrtAb)} Ein offener Betrag aus der Zeit davor steht als „Übertrag aus der Zeit davor“ in der Liste.
            </p>
          )}
        </KarteInhalt>
      </Karte>
      <ul className="grid gap-3 sm:grid-cols-2" aria-label="Monate">
        {posten.slice(0, HOECHSTENS).map((p) => {
          const z = zustandAnzeige(p);
          return (
            <li key={p.schluessel} className="rounded-xl border border-rand bg-flaeche px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">{postenTitel(p)}</p>
                <Abzeichen ton={z.ton}>{z.text}</Abzeichen>
              </div>
              <dl className="mt-2 grid grid-cols-3 gap-2 tabular-nums">
                <div>
                  <dt className="text-xs text-gedaempft">Soll</dt>
                  <dd>{euroText(p.betragCent)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gedaempft">Gezahlt</dt>
                  <dd>{euroText(p.gezahltCent)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gedaempft">Offen</dt>
                  <dd>{euroText(p.offenCent)}</dd>
                </div>
              </dl>
              <p className="mt-1 text-xs text-gedaempft">
                fällig am {formatiereDatum(p.faelligAm)}
                {p.anteilig && ` · anteilig ${p.anteilig.tage}/${p.anteilig.monatstage} Tage`}
                {p.angepasst && " · angepasst"}
              </p>
            </li>
          );
        })}
      </ul>
      {posten.length > HOECHSTENS && <p className="text-sm text-gedaempft">Ältere Monate sind im Kontostand enthalten.</p>}
      <div>
        <h2 className="text-base font-semibold tracking-tight">Zahlungen</h2>
        {konto.zahlungen.length === 0 ? (
          <p className="mt-2 text-sm text-gedaempft">Noch keine Zahlung eingetragen.</p>
        ) : (
          <ul className="mt-2 divide-y divide-rand rounded-xl border border-rand bg-flaeche text-sm">
            {konto.zahlungen.slice(0, 50).map((z, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                <span>
                  {formatiereDatum(z.datum)} · {(KATEGORIE_BEZEICHNUNG as Record<string, string>)[z.kategorie] ?? z.kategorie}
                </span>
                <span className="tabular-nums">{euroText(z.betragCent)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
