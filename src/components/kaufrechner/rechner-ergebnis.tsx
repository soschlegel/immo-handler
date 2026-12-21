"use client";

// Ergebnis des Kaufrechners (rechnet im Browser mit, siehe `rechner.tsx`). Je Gruppe ein Satz „So gerechnet: …“;
// oben der Hinweis, dass es eine Überschlagsrechnung ist.

import { AlertTriangle } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Meldung } from "@/components/ui/meldung";
import { cn } from "@/lib/cn";
import type { Ergebnis, Umkehr } from "@/lib/kaufrechner";
import { formatiereCent, formatiereFaktor, formatiereLaufzeit, formatiereMonat, formatiereProzent } from "@/lib/kaufrechner/format";
import { Stresstest } from "./stresstest";
import { Tilgungsplan } from "./tilgungsplan";

export function Gruppe({ titel, annahme, children, className }: { titel: string; annahme?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-xl border border-rand bg-flaeche p-4 shadow-karte", className)} aria-label={titel}>
      <h3 className="mb-3 text-sm font-semibold tracking-tight">{titel}</h3>
      <dl className="flex flex-col divide-y divide-rand text-sm">{children}</dl>
      {annahme && <p className="mt-3 text-xs text-gedaempft">So gerechnet: {annahme}</p>}
    </section>
  );
}

export function Wert({ name, wert, stark, ton, erklaerung }: { name: ReactNode; wert: ReactNode; stark?: boolean; ton?: "gut" | "schlecht"; erklaerung?: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-1.5">
      <dt className="text-gedaempft">
        {name}
        {erklaerung && <span className="block text-xs">{erklaerung}</span>}
      </dt>
      <dd className={cn("ml-auto text-right tabular-nums", stark && "text-base font-semibold", ton === "gut" && "text-erfolg", ton === "schlecht" && "text-fehler")}>{wert}</dd>
    </div>
  );
}

const vorzeichen = (cent: number) => (cent > 0 ? "gut" : cent < 0 ? "schlecht" : undefined);

function umkehrText(u: Umkehr, nachher = ""): string {
  if (u.status === "ok") return `${formatiereCent(u.wertCent)}${nachher}`;
  if (u.status === "unbegrenzt") return `über ${formatiereCent(u.grenzeCent)}`;
  return "nicht erreichbar";
}

