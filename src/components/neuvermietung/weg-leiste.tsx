"use client";

// Schrittleiste der Neuvermietung (Paket „gefuehrt“, Regeln in src/lib/neuvermietung/weg.ts): alle Schritte mit Stand, Grund und je einer Aktion. Am
// Handy steht nur der aktuelle Schritt da, die übrigen klappen auf; am Rechner stehen alle nebeneinander. Jeder Schritt steht genau einmal im Dokument.

import { Check, ChevronDown, Lock } from "lucide-react";
import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { waehleAusAktion } from "@/app/(app)/interessenten/aktionen";
import { legeMietvertragsentwurfAnAktion } from "@/app/(app)/mietvertraege/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { StandwechselHinweis } from "@/components/interessenten/standwechsel";
import { AktionsKnopf } from "@/components/kaufrechner/aktions-knopf";
import { Abzeichen } from "@/components/ui/abzeichen";
import { buttonKlassen, type ButtonVariante } from "@/components/ui/button";
import { Karte } from "@/components/ui/karte";
import { Verweis } from "@/components/ui/verweis";
import { cn } from "@/lib/cn";
import type { Weg, WegAktion, WegSchritt } from "@/lib/neuvermietung/weg";

/** Tippfläche mindestens 40 px hoch, auch für die kleinen Knöpfe der Dialoge; schmal genug, dass die Beschriftung in eine Spalte passt */
const GROSS = "[&_a]:min-h-10 [&_button]:min-h-10 [&_button]:px-2.5 [&_button]:whitespace-nowrap";

function Aktion({ a, variante, abschluss }: { a: WegAktion; variante: ButtonVariante; abschluss: ReactNode }) {
  switch (a.art) {
    case "link":
      return (
        <Link href={a.href} className={buttonKlassen(variante, "klein")}>
          {a.text}
        </Link>
      );
    case "vertrag":
      return <AktionsKnopf aktion={legeMietvertragsentwurfAnAktion} versteckt={{ mietverhaeltnisId: a.mietverhaeltnisId }} text={a.text} laeuftText="Wird angelegt …" variante={variante} />;
    case "auswahl":
      return (
        <FormularDialog
          knopf={a.text}
          knopfVariante={variante}
          titel={`${a.name} auswählen?`}
          aktion={waehleAusAktion}
          felder={[]}
          versteckt={{ id: a.interessentId, baseVersion: String(a.version) }}
          absenden="Stand ändern und weiter"
          rueckmeldung={false}
          vorspann={
            <div className="flex flex-col gap-3">
              <StandwechselHinweis von={a.stand} ziel="AUSGEWAEHLT" />
              <p className="text-gedaempft">Danach öffnet sich die Prüfmaske „Als Mieter übernehmen“. Ein Mietverhältnis entsteht erst, wenn Sie sie absenden; verschickt wird nichts.</p>
            </div>
          }
        />
      );
    case "abschluss":
      return abschluss;
  }
}

function Marke({ s }: { s: WegSchritt }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold tabular-nums [&_svg]:size-3.5",
        s.zustand === "erledigt" ? "border-erfolg bg-erfolg-weich text-erfolg" : s.zustand === "dran" ? "border-akzent bg-akzent text-akzent-text" : "border-rand-stark text-gedaempft",
      )}
    >
      {s.zustand === "erledigt" ? <Check /> : s.zustand === "gesperrt" ? <Lock /> : s.nr}
    </span>
  );
}

const ZUSTAND_TEXT = { erledigt: "erledigt", dran: "jetzt dran", offen: "offen", gesperrt: "gesperrt" } as const;

