"use client";

import { ChevronRight, Search, SearchX } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { FELD_KLASSEN } from "@/components/ui/felder";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { cn } from "@/lib/cn";
import { druckUmfang, filtereAbschnitte, gruppiere } from "@/lib/hilfe/gliederung";

/** Ein Abschnitt, wie ihn die Seite übergibt: Inhalt bereits gerendert, Text für den Filter auf dem Server gelesen. */
export interface AnleitungAbschnitt {
  id: string;
  gruppe: string;
  titel: string;
  kurz: string;
  text: string;
  klasse: string;
  inhalt: ReactNode;
}

/** Id aus dem Anker der Adresse, wenn es ein Abschnitt ist. */
function ankerId(ids: Set<string>): string | null {
  const roh = window.location.hash.slice(1);
  if (!roh) return null;
  try {
    const id = decodeURIComponent(roh);
    return ids.has(id) ? id : null;
  } catch {
    return null;
  }
}

/**
 * Anleitung der Hilfe-Seite: Abschnitte nach Gruppen, einklappbar (`<details>`, geht auch ohne JavaScript),
 * Inhaltsübersicht (Desktop: mitlaufende Spalte, Handy: Auswahl), Filter und „Alle öffnen/schließen“.
 * Ein Anker in der Adresse (/hilfe#app-installieren) öffnet den Abschnitt und scrollt hin.
 */
