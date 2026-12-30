"use client";

// Detailfeld (Paket „detailfeld“, Entwurf Abschnitt 6 „Popup, Detailfeld, eigene Seite“): Ein Formular mittlerer Größe
// steht rechts neben dem Seiteninhalt; reicht die Breite des Inhaltsbereichs nicht, deckt es die ganze Fläche ab („Zurück“).
// Welches Formular offen ist, steht nur in der Adresse (`?formular=buchung:<id>`). Geöffnet und geschlossen wird mit
// `history.pushState`/`back`, die der Router übernimmt, ohne die Seite neu zu laden: Die Daten des Formulars liegen schon
// am Knopf. Der Knopf jeder Zeile meldet sich mit seinem Namen an und zeigt sein Formular über ein Portal im Detailfeld;
// so lädt „Neu laden“ dieselbe Ansicht, und ein Link auf einen Eintrag lässt sich teilen.

import { ArrowLeft, X } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { Dialog } from "@/components/ui/dialog";
import { useNachholen } from "@/components/ui/nachholen";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { cn } from "@/lib/cn";
import { FORMULAR_PARAM, mitFormular, ohneFormular } from "@/lib/formular/adresse";
import { useWaechter } from "./ungespeichert";

/** Ab dieser Breite des Inhaltsbereichs (px) steht das Feld neben der Liste: Liste etwa 36rem, Feld mindestens 24rem. */
const NEBEN_AB_PX = 960;
/** So lange wartet das Feld höchstens auf die Zeile zu einer geöffneten Adresse, bevor es den Parameter entfernt … */
const SUCHE_MS = 4000;
/** … und so lange, wenn die Seite fertig ist und der Eintrag nicht darin steht. */
const NICHT_DA_MS = 300;

/** Steht der Knopf zu diesem Formular schon im Dokument (nur noch nicht bereit), oder lädt die Seite noch? */
const kommtNoch = (name: string) =>
  document.readyState !== "complete" ||
  document.querySelector("main [data-lade-skelett], main template[id^='B:']") !== null ||
  [...document.querySelectorAll<HTMLElement>("main [data-formular]")].some((k) => k.dataset.formular === name);
/** So lange bleibt ein gespeicherter Eintrag markiert. */
const MARKE_MS = 6000;

export type DetailModus = "neben" | "voll";

interface DetailKontext {
  platz: HTMLElement | null;
  modus: DetailModus;
  /** Name des Formulars laut Adresse */
  offen: string | null;
  /** Knopf (`useId`), dessen Formular gezeigt wird: Derselbe Name kann mehrfach vorkommen (Kopf und leere Liste). */
  besitzer: string | null;
  anmelden: (name: string, instanz: string, knopf: () => HTMLElement | null) => () => void;
  oeffnen: (name: string, instanz: string) => void;
  schliessen: () => void;
  /** „Abbrechen“: verwirft ohne Rückfrage */
  abbrechen: () => void;
  /** mit Werten: „… und weiterer Eintrag“, das Feld bleibt offen */
  gespeichert: (weiter?: Record<string, string>) => void;
  /** Vorgaben des nächsten Eintrags nach „… und weiterer Eintrag“ */
  weiter: Weiterer | null;
  /** Eintrag einer Liste ohne eigenes Detailfeld, damit er nach dem Anlegen markiert wird */
  merken: (name: string, stelle: () => HTMLElement | null) => () => void;
}

/** `nr` zählt je gespeichertem Eintrag weiter, damit das Formular neu entsteht. */
export interface Weiterer {
  name: string;
  nr: number;
  werte: Record<string, string>;
}

const Kontext = createContext<DetailKontext | null>(null);

type Anmeldung = { instanz: string; knopf: () => HTMLElement | null };

/** Zeile oder Karte des Eintrags, zu dem der Knopf gehört. */
const zeileVon = (el: HTMLElement | null | undefined) => el?.closest<HTMLElement>("tr, li, [data-eintrag]") ?? null;

