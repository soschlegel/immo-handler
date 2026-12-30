"use client";

import { AlarmClock, Bell, CalendarClock, ChevronDown, CircleCheck, FileClock, Gauge, HardDrive, Landmark, Link2, Lock, ListTodo, Receipt, Trash2, UserRoundSearch, Wallet, Wrench, type LucideIcon } from "lucide-react";
import { startTransition, useActionState, useEffect, useId, useRef, useState } from "react";
import { markiereBuendelGelesenAktion, markiereGelesenAktion, markiereGelesenBeimOeffnen, type GelesenErgebnis } from "@/app/(app)/was-steht-an/aktionen";
import { zeigeGelesenMitRueckgaengig } from "./rueckgaengig";
import { ErledigtKnopf, type ErledigbareAufgabe } from "@/components/aufgaben/erledigt-knopf";
import { START } from "@/components/formular/typen";
import { Button } from "@/components/ui/button";
import { ZeilenLink } from "@/components/ui/verweis";
import { EntscheidungKnopf, type EntscheidungsVertrag } from "@/components/vertraege/entscheidung-knopf";
import { cn } from "@/lib/cn";
import { ZEIGE_ZIEL } from "@/lib/ziel";

export interface HinweisZeile {
  id: string;
  /** Id des Elements für Sprünge (`#hinweis-…`) */
  anker: string;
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

/** Gleichartige Hinweise in einer Zeile, die aufklappt (Paket „feinschliff“; Regel: src/lib/als-naechstes/dringlichkeit.ts) */
export type ListenZeile = { art: "einzeln"; hinweis: HinweisZeile } | { art: "buendel"; schluessel: string; anlass: string; titel: string; text: string; hinweise: HinweisZeile[] };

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
  "mieter-eingang-voll": HardDrive,
  woche: AlarmClock,
};

async function gelesenMitRueckgaengig(vorher: GelesenErgebnis, daten: FormData): Promise<GelesenErgebnis> {
  const e = await markiereGelesenAktion(vorher, daten);
  if (e.status === "ok") zeigeGelesenMitRueckgaengig("Als gelesen markiert", e.ids);
  return e;
}

function GelesenKnopf({ ids, name }: { ids: string[]; /** bei mehreren: welche */ name?: string }) {
  const [zustand, ausloesen, laeuft] = useActionState(async (vorher: GelesenErgebnis, daten: FormData): Promise<GelesenErgebnis> => {
    if (!name) return gelesenMitRueckgaengig(vorher, daten);
    const e = await markiereBuendelGelesenAktion(ids);
    if (e.status === "ok") zeigeGelesenMitRueckgaengig(`${ids.length} als gelesen markiert`, e.ids);
    return e;
  }, START as GelesenErgebnis);
  return (
    <form action={(daten) => startTransition(() => ausloesen(daten))} className="shrink-0">
      {!name && <input type="hidden" name="id" value={ids[0]} />}
      <Button type="submit" variante="geist" className="max-sm:px-2.5! max-sm:text-xs!" disabled={laeuft} title={name ? "Nimmt alle hier von der Zahl an der Glocke; die Punkte bleiben stehen." : "Nimmt nur die Zahl an der Glocke weg; der Punkt bleibt stehen."}>
        Als gelesen
        {name && <span className="sr-only">: {name}</span>}
      </Button>
      {zustand.status === "fehler" && (
        <p role="alert" className="text-xs text-fehler">
          {zustand.meldung}
        </p>
      )}
    </form>
  );
}

const RASTER = "-mb-px grid grid-cols-[repeat(auto-fill,minmax(min(100%,var(--min-breit)),1fr))]";

function Hinweis({ h, ohneSymbol }: { h: HinweisZeile; ohneSymbol?: boolean }) {
  const Icon = SYMBOL[h.anlass] ?? Bell;
  return (
    <li id={h.anker} data-ziel data-hinweis={h.anlass} data-linkzeile className="flex scroll-mt-20 items-start gap-3 border-b border-rand px-4 py-3 sm:px-5">
      {ohneSymbol ? <span className="size-4 shrink-0" /> : <Icon className={cn("mt-0.5 size-4 shrink-0", h.gelesen ? "text-gedaempft" : "text-akzent")} aria-hidden />}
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
            {!h.gelesen && <GelesenKnopf ids={[h.id]} />}
          </div>
        )}
      </div>
    </li>
  );
}

/** Zeile für mehrere gleichartige: aufgeklappt stehen die Hinweise darunter wie sonst; „Als gelesen“ gilt allen, „Erledigt“ gibt es nur einzeln. */
function Buendel({ z }: { z: Extract<ListenZeile, { art: "buendel" }> }) {
  const [offen, setOffen] = useState(false);
  const zeile = useRef<HTMLLIElement>(null);
  const id = useId();
  // Ein Sprung auf einen Hinweis darin klappt auf (`ZielMarkierung`).
  useEffect(() => {
    const el = zeile.current;
    const zeigen = () => setOffen(true);
    el?.addEventListener(ZEIGE_ZIEL, zeigen);
    return () => el?.removeEventListener(ZEIGE_ZIEL, zeigen);
  }, []);
  const Icon = SYMBOL[z.anlass] ?? Bell;
  const ungelesen = z.hinweise.filter((h) => !h.gelesen);
  return (
    <li ref={zeile} data-buendel={z.anlass} className={cn("border-b border-rand", offen && "col-span-full")}>
      {/* Der Knopf deckt die ganze Zeile ab; „Als gelesen“ liegt darüber. */}
      <div className="relative flex items-start gap-3 px-4 py-3 sm:px-5">
        <Icon className={cn("mt-0.5 size-4 shrink-0", ungelesen.length > 0 ? "text-akzent" : "text-gedaempft")} aria-hidden />
        <div className="min-w-0 flex-1">
          <button type="button" aria-expanded={offen} aria-controls={id} onClick={() => setOffen((o) => !o)} className={cn("block w-full cursor-pointer text-left text-sm break-words hyphens-auto after:absolute after:inset-0", ungelesen.length > 0 && "font-semibold")}>
            {z.titel}
          </button>
          <p className="mt-0.5 text-xs text-gedaempft">{[z.text, ungelesen.length > 0 && (ungelesen.length === z.hinweise.length ? "alle ungelesen" : `${ungelesen.length} ungelesen`)].filter(Boolean).join(" · ")}</p>
        </div>
        {ungelesen.length > 0 && (
          <div className="relative z-10">
            <GelesenKnopf ids={ungelesen.map((h) => h.id)} name={z.titel} />
          </div>
        )}
        <ChevronDown className={cn("size-4 shrink-0 self-center text-gedaempft transition-transform", offen && "rotate-180")} aria-hidden />
      </div>
      <div id={id} hidden={!offen} className="border-t border-rand bg-flaeche-2/40">
        <ul className={RASTER} aria-label={z.titel}>
          {z.hinweise.map((h) => (
            <Hinweis key={h.id} h={h} ohneSymbol />
          ))}
        </ul>
      </div>
    </li>
  );
}

/** Zeilen einer Gruppe (so viele Spalten, wie in die Karte passen, zeilenweise zu lesen): Sprung zum Ziel (markiert als gelesen), „Als gelesen“ für ungelesene, „Erledigt“ für Aufgaben, „Diesmal nicht kündigen“ für Verträge. */
export function HinweisListe({ zeilen }: { zeilen: ListenZeile[] }) {
  return <ul className={RASTER}>{zeilen.map((z) => (z.art === "einzeln" ? <Hinweis key={z.hinweis.id} h={z.hinweis} /> : <Buendel key={z.schluessel} z={z} />))}</ul>;
}
