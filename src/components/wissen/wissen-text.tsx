// Text der Artikel und Notizen im Bereich „Wissen“ (Paket „wissen“). Zerlegt wird in src/lib/wissen/text.ts, ausgegeben nur als Text und
// über `Verweis`; HTML aus einer Notiz erscheint als Zeichen.

import { Fragment, type ReactNode } from "react";
import { Verweis } from "@/components/ui/verweis";
import { cn } from "@/lib/cn";
import { artikelTeile, bloecke, mitFestenZahlen, notizTeile, type Teil } from "@/lib/wissen/text";

function Teile({ teile }: { teile: Teil[] }) {
  return teile.map((t, i) =>
    t.art === "fett" ? (
      <strong key={i}>{t.text}</strong>
    ) : t.art === "link" ? (
      t.href.startsWith("/") ? (
        <Verweis key={i} imText href={t.href}>{t.text}</Verweis>
      ) : (
        <Verweis key={i} imText href={t.href} target="_blank" rel="noopener noreferrer" className="break-all">{t.text}</Verweis>
      )
    ) : (
      <Fragment key={i}>{t.text}</Fragment>
    ),
  );
}

function Bloecke({ text, zeile, className }: { text: string; zeile: (z: string) => ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-3 text-sm leading-relaxed break-words", className)}>
      {bloecke(text).map((b, i) =>
        b.art === "liste" ? (
          <ul key={i} className="flex list-disc flex-col gap-1.5 pl-5 marker:text-gedaempft">
            {b.punkte.map((p, j) => (
              <li key={j}>{zeile(p)}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>
            {b.zeilen.map((z, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {zeile(z)}
              </Fragment>
            ))}
          </p>
        ),
      )}
    </div>
  );
}

export function ArtikelText({ text }: { text: string }) {
  return <Bloecke text={text} zeile={(z) => <Teile teile={artikelTeile(mitFestenZahlen(z))} />} className="lesebreite" />;
}

export function NotizText({ text }: { text: string }) {
  return <Bloecke text={text} zeile={(z) => <Teile teile={notizTeile(z)} />} className="lesebreite" />;
}