function Schritt({ s, aktuell, offen, abschluss }: { s: WegSchritt & { zustand: Exclude<WegSchritt["zustand"], "entfaellt"> }; aktuell: boolean; /** am Handy aufgeklappt */ offen: boolean; abschluss: ReactNode }) {
  const erledigt = s.zustand === "erledigt";
  return (
    <li data-schritt={s.id} data-zustand={s.zustand} aria-current={aktuell ? "step" : undefined} className={cn("min-w-0 gap-2.5 rounded-lg p-3 text-sm", aktuell || offen ? "flex" : "hidden lg:flex", aktuell ? "bg-akzent-weich ring-1 ring-akzent/25 ring-inset" : "")}>
      <Marke s={s} />
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <p className="flex min-h-6 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold break-words">{s.titel}</span>
          {s.freiwillig ? <Abzeichen>freiwillig</Abzeichen> : <span className={cn("text-xs", erledigt ? "text-erfolg" : aktuell ? "text-akzent-weich-text" : "text-gedaempft")}>{ZUSTAND_TEXT[s.zustand]}</span>}
        </p>
        <p className="lesebreite break-words text-gedaempft">{s.text}</p>
        {s.punkte.length > 0 && (
          <ul className="flex w-full flex-col items-start">
            {s.punkte.map((p) => (
              <li key={p.text} className="max-w-full">
                {p.href ? (
                  <Verweis href={p.href} className="inline-block py-2.5 lg:py-1">
                    {p.text}
                  </Verweis>
                ) : (
                  <span className="block py-1">{p.text}</span>
                )}
              </li>
            ))}
          </ul>
        )}
        {s.aktion && (
          <div className={cn("mt-1", GROSS)}>
            {erledigt && s.aktion.art === "link" ? (
              <Verweis href={s.aktion.href} className="inline-flex items-center" aria-label={`${s.titel}: ${s.aktion.text}`}>
                {s.aktion.text}
              </Verweis>
            ) : (
              <Aktion a={s.aktion} variante={aktuell && s.zustand !== "gesperrt" ? "primaer" : "sekundaer"} abschluss={abschluss} />
            )}
          </div>
        )}
      </div>
    </li>
  );
}

export function WegLeiste({ weg, abschluss = null }: { weg: Weg; /** Dialog „Als vermietet abschließen“ der Neuvermietung */ abschluss?: ReactNode }) {
  const [offen, setOffen] = useState(false);
  const id = useId();
  const da = weg.schritte.filter((s): s is WegSchritt & { zustand: Exclude<WegSchritt["zustand"], "entfaellt"> } => s.zustand !== "entfaellt");
  const entfaellt = weg.schritte.filter((s) => s.zustand === "entfaellt");
  const jetzt = da.find((s) => s.id === weg.aktuell);
  const uebrige = da.length - (jetzt ? 1 : 0) + entfaellt.length;
  return (
    <Karte className="mb-6 print:hidden" data-testid="weg-leiste">
      <nav aria-labelledby={`${id}-titel`}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 pt-3">
          <h2 id={`${id}-titel`} className="text-base font-semibold tracking-tight">
            Schritte bis zum Einzug
          </h2>
          {jetzt && <p className="text-sm text-gedaempft">{`Schritt ${jetzt.nr} von ${weg.von}`}</p>}
        </div>
        <ol id={`${id}-liste`} className="weg-raster p-2">
          {da.map((s) => (
            <Schritt key={s.id} s={s} aktuell={s.id === weg.aktuell} offen={offen} abschluss={abschluss} />
          ))}
        </ol>
        {entfaellt.length > 0 && (
          <div className={offen ? undefined : "hidden lg:block"}>
            <ul className="border-t border-rand px-5 py-2.5 text-xs text-gedaempft">
              {entfaellt.map((s) => (
                <li key={s.id} data-schritt={s.id} data-zustand="entfaellt">{`${s.titel} entfällt: ${s.text}`}</li>
              ))}
            </ul>
          </div>
        )}
        {uebrige > 0 && (
          <div className="border-t border-rand lg:hidden">
            <button type="button" aria-expanded={offen} aria-controls={`${id}-liste`} onClick={() => setOffen(!offen)} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-b-xl px-5 text-sm font-medium">
              {offen ? "Nur den aktuellen Schritt" : `Alle Schritte (${da.filter((s) => s.zustand === "erledigt").length} von ${weg.von} erledigt)`}
              <ChevronDown className={cn("size-4 shrink-0 text-gedaempft transition-transform", offen && "rotate-180")} aria-hidden />
            </button>
          </div>
        )}
      </nav>
    </Karte>
  );
}
