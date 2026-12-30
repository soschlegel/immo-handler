"use client";

// Leiste unten am Handy (Paket „suche“): Start, Wohnungen, Hinzufügen, Suche, Menü. Nur unter der Breite, ab der das Menü links steht.
// Wo unten schon etwas klebt (Speichern, Kurzergebnis), weicht sie ganz, beim Tippen in ein Feld blendet sie sich aus; die Regeln
// stehen an einer Stelle in src/app/globals.css („Leiste unten am Handy“).

import { Camera, Car, CircleAlert, ClipboardCheck, DoorOpen, Gauge, LayoutDashboard, Menu, Plus, Search, Wallet, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, type ComponentPropsWithoutRef } from "react";
import { usePersoenlich } from "@/components/ansicht/persoenlich";
import { useSchnellsuche } from "@/components/suche/schnellsuche";
import { NACHHOLEN } from "@/components/ui/nachholen";
import { cn } from "@/lib/cn";
import { hinzufuegenFuer, type HinzufuegenId } from "@/lib/hinzufuegen";

const SYMBOLE: Record<HinzufuegenId, LucideIcon> = { beleg: Camera, mietzahlung: Wallet, aufgabe: ClipboardCheck, schaden: CircleAlert, zaehlerstand: Gauge, anfahrt: Car };

const ZIEL = "flex min-h-14 w-full flex-col items-center justify-center gap-0.5 px-0.5 text-[0.6875rem] leading-tight font-medium text-gedaempft hover:text-text aria-[current=page]:text-akzent";

function Inhalt({ symbol: Symbol, text }: { symbol: LucideIcon; text: string }) {
  return (
    <>
      <Symbol className="size-5 shrink-0" aria-hidden />
      <span className="max-w-full truncate">{text}</span>
    </>
  );
}

const Knopf = ({ symbol, text, className, ...rest }: Omit<ComponentPropsWithoutRef<"button">, "type"> & { symbol: LucideIcon; text: string }) => (
  <button {...NACHHOLEN} type="button" className={cn(ZIEL, className)} {...rest}>
    <Inhalt symbol={symbol} text={text} />
  </button>
);

export function HandyLeiste({ schreiben, menueOffen, onMenue, inert }: { schreiben: boolean; menueOffen: boolean; onMenue: (knopf: HTMLButtonElement) => void; inert: boolean }) {
  const pfad = usePathname();
  const suche = useSchnellsuche();
  const { ansicht } = usePersoenlich();
  const blatt = useRef<HTMLDialogElement>(null);
  const eintraege = hinzufuegenFuer({ schreiben, verwalten: false, eingeschraenkt: false, ansicht });
  const aktiv = (ja: boolean) => (ja ? ("page" as const) : undefined);
  const schliesse = () => blatt.current?.close();

  return (
    <>
      <nav data-handyleiste aria-label="Schnellzugriff" inert={inert} className="fixed inset-x-0 bottom-0 z-30 border-t border-rand bg-flaeche pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden">
        <ul className="grid auto-cols-fr grid-flow-col">
          <li>
            <Link href="/" aria-current={aktiv(pfad === "/")} className={ZIEL}>
              <Inhalt symbol={LayoutDashboard} text="Start" />
            </Link>
          </li>
          <li>
            <Link href="/wohnungen" aria-current={aktiv(pfad === "/wohnungen" || pfad.startsWith("/wohnungen/"))} className={ZIEL}>
              <Inhalt symbol={DoorOpen} text="Wohnungen" />
            </Link>
          </li>
          {eintraege.length > 0 && (
            <li>
              <Knopf symbol={Plus} text="Hinzufügen" aria-haspopup="dialog" onClick={() => blatt.current?.showModal()} />
            </li>
          )}
          <li>
            <Knopf symbol={Search} text="Suche" aria-haspopup="dialog" aria-current={aktiv(pfad === "/suche")} onClick={() => suche()} />
          </li>
          <li>
            <Knopf symbol={Menu} text="Menü" aria-expanded={menueOffen} aria-controls="mobiles-menue" onClick={(e) => onMenue(e.currentTarget)} />
          </li>
        </ul>
      </nav>

      <dialog
        ref={blatt}
        aria-label="Hinzufügen"
        onClick={(e) => {
          if (e.target === e.currentTarget) schliesse();
        }}
        className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[85dvh] w-full max-w-none flex-col overflow-hidden rounded-t-2xl border-t border-rand bg-flaeche p-0 text-text shadow-2xl backdrop:bg-black/40 open:flex"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-4 pb-2">
          <h2 className="text-base font-semibold tracking-tight">Hinzufügen</h2>
          <button type="button" onClick={schliesse} aria-label="Schließen" className="-mr-2 flex size-11 items-center justify-center rounded-lg text-gedaempft hover:bg-flaeche-2 hover:text-text">
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {eintraege.map((e) => {
            const Symbol = SYMBOLE[e.id];
            const klasse = "flex min-h-14 w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-flaeche-2";
            const inhalt = (
              <>
                <Symbol className="size-5 shrink-0 text-akzent" aria-hidden />
                <span className="min-w-0">
                  <span className="block font-medium">{e.titel}</span>
                  <span className="block text-xs text-gedaempft">{e.text}</span>
                </span>
              </>
            );
            return (
              <li key={e.id}>
                {e.href ? (
                  <Link href={e.href} onClick={schliesse} className={klasse}>
                    {inhalt}
                  </Link>
                ) : (
                  <button
                    type="button"
                    className={klasse}
                    onClick={() => {
                      schliesse();
                      suche(e.suchtext);
                    }}
                  >
                    {inhalt}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </dialog>
    </>
  );
}
