// Einheitliches Layout der öffentlichen Rechtsseiten (Muster: Digital Brain, components/legal/legal-page.tsx):
// ruhige Lesespalte, Stand/Fassung, Links untereinander und zurück zur Anmeldung bzw. App. Ohne Anmeldung erreichbar.

import { Building } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ThemaUmschalter } from "@/components/rahmen/thema-umschalter";
import { RECHTLICHES_FASSUNG, type RechtsAbschnitt } from "@/lib/rechtliches/kontext";
import { RechtlicheLinks } from "./rechtliche-links";

const TEXT = "text-sm leading-relaxed [overflow-wrap:anywhere]";

export function Abschnitte({ abschnitte }: { abschnitte: RechtsAbschnitt[] }) {
  return abschnitte.map((a) => (
    <section key={a.titel} className="flex flex-col gap-2">
      <h2 className="text-base font-semibold tracking-tight">{a.titel}</h2>
      {a.absaetze?.map((p) => (
        <p key={p} className={TEXT}>
          {p}
        </p>
      ))}
      {a.punkte && (
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm leading-relaxed">
          {a.punkte.map((p) => (
            <li key={p} className="[overflow-wrap:anywhere]">
              {p}
            </li>
          ))}
        </ul>
      )}
      {a.danach?.map((p) => (
        <p key={p} className={TEXT}>
          {p}
        </p>
      ))}
    </section>
  ));
}

export function RechtsSeite({ titel, pfad, children }: { titel: string; pfad: string; children: ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-rand bg-flaeche">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3">
          <Link href="/anmelden" className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-akzent text-akzent-text shadow-karte">
              <Building className="size-4" aria-hidden />
            </span>
            <span className="text-sm font-semibold tracking-tight">Immobilienverwaltung</span>
          </Link>
          <div className="ml-auto">
            <ThemaUmschalter />
          </div>
        </div>
      </header>
      <main className="mx-auto flex max-w-2xl flex-col gap-7 px-4 py-8 sm:py-10" data-testid="rechts-seite">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{titel}</h1>
          <p className="text-xs text-gedaempft">Stand: {RECHTLICHES_FASSUNG}</p>
        </div>
        {children}
        <footer className="flex flex-col gap-3 border-t border-rand pt-5">
          <RechtlicheLinks aktuell={pfad} className="text-sm" />
          <Link href="/anmelden" className="text-sm font-medium text-akzent underline-offset-4 hover:underline">
            Zur Anmeldung bzw. zur App
          </Link>
        </footer>
      </main>
    </div>
  );
}