/** Zustand des Detailfelds für den Rahmen; `flaeche` ist der Inhaltsbereich, dessen Breite entscheidet. */
export function useDetailfeldZustand(flaeche: RefObject<HTMLElement | null>) {
  const suche = useSearchParams();
  const pfad = usePathname();
  const waechter = useWaechter();
  const offen = suche?.get(FORMULAR_PARAM) || null;
  const [platz, setPlatzJetzt] = useState<HTMLElement | null>(null);
  // Beide Angaben ändern den Kontext der ganzen Seite. Beim ersten Mal als nachrangige Änderung (Paket „klicks“): Eine sofortige zwang React,
  // den noch nicht übernommenen Seiteninhalt in einem Stück zu übernehmen – die Seite war am alten Handy eine halbe Sekunde lang taub.
  const setPlatz = useCallback((el: HTMLElement | null) => startTransition(() => setPlatzJetzt(el)), []);
  const [modus, setModus] = useState<DetailModus>("neben");
  const [besitzer, setBesitzer] = useState<{ name: string; instanz: string } | null>(null);
  const [stand, setStand] = useState(0);
  const [weiter, setWeiter] = useState<Weiterer | null>(null);
  const anmeldungen = useRef(new Map<string, Anmeldung[]>());
  const marken = useRef(new Set<string>());
  const offenRef = useRef(offen);
  /** Der offene Verlaufseintrag stammt von uns: Schließen geht einen Schritt zurück, sonst wird die Adresse ersetzt. */
  const eigenerEintrag = useRef(false);
  const gesichert = useRef(false);
  const neuErwartet = useRef<{ vorher: Set<string>; bis: number } | null>(null);
  const uhr = useRef<number | undefined>(undefined);

  useLayoutEffect(() => {
    offenRef.current = offen;
  }, [offen]);

  useLayoutEffect(() => {
    const el = flaeche.current;
    if (!el) return;
    const messen = () => setModus(el.clientWidth >= NEBEN_AB_PX ? "neben" : "voll");
    startTransition(messen);
    let erste = true;
    const beobachter = new ResizeObserver(() => {
      if (erste) startTransition(messen);
      else messen();
      erste = false;
    });
    beobachter.observe(el);
    return () => beobachter.disconnect();
  }, [flaeche]);

  const markiere = useCallback((zeile: HTMLElement | null) => {
    window.clearTimeout(uhr.current);
    document.querySelectorAll("[data-gewaehlt]").forEach((z) => z.removeAttribute("data-gewaehlt"));
    if (!zeile) return;
    zeile.setAttribute("data-gewaehlt", "zuletzt");
    uhr.current = window.setTimeout(() => zeile.removeAttribute("data-gewaehlt"), MARKE_MS);
  }, []);

  /** Nach „Anlegen“: Der erste neue Eintrag der Liste wird markiert. */
  const pruefeNeu = useCallback(
    (name: string, stelle: () => HTMLElement | null) => {
      const neu = neuErwartet.current;
      if (!neu || Date.now() >= neu.bis || !name.includes(":") || neu.vorher.has(name)) return;
      neuErwartet.current = null;
      requestAnimationFrame(() => {
        const zeile = zeileVon(stelle());
        if (!zeile) return;
        markiere(zeile);
        zeile.scrollIntoView({ block: "nearest" });
      });
    },
    [markiere],
  );

  const merken = useCallback(
    (name: string, stelle: () => HTMLElement | null) => {
      marken.current.add(name);
      pruefeNeu(name, stelle);
      return () => {
        marken.current.delete(name);
      };
    },
    [pruefeNeu],
  );

  const anmelden = useCallback(
    (name: string, instanz: string, knopf: () => HTMLElement | null) => {
      const liste = anmeldungen.current.get(name) ?? [];
      const eintrag = { instanz, knopf };
      anmeldungen.current.set(name, [...liste, eintrag]);
      if (offenRef.current === name) setStand((n) => n + 1);
      pruefeNeu(name, knopf);
      return () => {
        const rest = (anmeldungen.current.get(name) ?? []).filter((a) => a !== eintrag);
        if (rest.length) anmeldungen.current.set(name, rest);
        else anmeldungen.current.delete(name);
        if (offenRef.current === name) setStand((n) => n + 1);
      };
    },
    [pruefeNeu],
  );

  const ersetzen = useCallback(() => {
    eigenerEintrag.current = false;
    window.history.replaceState(null, "", `${window.location.pathname}${ohneFormular(window.location.search)}${window.location.hash}`);
  }, []);

  const schliesseJetzt = useCallback(() => {
    if (eigenerEintrag.current) {
      eigenerEintrag.current = false;
      window.history.back();
    } else ersetzen();
  }, [ersetzen]);

  const schliessen = useCallback(() => waechter.frage(schliesseJetzt), [waechter, schliesseJetzt]);

  const abbrechen = useCallback(() => {
    waechter.melde(false);
    schliesseJetzt();
  }, [waechter, schliesseJetzt]);

  const gespeichert = useCallback(
    (werte?: Record<string, string>) => {
      const name = offenRef.current;
      waechter.melde(false);
      // Nur beim ersten Mal: Beim Schließen danach steht der neue Eintrag womöglich schon in der Liste.
      if (name && !name.includes(":") && !gesichert.current) {
        neuErwartet.current = { vorher: new Set([...anmeldungen.current.keys(), ...marken.current]), bis: Date.now() + 10_000 };
      }
      if (werte && name) {
        setWeiter((alt) => ({ name, werte, nr: (alt?.nr ?? 0) + 1 }));
        requestAnimationFrame(() => {
          platz?.querySelector("[data-detail-inhalt]")?.scrollTo({ top: 0 });
          platz?.querySelector<HTMLElement>("[data-detail-titel]")?.focus({ preventScroll: true });
        });
      } else gesichert.current = true;
    },
    [waechter, platz],
  );

  const oeffnen = useCallback(
    (name: string, instanz: string) => {
      if (offenRef.current === name) {
        platz?.querySelector<HTMLElement>("[data-detail-titel]")?.focus();
        return;
      }
      waechter.frage(() => {
        gesichert.current = false;
        neuErwartet.current = null;
        setWeiter(null);
        setBesitzer({ name, instanz });
        const url = `${window.location.pathname}${mitFormular(window.location.search, name)}${window.location.hash}`;
        // Wechsel auf einen anderen Eintrag ersetzt den Verlaufseintrag: „Zurück“ schließt immer das Feld.
        if (offenRef.current) window.history.replaceState(null, "", url);
        else {
          // Beim Schließen soll die Liste stehen bleiben, wo sie ist, nicht dorthin springen, wo sie beim Öffnen stand.
          window.history.scrollRestoration = "manual";
          window.history.pushState(null, "", url);
          eigenerEintrag.current = true;
        }
      });
    },
    [platz, waechter],
  );

  // Zu einer geöffneten Adresse den passenden Knopf finden (Neuladen, geteilter Link, „Vorwärts“); bevorzugt einen sichtbaren.
  const passt = besitzer !== null && besitzer.name === offen;
  useEffect(() => {
    if (!offen) return;
    const kandidaten = anmeldungen.current.get(offen) ?? [];
    if (passt && kandidaten.some((k) => k.instanz === besitzer?.instanz)) return;
    // Gespeichert, und der Knopf ist dabei verschwunden (leere Liste bekam ihren ersten Eintrag): schließen, nicht das leere
    // Formular des gleichnamigen neuen Knopfs zeigen.
    if (passt && gesichert.current && kandidaten.length > 0) {
      schliesseJetzt();
      return;
    }
    const wahl = kandidaten.find((k) => k.knopf()?.checkVisibility()) ?? kandidaten[0];
    if (wahl) {
      const t = window.setTimeout(() => setBesitzer({ name: offen, instanz: wahl.instanz }), 0);
      return () => window.clearTimeout(t);
    }
    // Zeile nach dem Speichern verschwunden (z. B. Filter „offen“): einfach schließen. Sonst erklären, warum nichts aufgeht.
    const still = gesichert.current;
    const seit = performance.now();
    let t: number;
    const pruefe = () => {
      if (offenRef.current !== offen || anmeldungen.current.has(offen)) return;
      if (!still && performance.now() - seit < SUCHE_MS && kommtNoch(offen)) {
        t = window.setTimeout(pruefe, NICHT_DA_MS);
        return;
      }
      ersetzen();
      if (!still) zeigeRueckmeldung("Der Eintrag steht nicht in dieser Ansicht. Vielleicht blendet ihn ein Filter aus, oder er ist gelöscht.");
    };
    t = window.setTimeout(pruefe, still ? 0 : NICHT_DA_MS);
    return () => window.clearTimeout(t);
  }, [offen, passt, besitzer, stand, ersetzen, schliesseJetzt]);

  // Gewählten Eintrag markieren; beim Schließen zurück auf die auslösende Zeile.
  const aktiv = passt ? besitzer : null;
  const name = aktiv?.name ?? null;
  const instanz = aktiv?.instanz ?? null;
  useEffect(() => {
    if (!name) return;
    const knopf = () => anmeldungen.current.get(name)?.find((a) => a.instanz === instanz)?.knopf() ?? null;
    const zuerst = knopf();
    const zeile = zeileVon(zuerst);
    if (zeile) markiere(null);
    zeile?.setAttribute("data-gewaehlt", "offen");
    // Die Liste ist schmaler geworden: Die Zeile soll sichtbar bleiben.
    const bild = requestAnimationFrame(() => (zeile ?? zuerst)?.scrollIntoView({ block: "nearest" }));
    return () => {
      cancelAnimationFrame(bild);
      zeile?.removeAttribute("data-gewaehlt");
      if (gesichert.current && zeile) markiere(zeile);
      gesichert.current = false;
      requestAnimationFrame(() => {
        if (offenRef.current) return;
        window.history.scrollRestoration = "auto";
        const ziel = knopf() ?? zuerst;
        if (!ziel?.isConnected) return;
        // In Karten und im Seitenkopf (Handy) stecken die Knöpfe im Drei-Punkte-Menü: Dann bekommt dieses den Fokus.
        const sichtbar = ziel.checkVisibility() ? ziel : ((ziel.closest("[data-zeilenaktionen]")?.parentElement ?? ziel.closest("[data-kopfaktionen]"))?.querySelector<HTMLElement>("[data-aktionsmenue]") ?? ziel);
        sichtbar.focus({ preventScroll: true });
        sichtbar.scrollIntoView({ block: "nearest" });
      });
    };
  }, [name, instanz, markiere]);

  // Andere Seite: nichts mehr erwarten.
  useEffect(() => {
    return () => {
      neuErwartet.current = null;
      eigenerEintrag.current = false;
    };
  }, [pfad]);

  const kontext = useMemo<DetailKontext>(
    () => ({ platz, modus, offen, besitzer: instanz, anmelden, oeffnen, schliessen, abbrechen, gespeichert, weiter: weiter?.name === offen ? weiter : null, merken }),
    [platz, modus, offen, instanz, anmelden, oeffnen, schliessen, abbrechen, gespeichert, weiter, merken],
  );
  return { kontext, setPlatz, sichtbar: name === null ? null : modus };
}

