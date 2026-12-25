"use client";

// Zuschnitt für ein Bild, das schon im Eingang liegt (Paket „nacharbeit8“): derselbe Vorschlag mit Korrektur wie beim Hochladen
// (`DateiOderFotos`, Regeln in src/lib/scan/). Der Browser lädt das Bild über die Datei-Route mit Rechteprüfung, rechnet und legt den
// Zuschnitt in ein verstecktes Datei-Feld des umgebenden Formulars. Leeres Feld = das Bild des Eintrags wird abgelegt. Deshalb
// steht der Zuschnitt erst darin, wenn „Nachher“ zu sehen ist; der Eintrag selbst ändert sich erst mit dem Ablegen auf dem Server.

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { usePersoenlich } from "@/components/ansicht/persoenlich";
import { BlattZeile } from "@/components/dokumente/blatt-zeile";
import { verkleinereFoto } from "@/components/dokumente/foto-verkleinern";
import { erkenneImBild, schneideZu } from "@/components/dokumente/foto-zuschneiden";
import { ZuschneidenDialog } from "@/components/dokumente/zuschneiden-dialog";
import { meldeAenderung } from "@/components/formular/melde-aenderung";
import type { Viereck } from "@/lib/scan/geometrie";
import { alsVorschlag, blattStand, geltenderZuschnitt, gleicherZuschnitt, type Wahl, type Zuschnitt } from "@/lib/scan/wahl";

/** Ein Bild nach dem anderen: Am Handy ist der Speicher knapp. */
let schlange: Promise<unknown> = Promise.resolve();
function nacheinander<T>(arbeit: () => Promise<T>): Promise<T> {
  const lauf = schlange.then(arbeit, arbeit);
  schlange = lauf.catch(() => {});
  return lauf;
}

interface Bild {
  original: File;
  kachel: string | null;
  blatt: Viereck | null;
  zuschneidbar: boolean;
}
interface Fertig {
  fuer: Zuschnitt;
  datei: File;
  kachel: string | null;
}

const WARTEN = "Das Bild wird noch zugeschnitten. Bitte einen Moment warten.";
const adresse = (b: Blob | null) => (b ? URL.createObjectURL(b) : null);

