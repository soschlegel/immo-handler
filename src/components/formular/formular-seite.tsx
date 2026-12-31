"use client";

// Formularseite (Paket „detailfeld“, Entwurf Abschnitt 6 „Popup, Detailfeld, eigene Seite“): großes Formular mit eigener
// Adresse, Weg zurück zur Herkunft, Abschnitten und fest sichtbaren Knöpfen. Dieselbe Server-Aktion wie zuvor im Popup;
// leitet sie selbst weiter (z. B. auf den neuen Eintrag), gilt deren Ziel, sonst geht es zurück zur Herkunft.

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode, type SyntheticEvent } from "react";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Verweis } from "@/components/ui/verweis";
import { cn } from "@/lib/cn";
import { DatenFormular, type DatenFormularProps } from "./daten-formular";
import { RUECKMELDUNG } from "./formular-dialog";
import { useUngespeichert, useWaechter } from "./ungespeichert";

export interface FormularSeiteKopf {
  titel: string;
  beschreibung?: ReactNode;
  /** Weg zur Seite, ohne sie selbst (der Titel kommt dazu); entfällt unter der Kopfzeile je Wohnung (Paket „kopfzeile“) */
  pfad?: { text: string; href?: string }[];
  /** Herkunft (`ruecksprung`): Ziel von „Zurück“, „Abbrechen“ und nach dem Speichern */
  zurueck: string;
}

/** Schließen einer Formularseite ohne Rückfrage: „Abbrechen“ (Paket „optik“) und nach dem Speichern. „Zurück“ und Links fragen. */
export function useFormularSeite(zurueck: string) {
  const router = useRouter();
  const waechter = useWaechter();
  // Ersetzen statt anhängen: „Zurück“ im Browser führt danach nicht wieder in das erledigte Formular.
  const gehe = () => router.replace(zurueck);
  return {
    abbrechen: () => {
      waechter.erledigt("seite");
      gehe();
    },
    gespeichert: () => waechter.erledigt("seite"),
    fertig: () => {
      waechter.erledigt("seite");
      gehe();
    },
  };
}

/** Rahmen einer Formularseite; merkt geänderte Felder vor und zeigt bei vier oder mehr Abschnitten eine mitlaufende Navigation. */
export function FormularSeitenRahmen({
  titel,
  beschreibung,
  pfad,
  zurueck,
  breit = false,
  children,
}: FormularSeiteKopf & { /** ganze Breite für Eingaben neben dem Ergebnis (`formular-ergebnis` in globals.css), ohne Abschnittsnavigation */ breit?: boolean; children: ReactNode }) {
  const inhalt = useRef<HTMLDivElement>(null);
  const melde = useUngespeichert(titel, { bereich: inhalt });
  const [abschnitte, setAbschnitte] = useState<{ id: string; text: string }[]>([]);
  const [aktiv, setAktiv] = useState<string | null>(null);

  useEffect(() => {
    const el = inhalt.current;
    if (!el) return;
    const koepfe = () => [...el.querySelectorAll<HTMLElement>("[data-abschnitt]")];
    const lies = () => {
      const neu = koepfe().map((k) => ({ id: k.id, text: k.textContent ?? "" }));
      setAbschnitte((alt) => (alt.length === neu.length && alt.every((a, i) => a.id === neu[i].id) ? alt : neu));
    };
    const messen = () => {
      const alle = koepfe();
      const oben = alle.filter((k) => k.getBoundingClientRect().top < 160).at(-1) ?? alle[0];
      setAktiv(oben?.id ?? null);
    };
    lies();
    messen();
    const beobachter = new MutationObserver(lies);
    beobachter.observe(el, { childList: true, subtree: true });
    window.addEventListener("scroll", messen, { passive: true });
    return () => {
      beobachter.disconnect();
      window.removeEventListener("scroll", messen);
    };
  }, []);

  // Links von außen auf einen Abschnitt oder ein Feld (`#schluessel`, `#feld-zimmer`): Stelle ins Bild und Fokus dorthin.
  useEffect(() => {
    const ziel = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
    if (!ziel || !inhalt.current?.contains(ziel)) return;
    ziel.scrollIntoView({ block: "start" });
    (ziel.matches("[data-abschnitt]") ? ziel : ziel.querySelector<HTMLElement>("input:not([type=hidden]), select, textarea, button"))?.focus({ preventScroll: true });
  }, []);

  // Ein Detailfeld aus diesem Formular liegt woanders im Dokument, seine Ereignisse kommen über React trotzdem hier an: Es meldet selbst.
  const geaendert = (e: SyntheticEvent<HTMLElement>) => {
    if (e.currentTarget.contains(e.target as Node)) melde(true);
  };
  return (
    <div data-formularseite className="@container">
      <Seitenkopf
        titel={titel}
        beschreibung={beschreibung}
        vorzeile={
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <Verweis imText symbol={ArrowLeft} href={zurueck} className="min-h-9">Zurück</Verweis>
            {pfad && <Brotkrumen pfad={[...pfad, { text: titel }]} />}
          </div>
        }
      />
      <div className={cn("grid gap-8", !breit && abschnitte.length >= 4 && "@4xl:grid-cols-[minmax(0,46rem)_12rem]")}>
        <div ref={inhalt} onInput={geaendert} onChange={geaendert} className={cn("@container min-w-0", !breit && "max-w-[46rem]")}>
          {children}
        </div>
        {!breit && abschnitte.length >= 4 && (
          <nav aria-label="Abschnitte" className="hidden @4xl:block">
            <ul className="sticky top-10 flex flex-col gap-0.5 border-l border-rand text-sm">
              {abschnitte.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    aria-current={a.id === aktiv ? "true" : undefined}
                    onClick={() => {
                      const ziel = document.getElementById(a.id);
                      ziel?.scrollIntoView({ block: "start" });
                      ziel?.focus({ preventScroll: true });
                    }}
                    className={cn("-ml-px w-full border-l-2 px-3 py-1.5 text-left", a.id === aktiv ? "border-akzent font-medium text-text" : "border-transparent text-gedaempft hover:text-text")}
                  >
                    {a.text}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </div>
  );
}

export interface FormularSeiteProps
  extends FormularSeiteKopf,
    Omit<DatenFormularProps, "onErfolg" | "onAbbrechen" | "onGespeichert" | "weiterer" | "mitAbschnitten" | "bezeichnung" | "rueckmeldung"> {
  rueckmeldung?: string | false;
}

/** Formularseite mit Feldern aus Definitionen (`abschnitt` am Feld gliedert sie). */
export function FormularSeite({ titel, beschreibung, pfad, zurueck, rueckmeldung, ...formular }: FormularSeiteProps) {
  const seite = useFormularSeite(zurueck);
  const meldung = rueckmeldung ?? RUECKMELDUNG[formular.absenden ?? ""] ?? "Gespeichert";
  return (
    <FormularSeitenRahmen titel={titel} beschreibung={beschreibung} pfad={pfad} zurueck={zurueck}>
      <DatenFormular
        {...formular}
        mitAbschnitten
        bezeichnung={titel}
        rueckmeldung={meldung || undefined}
        onGespeichert={seite.gespeichert}
        onErfolg={seite.fertig}
        onAbbrechen={seite.abbrechen}
      />
    </FormularSeitenRahmen>
  );
}
