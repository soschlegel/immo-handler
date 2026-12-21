// Ergebnisgruppen des Pakets „kauf3“ im Kaufrechner: 15-Prozent-Grenze (gut sichtbar, mit Ampel) und „Mit diesem
// Kauf“ (Bestand heute gegenüber mit Kauf). Reine Darstellung, rechnet nicht.

import { formatiereCent, formatiereFaktor } from "@/lib/kaufrechner/format";
import { anschaffungsnahText, type Anschaffungsnah, type BestandWirkung, type Ergebnis } from "@/lib/kaufrechner";
import { cn } from "@/lib/cn";
import { Gruppe, Wert } from "./ergebnis-bausteine";

const AMPEL = { gruen: "bg-erfolg", gelb: "bg-warnung", rot: "bg-fehler" } as const;
const AMPEL_TEXT = { gruen: "unter der Grenze", gelb: "knapp unter der Grenze", rot: "über der Grenze" } as const;

export function GrenzeGruppe({ a, ergebnis, annahme }: { a: Anschaffungsnah; ergebnis: Ergebnis; annahme: string }) {
  const v = ergebnis.vermietung;
  return (
    <Gruppe titel="15-Prozent-Grenze (anschaffungsnahe Kosten)" annahme={annahme} className={cn(a.ampel === "rot" ? "border-fehler/50" : a.ampel === "gelb" ? "border-warnung/50" : "border-erfolg/40")}>
      <div className="flex items-start gap-2 py-2" role="status">
        <span aria-hidden className={cn("mt-1 size-3 shrink-0 rounded-full", AMPEL[a.ampel])} />
        <p className="text-sm">
          <span className="font-semibold">{AMPEL_TEXT[a.ampel]}</span> – {anschaffungsnahText(a)}
        </p>
      </div>
      <Wert name="Grenze (15 % der Gebäudekosten, netto)" wert={formatiereCent(a.grenzeCent)} stark erklaerung={`Gebäudeanteil von Kaufpreis + Nebenkosten: ${formatiereCent(a.anschaffungskostenGebaeudeCent)}`} />
      <Wert name="Geplant in den ersten drei Jahren" wert={formatiereCent(a.geplantNettoCent)} erklaerung={a.betraegeNetto ? "netto wie eingegeben" : `netto aus ${formatiereCent(a.geplantCent)} brutto`} />
      <Wert
        name={a.abstandNettoCent >= 0 ? "Spielraum bis zur Grenze" : "Über der Grenze um"}
        wert={formatiereCent(Math.abs(a.abstandNettoCent))}
        ton={a.abstandNettoCent >= 0 ? "gut" : "schlecht"}
        erklaerung={a.betraegeNetto ? "netto" : `netto, brutto etwa ${formatiereCent(Math.abs(a.abstandCent))}`}
      />
      {v && v.erhaltungJahr1Cent > 0 && <Wert name="Im 1. Jahr als Erhaltungsaufwand abgezogen" wert={formatiereCent(v.erhaltungJahr1Cent)} />}
      {v && v.investitionAnschaffungsnah && <Wert name="Investition in der Abschreibung" wert={formatiereCent(ergebnis.kosten.investitionCent)} />}
      {v && v.ruecklageZuschlagQmJahrCent > 0 && <Wert name="Zuschlag zur Rücklage je m² und Jahr" wert={formatiereCent(v.ruecklageZuschlagQmJahrCent)} erklaerung="mittelfristige Maßnahmen über 10 Jahre" />}
    </Gruppe>
  );
}

export function BestandGruppe({ w }: { w: BestandWirkung }) {
  const zeile = (name: string, heute: string, mit: string, ton?: "gut" | "schlecht") => (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-x-3 py-1.5">
      <dt className="text-gedaempft">{name}</dt>
      <dd className="text-right tabular-nums">{heute}</dd>
      <dd className={cn("text-right font-semibold tabular-nums", ton === "gut" && "text-erfolg", ton === "schlecht" && "text-fehler")}>{mit}</dd>
    </div>
  );
  return (
    <Gruppe titel="Mit diesem Kauf" annahme={w.annahme} className="xl:col-span-2">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-3 pb-1 text-xs text-gedaempft">
        <span />
        <span className="text-right">Bestand heute</span>
        <span className="text-right">mit Kauf</span>
      </div>
      {zeile("Kaltmiete im Monat", formatiereCent(w.heute.kaltmieteMonatCent), formatiereCent(w.mitKauf.kaltmieteMonatCent))}
      {zeile("Darlehensraten im Monat", formatiereCent(w.heute.rateMonatCent), formatiereCent(w.mitKauf.rateMonatCent))}
      {zeile(
        "Überschuss vor Steuern im Monat",
        formatiereCent(w.heute.ueberschussMonatCent),
        formatiereCent(w.mitKauf.ueberschussMonatCent),
        w.mitKauf.ueberschussMonatCent >= 0 ? "gut" : "schlecht",
      )}
      {zeile("Verschuldung", formatiereCent(w.heute.schuldenCent), formatiereCent(w.mitKauf.schuldenCent))}
      {zeile("Schulden / Jahreskaltmiete", formatiereFaktor(w.heute.schuldenFaktorHundertstel), formatiereFaktor(w.mitKauf.schuldenFaktorHundertstel))}
    </Gruppe>
  );
}
