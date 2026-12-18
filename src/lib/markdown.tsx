import type { ReactNode } from "react";

// Sehr kleiner Markdown-Leser für eigene Texte (Änderungsprotokoll): Überschriften, Listen,
// Absätze, **fett** und `code`. Kein HTML, keine Links – bewusst ohne Abhängigkeit.

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((teil, i) => {
    if (teil.startsWith("**") && teil.endsWith("**")) return <strong key={i}>{teil.slice(2, -2)}</strong>;
    if (teil.startsWith("`") && teil.endsWith("`"))
      return (
        <code key={i} className="rounded bg-flaeche-2 px-1 py-0.5 text-[0.85em]">
          {teil.slice(1, -1)}
        </code>
      );
    return teil;
  });
}

export function EinfachesMarkdown({ text, ohneErsteUeberschrift }: { text: string; ohneErsteUeberschrift?: boolean }) {
  const bloecke: ReactNode[] = [];
  let liste: string[] = [];
  let absatz: string[] = [];
  let ersteGesehen = false;

  const listeAbschliessen = () => {
    if (liste.length === 0) return;
    bloecke.push(
      <ul key={bloecke.length} className="my-3 list-disc space-y-1 pl-5 marker:text-gedaempft">
        {liste.map((punkt, i) => (
          <li key={i}>{inline(punkt)}</li>
        ))}
      </ul>,
    );
    liste = [];
  };
  const absatzAbschliessen = () => {
    if (absatz.length === 0) return;
    bloecke.push(
      <p key={bloecke.length} className="my-3">
        {inline(absatz.join(" "))}
      </p>,
    );
    absatz = [];
  };

  for (const zeile of text.split(/\r?\n/)) {
    const ueberschrift = /^(#{1,3})\s+(.*)$/.exec(zeile);
    const punkt = /^\s*[-*]\s+(.*)$/.exec(zeile);
    if (ueberschrift) {
      listeAbschliessen();
      absatzAbschliessen();
      const ebene = ueberschrift[1].length;
      if (ebene === 1 && ohneErsteUeberschrift && !ersteGesehen) {
        ersteGesehen = true;
        continue;
      }
      const inhalt = inline(ueberschrift[2]);
      bloecke.push(
        ebene <= 2 ? (
          <h2 key={bloecke.length} className="mt-6 mb-2 text-lg font-semibold tracking-tight first:mt-0">
            {inhalt}
          </h2>
        ) : (
          <h3 key={bloecke.length} className="mt-4 mb-1 text-sm font-semibold tracking-wide text-gedaempft uppercase">
            {inhalt}
          </h3>
        ),
      );
    } else if (punkt) {
      absatzAbschliessen();
      liste.push(punkt[1]);
    } else if (zeile.trim() === "") {
      listeAbschliessen();
      absatzAbschliessen();
    } else if (liste.length > 0 && /^\s+/.test(zeile)) {
      liste[liste.length - 1] += ` ${zeile.trim()}`;
    } else {
      listeAbschliessen();
      absatz.push(zeile.trim());
    }
  }
  listeAbschliessen();
  absatzAbschliessen();
  return <div className="text-sm leading-relaxed">{bloecke}</div>;
}