export function DetailfeldProvider({ kontext, children }: { kontext: DetailKontext; children: ReactNode }) {
  return <Kontext.Provider value={kontext}>{children}</Kontext.Provider>;
}

export interface Fenster {
  offen: boolean;
  /** Knopf, der das Formular öffnet: bekommt den Fokus zurück und zeigt den Zustand an */
  knopf: ReturnType<typeof useNachholen<HTMLButtonElement>> & { onClick: () => void; "aria-expanded"?: boolean; "data-formular"?: string };
  oeffnen: () => void;
  /** Schließen über Kreuz, „Zurück“ oder Esc: im Detailfeld bei geänderten Feldern mit Rückfrage */
  schliessen: () => void;
  /** Knopf „Abbrechen“: verwirft sofort, ohne Rückfrage (Paket „optik“) */
  abbrechen: () => void;
  /** Schließen nach dem Speichern */
  fertig: () => void;
  /** Gespeichert, bevor die Seite neu gezeichnet ist (die Zeile kann dabei verschwinden) */
  gespeichert: (weiter?: Record<string, string>) => void;
  /** Vorgaben nach „… und weiterer Eintrag“ */
  weiter: Weiterer | null;
  detail: DetailKontext | null;
}

/**
 * Fenster eines Formulars: mit `name` („buchung-neu“, „buchung:<id>“) das Detailfeld mit Adresse, ohne `name` ein Popup.
 * Außerhalb der Verwaltung (kein Detailfeld im Rahmen) immer ein Popup. `beimOeffnen` setzt eigenen Zustand zurück.
 */
