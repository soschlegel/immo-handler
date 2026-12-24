import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setzeKilometersatzAktion } from "@/app/(app)/finanzen/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { AKTIONS_ZELLE, KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { heute } from "@/lib/datum";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import { HINWEIS_KILOMETERSATZ } from "@/lib/fahrten/kilometersatz";
import { centZuEingabe, euroText } from "@/lib/geld";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten } from "@/server/access/regeln";
import { istEingeschraenkt } from "@/server/access/sicht";
import { listeKilometersaetze } from "@/server/dienste/kilometersatz";

export const metadata: Metadata = { title: "Steuer · Einstellungen" };

/** Bereich „Steuer“ (Paket „steuer2“, nur ADMIN): Kilometersatz je Jahr für „Anfahrt erfassen“. */
export default async function SteuerEinstellungen() {
  const akteur = await akteurFuerSeite();
  if (!darfVerwalten(akteur) || istEingeschraenkt(akteur)) notFound();
  const { stand, jahre, bekanntBis } = await listeKilometersaetze(akteur, heute().getUTCFullYear());
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-base font-semibold tracking-tight">Kilometersatz je Jahr</h2>
        <p className="mt-0.5 max-w-3xl text-sm text-gedaempft">
          Für „Anfahrt erfassen“ an der Einheit, je gefahrenem Kilometer. Mitgeliefert sind 0,30 € für Kraftwagen (§ 5 Abs. 2 Bundesreisekostengesetz, Stand {stand}). Ein eigener Satz gilt für neue Anfahrten; schon gebuchte ändern sich nicht. {HINWEIS_KILOMETERSATZ}
        </p>
        <p className="mt-2 max-w-3xl text-sm" data-testid="satz-bekannt-bis">
          Sätze sind bis {bekanntBis} hinterlegt. Ab {bekanntBis + 1} übernimmt die App den Satz aus {bekanntBis} und weist beim Erfassen darauf hin, bis Sie hier einen eintragen.
        </p>
      </div>
      <Tabelle karten>
        <TabellenKopf>
          <Zeile>
            <KopfZelle>Jahr</KopfZelle>
            <KopfZelle rechts className={spalte("kilometersaetze", "mitgeliefert")}>Mitgeliefert</KopfZelle>
            <KopfZelle rechts>Wirksam</KopfZelle>
            <KopfZelle className="w-0">
              <span className="sr-only">Aktionen</span>
            </KopfZelle>
          </Zeile>
        </TabellenKopf>
        <TabellenRumpf>
          {jahre.map((j) => (
            <Zeile key={j.jahr}>
              <Zelle className="font-medium">
                {j.jahr}
                <span className={`${stattSpalte("kilometersaetze", "mitgeliefert")} block text-xs font-normal text-gedaempft`}>
                  mitgeliefert {j.mitgeliefertCent === null ? "–" : euroText(j.mitgeliefertCent)}
                </span>
              </Zelle>
              <Zelle rechts className={spalte("kilometersaetze", "mitgeliefert")}>{j.mitgeliefertCent === null ? "–" : euroText(j.mitgeliefertCent)}</Zelle>
              <Zelle rechts>
                {j.eigenerCent !== null && <Abzeichen ton="akzent">eingetragen</Abzeichen>}
                {j.wirksam?.uebernommen && <Abzeichen ton="warnung">aus {j.wirksam.ausJahr} übernommen</Abzeichen>} {j.wirksam ? euroText(j.wirksam.cent) : "fehlt – bitte eintragen"}
              </Zelle>
              <Zelle className={AKTIONS_ZELLE}>
                <FormularDialog
                  knopf={`Satz ${j.jahr} anpassen`}
                  knopfVariante="geist"
                  icon="stift"
                  nurIcon
                  titel={`Kilometersatz ${j.jahr}`}
                  beschreibung="Euro je gefahrenem Kilometer. Leer lassen setzt auf den mitgelieferten bzw. den aus dem Vorjahr übernommenen Satz zurück."
                  aktion={setzeKilometersatzAktion}
                  felder={[{ name: "satz", beschriftung: "Satz je Kilometer (€)", typ: "euro", platzhalter: "0,30" }]}
                  werte={{ satz: centZuEingabe(j.eigenerCent) }}
                  versteckt={{ jahr: String(j.jahr) }}
                />
              </Zelle>
            </Zeile>
          ))}
        </TabellenRumpf>
      </Tabelle>
    </section>
  );
}
