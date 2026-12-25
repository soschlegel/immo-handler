"use client";

// Kündigung erfassen oder bearbeiten (Paket „kuendigung“): unter Art, Zugang und Ende steht laufend das berechnete Mietende mit
// Rechenweg – dieselbe Funktion wie im Dienst (src/lib/kuendigung/frist.ts). Weicht das festgelegte Ende davon ab, erscheint
// die Begründung als Pflichtfeld.

import { useEffect, useId, useRef, useState } from "react";
import { FormularDialog, type FormularDialogProps } from "@/components/formular/formular-dialog";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Textbereich } from "@/components/ui/textbereich";
import { formatiereDatum, leseDatum } from "@/lib/datum";
import { berechneKuendigung } from "@/lib/kuendigung/frist";
import { geltendesEnde, kuendigungHinweise, weichtAb, type KuendigungStatus, type KuendigungArt, type KuendigungForm, type KuendigungVon } from "@/lib/kuendigung/regeln";

/** Einfache Werte des Mietverhältnisses für die Rechnung (Tage als JJJJ-MM-TT, leer = keiner). */
export interface FristDaten {
  beginn: string;
  ende: string;
  einheitArt: string;
  anzahlMieter: number;
  vertragsfristMonate: number | null;
  ausschlussBis: string;
  /** offene Kündigung der anderen Seite, wenn es eine gibt */
  andere: { von: KuendigungVon; status: KuendigungStatus } | null;
}

const NAMEN = ["von", "art", "form", "zugangAm", "gekuendigtZum", "ueberlassenAm", "festgelegtesEnde"] as const;
type Werte = Record<(typeof NAMEN)[number], string>;

function Vorschau({ frist, begruendung, fehler }: { frist: FristDaten; begruendung: string; fehler?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState<Werte | null>(null);
  const [text, setText] = useState(begruendung);
  const id = useId();

  // Felder erscheinen und verschwinden mit „Gekündigt hat“; deshalb nach jedem Zeichnen lesen (gesetzt wird nur bei Änderung).
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const lies = () => {
      const daten = new FormData(form);
      const neu = Object.fromEntries(NAMEN.map((n) => [n, String(daten.get(n) ?? "")])) as Werte;
      setW((alt) => (JSON.stringify(alt) === JSON.stringify(neu) ? alt : neu));
    };
    lies();
    form.addEventListener("input", lies);
    form.addEventListener("change", lies);
    return () => {
      form.removeEventListener("input", lies);
      form.removeEventListener("change", lies);
    };
  });

  const zugangAm = w ? leseDatum(w.zugangAm) : null;
  const r =
    w && zugangAm
      ? berechneKuendigung({
          von: w.von as KuendigungVon,
          art: w.art as KuendigungArt,
          zugangAm,
          gekuendigtZum: leseDatum(w.gekuendigtZum),
          ueberlassenAm: leseDatum(w.ueberlassenAm),
          beginn: leseDatum(frist.beginn)!,
          einheitArt: frist.einheitArt,
          vertragsfristMonate: frist.vertragsfristMonate,
          ausschlussBis: leseDatum(frist.ausschlussBis),
        })
      : null;
  const abweichend = w !== null && r !== null && weichtAb(leseDatum(w.festgelegtesEnde), r.berechnetesEnde);
  const hinweise = w && r ? [...kuendigungHinweise({ form: w.form as KuendigungForm, von: w.von as KuendigungVon, einheitArt: frist.einheitArt, anzahlMieter: frist.anzahlMieter, mietende: leseDatum(frist.ende), eigenesEnde: geltendesEnde({ festgelegtesEnde: leseDatum(w.festgelegtesEnde) }, r.berechnetesEnde), andere: frist.andere }), ...r.hinweise] : [];
  return (
    <div ref={ref} className="flex flex-col gap-4">
      {abweichend && (
        <Formularfeld id={id} beschriftung="Begründung für das abweichende Mietende" pflicht fehler={fehler} hinweis="Zum Beispiel „Einigung mit den Mietern vom 05.03.2027“">
          <Textbereich name="abweichungBegruendung" rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
        </Formularfeld>
      )}
      <section aria-label="Berechnetes Mietende" className="rounded-lg border border-rand bg-flaeche-2/60 px-3.5 py-3 text-sm" data-frist>
        {!r ? (
          <p className="text-gedaempft">Sobald der Zugang eingetragen ist, steht hier das berechnete Mietende mit Rechenweg.</p>
        ) : (
          <>
            <p className="font-medium">
              {r.berechnetesEnde ? `Berechnetes Mietende: ${formatiereDatum(r.berechnetesEnde)}` : "Kein berechnetes Mietende"}
              {r.vorschrift && <span className="font-normal text-gedaempft"> ({r.vorschrift})</span>}
            </p>
            <ol className="mt-1.5 flex list-decimal flex-col gap-1 pl-5">
              {r.rechenweg.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ol>
            {hinweise.length > 0 && (
              <ul className="mt-2 flex list-disc flex-col gap-1 border-t border-rand pt-2 pl-5 text-xs text-gedaempft">
                {hinweise.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    </div>
  );
}

export function KuendigungDialog({ frist, begruendung = "", ...props }: Omit<FormularDialogProps, "zusatz" | "mindestens"> & { frist: FristDaten; begruendung?: string }) {
  return (
    <FormularDialog
      {...props}
      mindestens="mittel"
      zusatzNach="festgelegtesEnde"
      zusatz={(feldFehler) => <Vorschau frist={frist} begruendung={begruendung} fehler={feldFehler.abweichungBegruendung} />}
    />
  );
}