export function useFormularFenster(name: string | null, beimOeffnen?: () => void): Fenster {
  const kontext = useContext(Kontext);
  const instanz = useId();
  const ref = useRef<HTMLButtonElement>(null);
  const nachholen = useNachholen(ref);
  const [popup, setPopup] = useState(false);
  const detail = name ? kontext : null;
  const anmelden = detail?.anmelden;

  useEffect(() => {
    if (!anmelden || !name) return;
    return anmelden(name, instanz, () => ref.current);
  }, [anmelden, name, instanz]);

  const offen = detail ? detail.offen === name && detail.besitzer === instanz : popup;
  const oeffnen = () => {
    if (!detail || !name) {
      beimOeffnen?.();
      setPopup(true);
      return;
    }
    if (!offen) beimOeffnen?.();
    detail.oeffnen(name, instanz);
  };
  const gespeichert = (weiter?: Record<string, string>) => detail?.gespeichert(weiter);
  return {
    offen,
    knopf: { ...nachholen, onClick: oeffnen, ...(detail ? { "aria-expanded": offen, "data-formular": name ?? undefined } : {}) },
    oeffnen,
    schliessen: () => (detail ? detail.schliessen() : setPopup(false)),
    abbrechen: () => (detail ? detail.abbrechen() : setPopup(false)),
    weiter: offen ? (detail?.weiter ?? null) : null,
    gespeichert,
    fertig: () => {
      if (!detail) return setPopup(false);
      detail.gespeichert();
      detail.schliessen();
    },
    detail,
  };
}

