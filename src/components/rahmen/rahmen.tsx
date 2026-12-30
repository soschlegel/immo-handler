"use client";

import { Building, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AnsichtHinweis } from "@/components/ansicht/ansicht-hinweis";
import { PersoenlichProvider, usePersoenlich, type Persoenlich } from "@/components/ansicht/persoenlich";
import { Glocke } from "@/components/erinnerungen/glocke";
import { DetailfeldProvider, useDetailfeldZustand } from "@/components/formular/detailfeld";
import { UngespeichertProvider } from "@/components/formular/ungespeichert";
import { RechtlicheLinks } from "@/components/rechtliches/rechtliche-links";
import { SchnellsucheAnbieter, useSchnellsuche } from "@/components/suche/schnellsuche";
import { NACHHOLEN } from "@/components/ui/nachholen";
import { ZielMarkierung } from "@/components/ui/ziel-markierung";
import { cn } from "@/lib/cn";
import { HandyLeiste } from "./handy-leiste";
import { aktiverPunkt, reiterHref, sichtbareNavigation, SUCHE, type NavPunkt } from "./navigation";
import { NutzerMenue, type NutzerAnzeige } from "./nutzer-menue";
import { Reiterleiste } from "./reiterleiste";
import { SEITEN_KLASSE, seitenbreite } from "./seitenbreite";
import { ThemaUmschalter } from "./thema-umschalter";

function Marke() {
  return (
    <Link href="/" className="flex items-center gap-2.5 rounded-lg px-2 py-1">
      <span className="flex size-8 items-center justify-center rounded-lg bg-akzent text-akzent-text shadow-karte">
        <Building className="size-4" aria-hidden />
      </span>
      <span className="text-sm leading-tight font-semibold tracking-tight">Immobilien&shy;verwaltung</span>
    </Link>
  );
}

function Zaehler({ anzahl }: { anzahl: number }) {
  return (
    <span
      className="ml-auto min-w-5 rounded-full bg-akzent px-1.5 text-center text-xs leading-5 font-semibold text-akzent-text"
      aria-label={`${anzahl} Einträge`}
    >
      {anzahl}
    </span>
  );
}

