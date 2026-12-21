"use client";

// Aufnahme einer Besichtigung am Handy (Paket „kauf3“, Muster Übergabeprotokoll): Schritte Angaben, Bauteile (eine
// Karte je Bauteil, große Tippflächen, Kamera), Fragen, Abschluss. Jeder Schritt speichert sofort mit der Version;
// Abschließen fragt nach, welche Zustände in „Zustand und Sanierung“ übertragen werden (je Bauteil abwählbar).

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import {
  entferneBesichtigungsFotoAktion,
  ladeBesichtigungsFotoHochAktion,
  schliesseBesichtigungAbAktion,
  speichereBesichtigungAktion,
} from "@/app/(app)/kaufkandidaten/besichtigung-aktionen";
import { GrosseEingabe, GrosserText, GrossesFeld, SchrittTitel } from "@/components/uebergabe/aufnahme-teile";
import { Button } from "@/components/ui/button";
import { Meldung } from "@/components/ui/meldung";
import { cn } from "@/lib/cn";
import { ZUSTAND_TEXT, type Zustand } from "@/lib/sanierung/schaetzung";
import { BesichtigungBauteil, type BauteilPosition } from "./besichtigung-bauteil";

export interface AufnahmeDaten {
  id: string;
  version: number;
  datum: string;
  teilnehmer: string;
  eindruck: string;
  positionen: BauteilPosition[];
  fragen: { schluessel: string | null; frage: string; antwort: string }[];
  /** Zustand je Bauteil heute in „Zustand und Sanierung“ */
  bisher: Record<string, Zustand>;
}

const SCHRITTE = ["Angaben", "Bauteile", "Fragen", "Abschluss"] as const;

