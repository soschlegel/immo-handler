import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { ErgebnisRechnung } from "@/components/abrechnungen/ergebnis-rechnung";
import { ergebnisText, prozentZuEingabe } from "@/components/abrechnungen/felder";
import { MeineDokumente } from "@/components/mieter/mieter-listen";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Klapptext } from "@/components/ui/klapptext";
import { MieterSeitenkopf as Seitenkopf } from "@/components/ui/mieter-seitenkopf";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { Verweis } from "@/components/ui/verweis";
import { formatiereDatum } from "@/lib/datum";
import { formatiereEuro } from "@/lib/geld";
import { mieterFuerSeite } from "@/server/access/akteur";
import { oder404 } from "@/server/aktion";
import { holeMeineAbrechnung } from "@/server/dienste/mieterportal";

export const metadata: Metadata = { title: "Nebenkostenabrechnung" };

/** „48,00 € (40 % von 120,00 €)“ */
function co2Text(a: { co2AnteilVermieterCent: number | null; co2AnteilVermieterProzent: { toString(): string } | null; co2KostenCent: number | null }) {
  const zusatz = [
    a.co2AnteilVermieterProzent !== null ? `${prozentZuEingabe(a.co2AnteilVermieterProzent)} %` : null,
    a.co2KostenCent !== null ? `von ${formatiereEuro(a.co2KostenCent)}` : null,
  ].filter(Boolean);
  return `${formatiereEuro(a.co2AnteilVermieterCent)}${zusatz.length > 0 ? ` (${zusatz.join(" ")})` : ""}`;
}

export default async function MeineAbrechnungSeite({ params }: PageProps<"/mein/[mv]/abrechnungen/[id]">) {
  const { mv, id } = await params;
  const akteur = await mieterFuerSeite();
  const a = await oder404(holeMeineAbrechnung(akteur, mv, id));
  return (
    <>
      <Seitenkopf
        vorzeile={
          <Verweis imText symbol={ArrowLeft} href={`/mein/${mv}?reiter=abrechnungen`}>Abrechnungen</Verweis>
        }
        titel={`Nebenkostenabrechnung ${a.jahr}`}
        beschreibung={`Zeitraum ${formatiereDatum(a.zeitraumVon)} – ${formatiereDatum(a.zeitraumBis)}`}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Karte className="self-start">
          <KarteKopf titel="Summen" />
          <KarteInhalt className="space-y-5">
            <Datenliste
                schlicht
              eintraege={[
                { titel: "Gesamtkosten", wert: formatiereEuro(a.gesamtCent) },
                { titel: "Davon umlagefähig", wert: formatiereEuro(a.umlagefaehigCent) },
                { titel: "Nicht umlagefähig", wert: formatiereEuro(a.nichtUmlagefaehigCent) },
                { titel: "Ihre Vorauszahlungen", wert: formatiereEuro(a.vorauszahlungenCent) },
                ...(a.co2AnteilVermieterCent !== null
                  ? [
                      {
                        titel: "Anteil Vermieter an den CO2-Kosten",
                        wert: co2Text(a),
                        breit: true,
                      },
                    ]
                  : []),
                { titel: "Ergebnis", wert: <strong>{ergebnisText(a.ergebnisCent)}</strong>, breit: true },
              ]}
            />
            <ErgebnisRechnung
              umlagefaehigCent={a.umlagefaehigCent}
              co2AnteilVermieterCent={a.co2AnteilVermieterCent}
              vorauszahlungenCent={a.vorauszahlungenCent}
              ergebnisCent={a.ergebnisCent}
            />
          </KarteInhalt>
        </Karte>
        <section aria-label="Posten" className="min-w-0">
          <h2 className="mb-3 text-base font-semibold tracking-tight">Posten</h2>
          {a.posten.length === 0 ? (
            <p className="text-sm text-gedaempft">Keine Einzelposten erfasst.</p>
          ) : (
            <Tabelle>
              <TabellenKopf>
                <tr>
                  <KopfZelle>Posten</KopfZelle>
                  <KopfZelle className="hidden sm:table-cell">Schlüssel</KopfZelle>
                  <KopfZelle rechts>Betrag</KopfZelle>
                </tr>
              </TabellenKopf>
              <TabellenRumpf>
                {a.posten.map((p) => (
                  <Zeile key={p.id}>
                    <Zelle className="align-top">
                      <Klapptext text={p.bezeichnung} />
                      {!p.umlagefaehig && <span className="block text-xs text-gedaempft">nicht umlagefähig</span>}
                      {p.schluessel && <span className="block text-xs text-gedaempft sm:hidden">{p.schluessel}</span>}
                    </Zelle>
                    <Zelle className="hidden text-gedaempft sm:table-cell">{p.schluessel ?? "–"}</Zelle>
                    <Zelle rechts className="tabular-nums whitespace-nowrap">
                      {formatiereEuro(p.betragCent)}
                    </Zelle>
                  </Zeile>
                ))}
              </TabellenRumpf>
            </Tabelle>
          )}
        </section>
        {a.dokumente.length > 0 && (
          <section aria-label="Dokumente" className="min-w-0 lg:col-span-2">
            <h2 className="mb-3 text-base font-semibold tracking-tight">Dokumente</h2>
            <MeineDokumente dokumente={a.dokumente} />
          </section>
        )}
      </div>
    </>
  );
}
