/* eslint-disable @next/next/no-img-element -- Fotos und Unterschriften kommen über eigene Datei-Routen mit Rechteprüfung; keine Bildoptimierung. */
import type { ReactNode } from "react";
import { Abzeichen, type AbzeichenTon } from "@/components/ui/abzeichen";
import { cn } from "@/lib/cn";
import { papierSatz, type RaumZustand } from "@/lib/uebergabe";
import type { FotoAnsicht, ProtokollAnsicht as Ansicht } from "@/server/dienste/uebergabe-ansicht";

const ZUSTAND_TON: Record<RaumZustand, AbzeichenTon> = { IN_ORDNUNG: "erfolg", GEBRAUCHSSPUREN: "neutral", MANGEL: "fehler" };

function Abschnitt({ titel, children, className }: { titel: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("min-w-0", className)}>
      <h2 className="mb-2 border-b border-rand pb-1.5 text-base font-semibold tracking-tight">{titel}</h2>
      {children}
    </section>
  );
}

function Fotos({ fotos, dateiBasis }: { fotos: FotoAnsicht[]; dateiBasis: string }) {
  if (fotos.length === 0) return null;
  return (
    <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 print:grid-cols-3">
      {fotos.map((f) => (
        <li key={f.id} className="break-inside-avoid">
          <a href={`${dateiBasis}/fotos/${f.id}`} target="_blank" rel="noopener" className="block">
            <img
              src={`${dateiBasis}/fotos/${f.id}`}
              alt={f.beschriftung ?? f.dateiname}
              loading="lazy"
              className="aspect-[4/3] w-full rounded-md border border-rand bg-flaeche-2 object-cover print:aspect-auto print:max-h-56 print:object-contain"
            />
          </a>
          {f.beschriftung && <p className="mt-0.5 text-xs text-gedaempft">{f.beschriftung}</p>}
        </li>
      ))}
    </ul>
  );
}

/**
 * Vollständige Ansicht eines Übergabeprotokolls (abgeschlossen, Druckansicht, Mieter-Bereich), einspaltig.
 * `dateiBasis`: Pfad der Datei-Route ohne Endung, z. B. „/api/uebergaben/ID“ oder „/api/mein/uebergaben/ID“.
 */