export function HilfeAnleitung({ abschnitte, startOffen }: { abschnitte: AnleitungAbschnitt[]; startOffen: string[] }) {
  const [begriff, setBegriff] = useState("");
  const [offen, setOffen] = useState<Set<string>>(() => new Set(startOffen));
  const ids = useMemo(() => new Set(abschnitte.map((a) => a.id)), [abschnitte]);

  const treffer = useMemo(() => filtereAbschnitte(abschnitte, begriff), [abschnitte, begriff]);
  const sichtbar = useMemo(
    () => (treffer === null ? abschnitte : abschnitte.filter((a) => treffer.includes(a.id))),
    [abschnitte, treffer],
  );
  const gruppen = useMemo(() => gruppiere(sichtbar), [sichtbar]);
  // Ausdruck: nur Treffer bzw. Offenes. Was fehlt, trägt `data-nicht-drucken`; so lässt es auch `oeffneFuerDruck` zu und die Auswahl bleibt stehen.
  const druck = useMemo(() => druckUmfang(abschnitte, treffer, offen, begriff), [abschnitte, treffer, offen, begriff]);
  const alleGruppen = useMemo(() => gruppiere(abschnitte), [abschnitte]);

  const oeffneUndZeige = useCallback((id: string) => {
    setBegriff("");
    setOffen((alt) => new Set(alt).add(id));
    // Nach dem Rendern (Abschnitt sichtbar und offen) hinscrollen.
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start" }));
  }, []);

  // Anker beim Aufruf und bei jeder Änderung (Links der Übersicht, Zurück-Knopf).
  useEffect(() => {
    const zumAnker = () => {
      const id = ankerId(ids);
      if (id) oeffneUndZeige(id);
    };
    zumAnker();
    window.addEventListener("hashchange", zumAnker);
    return () => window.removeEventListener("hashchange", zumAnker);
  }, [ids, oeffneUndZeige]);

  function filtern(wert: string) {
    setBegriff(wert);
    // Wenige Treffer gleich aufklappen, damit man die Fundstelle sieht.
    const neu = filtereAbschnitte(abschnitte, wert);
    if (neu && neu.length > 0 && neu.length <= 3) setOffen((alt) => new Set([...alt, ...neu]));
  }

  function umschalten(id: string, ist: boolean) {
    setOffen((alt) => {
      if (alt.has(id) === ist) return alt;
      const neu = new Set(alt);
      if (ist) neu.add(id);
      else neu.delete(id);
      return neu;
    });
  }

  function springen(id: string) {
    if (window.location.hash === `#${id}`) oeffneUndZeige(id);
    else window.location.hash = id; // löst hashchange aus
  }

  const alleOffen = sichtbar.length > 0 && sichtbar.every((a) => offen.has(a.id));

  return (
    <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
      <aside data-nicht-drucken className="flex flex-col gap-3 max-lg:max-w-3xl lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:self-start lg:overflow-y-auto lg:pb-4">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gedaempft" aria-hidden />
          <Eingabefeld
            type="search"
            value={begriff}
            onChange={(e) => filtern(e.target.value)}
            placeholder="Hilfe durchsuchen"
            aria-label="Hilfe durchsuchen"
            className="pl-9"
          />
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-gedaempft" aria-live="polite">
            {treffer === null ? `${abschnitte.length} Abschnitte` : `${treffer.length} von ${abschnitte.length} Abschnitten`}
          </p>
          <Button
            variante="geist"
            groesse="klein"
            disabled={sichtbar.length === 0}
            onClick={() => setOffen(alleOffen ? new Set() : new Set(sichtbar.map((a) => a.id)))}
          >
            {alleOffen ? "Alle schließen" : "Alle öffnen"}
          </Button>
        </div>

        {/* Handy: kompakte Auswahl statt langer Liste */}
        <div className="relative lg:hidden">
          <select
            aria-label="Zu Abschnitt springen"
            className={cn(FELD_KLASSEN, "h-10 appearance-none pr-9")}
            value=""
            onChange={(e) => e.target.value && springen(e.target.value)}
          >
            <option value="">Zu Abschnitt springen …</option>
            {alleGruppen.map((g) => (
              <optgroup key={g.id} label={g.titel}>
                {g.abschnitte.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.titel}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <ChevronRight
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 rotate-90 text-gedaempft"
          />
        </div>

        {/* Desktop: Inhaltsübersicht */}
        <nav aria-label="Inhalt der Hilfe" className="hidden flex-col gap-4 pt-2 lg:flex">
          {gruppen.map((g) => (
            <div key={g.id}>
              <p className="mb-1 px-2 text-[0.6875rem] font-medium tracking-wide text-gedaempft uppercase">{g.titel}</p>
              <ul className="flex flex-col">
                {g.abschnitte.map((a) => (
                  <li key={a.id}>
                    <a
                      href={`#${a.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        springen(a.id);
                      }}
                      className="block rounded-md px-2 py-1 text-sm leading-snug text-gedaempft transition-colors hover:bg-flaeche-2 hover:text-text"
                    >
                      {a.titel}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 max-w-3xl flex-col gap-8">
        <div data-druck-text={druck.text} data-testid="hilfe-druckumfang" />
        {gruppen.length === 0 && (
          <LeererZustand
            icon={SearchX}
            titel="Nichts gefunden"
            text={`Kein Abschnitt enthält „${begriff.trim()}“. Versuchen Sie ein anderes Wort.`}
            aktion={
              <Button variante="sekundaer" onClick={() => setBegriff("")}>
                Filter leeren
              </Button>
            }
          />
        )}
        {gruppen.map((g) => (
          <section key={g.id} aria-labelledby={`hilfe-gruppe-${g.id}`} data-nicht-drucken={g.abschnitte.some((a) => druck.ids.has(a.id)) ? undefined : ""}>
            <h2 id={`hilfe-gruppe-${g.id}`} className="mb-2.5 text-sm font-semibold tracking-tight text-gedaempft">
              {g.titel}
            </h2>
            <div className="overflow-hidden rounded-xl border border-rand bg-flaeche shadow-karte">
              {g.abschnitte.map((a, i) => (
                <details
                  key={a.id}
                  id={a.id}
                  open={offen.has(a.id)}
                  data-nicht-drucken={druck.ids.has(a.id) ? undefined : ""}
                  // Ein Anker auf eine Stelle im Abschnitt (z. B. /hilfe#beleg-buchen) öffnet ihn schon vor der
                  // Hydrierung im Browser; onToggle gleicht den Zustand danach an.
                  suppressHydrationWarning
                  onToggle={(e) => umschalten(a.id, e.currentTarget.open)}
                  className={cn("group scroll-mt-20 lg:scroll-mt-6", i > 0 && "border-t border-rand")}
                >
                  <summary
                    className={cn(
                      "flex cursor-pointer list-none items-start gap-3 px-4 py-3.5 transition-colors select-none sm:px-5",
                      "hover:bg-flaeche-2/60 focus-visible:bg-flaeche-2/60 focus-visible:outline-none",
                      "[&::-webkit-details-marker]:hidden",
                    )}
                  >
                    <ChevronRight
                      className="mt-0.5 size-4 shrink-0 text-gedaempft transition-transform group-open:rotate-90"
                      aria-hidden
                    />
                    <span className="min-w-0">
                      <span className="block font-medium leading-snug">{a.titel}</span>
                      <span className="mt-0.5 block text-sm leading-snug text-gedaempft">{a.kurz}</span>
                    </span>
                  </summary>
                  <div className={cn("max-w-[75ch] px-4 pt-1 pb-5 sm:pr-5 sm:pl-12", a.klasse)}>{a.inhalt}</div>
                </details>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
