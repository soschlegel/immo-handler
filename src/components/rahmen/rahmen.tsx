"use client";

import { Building, ChevronDown, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Glocke } from "@/components/erinnerungen/glocke";
import { RechtlicheLinks } from "@/components/rechtliches/rechtliche-links";
import { cn } from "@/lib/cn";
import { EINGANG, istAktiv, navigationMitEingang, SUCHE, type NavEintrag } from "./navigation";
import { NutzerMenue, type NutzerAnzeige } from "./nutzer-menue";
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

function NavLink({ eintrag, beiKlick, eingang }: { eintrag: NavEintrag; beiKlick?: () => void; eingang: number | null }) {
  const pfad = usePathname();
  const { href, titel, icon: Icon } = eintrag;
  const aktiv = istAktiv(pfad, href);
  return (
    <Link
      href={href}
      onClick={beiKlick}
      aria-current={aktiv ? "page" : undefined}
      className={cn(
        "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
        aktiv ? "bg-akzent-weich text-akzent-weich-text" : "text-gedaempft hover:bg-flaeche-2 hover:text-text",
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      {titel}
      {href === EINGANG.href && !!eingang && (
        <span
          className="ml-auto min-w-5 rounded-full bg-akzent px-1.5 text-center text-xs leading-5 font-semibold text-akzent-text"
          aria-label={`${eingang} Einträge`}
        >
          {eingang}
        </span>
      )}
    </Link>
  );
}

/**
 * Seitenleiste in drei Teilen (Paket „schnell“): oben fest die Suche, in der Mitte die Gruppen (scrollt für sich, mit
 * Verlauf und „Weitere Einträge“, solange unten etwas verborgen ist), unten fest Einstellungen und Hilfe. So bleiben
 * Suche und Hilfe auch bei geringer Bildschirmhöhe sichtbar; die Einträge sind dieselben.
 */
function NavListe({ beiKlick, eingang }: { beiKlick?: () => void; eingang: number | null }) {
  // Die Navigation steht zweimal im Dokument (Seitenleiste und Handy-Menü): Ids je Vorkommen.
  const idBasis = useId();
  const gruppen = navigationMitEingang(eingang);
  const unten = gruppen.filter((g) => g.unten).flatMap((g) => g.eintraege);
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
      ? `linear-gradient(to bottom, ${rand.oben ? "transparent, black 1.5rem" : "black"}, ${rand.unten ? "black calc(100% - 3rem), transparent" : "black"})`
      : undefined;

  return (
    <nav aria-label="Hauptnavigation" className="flex min-h-0 flex-1 flex-col gap-3">
      <NavLink eintrag={SUCHE} beiKlick={beiKlick} eingang={eingang} />
      <div className="relative min-h-0 flex-1">
        <div ref={bereich} className="flex h-full flex-col gap-4 overflow-y-auto" style={{ maskImage: maske }}>
          {gruppen
            .filter((g) => !g.unten)
            .map((gruppe, i) => (
              <div key={gruppe.titel ?? i}>
                {gruppe.titel && (
                  <p id={`${idBasis}-nav-${i}`} className="mb-1 px-3 text-[0.6875rem] font-medium tracking-wide text-gedaempft uppercase">
                    {gruppe.titel}
                  </p>
                )}
                <ul className="flex flex-col gap-0.5" aria-labelledby={gruppe.titel ? `${idBasis}-nav-${i}` : undefined}>
                  {gruppe.eintraege.map((e) => (
                    <li key={e.href}>
                      <NavLink eintrag={e} beiKlick={beiKlick} eingang={eingang} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
        </div>
        {rand.unten && (
          // Nur ein Hinweis für die Maus; mit der Tastatur erreicht man die Einträge ohnehin.
          <button
            type="button"
            tabIndex={-1}
            aria-hidden
            onClick={() => bereich.current?.scrollBy({ top: 160, behavior: "smooth" })}
            className="absolute bottom-0 left-1/2 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full border border-rand bg-flaeche px-2.5 py-0.5 text-xs text-gedaempft shadow-karte hover:text-text"
          >
            <ChevronDown className="size-3.5" aria-hidden />
            Weitere Einträge
          </button>
        )}
      </div>
      <ul className="flex flex-col gap-0.5 border-t border-rand pt-3">
        {unten.map((e) => (
          <li key={e.href}>
            <NavLink eintrag={e} beiKlick={beiKlick} eingang={eingang} />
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
    <div className="flex h-full flex-col gap-4 px-3 py-4">
      <div className="flex items-center justify-between gap-1">
        <Marke />
        {/* Am Handy steht die Glocke in der Kopfzeile; im Menü rechts oben liegt der Schließen-Knopf. */}
        <Glocke anzahl={ungelesen} beiKlick={beiKlick} className="hidden lg:inline-flex" />
      </div>
      <NavListe beiKlick={beiKlick} eingang={eingang} />
      <div className="flex flex-col gap-3 border-t border-rand pt-3">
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

/** Rahmen der geschützten Seiten: Seitenleiste (Desktop) bzw. ausklappbares Menü (Handy). */
export function Rahmen({
  nutzer,
  abmelden,
  version,
  eingang = null,
  ungelesen = 0,
  children,
}: {
  nutzer: NutzerAnzeige;
  abmelden: () => Promise<void>;
  version: string;
  /** Anzahl eigener Einträge im Eingang; null = kein Eingang (unter EDITOR). */
  eingang?: number | null;
  /** Ungelesene Hinweise (Paket „erinnerungen“): Zähler an der Glocke. */
  ungelesen?: number;
  children: ReactNode;
}) {
  const [menueOffen, setMenueOffen] = useState(false);
  const oeffnenKnopf = useRef<HTMLButtonElement>(null);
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
    <div className="min-h-screen lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <a
        href="#inhalt"
        className="sr-only z-50 rounded-lg bg-flaeche px-3 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Zum Inhalt springen
      </a>

      {/* Desktop: Spalte über die ganze Seitenhöhe, die Leiste selbst bleibt beim Scrollen stehen. */}
      <aside className="hidden border-r border-rand bg-flaeche lg:block">
        <div className="sticky top-0 h-screen">
          <Leiste nutzer={nutzer} abmelden={abmelden} version={version} eingang={eingang} ungelesen={ungelesen} />
        </div>
      </aside>

      {/* Handy: Kopfzeile */}
      <div className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-rand bg-flaeche/90 px-3 backdrop-blur lg:hidden">
        <button
          ref={oeffnenKnopf}
          type="button"
          onClick={() => setMenueOffen(true)}
          aria-label="Menü öffnen"
          aria-expanded={menueOffen}
          aria-controls="mobiles-menue"
          className="rounded-lg p-2 text-gedaempft hover:bg-flaeche-2 hover:text-text"
        >
          <Menu className="size-5" aria-hidden />
        </button>
        <Marke />
        <Glocke anzahl={ungelesen} className="ml-auto" />
      </div>

      {/* Handy: ausklappbares Menü */}
      <div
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

      <main id="inhalt" className="min-w-0">
        <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-10 lg:py-10">{children}</div>
      </main>
    </div>
  );
}