export function ProtokollAnsicht({
  ansicht: a,
  dateiBasis,
  ebene = "h2",
  dokumentBasis,
}: {
  ansicht: Ansicht;
  dateiBasis: string;
  ebene?: "h1" | "h2";
  /** Pfad der Dokument-Datei ohne Id (z. B. „/api/dokumente“) für den Link zum Scan; ohne nur der Titel. */
  dokumentBasis?: string;
}) {
  const Titel = ebene;
  const abgeschlossen = a.abgeschlossenAm
    ? `Abgeschlossen am ${a.abgeschlossenAm.toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "medium", timeStyle: "short" })}. `
    : "";
  return (
    <article className="protokoll flex flex-col gap-6 text-sm">
      <header className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <Titel className="text-xl font-semibold tracking-tight">{a.titel}</Titel>
          {a.status === "ABGESCHLOSSEN" ? <Abzeichen ton="erfolg">abgeschlossen</Abzeichen> : <Abzeichen ton="warnung">Entwurf</Abzeichen>}
        </div>
        <dl className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium text-gedaempft">Wohnung</dt>
            <dd>
              {a.objekt.name} · {a.wohnung.bezeichnung}
              {a.wohnung.lage ? ` (${a.wohnung.lage})` : ""}
              <br />
              {a.objekt.anschrift}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-gedaempft">Mieter</dt>
            <dd>{a.mieter.join(", ") || "–"}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-gedaempft">Datum der Übergabe</dt>
            <dd>{a.datum}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-gedaempft">Anwesend</dt>
            <dd className="whitespace-pre-line">{a.anwesende || "–"}</dd>
          </div>
        </dl>
      </header>

      <Abschnitt titel="Zählerstände" className="break-inside-avoid">
        {a.zaehler.length === 0 ? (
          <p className="text-gedaempft">{a.keineZaehler ? "Keine Zähler in dieser Wohnung." : "Keine Zählerstände erfasst."}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="text-xs text-gedaempft">
                  <th className="py-1 pr-3 font-medium">Zähler</th>
                  <th className="py-1 pr-3 font-medium">Nummer</th>
                  <th className="hidden py-1 pr-3 font-medium sm:table-cell">Lage</th>
                  <th className="py-1 text-right font-medium">Stand</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rand">
                {a.zaehler.map((z) => (
                  <tr key={z.zaehlerId} className="align-top">
                    <td className="py-1.5 pr-3">
                      {z.art}
                      {/* Am Handy steht die Lage unter der Art; vier Spalten schoben den Stand aus dem Bild. */}
                      {z.lage && <span className="block text-xs text-gedaempft sm:hidden">{z.lage}</span>}
                    </td>
                    <td className="py-1.5 pr-3 break-all">{z.nummer}</td>
                    <td className="hidden py-1.5 pr-3 sm:table-cell">{z.lage ?? "–"}</td>
                    <td className="py-1.5 text-right whitespace-nowrap tabular-nums">
                      <span className="font-medium">{z.stand}</span> {z.einheit}
                      {z.notiz && <span className="block text-xs whitespace-normal text-gedaempft">{z.notiz}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Abschnitt>

      <Abschnitt titel="Schlüssel" className="break-inside-avoid">
        {a.schluessel.length === 0 ? (
          <p className="text-gedaempft">Keine Schlüssel übergeben.</p>
        ) : (
          <ul className="grid gap-1 sm:grid-cols-2">
            {a.schluessel.map((s, i) => (
              <li key={i}>
                <span className="font-medium tabular-nums">{s.anzahl} ×</span> {s.art}
                {s.notiz && <span className="text-gedaempft"> ({s.notiz})</span>}
              </li>
            ))}
          </ul>
        )}
      </Abschnitt>

      <Abschnitt titel="Räume">
        <ul className="flex flex-col gap-4">
          {a.raeume.map((r) => (
            <li key={r.index} className="break-inside-avoid rounded-lg border border-rand p-3 print:rounded-none print:border-0 print:border-b print:px-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold">{r.name}</h3>
                <Abzeichen ton={ZUSTAND_TON[r.zustand]}>{r.zustandText}</Abzeichen>
              </div>
              {r.beschreibung && <p className="mt-1 whitespace-pre-line">{r.beschreibung}</p>}
              <Fotos fotos={r.fotos} dateiBasis={dateiBasis} />
            </li>
          ))}
        </ul>
      </Abschnitt>

      {a.fotosAllgemein.length > 0 && (
        <Abschnitt titel="Weitere Fotos">
          <Fotos fotos={a.fotosAllgemein} dateiBasis={dateiBasis} />
        </Abschnitt>
      )}

      {a.bemerkungen && (
        <Abschnitt titel="Bemerkungen" className="break-inside-avoid">
          <p className="whitespace-pre-line">{a.bemerkungen}</p>
        </Abschnitt>
      )}

      {a.papier ? (
        <Abschnitt titel="Unterschriften" className="break-inside-avoid">
          <p className="font-medium">{papierSatz(a.papier)}</p>
          {a.papier.dokument && dokumentBasis && (
            <p className="mt-1">
              <a href={`${dokumentBasis}/${a.papier.dokument.id}/datei`} target="_blank" rel="noopener" className="text-akzent underline-offset-2 hover:underline">
                Scan öffnen: {a.papier.dokument.titel}
              </a>
            </p>
          )}
          <p className="mt-1 whitespace-pre-line">{a.papier.hinweis}</p>
          <p className="mt-3 text-xs text-gedaempft">
            {abgeschlossen}Das Protokoll wurde ohne am Gerät gezeichnete Unterschriften abgeschlossen; die Unterschriften liegen auf Papier vor.
          </p>
        </Abschnitt>
      ) : (
      <Abschnitt titel="Unterschriften" className="break-inside-avoid">
        <div className="grid gap-4 sm:grid-cols-2 print:grid-cols-2">
          {a.unterschriften.map((u) => (
            <div key={u.rolle} className="flex flex-col gap-1">
              <div className="flex h-28 items-center justify-center rounded-md border border-rand bg-white">
                {u.vorhanden ? (
                  <img src={`${dateiBasis}/unterschrift/${u.rolle}`} alt={`Unterschrift ${u.titel}`} className="max-h-full max-w-full object-contain" />
                ) : (
                  <span className="text-xs text-gray-500">nicht unterschrieben</span>
                )}
              </div>
              <p className="border-t border-rand pt-1 text-xs text-gedaempft">
                {u.titel}: <span className="font-medium text-text">{u.name || "–"}</span>
              </p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-gedaempft">
          {abgeschlossen}
          Die Unterschriften wurden am Gerät gezeichnet und als Bild gespeichert; sie sind keine qualifizierte elektronische Signatur.
        </p>
      </Abschnitt>
      )}
    </article>
  );
}