export function BesichtigungAufnahme({ d }: { d: AufnahmeDaten }) {
  const router = useRouter();
  const [schritt, setSchritt] = useState(0);
  // Version und Speichervorgänge der Reihe nach: Jeder Schritt wartet auf den vorigen und nimmt dessen neue Version
  // (sonst meldet ein schnelles Antippen nach „Weiter“ einen Konflikt).
  const version = useRef(d.version);
  const kette = useRef<Promise<void>>(Promise.resolve());
  const nacheinander = (arbeit: () => Promise<void>) =>
    starte(async () => {
      kette.current = kette.current.then(arbeit, arbeit);
      await kette.current;
    });
  const setVersion = (v: number) => {
    version.current = v;
  };
  const [angaben, setAngaben] = useState({ datum: d.datum, teilnehmer: d.teilnehmer, eindruck: d.eindruck });
  const [positionen, setPositionen] = useState(d.positionen);
  const [index, setIndex] = useState(0);
  const [fragen, setFragen] = useState(d.fragen);
  const [neueFrage, setNeueFrage] = useState("");
  const [meldung, setMeldung] = useState<string | null>(null);
  const [laeuft, starte] = useTransition();
  const uebertragbar = positionen.filter((p) => p.zustand !== "UNBEKANNT" && d.bisher[p.bauteil] !== p.zustand);
  const [gewaehlt, setGewaehlt] = useState<string[] | null>(null);
  const auswahl = gewaehlt ?? uebertragbar.map((p) => p.bauteil);

  const speichere = (eingabe: Record<string, unknown>) =>
    nacheinander(async () => {
      const r = await speichereBesichtigungAktion(d.id, version.current, eingabe);
      if (r.ok) {
        setVersion(r.version);
        setMeldung(null);
      } else setMeldung(r.meldung);
    });
  const aendere = (bauteil: string, teil: Partial<BauteilPosition>) => setPositionen((alt) => alt.map((p) => (p.bauteil === bauteil ? { ...p, ...teil } : p)));
  const p = positionen[index];

  const fotos = (dateien: File[]) =>
    nacheinander(async () => {
      let v = version.current;
      for (const datei of dateien) {
        const daten = new FormData();
        daten.set("id", d.id);
        daten.set("bauteil", p.bauteil);
        daten.set("datei", datei);
        const r = await ladeBesichtigungsFotoHochAktion(daten);
        if (!r.ok) {
          setMeldung(r.meldung);
          break;
        }
        v = r.version;
        const neu = { id: r.dokumentId, titel: datei.name };
        setPositionen((alt) => alt.map((x) => (x.bauteil === p.bauteil ? { ...x, fotos: [...x.fotos, neu] } : x)));
      }
      setVersion(v);
      router.refresh();
    });

  const abschliessen = () =>
    nacheinander(async () => {
      const r = await schliesseBesichtigungAbAktion(d.id, version.current, auswahl);
      if (r.ok) router.push(`/wohnobjekte/${r.wohnobjektId}/zustand`);
      else setMeldung(r.meldung);
    });

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 pb-24">
      <nav aria-label="Schritte" className="grid grid-cols-4 gap-1">
        {SCHRITTE.map((s, i) => (
          <button key={s} type="button" onClick={() => setSchritt(i)} aria-current={i === schritt ? "step" : undefined} className={cn("min-h-11 rounded-lg text-sm", i === schritt ? "bg-akzent font-medium text-akzent-text" : "bg-flaeche-2 text-gedaempft")}>
            {s}
          </button>
        ))}
      </nav>
      {meldung && <Meldung>{meldung}</Meldung>}

      {schritt === 0 && (
        <section className="flex flex-col gap-4">
          <SchrittTitel titel="Angaben" text="Datum, wer dabei war und der erste Eindruck." />
          <GrossesFeld id="b-datum" beschriftung="Datum">
            <GrosseEingabe id="b-datum" type="date" value={angaben.datum} onChange={(e) => setAngaben({ ...angaben, datum: e.target.value })} />
          </GrossesFeld>
          <GrossesFeld id="b-teilnehmer" beschriftung="Teilnehmer">
            <GrosseEingabe id="b-teilnehmer" value={angaben.teilnehmer} maxLength={300} onChange={(e) => setAngaben({ ...angaben, teilnehmer: e.target.value })} />
          </GrossesFeld>
          <GrossesFeld id="b-eindruck" beschriftung="Eindruck">
            <GrosserText id="b-eindruck" value={angaben.eindruck} maxLength={10_000} onChange={(e) => setAngaben({ ...angaben, eindruck: e.target.value })} />
          </GrossesFeld>
          <Button className="h-12 text-base" disabled={laeuft} onClick={() => { speichere(angaben); setSchritt(1); }}>
            Speichern und weiter
          </Button>
        </section>
      )}

      {schritt === 1 && p && (
        <section className="flex flex-col gap-3">
          <BesichtigungBauteil
            p={p}
            nummer={index + 1}
            anzahl={positionen.length}
            laeuft={laeuft}
            onZustand={(z) => {
              aendere(p.bauteil, { zustand: z });
              speichere({ positionen: [{ bauteil: p.bauteil, zustand: z }] });
            }}
            onNotiz={(t) => aendere(p.bauteil, { notiz: t })}
            onNotizFertig={() => speichere({ positionen: [{ bauteil: p.bauteil, notiz: p.notiz }] })}
            onFotos={fotos}
            onFotoEntfernen={(fid) =>
              nacheinander(async () => {
                const r = await entferneBesichtigungsFotoAktion(d.id, fid);
                if (r.ok) {
                  setVersion(r.version);
                  aendere(p.bauteil, { fotos: p.fotos.filter((f) => f.id !== fid) });
                } else setMeldung(r.meldung);
              })
            }
          />
          <div className="grid grid-cols-2 gap-2">
            <Button variante="sekundaer" className="h-12 text-base" disabled={index === 0} onClick={() => setIndex(index - 1)}>
              Zurück
            </Button>
            <Button className="h-12 text-base" onClick={() => (index < positionen.length - 1 ? setIndex(index + 1) : setSchritt(2))}>
              {index < positionen.length - 1 ? "Nächstes Bauteil" : "Zu den Fragen"}
            </Button>
          </div>
          <ul className="flex flex-wrap gap-1.5" aria-label="Alle Bauteile">
            {positionen.map((x, i) => (
              <li key={x.bauteil}>
                <button type="button" onClick={() => setIndex(i)} className={cn("min-h-9 rounded-full px-2.5 text-xs ring-1 ring-inset ring-rand", i === index && "bg-akzent-weich font-medium", x.zustand !== "UNBEKANNT" && "text-text", x.zustand === "UNBEKANNT" && "text-gedaempft")}>
                  {x.bezeichnung}
                  {x.zustand !== "UNBEKANNT" && ` · ${ZUSTAND_TEXT[x.zustand]}`}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {schritt === 2 && (
        <section className="flex flex-col gap-4">
          <SchrittTitel titel="Fragen" text="Antworten kurz notieren; eigene Fragen lassen sich ergänzen." />
          {fragen.map((f, i) => (
            <GrossesFeld key={`${f.frage}-${i}`} id={`frage-${i}`} beschriftung={f.frage}>
              <GrosserText
                id={`frage-${i}`}
                value={f.antwort}
                maxLength={2000}
                onChange={(e) => setFragen(fragen.map((x, j) => (j === i ? { ...x, antwort: e.target.value } : x)))}
                onBlur={() => speichere({ fragen: fragen.map((x) => ({ ...x, antwort: x.antwort || null })) })}
              />
            </GrossesFeld>
          ))}
          <div className="flex gap-2">
            <GrosseEingabe aria-label="Eigene Frage" value={neueFrage} maxLength={300} onChange={(e) => setNeueFrage(e.target.value)} placeholder="Eigene Frage" />
            <Button
              variante="sekundaer"
              className="h-12"
              disabled={!neueFrage.trim() || laeuft}
              onClick={() => {
                const neu = [...fragen, { schluessel: null, frage: neueFrage.trim(), antwort: "" }];
                setFragen(neu);
                setNeueFrage("");
                speichere({ fragen: neu.map((x) => ({ ...x, antwort: x.antwort || null })) });
              }}
            >
              Hinzufügen
            </Button>
          </div>
          <Button className="h-12 text-base" onClick={() => setSchritt(3)}>
            Weiter zum Abschluss
          </Button>
        </section>
      )}

      {schritt === 3 && (
        <section className="flex flex-col gap-4">
          <SchrittTitel titel="Abschließen" text="Danach ist die Besichtigung unveränderlich. Die angekreuzten Zustände gehen nach „Zustand und Sanierung“; der Kandidat steht dann auf „Besichtigt“." />
          {uebertragbar.length === 0 ? (
            <p className="text-sm text-gedaempft">Keine neuen Zustände zum Übertragen.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {uebertragbar.map((x) => (
                <li key={x.bauteil}>
                  <label className="flex min-h-12 items-center gap-3 rounded-lg border border-rand bg-flaeche px-3 text-base">
                    <input type="checkbox" className="size-5 accent-akzent" checked={auswahl.includes(x.bauteil)} onChange={(e) => setGewaehlt(e.target.checked ? [...auswahl, x.bauteil] : auswahl.filter((b) => b !== x.bauteil))} />
                    <span>
                      {x.bezeichnung}: <span className="font-medium">{ZUSTAND_TEXT[x.zustand]}</span>
                      {d.bisher[x.bauteil] && <span className="text-sm text-gedaempft"> (bisher {ZUSTAND_TEXT[d.bisher[x.bauteil]]})</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          <Button className="h-12 text-base" disabled={laeuft} onClick={abschliessen}>
            {laeuft ? "Schließt ab …" : "Besichtigung abschließen"}
          </Button>
        </section>
      )}
    </div>
  );
}
