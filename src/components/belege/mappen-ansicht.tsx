// Darstellung einer Jahresmappe: Summen, Hinweise und Lücken, dann je Art eine Karte mit den Einträgen.

import { FolderArchive } from "lucide-react";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Meldung } from "@/components/ui/meldung";
import { centText, HINWEIS_STEUER_REPORT } from "@/lib/belege/uebersicht";
import type { Jahresmappe } from "@/lib/belege/typen";
import { cn } from "@/lib/cn";
import { AbrechnungZeile, BuchungZeile, DokumentZeile } from "./mappen-zeile";

function Summen({ m }: { m: Jahresmappe }) {
  const s = m.summen;
  const felder: { titel: string; wert: string; klein?: string; klasse?: string }[] = [
    { titel: "Einnahmen", wert: centText(s.einnahmenCent), klasse: "text-erfolg", klein: `steuerrelevant ${centText(s.steuerrelevantEinnahmenCent)}` },
    { titel: "Ausgaben", wert: centText(s.ausgabenCent), klasse: "text-fehler", klein: `steuerrelevant ${centText(s.steuerrelevantAusgabenCent)}` },
    { titel: "§ 35a Buchungen", wert: centText(s.p35aBetragCent), klein: `Lohnanteil ${centText(s.p35aLohnanteilCent)}` },
    {
      titel: "§ 35a Abrechnungen",
      wert: centText(s.p35aAbrechnungBetragCent),
      klein: `Lohnanteil ${centText(s.p35aAbrechnungLohnanteilCent)}`,
    },
  ];
  return (
    <dl data-testid="mappen-summen" className="grid grid-cols-2 gap-3 rounded-xl border border-rand bg-flaeche p-3 shadow-karte sm:grid-cols-4 sm:gap-4 sm:p-4">
      {felder.map((f) => (
        <div key={f.titel} className="min-w-0">
          <dt className="truncate text-xs font-medium tracking-wide text-gedaempft uppercase">{f.titel}</dt>
          <dd className={cn("mt-0.5 truncate text-base font-semibold tabular-nums sm:text-lg", f.klasse)}>{f.wert}</dd>
          {f.klein && <dd className="truncate text-xs text-gedaempft tabular-nums">{f.klein}</dd>}
        </div>
      ))}
    </dl>
  );
}

export function MappenAnsicht({ m }: { m: Jahresmappe }) {
  const luecken: string[] = [];
  if (m.luecken.ausgabenOhneBeleg > 0) {
    luecken.push(`${m.luecken.ausgabenOhneBeleg} ${m.luecken.ausgabenOhneBeleg === 1 ? "Ausgabe hat" : "Ausgaben haben"} keinen Beleg.`);
  }
  if (m.luecken.dokumenteOhneBelegdatum > 0) {
    luecken.push(
      `${m.luecken.dokumenteOhneBelegdatum} ${m.luecken.dokumenteOhneBelegdatum === 1 ? "Dokument hat" : "Dokumente haben"} kein Belegdatum (eingeordnet nach dem Tag des Hochladens).`,
    );
  }
  return (
    <div className="flex flex-col gap-5">
      <Summen m={m} />
      <p className="text-xs text-gedaempft">
        {m.summen.anzahlBuchungen} Buchungen · {m.summen.anzahlAbrechnungen} Abrechnungen · {m.summen.anzahlDokumente} Dokumente. {HINWEIS_STEUER_REPORT}
      </p>
      {(luecken.length > 0 || m.hinweise.length > 0) && (
        <Meldung ton="hinweis">
          <ul className="flex list-none flex-col gap-1">
            {[...luecken, ...m.hinweise].map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        </Meldung>
      )}
      {m.gruppen.length === 0 && <LeererZustand icon={FolderArchive} titel="Keine Einträge" text="Für diese Auswahl gibt es im Jahr keine Belege." />}
      {m.gruppen.map((g) => (
        <Karte key={g.art} className="min-w-0 overflow-hidden">
          <KarteKopf titel={g.titel} beschreibung={`${g.eintraege.length} ${g.eintraege.length === 1 ? "Eintrag" : "Einträge"}`} />
          <ul className="divide-y divide-rand">
            {g.eintraege.map((e) =>
              e.typ === "buchung" ? (
                <BuchungZeile key={e.id} b={e} />
              ) : e.typ === "abrechnung" ? (
                <AbrechnungZeile key={e.id} a={e} />
              ) : (
                <DokumentZeile key={e.id} d={e} />
              ),
            )}
          </ul>
        </Karte>
      ))}
    </div>
  );
}