function NavLink({
  punkt,
  href,
  beiKlick,
  eingang,
  kompakt = false,
}: {
  punkt: NavPunkt;
  href: string;
  beiKlick?: () => void;
  eingang: number | null;
  kompakt?: boolean;
}) {
  const pfad = usePathname();
  const suche = useSearchParams();
  const { titel, icon: Icon } = punkt;
  // Aktiv, wenn irgendeine Adresse seiner Reiter (auch Unterseiten) offen ist (Paket „navigation“).
  const aktiv = aktiverPunkt(pfad, suche) === punkt.id;
  return (
    <Link
      href={href}
      onClick={beiKlick}
      aria-current={aktiv ? "page" : undefined}
      className={cn(
        // Am Rechner etwas dichter, damit die Punkte auch bei 720 px Höhe ohne Scrollen passen (dort noch dichter); im Handy-Menü höher.
        "flex min-w-0 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors lg:py-1 lg:[@media(height<47rem)]:py-0.5",
        kompakt && "gap-2 px-2",
        aktiv ? "bg-akzent-weich text-akzent-weich-text" : "text-gedaempft hover:bg-flaeche-2 hover:text-text",
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      <span className="truncate">{titel}</span>
      {punkt.zaehler === "eingang" && !!eingang && <Zaehler anzahl={eingang} />}
    </Link>
  );
}

/** „Suche“ im Menü öffnet die Vorschläge (auch mit „/“); mit Strg oder mittlerer Taste und ohne Skript die Suchseite. */
function SuchLink({ beiKlick }: { beiKlick?: () => void }) {
  const aktiv = aktiverPunkt(usePathname(), useSearchParams()) === SUCHE.id;
  const suche = useSchnellsuche();
  return (
    <Link
      href={reiterHref(SUCHE.reiter[0])}
      aria-current={aktiv ? "page" : undefined}
      aria-keyshortcuts="/"
      onClick={(e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        suche();
        beiKlick?.();
      }}
      className={cn(
        "flex min-w-0 items-center gap-3 rounded-lg border border-rand px-3 py-2 text-sm font-medium transition-colors lg:py-1",
        aktiv ? "bg-akzent-weich text-akzent-weich-text" : "text-gedaempft hover:bg-flaeche-2 hover:text-text",
      )}
    >
      <SUCHE.icon className="size-4 shrink-0" aria-hidden />
      <span className="truncate">{SUCHE.titel}</span>
      <kbd aria-hidden className="ml-auto hidden rounded border border-rand px-1.5 font-sans text-xs leading-4 lg:block">
        /
      </kbd>
    </Link>
  );
}

/**
 * Seitenleiste in drei Teilen (Paket „schnell“): oben fest die Suche, in der Mitte die Gruppen (scrollt für sich, mit
 * Verlauf am Rand, solange etwas verborgen ist), unten fest Einstellungen und Hilfe nebeneinander. Paket „navigation“:
 * zehn Menüpunkte, die bei 1280×720 ohne Scrollen passen; keine Leiste mehr, die Einträge überdeckt.
 */
function NavListe({ beiKlick, eingang }: { beiKlick?: () => void; eingang: number | null }) {
  // Die Navigation steht zweimal im Dokument (Seitenleiste und Handy-Menü): Ids je Vorkommen.
  const idBasis = useId();
  const { ansicht } = usePersoenlich();
  const gruppen = sichtbareNavigation({ eingang: eingang !== null }, ansicht);
  const unten = gruppen.filter((g) => g.unten).flatMap((g) => g.punkte);
  const bereich = useRef<HTMLDivElement>(null);
  const [rand, setRand] = useState({ oben: false, unten: false });

  useEffect(() => {
    const el = bereich.current;
    if (!el) return;
    const messen = () => setRand({ oben: el.scrollTop > 2, unten: el.scrollTop + el.clientHeight < el.scrollHeight - 2 });
    messen();
    el.addEventListener("scroll", messen, { passive: true });
    const beobachter = new ResizeObserver(messen);
    beobachter.observe(el);
    return () => {
      el.removeEventListener("scroll", messen);
      beobachter.disconnect();
    };
  }, []);

  const maske =
    rand.oben || rand.unten
      ? `linear-gradient(to bottom, ${rand.oben ? "transparent, black 1rem" : "black"}, ${rand.unten ? "black calc(100% - 1.25rem), transparent" : "black"})`
      : undefined;

  return (
    <nav aria-label="Hauptnavigation" className="flex min-h-0 flex-1 flex-col gap-2">
      <SuchLink beiKlick={beiKlick} />
      <div ref={bereich} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto lg:gap-1.5" style={{ maskImage: maske }} data-testid="nav-mitte">
        {gruppen
          .filter((g) => !g.unten)
          .map((gruppe, i) => (
            <div key={gruppe.titel ?? i}>
              {gruppe.titel && (
                <p id={`${idBasis}-nav-${i}`} className="mb-0.5 px-3 text-[0.6875rem] font-medium tracking-wide text-gedaempft uppercase">
                  {gruppe.titel}
                </p>
              )}
              <ul className="flex flex-col gap-0.5 lg:gap-0" aria-labelledby={gruppe.titel ? `${idBasis}-nav-${i}` : undefined}>
                {gruppe.punkte.map((p) => (
                  <li key={p.id}>
                    <NavLink punkt={p} href={p.href} beiKlick={beiKlick} eingang={eingang} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
      </div>
      <ul className="grid grid-cols-[minmax(0,1fr)_auto] gap-0.5 border-t border-rand pt-2">
        {unten.map((p, i) => (
          // Ungerade Anzahl: Der erste Punkt bekommt eine eigene Zeile, sonst wäre „Einstellungen“ abgeschnitten.
          <li key={p.id} className={cn("min-w-0", i === 0 && unten.length % 2 === 1 && "col-span-2")}>
            <NavLink punkt={p} href={p.href} beiKlick={beiKlick} eingang={eingang} kompakt />
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Leiste({
  nutzer,
  abmelden,
  version,
  eingang,
  ungelesen,
  beiKlick,
}: {
  nutzer: NutzerAnzeige;
  abmelden: () => Promise<void>;
  version: string;
  eingang: number | null;
  ungelesen: number;
  beiKlick?: () => void;
}) {
  return (
    <div className="flex h-full flex-col gap-2 px-3 py-2.5">
      <div className="flex items-center justify-between gap-1">
        <Marke />
        {/* Am Handy steht die Glocke in der Kopfzeile; im Menü rechts oben liegt der Schließen-Knopf. */}
        {/* Paket „navigation“: als Hülle ausgeblendet – `hidden` am Link verlor gegen dessen `inline-flex`, die Glocke lag im Handy-Menü über dem Schließen-Knopf. */}
        <span className="hidden lg:block">
          <Glocke anzahl={ungelesen} beiKlick={beiKlick} />
        </span>
      </div>
      <NavListe beiKlick={beiKlick} eingang={eingang} />
      <div className="flex flex-col gap-2 border-t border-rand pt-2">
        <div className="flex items-center justify-between px-2">
          <span className="text-xs text-gedaempft">Version {version}</span>
          <ThemaUmschalter />
        </div>
        <NutzerMenue nutzer={nutzer} abmelden={abmelden} />
        <RechtlicheLinks className="px-2 text-[0.6875rem]" />
      </div>
    </div>
  );
}

/** Rahmen der geschützten Seiten; darum der Schutz vor Verlust ungespeicherter Eingaben (Paket „detailfeld“). */
export function Rahmen({ persoenlich, ...props }: RahmenProps & { persoenlich: Persoenlich }) {
  return (
    <PersoenlichProvider wert={persoenlich}>
      <UngespeichertProvider>
        <SchnellsucheAnbieter>
          <RahmenInhalt {...props} />
        </SchnellsucheAnbieter>
      </UngespeichertProvider>
    </PersoenlichProvider>
  );
}

interface RahmenProps {
  nutzer: NutzerAnzeige;
  abmelden: () => Promise<void>;
  version: string;
  /** Anzahl eigener Einträge im Eingang; null = kein Eingang (unter EDITOR). */
  eingang?: number | null;
  /** Ungelesene Hinweise (Paket „erinnerungen“): Zähler an der Glocke. */
  ungelesen?: number;
  children: ReactNode;
}

/** Seitenleiste (Desktop) bzw. ausklappbares Menü (Handy), Inhalt und rechts daneben das Detailfeld. */
function RahmenInhalt({
  nutzer,
  abmelden,
  version,
  eingang = null,
  ungelesen = 0,
  children,
}: RahmenProps) {
  const pfad = usePathname();
  const flaeche = useRef<HTMLElement>(null);
  const { kontext, setPlatz, sichtbar } = useDetailfeldZustand(flaeche);
  // Deckt das Detailfeld alles ab (Handy), ist die Seite dahinter für Tastatur und Vorleseprogramme gesperrt.
  const verdeckt = sichtbar === "voll";
  const [menueOffen, setMenueOffen] = useState(false);
  /** Knopf, der das Menü geöffnet hat (oben oder in der Leiste unten): Dorthin geht der Fokus zurück. */
  const oeffnenKnopf = useRef<HTMLButtonElement>(null);
  const oeffneMenue = (knopf: HTMLButtonElement) => {
    oeffnenKnopf.current = knopf;
    setMenueOffen(true);
  };
  const schliessenKnopf = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menueOffen) return;
    const taste = (e: KeyboardEvent) => e.key === "Escape" && setMenueOffen(false);
    document.addEventListener("keydown", taste);
    document.body.style.overflow = "hidden";
    // Fokus ins Menü, beim Schließen zurück auf den Menü-Knopf.
    schliessenKnopf.current?.focus();
    const zurueck = oeffnenKnopf.current;
    return () => {
      document.removeEventListener("keydown", taste);
      document.body.style.overflow = "";
      zurueck?.focus();
    };
  }, [menueOffen]);

  return (
    <div data-verwaltung className="min-h-screen lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <a
        href="#inhalt"
        className="sr-only z-50 rounded-lg bg-flaeche px-3 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Zum Inhalt springen
      </a>

      {/* Desktop: Spalte über die ganze Seitenhöhe, die Leiste selbst bleibt beim Scrollen stehen. */}
      <aside data-nicht-drucken className="hidden border-r border-rand bg-flaeche lg:block" inert={verdeckt}>
        <div className="sticky top-0 h-screen">
          <Leiste nutzer={nutzer} abmelden={abmelden} version={version} eingang={eingang} ungelesen={ungelesen} />
        </div>
      </aside>

      {/* Handy: Kopfzeile */}
      <div data-nicht-drucken className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-rand bg-flaeche/90 px-3 backdrop-blur lg:hidden" inert={verdeckt}>
        <button
          {...NACHHOLEN}
          type="button"
          onClick={(e) => oeffneMenue(e.currentTarget)}
          aria-label="Menü öffnen"
          aria-expanded={menueOffen}
          aria-controls="mobiles-menue"
          className="flex size-11 items-center justify-center rounded-lg text-gedaempft hover:bg-flaeche-2 hover:text-text"
        >
          <Menu className="size-5" aria-hidden />
        </button>
        <Marke />
        <Glocke anzahl={ungelesen} className="ml-auto" />
      </div>

      {/* Handy: ausklappbares Menü */}
      <div
        data-nicht-drucken
        className={cn("fixed inset-0 z-40 lg:hidden", menueOffen ? "visible" : "invisible")}
        aria-hidden={!menueOffen}
      >
        <div
          className={cn(
            "absolute inset-0 bg-black/40 transition-opacity",
            menueOffen ? "opacity-100" : "opacity-0",
          )}
          onClick={() => setMenueOffen(false)}
        />
        <div
          id="mobiles-menue"
          role="dialog"
          aria-modal="true"
          aria-label="Menü"
          className={cn(
            "absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-rand bg-flaeche shadow-xl transition-transform",
            menueOffen ? "translate-x-0" : "-translate-x-full",
          )}
        >
          <button
            ref={schliessenKnopf}
            type="button"
            onClick={() => setMenueOffen(false)}
            aria-label="Menü schließen"
            className="absolute top-4 right-3 rounded-lg p-1.5 text-gedaempft hover:bg-flaeche-2 hover:text-text"
          >
            <X className="size-4" aria-hidden />
          </button>
          <Leiste nutzer={nutzer} abmelden={abmelden} version={version} eingang={eingang} ungelesen={ungelesen} beiKlick={() => setMenueOffen(false)} />
        </div>
      </div>

      <main id="inhalt" ref={flaeche} className={cn("min-w-0", sichtbar === "neben" && "geteilt")}>
        <DetailfeldProvider kontext={kontext}>
          <div className={SEITEN_KLASSE[seitenbreite(pfad)]} data-seitenbreite={seitenbreite(pfad)} inert={verdeckt}>
            <Reiterleiste eingang={eingang} />
            <AnsichtHinweis />
            {children}
          </div>
        </DetailfeldProvider>
        <div ref={setPlatz} className={cn("detailplatz", sichtbar && `detailplatz-${sichtbar}`)} />
      </main>
      <ZielMarkierung />
      <HandyLeiste schreiben={eingang !== null} menueOffen={menueOffen} onMenue={oeffneMenue} inert={verdeckt} />
    </div>
  );
}