export function RechnerErgebnis({ ergebnis, onDarlehenAnpassen }: { ergebnis: Ergebnis; onDarlehenAnpassen?: () => void }) {
  const { kosten: k, finanzierung: f, vermietung: v, umkehr: u, eigennutzung: e, annahmen } = ergebnis;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Meldung ton="hinweis">Überschlagsrechnung mit Ihren Annahmen – keine Steuer- oder Finanzberatung.</Meldung>

      {k.differenzCent !== 0 && (
        <div role="alert" className="flex flex-col gap-2 rounded-xl border border-warnung/40 bg-warnung-weich p-4 text-sm text-warnung sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 font-medium">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {k.differenzCent < 0
              ? `Finanzierungslücke: Es fehlen ${formatiereCent(-k.differenzCent)} (Eigenkapital + Darlehen < Gesamtkosten).`
              : `Überdeckung: ${formatiereCent(k.differenzCent)} mehr als die Gesamtkosten.`}
          </p>
          {onDarlehenAnpassen && (
            <Button variante="sekundaer" groesse="klein" onClick={onDarlehenAnpassen}>
              Darlehen 1 anpassen
            </Button>
          )}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <Gruppe titel="Kosten" annahme={annahmen.kosten}>
          <Wert name="Kaufpreis" wert={formatiereCent(k.kaufpreisCent)} />
          <Wert name={`Grunderwerbsteuer (${formatiereProzent(k.nebenkosten.grunderwerbsteuerBp)})`} wert={formatiereCent(k.nebenkosten.grunderwerbsteuerCent)} />
          <Wert name="Notar und Grundbuch" wert={formatiereCent(k.nebenkosten.notarGrundbuchCent)} />
          {k.nebenkosten.maklerCent > 0 && <Wert name="Makler" wert={formatiereCent(k.nebenkosten.maklerCent)} />}
          {k.nebenkosten.sonstigeCent > 0 && <Wert name="Sonstige" wert={formatiereCent(k.nebenkosten.sonstigeCent)} />}
          {k.investitionCent > 0 && <Wert name="Renovierung / Investition" wert={formatiereCent(k.investitionCent)} />}
          <Wert name="Gesamtkosten" wert={formatiereCent(k.gesamtCent)} stark />
          <Wert name="Eigenkapitalquote" wert={formatiereProzent(k.eigenkapitalquoteBp)} />
          <Wert name="Darlehen gesamt" wert={formatiereCent(k.darlehenSummeCent)} />
        </Gruppe>

        <Gruppe titel="Finanzierung" annahme={annahmen.finanzierung}>
          <Wert name="Monatsrate gesamt" wert={formatiereCent(f.rateGesamtCent)} stark />
          {f.darlehen.some((d) => d.anlaufRateCent > 0) && <Wert name="Rate in der tilgungsfreien Zeit" wert={formatiereCent(f.darlehen.reduce((s, d) => s + d.anlaufRateCent, 0))} />}
          <Wert name="Schuldenfrei" wert={formatiereLaufzeit(f.laufzeit)} stark ton={f.laufzeit.status === "getilgt" ? undefined : "schlecht"} />
          <Wert name="Zinsen über die Laufzeit" wert={formatiereCent(f.zinsenGesamtCent)} />
          {f.darlehen.map((d) => (
            <Wert key={d.index} name={`Restschuld ${d.name} Ende Zinsbindung (${formatiereMonat(d.zinsbindungEnde)})`} wert={formatiereCent(d.restschuldZinsbindungCent)} />
          ))}
        </Gruppe>

        {v && (
          <Gruppe titel="Vermietung" annahme={annahmen.vermietung}>
            <Wert name="Kaufpreisfaktor" wert={formatiereFaktor(v.kaufpreisfaktorHundertstel)} />
            <Wert name="Bruttomietrendite" wert={formatiereProzent(v.bruttoRenditeBp)} />
            <Wert name="Nettomietrendite" wert={formatiereProzent(v.nettoRenditeBp)} erklaerung="nach Kosten und Rücklage, auf die Gesamtkosten" />
            <Wert name="Überschuss vor Steuern im Monat" wert={formatiereCent(v.ueberschussVorSteuernMonatCent)} ton={vorzeichen(v.ueberschussVorSteuernMonatCent)} />
            <Wert name="Steuerliches Ergebnis im 1. Jahr" wert={formatiereCent(v.steuerErgebnisJahr1Cent)} erklaerung={`Miete − Zinsen − AfA ${formatiereProzent(v.afaBp)} (${formatiereCent(v.afaJahrCent)}) − Kosten`} />
            <Wert name="Steuerwirkung im Jahr" wert={formatiereCent(v.steuerwirkungJahrCent)} erklaerung={v.steuerwirkungJahrCent >= 0 ? "Ersparnis" : "Mehrsteuer"} />
            <Wert name="Überschuss nach Steuern im Monat" wert={formatiereCent(v.ueberschussNachSteuernMonatCent)} stark ton={vorzeichen(v.ueberschussNachSteuernMonatCent)} />
            <Wert name="Eigenkapitalrendite im 1. Jahr" wert={formatiereProzent(v.eigenkapitalRenditeBp)} erklaerung="(Überschuss nach Steuern + Tilgung) / Eigenkapital" />
          </Gruppe>
        )}

        {u && (
          <Gruppe titel="Umkehrfragen" annahme={annahmen.umkehr} className="border-akzent/40">
            <Wert name="Nötige Kaltmiete (nach Steuern ± 0)" wert={umkehrText(u.noetigeMieteNachSteuern, " im Monat")} stark />
            <Wert name="Nötige Kaltmiete (vor Steuern ± 0)" wert={umkehrText(u.noetigeMieteVorSteuern, " im Monat")} />
            <Wert name="Höchster Kaufpreis (nach Steuern ± 0)" wert={umkehrText(u.hoechsterKaufpreisNachSteuern)} stark />
            <Wert name="Höchster Kaufpreis (vor Steuern ± 0)" wert={umkehrText(u.hoechsterKaufpreisVorSteuern)} />
          </Gruppe>
        )}

        {e && (
          <Gruppe titel="Eigennutzung" annahme={annahmen.eigennutzung}>
            <Wert name="Monatliche Belastung" wert={formatiereCent(e.belastungMonatCent)} stark erklaerung="Rate im 1. Jahr + laufende Kosten" />
            <Wert name="Bisherige Kaltmiete" wert={formatiereCent(e.ersparteMieteMonatCent)} />
            <Wert name="Mehr als bisher im Monat" wert={formatiereCent(e.mehrbelastungMonatCent)} ton={e.mehrbelastungMonatCent > 0 ? "schlecht" : "gut"} />
            <Wert name="Schuldenfrei" wert={formatiereLaufzeit(f.laufzeit)} />
            <Wert name="Getilgt nach 10 Jahren" wert={formatiereCent(e.getilgt10JahreCent)} />
            <Wert name="Getilgt nach 20 Jahren" wert={formatiereCent(e.getilgt20JahreCent)} />
          </Gruppe>
        )}
      </div>

      <Stresstest varianten={ergebnis.stresstest} annahme={annahmen.stresstest} />
      <Tilgungsplan ergebnis={ergebnis} />

      {ergebnis.hinweise.length > 0 && (
        <ul className="flex list-disc flex-col gap-1 pl-5 text-xs text-gedaempft">
          {ergebnis.hinweise.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
