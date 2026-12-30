"use client";

import { Building, LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { ThemaUmschalter } from "@/components/rahmen/thema-umschalter";
import { RechtlicheLinks } from "@/components/rechtliches/rechtliche-links";
import { cn } from "@/lib/cn";

const NAVIGATION = [
  { href: "/mein", titel: "Übersicht" },
  { href: "/mein/konto", titel: "Konto" },
  { href: "/mein/hilfe", titel: "Hilfe" },
];

function aktiv(pfad: string, href: string): boolean {
  if (href === "/mein") return pfad === "/mein" || !NAVIGATION.slice(1).some((n) => pfad.startsWith(n.href));
  return pfad === href || pfad.startsWith(`${href}/`);
}

/**
 * Rahmen des Mieter-Bereichs: kleine Kopfleiste, keine Verbindung in den Verwaltungsbereich. Bewusst schmaler als die
 * Verwaltung (wenig Inhalt, lesbar); 72 rem reichen für drei Karten nebeneinander (`spalten-karte`).
 */
export function MieterRahmen({
  name,
  abmelden,
  children,
}: {
  name: string;
  abmelden: () => Promise<void>;
  children: ReactNode;
}) {
  const pfad = usePathname();
  return (
    <div className="min-h-screen">
      <header data-nicht-drucken className="border-b border-rand bg-flaeche">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/mein" className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-akzent text-akzent-text shadow-karte">
              <Building className="size-4" aria-hidden />
            </span>
            <span className="text-sm font-semibold tracking-tight">Mein Mietverhältnis</span>
          </Link>
          <div className="ml-auto flex items-center gap-1 sm:order-last">
            <span className="mr-2 hidden max-w-48 truncate text-sm text-gedaempft md:inline">{name}</span>
            <ThemaUmschalter />
            <form action={abmelden}>
              <button
                type="submit"
                aria-label="Abmelden"
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm text-gedaempft hover:bg-flaeche-2 hover:text-text"
              >
                <LogOut className="size-4" aria-hidden />
                <span className="hidden sm:inline">Abmelden</span>
              </button>
            </form>
          </div>
          <nav aria-label="Mieter-Bereich" className="-mx-1 flex w-full gap-1 sm:w-auto">
            {NAVIGATION.map((n) => {
              const ist = aktiv(pfad, n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={ist ? "page" : undefined}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                    ist ? "bg-akzent-weich text-akzent-weich-text" : "text-gedaempft hover:bg-flaeche-2 hover:text-text",
                  )}
                >
                  {n.titel}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:py-8">{children}</main>
      <footer className="mx-auto max-w-6xl px-4 pb-8">
        <RechtlicheLinks className="border-t border-rand pt-4" />
      </footer>
    </div>
  );
}
