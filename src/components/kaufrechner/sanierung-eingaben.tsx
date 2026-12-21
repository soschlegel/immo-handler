"use client";

// Eingaben zur Sanierung im Kaufrechner (Paket „kauf3“): „Aus Sanierungsschätzung übernehmen“ (sichtbare Aufstellung),
// mittelfristige Maßnahmen als Option für die Rücklage, Angaben zur 15-Prozent-Grenze.

import { Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatiereCent } from "@/lib/kaufrechner/format";
import { wendeSanierungAn, type Eingaben, type SzenarioNutzung, type UebernahmeAusSchaetzung } from "@/lib/kaufrechner";
import { Zahlfeld } from "./zahlfeld";

function Schalter({ text, hinweis, wert, onWert }: { text: string; hinweis?: string; wert: boolean; onWert: (w: boolean) => void }) {
  return (
    <label className="col-span-full flex items-start gap-2.5 text-sm">
      <input type="checkbox" checked={wert} onChange={(e) => onWert(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-akzent" />
      <span>
        {text}
        {hinweis && <span className="block text-xs text-gedaempft">{hinweis}</span>}
      </span>
    </label>
  );
}

export function SanierungEingaben({
  eingaben,
  setEingaben,
  nutzung,
  uebernahme,
  stichtag,
  nurLesen,
}: {
  eingaben: Eingaben;
  setEingaben: (e: Eingaben) => void;
  nutzung: SzenarioNutzung;
  /** aus „Zustand und Sanierung“ (null: noch keine fälligen Maßnahmen erfasst) */
  uebernahme: UebernahmeAusSchaetzung | null;
  stichtag: string;
  nurLesen: boolean;
}) {
  const san = eingaben.sanierung;
  const setSan = (teil: Partial<Eingaben["sanierung"]>) => setEingaben({ ...eingaben, sanierung: { ...san, ...teil } });
  const vermietet = nutzung === "VERMIETUNG";
  return (
    <fieldset className="rounded-xl border border-rand bg-flaeche p-4 shadow-karte" aria-label="Sanierung">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <legend className="text-sm font-semibold tracking-tight">Sanierung</legend>
        {uebernahme && !nurLesen && (
          <Button variante="sekundaer" groesse="klein" onClick={() => setEingaben(wendeSanierungAn(eingaben, uebernahme, stichtag))}>
            <Wrench aria-hidden />
            Aus Sanierungsschätzung übernehmen
          </Button>
        )}
      </div>
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
        {san.aufstellung.length > 0 && (
          <div className="col-span-full text-sm">
            <p className="text-xs font-medium text-gedaempft">Übernommen{san.uebernommenAm ? ` am ${san.uebernommenAm.split("-").reverse().join(".")}` : ""}:</p>
            <ul className="mt-1 flex flex-col divide-y divide-rand">
              {san.aufstellung.map((z) => (
                <li key={`${z.quelle}-${z.schluessel}`} className="flex justify-between gap-2 py-1">
                  <span className="min-w-0 truncate">
                    {z.bezeichnung}
                    <span className="text-xs text-gedaempft"> → {z.ziel === "investition" ? "Investition" : "sonstige Kosten"}</span>
                  </span>
                  <span className="tabular-nums">{formatiereCent(z.betragCent)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {!uebernahme && san.aufstellung.length === 0 && <p className="col-span-full text-xs text-gedaempft">Unter „Zustand“ Bauteile als fällig erfassen – dann lässt sich die Schätzung hier übernehmen.</p>}
        <Zahlfeld beschriftung="In den nächsten Jahren zu erwarten" art="euro" wert={san.mittelfristigCent} onWert={(v) => setSan({ mittelfristigCent: v ?? 0 })} hinweis="mittelfristige Maßnahmen im Sondereigentum" />
        {(san.gemeinschaftSofortCent > 0 || san.gemeinschaftMittelfristigCent > 0) && (
          <p className="text-xs text-gedaempft">
            Gemeinschaftseigentum (über Rücklage oder Sonderumlage, nicht in der Investition): sofort {formatiereCent(san.gemeinschaftSofortCent)}, mittelfristig {formatiereCent(san.gemeinschaftMittelfristigCent)}.
          </p>
        )}
        <Schalter
          text={vermietet ? "Mittelfristige Maßnahmen in die Rücklage einrechnen" : "Mittelfristige Maßnahmen in die laufenden Kosten einrechnen"}
          hinweis={vermietet ? "über 10 Jahre, als Zuschlag je m² und Jahr" : "über 10 Jahre (120 Monate)"}
          wert={san.mittelfristigInRuecklage}
          onWert={(w) => setSan({ mittelfristigInRuecklage: w })}
        />
        {vermietet && (
          <>
            <Zahlfeld beschriftung="Weitere Instandsetzung Jahr 2 und 3" art="euro" wert={san.weitereDreiJahreCent} onWert={(v) => setSan({ weitereDreiJahreCent: v ?? 0 })} hinweis="zählt zur 15-Prozent-Grenze" />
            <Schalter text="Beträge sind netto (ohne Umsatzsteuer)" hinweis="sonst netto = brutto / 1,19" wert={san.betraegeNetto} onWert={(w) => setSan({ betraegeNetto: w })} />
            <Schalter text="Erhaltungsaufwand im ersten Jahr abziehen" hinweis="nur unter der 15-Prozent-Grenze" wert={san.erhaltungImErstenJahr} onWert={(w) => setSan({ erhaltungImErstenJahr: w })} />
          </>
        )}
      </div>
    </fieldset>
  );
}
