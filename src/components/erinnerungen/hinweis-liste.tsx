"use client";

import { AlarmClock, Bell, CalendarClock, CircleCheck, FileClock, Gauge, Landmark, Link2, Lock, ListTodo, Receipt, Trash2, UserRoundSearch, Wallet, Wrench, type LucideIcon } from "lucide-react";
import { startTransition, useActionState } from "react";
import { markiereGelesenAktion, markiereGelesenBeimOeffnen, type GelesenErgebnis } from "@/app/(app)/was-steht-an/aktionen";
import { zeigeGelesenMitRueckgaengig } from "./rueckgaengig";
import { ErledigtKnopf, type ErledigbareAufgabe } from "@/components/aufgaben/erledigt-knopf";
import { START } from "@/components/formular/typen";
import { Button } from "@/components/ui/button";
import { ZeilenLink } from "@/components/ui/verweis";
import { EntscheidungKnopf, type EntscheidungsVertrag } from "@/components/vertraege/entscheidung-knopf";
import { cn } from "@/lib/cn";

export interface HinweisZeile {
  id: string;
  anlass: string;
  titel: string;
  text: string;
  ziel: string;
  gelesen: boolean;
  /** Aufgabe, die sich hier erledigen lässt (Paket „startseite“) */
  aufgabe: ErledigbareAufgabe | null;
  /** Vertrag mit offenem Kündigungstermin (Paket „weiterlaufen“) */
  vertrag: (EntscheidungsVertrag & { termin: string }) | null;
}

const SYMBOL: Record<string, LucideIcon> = {
  aufgabe: ListTodo,
  vertrag: FileClock,
  rueckstand: Wallet,
  ausgeglichen: CircleCheck,
  zinsbindung: Landmark,
  energieausweis: Gauge,
  befristung: CalendarClock,
  nebenkosten: Receipt,
  "schaden-meldung": Wrench,
  "schaden-notfallmeldung": Wrench,
  "schaden-ergaenzung": Wrench,
  "schaden-notfall": Wrench,
  "schaden-stillstand": Wrench,
  "interessent-angaben": UserRoundSearch,
  "interessent-loeschen": Trash2,
  "interessent-link-gesperrt": Lock,
  "interessent-link-ablauf": Link2,
  "dokument-loeschen": Trash2,
  woche: AlarmClock,
};

async function gelesenMitRueckgaengig(vorher: GelesenErgebnis, daten: FormData): Promise<GelesenErgebnis> {
  const e = await markiereGelesenAktion(vorher, daten);
  if (e.status === "ok") zeigeGelesenMitRueckgaengig("Als gelesen markiert", e.ids);
  return e;
}

function GelesenKnopf({ id }: { id: string }) {
  const [zustand, ausloesen, laeuft] = useActionState(gelesenMitRueckgaengig, START as GelesenErgebnis);
  return (
    <form
      action={(daten) => startTransition(() => ausloesen(daten))}
      className="shrink-0"
    >
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variante="geist" className="max-sm:px-2.5! max-sm:text-xs!" disabled={laeuft} title="Nimmt nur die Zahl an der Glocke weg; der Punkt bleibt stehen.">
        Als gelesen
      </Button>
      {zustand.status === "fehler" && (
        <p role="alert" className="text-xs text-fehler">
          {zustand.meldung}
        </p>
      )}
    </form>
  );
}

/** Hinweise einer Gruppe (so viele Spalten, wie in die Karte passen, zeilenweise zu lesen): Sprung zum Ziel (markiert als gelesen), „Als gelesen“ für ungelesene, „Erledigt“ für Aufgaben, „Diesmal nicht kündigen“ für Verträge. */
export function HinweisListe({ hinweise }: { hinweise: HinweisZeile[] }) {
  return (
    <ul className="-mb-px grid grid-cols-[repeat(auto-fill,minmax(min(100%,var(--min-breit)),1fr))]">
      {hinweise.map((h) => {
        const Icon = SYMBOL[h.anlass] ?? Bell;
        return (
          <li key={h.id} data-hinweis={h.anlass} data-linkzeile className="flex items-start gap-3 border-b border-rand px-4 py-3 sm:px-5">
            <Icon className={cn("mt-0.5 size-4 shrink-0", h.gelesen ? "text-gedaempft" : "text-akzent")} aria-hidden />
            <div className="flex min-w-0 flex-1 flex-wrap items-start justify-end gap-x-3 gap-y-2">
            {/* „Als gelesen“ allein passt auch am Handy daneben, mit „Erledigt“ stehen beide darunter. */}
            <div className={cn("min-w-0 grow", h.aufgabe || h.vertrag ? "basis-56" : "basis-32")}>
              <ZeilenLink
                href={h.ziel}
                onClick={() => {
                  if (!h.gelesen) void markiereGelesenBeimOeffnen(h.id);
                }}
                className={cn("block text-sm", !h.gelesen && "font-semibold")}
              >
                {!h.gelesen && <span className="sr-only">Ungelesen: </span>}
                {h.titel}
              </ZeilenLink>
              {h.text && <p className="mt-0.5 text-xs text-gedaempft">{h.text}</p>}
            </div>
              {(h.aufgabe || h.vertrag || !h.gelesen) && (
                <div className="flex flex-wrap items-start justify-end gap-2">
                  {h.aufgabe && <ErledigtKnopf aufgabe={h.aufgabe} />}
                  {h.vertrag && <EntscheidungKnopf vertrag={h.vertrag} art="diesmal" termin={h.vertrag.termin} />}
                  {!h.gelesen && <GelesenKnopf id={h.id} />}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