export function EingangsBlatt({
  id,
  name,
  mimeTyp,
  feld = "zuschnitt",
  wort = "Bild",
  ohneBlatt,
}: {
  /** Eintrag im Eingang */
  id: string;
  name: string;
  mimeTyp: string;
  /** Name des Datei-Felds */
  feld?: string;
  /** Bezeichnung für Knöpfe und Dialog, z. B. „Seite 2“ */
  wort?: string;
  /** wie bei `DateiOderFotos`: bei diesem Wert des Felds sind die Fotos keine Blätter */
  ohneBlatt?: { feld: string; wert: string };
}) {
  const { zuschnittVorschlagen: vorauswahl } = usePersoenlich();
  const eingabe = useRef<HTMLInputElement>(null);
  const [bild, setBild] = useState<Bild | null>(null);
  const [fertig, setFertig] = useState<Fertig | null>(null);
  const [wahl, setWahl] = useState<Wahl>(null);
  const [misslungen, setMisslungen] = useState(false);
  const [offen, setOffen] = useState(false);
  const [keinBlatt, setKeinBlatt] = useState(false);
  const [meldung, setMeldung] = useState<string | null>(null);
  const kacheln = useRef(new Set<string>());

  const merkeKachel = (b: Blob | null) => {
    const url = adresse(b);
    if (url) kacheln.current.add(url);
    return url;
  };

  // Bild holen und das Blatt suchen. Gelingt es nicht, bleibt es still beim Original.
  useEffect(() => {
    const abbruch = new AbortController();
    const alle = kacheln.current;
    void nacheinander(async () => {
      if (abbruch.signal.aborted) return;
      const antwort = await fetch(`/api/eingang/${id}/datei`, { signal: abbruch.signal });
      if (!antwort.ok) return;
      const original = new File([await antwort.blob()], name, { type: mimeTyp });
      const r = await verkleinereFoto(original, erkenneImBild);
      if (abbruch.signal.aborted) return;
      setBild({ original, kachel: merkeKachel(r.kachel), blatt: r.blatt, zuschneidbar: r.zuschneidbar });
    }).catch(() => {});
    return () => {
      abbruch.abort();
      for (const url of alle) URL.revokeObjectURL(url);
      alle.clear();
    };
  }, [id, name, mimeTyp]);

  const soll = bild?.zuschneidbar && !keinBlatt ? geltenderZuschnitt(bild.blatt, wahl, vorauswahl) : null;
  const gilt = soll && fertig && gleicherZuschnitt(fertig.fuer, soll) ? fertig : null;

  useEffect(() => {
    if (!bild || !soll || gilt) return;
    let aktuell = true;
    void nacheinander(async () => {
      if (!aktuell) return;
      const z = await schneideZu(bild.original, soll);
      if (!aktuell) return;
      if (z) return setFertig({ fuer: soll, datei: z.datei, kachel: merkeKachel(z.kachel) });
      setWahl("original");
      setMisslungen(true);
    });
    return () => {
      aktuell = false;
    };
  }, [bild, soll, gilt]);

  // Nach dem Zeichnen: Ab jetzt ist zu sehen, was abgelegt wird.
  const datei = gilt?.kachel ? gilt.datei : null;
  useEffect(() => {
    if (!eingabe.current) return;
    const d = new DataTransfer();
    if (datei) d.items.add(datei);
    eingabe.current.files = d.files;
  }, [datei]);

  // Einen Zuschnitt, den der Anwender selbst gewählt hat, nicht durch schnelles Abschicken übergehen.
  const wartet = wahl !== null && wahl !== "original" && soll !== null && !gilt;
  const beiAbsenden = useEffectEvent((e: Event) => {
    if (!wartet) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    setMeldung(WARTEN);
  });
  const beiAenderung = useEffectEvent(() => {
    const anderes = ohneBlatt && eingabe.current?.form?.elements.namedItem(ohneBlatt.feld);
    if (anderes && "value" in anderes) setKeinBlatt(anderes.value === ohneBlatt.wert);
  });
  useEffect(() => {
    const form = eingabe.current?.form;
    if (!form) return;
    const absenden = (e: Event) => beiAbsenden(e);
    const aenderung = () => beiAenderung();
    form.addEventListener("submit", absenden, true);
    form.addEventListener("change", aenderung);
    return () => {
      form.removeEventListener("submit", absenden, true);
      form.removeEventListener("change", aenderung);
    };
  }, []);

  const entscheide = (w: Wahl) => {
    setWahl(w);
    setMisslungen(false);
    setMeldung(null);
    meldeAenderung(eingabe.current);
  };

  return (
    <div data-eingangsblatt={id}>
      <input ref={eingabe} type="file" name={feld} tabIndex={-1} aria-hidden className="hidden" />
      {bild && !keinBlatt && (
        <BlattZeile
          name={wort}
          stand={blattStand(bild.blatt, wahl, vorauswahl)}
          zuschnitt={soll}
          vorher={bild.kachel}
          nachher={gilt?.kachel ?? null}
          erkannt={bild.blatt !== null}
          zuschneidbar={bild.zuschneidbar}
          misslungen={misslungen}
          onOeffnen={() => setOffen(true)}
          onOriginal={() => entscheide("original")}
          onVorschlag={() => bild.blatt && entscheide(alsVorschlag(bild.blatt))}
        />
      )}
      {meldung && wartet && (
        <p role="alert" className="mt-1 text-xs font-medium text-fehler">
          {meldung}
        </p>
      )}
      {offen && bild && (
        <ZuschneidenDialog
          original={bild.original}
          titel={wort === "Bild" ? "Zuschneiden" : `Zuschneiden: ${wort}`}
          erkannt={bild.blatt}
          wahl={wahl}
          weiter={false}
          offeneVorschlaege={0}
          onAlleVorschlaege={() => {}}
          onEntscheiden={(w) => {
            entscheide(w);
            setOffen(false);
          }}
          onSchliessen={() => setOffen(false)}
        />
      )}
    </div>
  );
}
