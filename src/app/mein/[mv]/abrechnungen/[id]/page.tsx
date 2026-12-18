import type { Metadata } from "next";
import Link from "next/link";
import { ergebnisText } from "@/components/abrechnungen/felder";
import { MeineDokumente } from "@/components/mieter/mieter-listen";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { formatiereDatum } from "@/lib/datum";
import { formatiereEuro } from "@/lib/geld";
import { mieterFuerSeite } from "@/server/access/akteur";
import { oder404 } from "@/server/aktion";
import { holeMeineAbrechnung } from "@/server/dienste/mieterportal";

export const metadata: Metadata = { title: "Nebenkostenabrechnung" };

export default async function MeineAbrechnungSeite({ params }: PageProps<"/mein/[mv]/abrechnungen/[id]">) {
  const { mv, id } = await params;
  const akteur = await mieterFuerSeite();
  const a = await oder404(holeMeineAbrechnung(akteur, mv, id));
  return (
    <>
      <Seitenkopf
        vorzeile={
          <Link href={`/mein/${mv}?reiter=abrechnungen`} className="hover:text-akzent">
            ← Abrechnungen
          </Link>
        }
        titel={`Nebenkostenabrechnung ${a.jahr}`}
        beschreibung={`Zeitraum ${formatiereDatum(a.zeitraumVon)} – ${formatiereDatum(a.zeitraumBis)}`}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Karte className="self-start">
          <KarteKopf titel="Summen" />
          <KarteInhalt>
            <Datenliste
              eintraege={[
                { titel: "Gesamtkosten", wert: formatiereEuro(a.gesamtCent) },
                { titel: "Davon umlagefähig", wert: formatiereEuro(a.umlagefaehigCent) },
                { titel: "Nicht umlagefähig", wert: formatiereEuro(a.nichtUmlagefaehigCent) },
                { titel: "Ihre Vorauszahlungen", wert: formatiereEuro(a.vorauszahlungenCent) },
                { titel: "Ergebnis", wert: <strong>{ergebnisText(a.ergebnisCent)}</strong>, breit: true },
              ]}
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
                    <Zelle>
                      {p.bezeichnung}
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
