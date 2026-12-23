// Darstellung einer Jahresmappe: Summen, Hinweise und Lücken, dann je Art eine Karte mit den Einträgen.

import { FolderArchive } from "lucide-react";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Meldung } from "@/components/ui/meldung";
import { centText, GERECHNET_TITEL, HINWEIS_STEUER_REPORT } from "@/lib/belege/uebersicht";
import type { Jahresmappe } from "@/lib/belege/typen";
import { cn } from "@/lib/cn";
import { AbrechnungZeile, BuchungZeile, DokumentZeile } from "./mappen-zeile";

function Summen({ m }: { m: Jahresmappe }) {
  const summen = m.summen;
  const felder: { titel: string; wert: string; klein?: string; klasse?: string }[] = [
    { titel: "Einnahmen", wert: centText(summen.einnahmenCent), klasse: "text-erfolg", klein: `steuerrelevant ${centText(summen.steuerrelevantEinnahmenCent)}` },
    { titel: "Ausgaben", wert: centText(summen.ausgabenCent), klasse: "text-fehler", klein: `steuerrelevant ${centText(summen.steuerrelevantAusgabenCent)}` },
    { titel: "§ 35a Buchungen", wert: centText(summen.p35aBetragCent), klein: `Lohnanteil ${centText(summen.p35aLohnanteilCent)}` },
    {
      titel: "§ 35a Abrechnungen",
      wert: centText(summen.p35aAbrechnungBetragCent),
      klein: `Lohnanteil ${centText(summen.p35aAbrechnungLohnanteilCent)}`,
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
      `${m.luecken.dokumenteOhneBelegdatum} ${m.luecken.dokumenteOhneBelegdatum === 1 ? "Dokument hat" : "Dokumente haben"} kein Belegdatum (eingeordnet nach Buchung oder Tag des Hochladens).`,
    );
  }
  if (m.luecken.belegeOhneZahlung) {
    luecken.push(
      `${m.luecken.belegeOhneZahlung} ${m.luecken.belegeOhneZahlung === 1 ? "Beleg hat" : "Belege haben"} keine erfasste Zahlung (Rechnungen, Abrechnungen mit Nachzahlung oder Guthaben).`,
    );
  }
  // Paket „eigentuemer“: Orte ohne zugeordnete Eigentümer zählen bei niemandem
  const ohneEigentuemer = m.ohneEigentuemer?.length ? [`Ohne zugeordnete Eigentümer (bei niemandem gezählt): ${m.ohneEigentuemer.join(", ")}.`] : [];
  return (
    <div className="flex flex-col gap-5">
      <Summen m={m} />
      <p className="lesebreite text-xs text-gedaempft">
        {m.summen.anzahlBuchungen} Buchungen · {m.summen.anzahlAbrechnungen} Abrechnungen · {m.summen.anzahlDokumente} Dokumente.{" "}
        {m.eigentuemer
          ? `Einträge mit vollem Betrag, Summen mit dem Anteil von ${m.eigentuemer.name} am jeweiligen Ort.`
          : HINWEIS_STEUER_REPORT}
      </p>
      {(luecken.length > 0 || m.hinweise.length > 0 || ohneEigentuemer.length > 0) && (
        <Meldung ton="hinweis">
          <ul className="flex list-none flex-col gap-1">
            {[...luecken, ...m.hinweise, ...ohneEigentuemer].map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        </Meldung>
      )}
      {m.gruppen.length === 0 && <LeererZustand icon={FolderArchive} titel="Keine Einträge" text="Für diese Auswahl gibt es im Jahr keine Belege." />}
      {m.gruppen.map((g) => (
        <Karte key={g.art} className="min-w-0 overflow-hidden">
          <KarteKopf titel={g.titel} beschreibung={`${g.eintraege.length} ${g.eintraege.length === 1 ? "Eintrag" : "Einträge"}`} />
          <ul className="@container divide-y divide-rand">
            {g.eintraege.map((e) =>
              e.typ === "buchung" ? (
                <BuchungZeile key={e.id} b={e} sicht={m.sicht} />
              ) : e.typ === "abrechnung" ? (
                <AbrechnungZeile key={e.id} a={e} sicht={m.sicht} jahr={m.jahr} />
              ) : (
                <DokumentZeile key={e.id} d={e} />
              ),
            )}
          </ul>
        </Karte>
      ))}
      {/* Paket „steuer“: AfA und verteilte Teile als eigene Zeilen ohne Beleg (nur Sicht „steuerlich“) */}
      {m.gerechnet.length > 0 && (
        <Karte className="min-w-0 overflow-hidden" data-testid="mappe-gerechnet">
          <KarteKopf
            titel={GERECHNET_TITEL}
            beschreibung="Abschreibung und Teile verteilter Erhaltungsaufwendungen – gerechnet, kein Beleg; nicht in den Summen oben. Überschlag, keine Steuerberatung."
          />
          <ul className="divide-y divide-rand">
            {m.gerechnet.map((z) => (
              <li key={z.id} className="flex items-baseline justify-between gap-3 px-4 py-2.5 text-sm">
                <div className="min-w-0">
                  <span className="font-medium">{z.titel}</span>
                  <span className="block text-xs text-gedaempft">{z.ort.titel}</span>
                  <span className="block text-xs text-gedaempft">{z.vermerk}</span>
                </div>
                <span className="shrink-0 tabular-nums">{centText(z.cent)}</span>
              </li>
            ))}
          </ul>
        </Karte>
      )}
    </div>
  );
}
