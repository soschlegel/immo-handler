// Druckansicht eines Übergabeprotokolls: einspaltig, ohne Navigation, immer hell, A4 mit Seitenrändern; Räume und
// Unterschriften werden nicht über Seitenumbrüche geteilt. Gedruckt bzw. als PDF gespeichert wird über den Browser.
// Daten: `ladeUebergabeAnsicht` (dieselben wie die Ansicht nach Abschluss und der Folgeschritt „Protokoll als PDF“).

import type { Metadata } from "next";
import Link from "next/link";
import { DruckenKnopf } from "@/components/uebergabe/drucken-knopf";
import { ProtokollAnsicht } from "@/components/uebergabe/protokoll-ansicht";
import { akteurFuerSeite } from "@/server/access/akteur";
import { oder404 } from "@/server/aktion";
import { ladeUebergabeAnsicht } from "@/server/dienste/uebergabe-ansicht";

export const metadata: Metadata = { title: "Übergabeprotokoll drucken" };

const DRUCK_CSS = `
@page { size: A4; margin: 15mm 14mm; }
.druckseite {
  --grund: oklch(1 0 0); --flaeche: oklch(1 0 0); --flaeche-2: oklch(0.967 0.004 250);
  --rand: oklch(0.88 0.006 250); --rand-stark: oklch(0.8 0.01 250);
  --text: oklch(0.18 0.02 255); --gedaempft: oklch(0.45 0.02 255);
  --akzent: oklch(0.52 0.13 195); --akzent-text: oklch(0.99 0 0);
  --akzent-weich: oklch(0.95 0.035 195); --akzent-weich-text: oklch(0.38 0.09 195);
  --fehler: oklch(0.52 0.19 25); --fehler-weich: oklch(0.95 0.03 25);
  --erfolg: oklch(0.48 0.12 150); --erfolg-weich: oklch(0.95 0.04 150);
  --warnung: oklch(0.5 0.11 70); --warnung-weich: oklch(0.96 0.05 85);
  color-scheme: light; background: #fff; color: var(--text);
}
@media print {
  html, body { background: #fff !important; }
  .druckseite { font-size: 10.5pt; }
}
`;

export default async function UebergabeDruckSeite({ params }: PageProps<"/uebergaben/[id]/drucken">) {
  const { id } = await params;
  const akteur = await akteurFuerSeite();
  const ansicht = await oder404(ladeUebergabeAnsicht(akteur, id));
  return (
    <div className="druckseite min-h-screen">
      <style>{DRUCK_CSS}</style>
      <div className="mx-auto max-w-3xl px-5 py-6 print:max-w-none print:p-0">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rand bg-flaeche-2 px-4 py-3 text-sm print:hidden">
          <p>Über den Browser drucken oder als PDF speichern.</p>
          <div className="flex items-center gap-3">
            <Link href={`/uebergaben/${ansicht.id}`} className="text-akzent underline-offset-4 hover:underline">
              Zurück
            </Link>
            <DruckenKnopf />
          </div>
        </div>
        <ProtokollAnsicht ansicht={ansicht} dateiBasis={`/api/uebergaben/${ansicht.id}`} ebene="h1" />
      </div>
    </div>
  );
}
