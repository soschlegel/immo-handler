// Vorschau des zusammengesetzten Vertragstexts als HTML (ohne Hooks: in Server- und Client-Komponenten nutzbar).
// Alle Texte gehen als Text in React (kein HTML aus Eingaben); Lücken „[fehlt: …]“ bzw. „[noch offen: …]“ werden hervorgehoben.

import { Fragment } from "react";
import type { Tabelle, Vertrag } from "@/lib/mietvertrag/vertrag";
import { absatzMarke } from "@/lib/mietvertrag/vertrag";

function MitLuecken({ text }: { text: string }) {
  const teile = text.split(/(\[(?:fehlt|noch offen): [^\]]+\])/g);
  return (
    <>
      {teile.map((t, i) =>
        /^\[(?:fehlt|noch offen): /.test(t) ? (
          <mark key={i} className="rounded bg-warnung-weich px-1 text-warnung">
            {t}
          </mark>
        ) : (
          <Fragment key={i}>{t}</Fragment>
        ),
      )}
    </>
  );
}

function TabelleAnsicht({ t }: { t: Tabelle }) {
  const kopf = t.spalten.some((s) => s.titel);
  return (
    <div className="my-2 overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        {kopf && (
          <thead>
            <tr>
              {t.spalten.map((s, i) => (
                <th key={i} className={`border border-rand bg-flaeche-2 px-2 py-1 font-medium ${s.rechts ? "text-right" : "text-left"}`}>
                  {s.titel}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {t.zeilen.map((z, i) => (
            <tr key={i}>
              {z.map((zelle, j) => (
                <td key={j} className={`border border-rand px-2 py-1 align-top ${t.spalten[j]?.rechts ? "text-right whitespace-nowrap" : ""}`}>
                  <MitLuecken text={zelle} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function VertragsVorschau({ vertrag }: { vertrag: Vertrag }) {
  const v = vertrag;
  return (
    <article lang="de" className="mx-auto max-w-3xl text-sm leading-relaxed text-text">
      <h2 className="mb-4 text-center text-lg font-semibold">{v.titel}</h2>
      <p>Zwischen</p>
      <dl className="my-2 grid grid-cols-[6rem_1fr] gap-x-3 gap-y-2">
        <dt className="font-medium">Vermieter</dt>
        <dd>
          {v.parteien.vermieter.map((z, i) => (
            <div key={i}>
              <MitLuecken text={z} />
            </div>
          ))}
        </dd>
      </dl>
      <p className="text-gedaempft">{v.parteien.mehrereVermieter ? "– nachfolgend gemeinsam „Vermieter“ –" : "– nachfolgend „Vermieter“ –"}</p>
      <p className="mt-2">und</p>
      <dl className="my-2 grid grid-cols-[6rem_1fr] gap-x-3 gap-y-2">
        {v.parteien.mieter.map((m, i) => (
          <Fragment key={i}>
            <dt className="font-medium">{v.parteien.mieter.length > 1 ? `Mieter ${i + 1}` : "Mieter"}</dt>
            <dd>
              {m.map((z, j) => (
                <div key={j}>
                  <MitLuecken text={z} />
                </div>
              ))}
            </dd>
          </Fragment>
        ))}
      </dl>
      <p className="text-gedaempft">{v.parteien.mieter.length > 1 ? "– nachfolgend gemeinsam „Mieter“ –" : "– nachfolgend „Mieter“ –"}</p>
      <p className="mt-2">{v.einleitung ?? "schließen folgenden Mietvertrag:"}</p>

      {v.paragraphen.map((p) => (
        <section key={p.id} className="mt-5">
          <h3 className="mb-1.5 font-semibold">
            § {p.nummer} {p.titel}
          </h3>
          {p.absaetze.map((a, i) => {
            const marke = absatzMarke(p, i);
            return (
              <div key={i} className={marke ? "mb-1.5 grid grid-cols-[2rem_1fr]" : "mb-1.5"}>
                {marke && <span>{marke}</span>}
                <div className="min-w-0">
                  <p className="whitespace-pre-line">
                    <MitLuecken text={a.text} />
                  </p>
                  {a.liste && (
                    <ul className="my-1 list-disc pl-5">
                      {a.liste.map((x, j) => (
                        <li key={j}>{x}</li>
                      ))}
                    </ul>
                  )}
                  {a.tabelle && <TabelleAnsicht t={a.tabelle} />}
                </div>
              </div>
            );
          })}
        </section>
      ))}

      {v.anlagen.length > 0 && (
        <section className="mt-5">
          <h3 className="mb-1.5 font-semibold">Anlagen</h3>
          <ol className="list-decimal pl-5">
            {v.anlagen.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ol>
        </section>
      )}
      <section className="mt-5">
        <h3 className="mb-1.5 font-semibold">Unterschriften</h3>
        <p>Ort, Datum: {[v.abschluss.ort, v.abschluss.datum].filter(Boolean).join(", ") || "____________"}</p>
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          {v.unterschriften.map((u, i) => (
            <div key={i} className="border-t border-text pt-1 text-xs">
              <div className="font-medium">{u.beschriftung}</div>
              <div className="text-gedaempft">{u.name}</div>
            </div>
          ))}
        </div>
      </section>
      <p className="mt-6 text-xs text-gedaempft">
        Mustervorlage {v.vorlage.version}, Stand {v.vorlage.stand}
      </p>
    </article>
  );
}
