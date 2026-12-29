// Bausteine einer Auswertung auf der Seite (Paket „auswertungen“): dieselbe Folge wie im PDF (`stelleDar`). Server-Komponenten.

import { ChartColumn } from "lucide-react";
import { Fragment } from "react";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { Verweis } from "@/components/ui/verweis";
import { fehltText, type Baustein, type KennzahlKarte, type TabellenDaten, type UmfangEintrag } from "@/lib/auswertungen/darstellung";
import { cn } from "@/lib/cn";
import { MINUS } from "@/lib/geld";
import { Diagramm } from "./diagramm";

const negativ = (text: string) => text.startsWith(MINUS);

/** „3,00 % (5 von 7)“ (`mitUmfangText`): der Umfang klein darunter, damit die Spalte nicht breiter wird als ihr Betrag */
function Wert({ text }: { text: string }) {
  const [, wert, umfang] = /^(.*) (\(\d+ von \d+\))$/.exec(text) ?? [];
  if (!umfang) return text;
  return (
    <>
      {wert} <span className="block text-xs font-normal text-gedaempft">{umfang}</span>
    </>
  );
}

/** Am Handy stehen die mittleren Spalten mit ihrem Namen unter dem Titel, die letzte rechts daneben */
function AuswertungsTabelle({ t, name }: { t: TabellenDaten; name: string }) {
  const letzte = t.spalten.length - 1;
  // Viele Jahresspalten: am Handy ohne die Nullen
  const ohneNullen = letzte > 5;
  return (
    <Tabelle karten aria-label={name}>
      <TabellenKopf>
        <tr>
          {t.spalten.map((s, i) => (
            <KopfZelle key={s.titel} rechts={i > 0 && !s.text} className={cn(i > 0 && i < letzte && "hidden @lg:table-cell")}>
              {s.titel}
            </KopfZelle>
          ))}
        </tr>
      </TabellenKopf>
      <TabellenRumpf>
        {t.zeilen.map((z, n) => (
          <Zeile key={n} className={cn(z.fett && "bg-flaeche-2/60 font-semibold")}>
            {z.zellen.map((wert, i) => (
              <Zelle key={i} rechts={i > 0 && !t.spalten[i].text} className={cn("align-top", i === 0 && "[overflow-wrap:anywhere]", i > 0 && !t.spalten[i].text && "whitespace-nowrap", i > 0 && i < letzte && "hidden @lg:table-cell", negativ(wert) && "text-fehler")}>
                {i === letzte && (
                  <span className="block text-xs font-normal text-gedaempft @lg:hidden" aria-hidden>
                    {t.spalten[i].titel}
                  </span>
                )}
                {i === 0 && z.href ? <Verweis href={z.href}>{wert}</Verweis> : i > 0 ? <Wert text={wert} /> : wert}
                {i === 0 && letzte > 1 && (
                  <span className="mt-0.5 block text-xs font-normal text-gedaempft tabular-nums @lg:hidden">
                    {z.zellen.slice(1, letzte).map((w, k) => ohneNullen && /^0,00\s€$/.test(w) ? null : (
                      <span key={k} className="mr-2 inline-block">
                        {t.spalten[k + 1].titel} <span className={cn("text-text", negativ(w) && "text-fehler")}>{w}</span>
                      </span>
                    ))}
                  </span>
                )}
              </Zelle>
            ))}
          </Zeile>
        ))}
      </TabellenRumpf>
    </Tabelle>
  );
}

