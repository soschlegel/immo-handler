import type { Abschnitt } from "@/lib/suche";

/**
 * Textauszug eines Treffers. Die Abschnitte sind fremde Inhalte (Dokumenttext, E-Mails) und werden ausschließlich
 * als Text gerendert; Hervorhebung über <mark>, nie über HTML aus der Datenbank.
 */
export function Auszug({ abschnitte }: { abschnitte: Abschnitt[] }) {
  return (
    <p className="mt-1 line-clamp-3 text-sm break-words text-gedaempft">
      {abschnitte.map((a, i) =>
        a.treffer ? (
          <mark key={i} className="rounded-sm bg-akzent-weich px-0.5 text-akzent-weich-text">
            {a.text}
          </mark>
        ) : (
          <span key={i}>{a.text}</span>
        ),
      )}
    </p>
  );
}
