// Grafik einer Auswertung als SVG (Paket „auswertungen“), auf dem Server gezeichnet und ohne Skript. Die Formen rechnet
// `src/lib/auswertungen/diagramm.ts`, hier stehen nur Farben und Muster. Zwei Fassungen (Handy, breit) nach der Breite des Containers,
// damit die Schrift lesbar bleibt. Für Vorleseprogramme zählt die Tabelle bzw. Liste daneben; Balken nennen ihren Wert beim Zeigen.

import { STILE, zeichne, type DiagrammAngaben, type Form } from "@/lib/auswertungen/diagramm";
import { euroText } from "@/lib/geld";

const STRICH = ["stroke-akzent", "stroke-warnung", "stroke-akzent", "stroke-erfolg", "stroke-gedaempft"] as const;
const FLAECHE = ["fill-akzent", "fill-warnung", "fill-akzent", "fill-erfolg", "fill-gedaempft"] as const;

/** Muster je Bild mit eigener Id; die Fläche darunter ist hell getönt, die Streifen tragen die Farbe */
function MusterFelder({ id }: { id: string }) {
  return (
    <defs>
      {([[1, "rotate(45)"], [3, "rotate(-45)"], [4, "rotate(0)"]] as const).map(([stil, drehung]) => (
        <pattern key={stil} id={`${id}-${stil}`} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform={drehung}>
          <rect width={6} height={6} className={FLAECHE[stil]} opacity={0.2} />
          <rect width={6} height={2.6} className={FLAECHE[stil]} />
        </pattern>
      ))}
    </defs>
  );
}

const TEXT = { achse: "fill-gedaempft", name: "fill-text", wert: "fill-text font-medium" } as const;

function Teil({ f, id, schrift }: { f: Form; id: string; schrift: number }) {
  if (f.form === "text") {
    return (
      <text x={f.x} y={f.y} textAnchor={f.anker} fontSize={schrift} className={`${TEXT[f.rolle]} tabular-nums`}>
        {f.text}
      </text>
    );
  }
  if (f.form === "linie") {
    const klasse = f.rolle === "gitter" ? "stroke-rand" : f.rolle === "null" ? "stroke-gedaempft" : f.rolle === "ueberlagerung" ? "stroke-text" : STRICH[f.stil];
    const dick = f.rolle === "gitter" || f.rolle === "null" ? 1 : 2;
    return <polyline points={f.punkte.map((p) => p.join(",")).join(" ")} fill="none" strokeWidth={dick} strokeDasharray={f.gestrichelt ? "6 4" : undefined} strokeLinejoin="round" className={klasse} />;
  }
  if (f.form === "punkt") {
    return (
      <circle cx={f.x} cy={f.y} r={4} strokeWidth={1.5} className={`stroke-flaeche ${f.rolle === "ueberlagerung" ? "fill-text" : FLAECHE[f.stil]}`}>
        {f.titel && <title>{f.titel}</title>}
      </circle>
    );
  }
  const muster = STILE[f.stil];
  const gemustert = muster === "schraeg" || muster === "gegen" || muster === "waagerecht";
  return (
    <rect
      x={f.x}
      y={f.y}
      width={f.b}
      height={f.h}
      fill={gemustert ? `url(#${id}-${f.stil})` : undefined}
      fillOpacity={muster === "hell" ? 0.22 : undefined}
      strokeWidth={muster === "voll" ? 0 : 1}
      className={gemustert ? STRICH[f.stil] : `${FLAECHE[f.stil]} ${STRICH[f.stil]}`}
    >
      {f.titel && <title>{f.titel}</title>}
    </rect>
  );
}

function Bild({ d, id, breite, schrift, className }: { d: DiagrammAngaben; id: string; breite: number; schrift: number; className: string }) {
  const z = zeichne(d, { breite, schrift });
  return (
    <svg viewBox={`-1 -1 ${z.breite + 2} ${z.hoehe + 2}`} className={`h-auto w-full ${className}`} aria-hidden="true" focusable="false">
      <MusterFelder id={id} />
      {z.formen.map((f, i) => (
        <Teil key={i} f={f} id={id} schrift={z.schrift} />
      ))}
    </svg>
  );
}

export function Diagramm({ d, id, titel, mitListe }: { d: DiagrammAngaben; id: string; titel: string; /** ohne Tabelle daneben: Werte als Liste für Vorleseprogramme */ mitListe: boolean }) {
  return (
    <figure className="@container min-w-0" data-testid={`diagramm-${id}`}>
      <figcaption className="sr-only">
        {titel} (Beträge in Euro)
        {mitListe ? "" : ", dieselben Werte stehen in der Tabelle darunter"}
      </figcaption>
      <Bild d={d} id={`${id}-schmal`} breite={330} schrift={11.5} className="max-w-md @lg:hidden" />
      <Bild d={d} id={`${id}-breit`} breite={640} schrift={12} className="hidden max-w-3xl @lg:block" />
      {mitListe && (
        <ul className="sr-only">
          {d.reihen.flatMap((r) => d.kategorien.map((k, i) => <li key={`${r.name}-${k}-${i}`}>{`${k}: ${r.werte[i] === null ? "kein Wert" : euroText(r.werte[i])}`}</li>))}
        </ul>
      )}
    </figure>
  );
}