function Kennzahlen({ eintraege }: { eintraege: KennzahlKarte[] }) {
  return (
    <dl className="raster-kennzahl" data-testid="auswertung-kennzahlen">
      {eintraege.map((k) => (
        <div key={k.titel} className="min-w-0 rounded-xl border border-rand bg-flaeche p-3 shadow-karte sm:p-4">
          <dt className="text-xs font-medium tracking-wide text-gedaempft uppercase">{k.titel}</dt>
          <dd className="mt-0.5">
            <span className={cn("block text-base font-semibold break-words tabular-nums sm:text-lg", negativ(k.wert) && "text-fehler")}>{k.wert}</span>
            {k.zusatz && <span className="block text-xs text-gedaempft">{k.zusatz}</span>}
            {k.umfang && <span className="block text-xs font-medium text-gedaempft">{k.umfang}</span>}
            {k.fehlt && k.fehlt.length > 0 && <span className="mt-1 block text-xs text-gedaempft">Fehlt: {fehltText(k.fehlt, 1)}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Was in Renditen, Kaufpreis und Eigenkapital fehlt; `bearbeiten`: Die Verweise führen gleich dorthin, wo es einzutragen ist */
function Umfang({ titel, eintraege, bearbeiten }: { titel: string; eintraege: UmfangEintrag[]; bearbeiten: boolean }) {
  return (
    <section className="lesebreite -mt-2 text-sm text-gedaempft" data-testid="auswertung-nicht-enthalten">
      <h2 className="font-semibold text-text">{titel}</h2>
      {eintraege.map((e) => (
        <p key={`${e.kennzahl}-${e.ueber}`} className="mt-0.5">
          {e.kennzahl}: {e.ueber}
          {e.ohne.map((g, n) => (
            <Fragment key={g.grund}>
              {n > 0 || e.ueber !== "außerdem" ? "; " : " "}ohne {g.grund}:{" "}
              {g.orte.map((o, i) => {
                const href = bearbeiten ? (o.eintragen ?? o.ansehen) : o.ansehen;
                return (
                  <Fragment key={`${o.text}-${i}`}>
                    {i > 0 && ", "}
                    {href ? (
                      <Verweis imText href={href}>
                        {o.text}
                      </Verweis>
                    ) : (
                      o.text
                    )}
                  </Fragment>
                );
              })}
            </Fragment>
          ))}
        </p>
      ))}
    </section>
  );
}

export function AuswertungsBaustein({ b, bearbeiten }: { b: Baustein; bearbeiten: boolean }) {
  if (b.art === "kennzahlen") return <Kennzahlen eintraege={b.eintraege} />;
  if (b.art === "umfang") return <Umfang titel={b.titel} eintraege={b.eintraege} bearbeiten={bearbeiten} />;
  if (b.art === "leer") return <LeererZustand icon={ChartColumn} titel={b.titel} text="Wählen Sie einen anderen Zeitraum oder ein anderes Objekt." className="py-10" />;
  if (b.art === "text") {
    return (
      <div className="lesebreite flex flex-col gap-1 text-sm text-gedaempft">
        {b.titel && <h2 className="text-base font-semibold tracking-tight text-text">{b.titel}</h2>}
        {b.saetze.map((s) => (
          <p key={s}>{s}</p>
        ))}
      </div>
    );
  }
  const tabelle = b.tabelle && <AuswertungsTabelle t={b.tabelle} name={b.titel} />;
  if (b.art === "tabelle") {
    return (
      <section className="tabellenbreite-weit" data-testid={`tabelle-${b.id}`}>
        <h2 className="text-base font-semibold tracking-tight">{b.titel}</h2>
        {b.text && <p className="lesebreite mt-0.5 text-sm text-gedaempft">{b.text}</p>}
        <div className="mt-3">{tabelle}</div>
      </section>
    );
  }
  const schmal = !b.tabelle || b.tabelle.spalten.length <= 4;
  return (
    <Karte data-testid={`auswertung-${b.id}`}>
      <KarteKopf titel={b.titel} beschreibung={b.text} />
      <KarteInhalt className={cn("grid gap-5", schmal && b.tabelle && "raster-breit items-start")}>
        <Diagramm d={b.diagramm} id={b.id} titel={b.titel} mitListe={!b.tabelle} />
        {tabelle}
      </KarteInhalt>
    </Karte>
  );
}
