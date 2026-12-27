// Links der App (Paket „ansicht“): eine Familie, damit ein Link überall als solcher zu erkennen ist. Regeln und Beispiele stehen in
// docs/entwurf.md, Abschnitt 6 „Links und Aktionen“, das Aussehen in src/app/globals.css (`.verweis`, `.zeilen-link`).
//
// - `Verweis`: Textlink in Akzentfarbe mit kleinem Pfeil dahinter; mitten im Satz mit `imText` ohne Pfeil. Telefon, E-Mail, neues Fenster
//   und Download bekommen ihr Symbol von selbst.
// - `ZeilenLink`: Zeile, Karte oder Kachel, die als Ganzes zu einer Seite führt, mit Pfeil am rechten Rand und Randmarke links.
// - Dateien der App (`/api/…`) nie direkt in einem neuen Fenster: dafür `DateiVerweis` (./datei-verweis.tsx).
//
// Was etwas tut (Bearbeiten, Löschen, Herunterladen als Knopf), ist ein Knopf: `Button` bzw. `buttonKlassen`.

import { ArrowUpRight, Download, Mail, Phone, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cn } from "@/lib/cn";

type LinkProps = Omit<ComponentPropsWithoutRef<"a">, "href" | "children"> & { href: string; children: ReactNode; scroll?: boolean; /** nur Seiten der App */ prefetch?: boolean };

/** Seiten der App lädt der Router; Dateien, Anker, Telefon, E-Mail und fremde Adressen sind gewöhnliche Links. */
function Ziel({ href, scroll, prefetch, ...rest }: LinkProps) {
  if (href.startsWith("/") && !href.startsWith("/api/")) return <Link href={href} scroll={scroll} prefetch={prefetch} {...rest} />;
  return <a href={href} {...rest} />;
}

export interface VerweisProps extends LinkProps {
  /** mitten im Satz: nur Farbe, kein Pfeil */
  imText?: boolean;
  /** Symbol davor, z. B. `FileText` für ein Dokument; bei `tel:`, `mailto:` und `download` von selbst */
  symbol?: LucideIcon;
  /** einzeilig, mit Auslassungspunkten (braucht eine Hülle mit begrenzter Breite) */
  kurz?: boolean;
}

export function Verweis({ imText = false, symbol, kurz = false, className, children, ...rest }: VerweisProps) {
  const { href, target, download } = rest;
  const neu = target === "_blank";
  const Davor = symbol ?? (href.startsWith("tel:") ? Phone : href.startsWith("mailto:") ? Mail : download !== undefined && download !== false ? Download : null);
  const pfeil = !imText && !neu && !href.startsWith("tel:") && !href.startsWith("mailto:") && (download === undefined || download === false);
  // Mehrzeilig hinter einem Symbol: Der Pfeil steht am Ende des Textes, nicht am Rand des Blocks.
  const innen = Davor !== null && !kurz;
  const danach = neu && (
    <>
      <ArrowUpRight className="ml-0.5 inline size-[0.95em] shrink-0 align-[-0.1em]" aria-hidden />
      <span className="sr-only"> (neues Fenster)</span>
    </>
  );
  return (
    <Ziel {...rest} rel={neu ? (rest.rel ?? "noopener") : rest.rel} className={cn("verweis", pfeil && !innen && "verweis-pfeil", (Davor || kurz) && "inline-flex max-w-full items-baseline", className)}>
      {Davor && <Davor className="mr-1.5 size-[1em] shrink-0 self-start translate-y-[0.25em]" aria-hidden />}
      {Davor || kurz ? <span className={cn("min-w-0", kurz ? "truncate" : "break-words", innen && pfeil && "verweis-pfeil")}>{children}</span> : children}
      {danach}
    </Ziel>
  );
}

const ART = {
  /** Titel in einer Tabellenzeile oder einem Listeneintrag: Der Link spannt sich über die ganze Zeile (`tr`; sonst `data-linkzeile` am Eintrag). */
  titel: "zeilen-link font-medium break-words",
  /** der Link ist selbst die Zeile */
  zeile: "zeilen-link zeilen-block flex items-center justify-between gap-3 text-sm",
  /** der Link umschließt eine Karte */
  karte: "zeilen-link zeilen-block zeilen-karte block",
  /** wie `karte`, Pfeil unten rechts (Kennzahlen) */
  kachel: "zeilen-link zeilen-block zeilen-karte zeilen-kachel block",
} as const;

export function ZeilenLink({ art = "titel", className, ...rest }: LinkProps & { art?: keyof typeof ART }) {
  return <Ziel {...rest} className={cn(ART[art], className)} />;
}
