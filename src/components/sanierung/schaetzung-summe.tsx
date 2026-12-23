// Summen der Sanierungsschätzung (Paket „kauf3“): sofort fällig und mittelfristig, je Sonder- und
// Gemeinschaftseigentum als Spanne und gewählter Ansatz. Server-Komponente mit einfachen Werten.

import Link from "next/link";
import { buttonKlassen } from "@/components/ui/button";
import { formatiereCent } from "@/lib/kaufrechner/format";

interface Spanne {
  vonCent: number;
  bisCent: number;
  ansatzCent: number;
}

function Zeile({ titel, s }: { titel: string; s: Spanne }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5">
      <dt className="text-gedaempft">{titel}</dt>
      <dd className="ml-auto text-right tabular-nums">
        <span className="font-semibold">{formatiereCent(s.ansatzCent)}</span>
        {s.vonCent !== s.bisCent && <span className="block text-xs text-gedaempft">{`${formatiereCent(s.vonCent)} – ${formatiereCent(s.bisCent)}`}</span>}
      </dd>
    </div>
  );
}

export function SchaetzungSumme({
  sofort,
  mittelfristig,
  weg,
  unbekannt,
  rechnerHref,
}: {
  sofort: { sonder: Spanne; gemeinschaft: Spanne };
  mittelfristig: { sonder: Spanne; gemeinschaft: Spanne };
  weg: boolean;
  unbekannt: number;
  rechnerHref?: string;
}) {
  const gruppe = (titel: string, t: { sonder: Spanne; gemeinschaft: Spanne }) => (
    <section aria-label={titel} className="rounded-xl border border-rand bg-flaeche p-4 shadow-karte">
      <h3 className="mb-2 text-sm font-semibold tracking-tight">{titel}</h3>
      <dl className="flex flex-col divide-y divide-rand text-sm">
        <Zeile titel={weg ? "Sondereigentum (zahlen Sie)" : "Gesamt"} s={t.sonder} />
        {weg && <Zeile titel="Gemeinschaftseigentum (Rücklage/Sonderumlage)" s={t.gemeinschaft} />}
      </dl>
    </section>
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="raster-karte items-stretch">
        {gruppe("Sofort fällig", sofort)}
        {gruppe("Mittelfristig (in den nächsten Jahren)", mittelfristig)}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-xs text-gedaempft">
        <span>Fett: gewählter Ansatz (Mitte der Spanne oder eigener Betrag); darunter die Spanne.</span>
        {unbekannt > 0 && <span>{unbekannt} Bauteile ohne Angabe zählen nicht mit.</span>}
        {rechnerHref && (
          <Link href={rechnerHref} className={buttonKlassen("sekundaer", "klein")}>
            Im Kaufrechner übernehmen
          </Link>
        )}
      </div>
    </div>
  );
}
