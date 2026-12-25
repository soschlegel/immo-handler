"use client";

// Datei-Feld für ein Dokument (Paket „fotos“): eine Datei wie bisher oder mehrere Fotos, die der Server zu einem PDF
// zusammenfügt (je Foto eine Seite). Kind eines `Formularfeld`s; ersetzt dort ein `<input type="file">`.
//
// In sich geschlossen: Das umgebende Formular merkt nichts davon. Die Auswahl steht immer im gewöhnlichen Datei-Feld
// `name` (Reihenfolge und verkleinerte Fotos über `DataTransfer`), also genau das, was abgeschickt wird. Solange Fotos
// verkleinert werden oder die Auswahl nicht geht, hält ein Ereignis am Formular das Abschicken an und zeigt den Grund.
//
// `wahlFeld` (nur Eingang): Dort sind mehrere Dateien mehrere Einträge; bei mehreren Fotos kommt die Wahl „Als ein
// Dokument (PDF) ablegen“ dazu und geht als `<wahlFeld>=ja` mit.
//
// Blätter zuschneiden (Paket „scan“): Auf jedem Foto sucht der Browser die Ecken des Blatts. Sicher erkannt gilt der Zuschnitt
// als Vorschlag und steht mit Vorher und Nachher in der Liste; sonst bleibt das Original, bis der Anwender die Ecken setzt.
// Wer unter Konto „Zuschneiden vorschlagen“ abschaltet, behält ohne eigene Wahl immer das Original (Paket „ansicht“).
// Solange ein Vorschlag nicht zu sehen ist, steht das Original im Datei-Feld: Zugeschnitten wird nie ungesehen.
// `ohneBlatt` nennt ein Feld und den Wert, bei dem die Fotos keine Blätter sind (Kategorie „Foto“).
//
// Am Handy bietet das Feld (ohne `capture`) Kamera und Dateien an; „Foto aufnehmen“ öffnet direkt die Kamera und hängt
// das Bild als nächste Seite an.

import { Camera, Crop, Plus, X } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { usePersoenlich } from "@/components/ansicht/persoenlich";
import { Button } from "@/components/ui/button";
import { FELD_KLASSEN } from "@/components/ui/felder";
import { cn } from "@/lib/cn";
import { UPLOAD_ACCEPT } from "@/lib/dateitypen";
import { ergebnisText, FOTO_ACCEPT, istFoto, pruefeAuswahl, verschiebe, type AuswahlDatei } from "@/lib/fotos-dokument";
import type { Viereck } from "@/lib/scan/geometrie";
import { alsVorschlag, blattStand, geltenderZuschnitt, gleicherZuschnitt, type Wahl, type Zuschnitt } from "@/lib/scan/wahl";
import { BlattZeile } from "./blatt-zeile";
import { verkleinereFoto } from "./foto-verkleinern";
import { erkenneImBild, schneideZu } from "./foto-zuschneiden";
import { SeitenListe } from "./seiten-liste";
import { ZuschneidenDialog } from "./zuschneiden-dialog";

interface Seite {
  schluessel: string;
  original: File;
}

/** Ergebnis der Vorbereitung je Seite */
interface Fertig {
  datei: File;
  kachel: string | null;
  /** Paket „scan“: sicher erkannte Ecken; ob der Browser zuschneiden kann; das zuletzt gerechnete Ergebnis */
  blatt: Viereck | null;
  zuschneidbar: boolean;
  zuschnitt?: { fuer: Zuschnitt; datei: File; kachel: string | null };
}

function gibKachelnFrei(f: Fertig) {
  for (const k of [f.kachel, f.zuschnitt?.kachel]) if (k) URL.revokeObjectURL(k);
}

const WARTEN = "Die Fotos werden noch vorbereitet. Bitte einen Moment warten.";

const angaben = (d: File): AuswahlDatei => ({ name: d.name, typ: d.type, groesse: d.size });

let zaehler = 0;

