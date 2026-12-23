// Tilgungsverlauf als einfaches SVG (ohne Abhängigkeit): Restschuld am Ende jedes Planjahres als Fläche, dazu je
// Jahr Zinsen und Tilgung als gestapelte Säulen in einer zweiten, kleineren Achse. Skaliert mit der Breite.

import type { PlanJahr } from "@/lib/kaufrechner";
import { formatiereCent } from "@/lib/kaufrechner/format";

const B = 640;
const H = 220;
const RAND = { l: 8, r: 8, o: 12, u: 24 };

export function TilgungDiagramm({ jahre, startSchuldCent }: { jahre: PlanJahr[]; startSchuldCent: number }) {
  if (jahre.length === 0 || startSchuldCent <= 0) return null;
  const max = Math.max(startSchuldCent, ...jahre.map((j) => j.restschuldCent));
  const breite = B - RAND.l - RAND.r;
  const hoehe = H - RAND.o - RAND.u;
  const x = (i: number) => RAND.l + (i / jahre.length) * breite;
  const y = (cent: number) => RAND.o + hoehe - (Math.max(0, cent) / max) * hoehe;
  const linie = [`M ${x(0)} ${y(startSchuldCent)}`, ...jahre.map((j, i) => `L ${x(i + 1)} ${y(j.restschuldCent)}`)].join(" ");
  const flaeche = `${linie} L ${x(jahre.length)} ${y(0)} L ${x(0)} ${y(0)} Z`;
  const saeule = breite / jahre.length;
  const zahlungMax = Math.max(1, ...jahre.map((j) => j.zinsenCent + j.tilgungCent + j.sondertilgungCent));
  const sh = hoehe * 0.35;
  const beschriftungen = jahre.filter((_, i) => i === 0 || (i + 1) % Math.max(1, Math.ceil(jahre.length / 6)) === 0);
  const ende = jahre[jahre.length - 1];
  return (
    <figure className="flex flex-col gap-2">
      <svg viewBox={`0 0 ${B} ${H}`} className="h-auto w-full max-w-4xl" role="img" aria-label={`Restschuld von ${formatiereCent(startSchuldCent)} bis ${formatiereCent(ende.restschuldCent)} nach ${jahre.length} Jahren`}>
        {jahre.map((j, i) => {
          const zh = (j.zinsenCent / zahlungMax) * sh;
          const th = ((j.tilgungCent + j.sondertilgungCent) / zahlungMax) * sh;
          const basis = RAND.o + hoehe;
          return (
            <g key={j.jahr}>
              <rect x={x(i) + saeule * 0.15} width={saeule * 0.7} y={basis - zh} height={zh} className="fill-warnung/60" />
              <rect x={x(i) + saeule * 0.15} width={saeule * 0.7} y={basis - zh - th} height={th} className="fill-erfolg/60" />
            </g>
          );
        })}
        <path d={flaeche} className="fill-akzent/15" />
        <path d={linie} className="fill-none stroke-akzent" strokeWidth={2} vectorEffect="non-scaling-stroke" />
        <line x1={RAND.l} x2={B - RAND.r} y1={y(0)} y2={y(0)} className="stroke-rand" />
        {beschriftungen.map((j) => (
          <text key={j.jahr} x={x(j.jahr) - saeule / 2} y={H - 6} textAnchor="middle" className="fill-gedaempft text-[11px]">
            {j.kalenderjahr}
          </text>
        ))}
      </svg>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gedaempft">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 bg-akzent" aria-hidden /> Restschuld
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-erfolg/60" aria-hidden /> Tilgung im Jahr
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-warnung/60" aria-hidden /> Zinsen im Jahr
        </span>
      </figcaption>
    </figure>
  );
}