/**
 * Unsichtbare Marke in der Zeile eines Eintrags, der kein eigenes Detailfeld hat (Dokumente, Kautionsbewegungen): Nach dem
 * Anlegen wird die neue Zeile markiert. `name` mit Id, z. B. „dokument-zeile:<id>“.
 */
export function EintragMarke({ name }: { name: string }) {
  const merken = useContext(Kontext)?.merken;
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => merken?.(name, () => ref.current), [merken, name]);
  return <span ref={ref} hidden />;
}

interface FensterInhalt {
  titel: ReactNode;
  beschreibung?: ReactNode;
  children?: ReactNode;
  /** Knöpfe im Fuß, wenn das Formular sie nicht selbst zeigt */
  aktionen?: ReactNode;
}

/** Inhalt eines `useFormularFenster`: Popup oder Detailfeld. Der Inhalt entsteht im Detailfeld erst beim Öffnen. */
export function FormularFenster({ fenster, className, ...inhalt }: FensterInhalt & { fenster: Fenster; /** nur fürs Popup */ className?: string }) {
  const { detail, offen, schliessen } = fenster;
  if (!detail) return <Dialog offen={offen} onSchliessen={schliessen} className={className} {...inhalt} />;
  if (!offen || !detail.platz) return null;
  return createPortal(<Detailfeld modus={detail.modus} schliessen={schliessen} {...inhalt} />, detail.platz);
}