export function DateiOderFotos({
  name,
  accept = UPLOAD_ACCEPT,
  wahlFeld,
  onAnzahl,
  ohneBlatt,
  ...verknuepfung
}: {
  name: string;
  accept?: string;
  wahlFeld?: string;
  /** Zahl der gewählten Dateien nach jeder Änderung */
  onAnzahl?: (anzahl: number) => void;
  ohneBlatt?: { feld: string; wert: string };
  // Vom Formularfeld:
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  required?: boolean;
  disabled?: boolean;
}) {
  const { zuschnittVorschlagen: vorauswahl } = usePersoenlich();
  const feld = useRef<HTMLInputElement>(null);
  const mehrFeld = useRef<HTMLInputElement>(null);
  const kameraFeld = useRef<HTMLInputElement>(null);
  const [seiten, setSeiten] = useState<Seite[]>([]);
  const [fertig, setFertig] = useState<Record<string, Fertig>>({});
  const [alsEines, setAlsEines] = useState(!wahlFeld);
  const [arbeit, setArbeit] = useState<number | null>(null);
  const [meldung, setMeldung] = useState<string | null>(null);
  /** Laufnummer: Ein neuer Stand löst das Verkleinern des vorigen ab. */
  const lauf = useRef(0);
  const ergebnisse = useRef(new Map<string, Fertig>());
  /** Entscheidungen des Anwenders je Seite; ohne Eintrag gilt der Vorschlag bzw. das Original (src/lib/scan/wahl.ts) */
  const wahlen = useRef(new Map<string, Wahl>());
  const [wahl, setWahl] = useState<Record<string, Wahl>>({});
  const [schneiden, setSchneiden] = useState(false);
  const [misslungen, setMisslungen] = useState<readonly string[]>([]);
  /** offener Zuschneide-Dialog: Seite, und ob danach die nächste folgt */
  const [dialog, setDialog] = useState<{ index: number; reihe: boolean } | null>(null);
  /** Grund, aus dem gerade nicht abgeschickt werden darf */
  const sperre = useRef<string | null>(null);

  useEffect(() => {
    const form = feld.current?.form;
    if (!form) return;
    const halteAn = (e: Event) => {
      if (!sperre.current) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setMeldung(sperre.current);
      feld.current?.focus();
    };
    form.addEventListener("submit", halteAn, true);
    return () => form.removeEventListener("submit", halteAn, true);
  }, []);

  useEffect(() => {
    const alle = ergebnisse.current;
    return () => {
      lauf.current += 1; // laufendes Verkleinern abbrechen
      for (const f of alle.values()) gibKachelnFrei(f);
      alle.clear();
    };
  }, []);

  // Andere Kategorie gewählt: Zuschneiden kommt dazu oder fällt weg.
  const beiFeldwechsel = useEffectEvent((e: Event) => {
    if (seiten.length > 0 && (e.target as HTMLInputElement | null)?.name === ohneBlatt?.feld) void uebernimm(seiten, alsEines);
  });
  useEffect(() => {
    const form = feld.current?.form;
    const horche = (e: Event) => beiFeldwechsel(e);
    form?.addEventListener("change", horche);
    return () => form?.removeEventListener("change", horche);
  }, []);

  function sindBlaetter(): boolean {
    const anderes = ohneBlatt && feld.current?.form?.elements.namedItem(ohneBlatt.feld);
    return !(anderes && "value" in anderes && anderes.value === ohneBlatt.wert);
  }

  /** Was im Datei-Feld steht, wird abgeschickt. */
  function schreibeFeld(dateien: File[]) {
    if (!feld.current) return;
    const d = new DataTransfer();
    for (const x of dateien) d.items.add(x);
    feld.current.files = d.files;
  }

  async function uebernimm(neu: Seite[], eines: boolean) {
    const nummer = ++lauf.current;
    const bleibt = new Set(neu.map((x) => x.schluessel));
    for (const [k, f] of ergebnisse.current) {
      if (bleibt.has(k)) continue;
      gibKachelnFrei(f);
      ergebnisse.current.delete(k);
      wahlen.current.delete(k);
    }
    setSeiten(neu);
    setArbeit(null);
    onAnzahl?.(neu.length);
    const originale = neu.map((x) => x.original);
    schreibeFeld(originale);

    const alleFotos = originale.length > 0 && originale.every((d) => istFoto(angaben(d)));
    const fotos = eines && alleFotos;
    const mehrere = fotos && neu.length > 1;
    const blaetter = alleFotos && sindBlaetter();
    setSchneiden(blaetter);
    // Größe erst nach dem Verkleinern beurteilen; Anzahl und Art sofort.
    const vorab = eines ? pruefeAuswahl(originale.map((d) => ({ ...angaben(d), ...(mehrere ? { groesse: 0 } : {}) }))) : null;
    const fehler = vorab?.art === "fehler" ? vorab.meldung : null;
    setMeldung(fehler);
    sperre.current = fehler;
    if (fehler || !(fotos || blaetter)) return;

    // Einen Zuschnitt, den der Anwender selbst gewählt hat, nicht durch schnelles Abschicken übergehen.
    const offeneWahl = blaetter && neu.some(({ schluessel: k }) => wahlen.current.get(k) && !gleicherZuschnitt(ergebnisse.current.get(k)?.zuschnitt?.fuer, geltenderZuschnitt(null, wahlen.current.get(k)!, vorauswahl)));
    if (mehrere || offeneWahl) sperre.current = WARTEN;
    const merke = (k: string, f: Fertig) => {
      ergebnisse.current.set(k, f);
      setFertig(Object.fromEntries(ergebnisse.current));
    };
    for (const [i, { schluessel: k, original }] of neu.entries()) {
      let f = ergebnisse.current.get(k);
      if (!f) {
        setArbeit(i + 1);
        const r = await verkleinereFoto(original, erkenneImBild); // nacheinander: am Handy ist der Speicher knapp
        if (nummer !== lauf.current) return;
        f = { ...r, kachel: r.kachel ? URL.createObjectURL(r.kachel) : null };
        merke(k, f);
      }
      const soll = blaetter && f.zuschneidbar ? geltenderZuschnitt(f.blatt, wahlen.current.get(k) ?? null, vorauswahl) : null;
      if (!soll || gleicherZuschnitt(f.zuschnitt?.fuer, soll)) continue;
      setArbeit(i + 1);
      const z = await schneideZu(original, soll);
      if (nummer !== lauf.current) return;
      if (!z) {
        waehle(k, "original");
        setMisslungen((x) => [...x, k]);
        continue;
      }
      if (f.zuschnitt?.kachel) URL.revokeObjectURL(f.zuschnitt.kachel);
      merke(k, { ...f, zuschnitt: { fuer: soll, datei: z.datei, kachel: z.kachel ? URL.createObjectURL(z.kachel) : null } });
    }
    setArbeit(null);
    const dateien = neu.map(({ schluessel: k, original }) => {
      const f = ergebnisse.current.get(k)!;
      if (blaetter && geltenderZuschnitt(f.blatt, wahlen.current.get(k) ?? null, vorauswahl) && f.zuschnitt) return f.zuschnitt.datei;
      return mehrere ? f.datei : original; // Ein einzelnes Foto bleibt ohne Zuschnitt das Original.
    });
    schreibeFeld(dateien);
    const e = eines ? pruefeAuswahl(dateien.map(angaben)) : null;
    sperre.current = e?.art === "fehler" ? e.meldung : null;
    setMeldung(sperre.current);
  }

  function waehle(k: string, w: Wahl) {
    wahlen.current.set(k, w);
    setWahl(Object.fromEntries(wahlen.current));
  }

  function entscheide(eintraege: readonly [string, Wahl][]) {
    for (const [k, w] of eintraege) waehle(k, w);
    setMisslungen((x) => x.filter((k) => !eintraege.some(([n]) => n === k)));
    void uebernimm(seiten, alsEines);
  }

  const alsSeiten = (dateien: FileList | null): Seite[] => [...(dateien ?? [])].map((original) => ({ schluessel: `s${++zaehler}`, original }));

  function haengeAn(ziel: HTMLInputElement) {
    const neue = alsSeiten(ziel.files);
    ziel.value = "";
    if (neue.length > 0) void uebernimm([...seiten, ...neue], alsEines);
  }

  const alleFotos = seiten.length > 0 && seiten.every((x) => istFoto(angaben(x.original)));
  const zeigeSeiten = alsEines && alleFotos;
  const zeigeListe = alleFotos && (alsEines || schneiden);
  const wort = alsEines ? "Seite" : "Foto";
  /** gerechneter Zuschnitt einer Seite, wenn er gilt */
  const zuschnittVon = (k: string) => (schneiden && fertig[k] && geltenderZuschnitt(fertig[k].blatt, wahl[k] ?? null, vorauswahl) ? fertig[k].zuschnitt : undefined);
  const mb =
    seiten.length > 1 && arbeit === null
      ? seiten.reduce((n, x) => n + ((zuschnittVon(x.schluessel) ?? fertig[x.schluessel])?.datei.size ?? 0), 0) / 1024 / 1024
      : 0;
  const zuschneidbare = schneiden ? seiten.filter((x) => fertig[x.schluessel]?.zuschneidbar) : [];

  /** nächste Seite, die sich zuschneiden lässt */
  function naechste(index: number): number | null {
    const n = seiten.findIndex((x, i) => i > index && fertig[x.schluessel]?.zuschneidbar);
    return n < 0 ? null : n;
  }
  /** sicher erkannte Seiten ohne eigene Entscheidung */
  function offeneVorschlaege(): [string, Wahl][] {
    return seiten.flatMap(({ schluessel: k }): [string, Wahl][] => {
      const blatt = fertig[k]?.blatt;
      return blatt && !wahl[k] ? [[k, alsVorschlag(blatt)]] : [];
    });
  }

  return (
    <>
      <input
        ref={feld}
        type="file"
        name={name}
        multiple
        accept={accept}
        {...verknuepfung}
        onChange={(e) => void uebernimm(alsSeiten(e.target.files), alsEines)}
        className={cn(
          FELD_KLASSEN,
          "h-auto min-w-0 py-2 file:mr-3 file:rounded-md file:border-0 file:bg-flaeche-2 file:px-3 file:py-1 file:text-sm file:font-medium file:text-text",
        )}
      />
      {wahlFeld && alleFotos && seiten.length > 1 && (
        <label className="flex items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            name={wahlFeld}
            value="ja"
            checked={alsEines}
            onChange={(e) => {
              setAlsEines(e.target.checked);
              void uebernimm(seiten, e.target.checked);
            }}
            className="mt-0.5 size-4 shrink-0 accent-akzent"
          />
          <span>
            <span className="font-medium">Als ein Dokument (PDF) ablegen</span>
            <span className="mt-0.5 block text-xs text-gedaempft">Für mehrere Seiten desselben Schreibens. Ohne Haken wird jedes Foto ein eigener Eintrag.</span>
          </span>
        </label>
      )}
      {zeigeListe && (
        <SeitenListe
          wort={wort}
          seiten={seiten.map(({ schluessel: k, original }) => ({
            schluessel: k,
            name: original.name,
            // Mit Zuschneiden stehen Vorher und Nachher größer in der Zeile darunter.
            bild: schneiden && fertig[k]?.zuschneidbar && fertig[k].kachel ? undefined : (fertig[k]?.kachel ?? null),
          }))}
          onVerschieben={alsEines ? (von, nach) => void uebernimm(verschiebe(seiten, von, nach), alsEines) : undefined}
          onEntfernen={(i) => {
            const rest = seiten.filter((_, k) => k !== i);
            void uebernimm(rest, alsEines);
            if (rest.length === 0) feld.current?.focus();
          }}
          zusatz={
            schneiden
              ? (i) => {
                  const k = seiten[i].schluessel;
                  const f = fertig[k];
                  if (!f) return null;
                  return (
                    <BlattZeile
                      name={`${wort} ${i + 1}`}
                      stand={blattStand(f.blatt, wahl[k] ?? null, vorauswahl)}
                      zuschnitt={geltenderZuschnitt(f.blatt, wahl[k] ?? null, vorauswahl)}
                      vorher={f.kachel}
                      nachher={zuschnittVon(k)?.kachel ?? null}
                      erkannt={f.blatt !== null}
                      zuschneidbar={f.zuschneidbar}
                      misslungen={misslungen.includes(k)}
                      onOeffnen={() => setDialog({ index: i, reihe: false })}
                      onOriginal={() => entscheide([[k, "original"]])}
                      onVorschlag={() => f.blatt && entscheide([[k, alsVorschlag(f.blatt)]])}
                    />
                  );
                }
              : undefined
          }
        />
      )}
      {zuschneidbare.length > 1 && arbeit === null && (
        <div>
          <Button variante="sekundaer" groesse="klein" onClick={() => setDialog({ index: seiten.indexOf(zuschneidbare[0]), reihe: true })}>
            <Crop aria-hidden />
            Zuschnitt der Reihe nach prüfen
          </Button>
        </div>
      )}
      {dialog && seiten[dialog.index] && (
        <ZuschneidenDialog
          key={seiten[dialog.index].schluessel}
          original={seiten[dialog.index].original}
          titel={seiten.length > 1 ? `Zuschneiden: ${wort} ${dialog.index + 1} von ${seiten.length}` : "Zuschneiden"}
          erkannt={fertig[seiten[dialog.index].schluessel]?.blatt ?? null}
          wahl={wahl[seiten[dialog.index].schluessel] ?? null}
          weiter={dialog.reihe && naechste(dialog.index) !== null}
          offeneVorschlaege={dialog.reihe ? offeneVorschlaege().length : 0}
          onAlleVorschlaege={() => {
            entscheide(offeneVorschlaege());
            setDialog(null);
          }}
          onEntscheiden={(w) => {
            const n = dialog.reihe ? naechste(dialog.index) : null;
            entscheide([[seiten[dialog.index].schluessel, w]]);
            setDialog(n === null ? null : { index: n, reihe: true });
          }}
          onSchliessen={() => setDialog(null)}
        />
      )}
      {meldung && (
        <p role="alert" className="text-xs font-medium text-fehler">
          {meldung}
        </p>
      )}
      {zeigeListe && !meldung && (zeigeSeiten || arbeit !== null) && (
        <p role="status" className="text-sm">
          {arbeit !== null
            ? seiten.length > 1
              ? `Foto ${arbeit} von ${seiten.length} wird vorbereitet …`
              : "Das Foto wird vorbereitet …"
            : seiten.length > 1
              ? `${ergebnisText(seiten.length)}${mb >= 0.1 ? ` Zum Hochladen: ${mb.toLocaleString("de-DE", { maximumFractionDigits: 1 })} MB.` : ""}`
              : "Ein Foto bleibt ein Bild. Weitere Seiten hinzufügen macht daraus ein PDF."}
        </p>
      )}
      {seiten.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {zeigeSeiten && (
            <>
              <Button variante="sekundaer" groesse="klein" onClick={() => mehrFeld.current?.click()}>
                <Plus aria-hidden />
                Seite hinzufügen
              </Button>
              {/* Nur an Geräten mit Tippfläche: Am Computer öffnete der Knopf dieselbe Dateiauswahl. */}
              <span className="hidden pointer-coarse:inline-flex">
                <Button variante="sekundaer" groesse="klein" onClick={() => kameraFeld.current?.click()}>
                  <Camera aria-hidden />
                  Foto aufnehmen
                </Button>
              </span>
            </>
          )}
          <Button
            variante="geist"
            groesse="klein"
            onClick={() => {
              void uebernimm([], alsEines);
              feld.current?.focus();
            }}
          >
            <X aria-hidden />
            {seiten.length > 1 ? "Auswahl entfernen" : "Datei wieder entfernen"}
          </Button>
        </div>
      )}
      {zeigeSeiten && (
        // Ohne `name`: gehen nicht mit dem Formular mit.
        <>
          <input ref={mehrFeld} type="file" multiple accept={FOTO_ACCEPT} aria-label="Weitere Seiten" className="hidden" onChange={(e) => haengeAn(e.currentTarget)} />
          <input ref={kameraFeld} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" aria-label="Kamera" className="hidden" onChange={(e) => haengeAn(e.currentTarget)} />
        </>
      )}
    </>
  );
}