function Detailfeld({ modus, schliessen, titel, beschreibung, children, aktionen }: FensterInhalt & { modus: DetailModus; schliessen: () => void }) {
  const waechter = useWaechter();
  const titelId = useId();
  const beschreibungId = useId();
  const feld = useRef<HTMLDivElement>(null);
  const kopf = useRef<HTMLHeadingElement>(null);
  const voll = modus === "voll";
  const name = typeof titel === "string" ? titel : undefined;

  useEffect(() => {
    // Hat das Formular selbst ein Feld gewählt („Beleg hinzufügen“), bleibt der Fokus dort.
    if (!feld.current?.contains(document.activeElement)) kopf.current?.focus({ preventScroll: true });
  }, []);

  // Hier und beim Tastatur-Horcher `useLayoutEffect`: Es läuft, bevor das Feld zu sehen ist. Ein gewöhnlicher Effekt folgt erst Millisekunden
  // danach; ein Escape in dieser Lücke ging verloren.
  const geaendertRef = useRef(false);
  useLayoutEffect(() => {
    // StrictMode räumt im Entwicklungsmodus nach dem Öffnen einmal auf und richtet neu ein: Schon Eingegebenes wieder melden.
    if (geaendertRef.current) waechter.melde(true, name);
    return () => waechter.melde(false);
  }, [waechter, name]);

  // Neuester Weg zum Schließen, ohne den Tastatur-Horcher bei jedem Zeichnen neu anzumelden.
  const schliessenRef = useRef(schliessen);
  useLayoutEffect(() => {
    schliessenRef.current = schliessen;
  });
  useLayoutEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("dialog[open]")) return;
      const ziel = e.target as HTMLElement | null;
      // In einem Feld der Liste (z. B. Suche) gehört Escape diesem Feld.
      if (ziel && !feld.current?.contains(ziel) && ziel.closest("input, select, textarea, [aria-modal='true']")) return;
      // Sonst schlösse derselbe Tastendruck die Rückfrage gleich wieder.
      e.preventDefault();
      schliessenRef.current();
    };
    document.addEventListener("keydown", taste);
    return () => document.removeEventListener("keydown", taste);
  }, []);

  useEffect(() => {
    if (!voll) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [voll]);

  const geaendert = () => {
    geaendertRef.current = true;
    waechter.melde(true, name);
  };
  return (
    <div
      ref={feld}
      role="dialog"
      aria-modal={voll || undefined}
      aria-labelledby={titelId}
      aria-describedby={beschreibung ? beschreibungId : undefined}
      data-detailfeld={modus}
      onInput={geaendert}
      onChange={geaendert}
      className="flex h-full flex-col text-text"
    >
      <div className="border-b border-rand">
      <div className={cn("mx-auto flex max-w-2xl items-start px-5 py-4", voll ? "flex-col gap-2" : "justify-between gap-3")}>
        {voll && (
          <button type="button" onClick={schliessen} className="-ml-2 inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-gedaempft hover:bg-flaeche-2 hover:text-text">
            <ArrowLeft className="size-4" aria-hidden />
            Zurück
          </button>
        )}
        <div className="min-w-0">
          <h2 ref={kopf} id={titelId} tabIndex={-1} data-detail-titel className="text-base font-semibold tracking-tight outline-none">
            {titel}
          </h2>
          {beschreibung && (
            <p id={beschreibungId} className="mt-1 text-sm text-gedaempft">
              {beschreibung}
            </p>
          )}
        </div>
        {!voll && (
          <button type="button" onClick={schliessen} aria-label="Schließen" title="Schließen (Esc)" className="-mt-1 -mr-1.5 rounded-md p-1.5 text-gedaempft hover:bg-flaeche-2 hover:text-text">
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain" data-detail-inhalt>
        <div className="@container mx-auto w-full max-w-2xl px-5 pt-4 text-sm">{children}</div>
      </div>
      {aktionen && <div className="flex justify-end gap-2 border-t border-rand bg-flaeche px-5 py-3">{aktionen}</div>}
    </div>
  );
}
