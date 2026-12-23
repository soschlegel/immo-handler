// Reiter „Überblick“ und „Kauf“ der Einheit (Paket „navigation“: ohne Reiter „Kauf“ steht die Kaufkarte im Überblick).

import Link from "next/link";
import { EigentumKarte } from "@/components/eigentuemer/eigentum-karte";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { MieteImVergleichKarte } from "@/components/kaufrechner/vergleichsmiete-karten";
import { einheitFelder, KAUF_FELDER } from "@/components/stammdaten/felder";
import { dezimal, kaufWerte, wohnungWerte } from "@/components/stammdaten/werte";
import { zeitraumText } from "@/components/stammdaten/zeitstrahl";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { VertraegeAmOrt } from "@/components/vertraege/vertraege-am-ort";
import { formatiereDatum } from "@/lib/datum";
import { formatiereEuro } from "@/lib/geld";
import { istEinheitArt, nutzungAm } from "@/lib/nutzung";
import { aktuelles } from "@/lib/zeitraum";
import { listeDokumenteGefiltert } from "@/server/dienste/dokumente";
import { holeMieteImVergleich } from "@/server/dienste/vergleichsmiete";
import { aendereWohnungAktion } from "../aktionen";
import { einheitSatzanfang, wasText, type ReiterAngaben } from "./einheit";
import { MietverhaeltnisAnlegen, SelbstnutzungEintragen } from "./reiter-nutzung";

export async function ReiterUeberblick({ akteur, w, rechte, heute }: ReiterAngaben) {
  const schreiben = rechte.schreiben;
  const was = wasText(w);
  const stellplatz = w.art === "STELLPLATZ";
  const aktuell = aktuelles(w.mietverhaeltnisse, heute);
  const selbstAktuell = nutzungAm(w.mietverhaeltnisse, w.selbstnutzungen, heute) === "selbst" ? aktuelles(w.selbstnutzungen, heute) : null;
  // Paket „kauf2“: Miete im Vergleich zur ortsüblichen Vergleichsmiete (nur einfache Werte an die Karte).
  const [mieteVergleich, mietspiegelListe] = stellplatz
    ? [null, null]
    : await Promise.all([
        holeMieteImVergleich(akteur, w.id),
        listeDokumenteGefiltert(akteur, { ort: { art: "wohnung", id: w.id }, kategorie: "MIETSPIEGEL" }),
      ]);
  const mietspiegelDoks = mietspiegelListe?.eintraege.map((d) => ({ id: d.id, titel: d.titel })) ?? [];

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Karte className="self-start">
        <KarteKopf
          titel="Stammdaten"
          aktionen={
            schreiben && (
              <FormularDialog
                knopf="Bearbeiten"
                icon="stift"
                titel={`${was} bearbeiten`}
                aktion={aendereWohnungAktion}
                felder={einheitFelder(w.wohnobjekt.weg)}
                werte={wohnungWerte(w)}
                versteckt={{ id: w.id, baseVersion: String(w.version) }}
              />
            )
          }
        />
        <KarteInhalt>
          <Datenliste
            eintraege={[
              { titel: "Art", wert: istEinheitArt(w.art) && w.art === "STELLPLATZ" ? "Stellplatz / Garage" : was },
              { titel: "Lage", wert: w.lage },
              // Bestehende Angaben bleiben sichtbar, auch wenn sie zur Art oder zum Wohnobjekt nicht mehr passen.
              ...(stellplatz && !w.wohnflaecheQm ? [] : [{ titel: "Wohnfläche", wert: w.wohnflaecheQm && `${dezimal(w.wohnflaecheQm)} m²` }]),
              ...(stellplatz && !w.zimmer ? [] : [{ titel: "Zimmer", wert: w.zimmer && dezimal(w.zimmer) }]),
              ...(w.art === "HAUS" || w.grundstuecksflaecheQm
                ? [{ titel: "Grundstücksfläche", wert: w.grundstuecksflaecheQm && `${dezimal(w.grundstuecksflaecheQm)} m²` }]
                : []),
              ...(w.wohnobjekt.weg || w.wegNummer ? [{ titel: "Nummer laut Teilungserklärung", wert: w.wegNummer }] : []),
              ...(w.wohnobjekt.weg || w.miteigentumsanteil ? [{ titel: "Miteigentumsanteil", wert: w.miteigentumsanteil }] : []),
              { titel: "Notiz", wert: w.notiz, aufklappbar: true },
            ]}
          />
        </KarteInhalt>
      </Karte>
      <Karte className="self-start">
        <KarteKopf titel="Nutzung heute" />
        <KarteInhalt>
          {aktuell ? (
            <Datenliste
              eintraege={[
                {
                  titel: "Mieter",
                  wert: (
                    <Link href={`/mietverhaeltnisse/${aktuell.id}`} className="text-akzent underline-offset-4 hover:underline">
                      {aktuell.mieter.map((m) => m.name).join(", ")}
                    </Link>
                  ),
                  breit: true,
                },
                { titel: "Zeitraum", wert: zeitraumText(aktuell.beginn, aktuell.ende) },
                { titel: "Kaltmiete", wert: formatiereEuro(aktuell.kaltmieteCent) },
              ]}
            />
          ) : selbstAktuell ? (
            <p className="text-sm">
              <span className="font-medium">Selbst genutzt</span> {zeitraumText(selbstAktuell.beginn, selbstAktuell.ende)}.
              <span className="mt-1 block text-gedaempft">
                Ausgaben dieses Zeitraums zählen nicht zum Steuer-Report für Vermietung.
              </span>
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-gedaempft">{einheitSatzanfang(w)} zurzeit weder vermietet noch selbst genutzt.</p>
              {/* Paket „schnell“: der nächste Schritt als Knopf */}
              {schreiben && (
                <div className="flex flex-wrap items-center gap-2">
                  <MietverhaeltnisAnlegen w={w} knopf="Jetzt vermieten" primaer />
                  <SelbstnutzungEintragen w={w} knopf="Selbst genutzt eintragen" />
                </div>
              )}
            </div>
          )}
        </KarteInhalt>
      </Karte>
      <EigentumKarte akteur={akteur} ort={{ wohnungId: w.id }} />
      {mieteVergleich && <MieteImVergleichKarte m={mieteVergleich} schreiben={schreiben} mietspiegel={mietspiegelDoks} />}
      <div className="min-w-0 lg:col-span-2">
        <VertraegeAmOrt akteur={akteur} ort={{ art: "wohnung", id: w.id }} rechte={rechte} />
      </div>
    </div>
  );
}

export function ReiterKauf({ w, rechte }: Pick<ReiterAngaben, "w" | "rechte">) {
  return (
    <Karte className="max-w-2xl">
      <KarteKopf
        titel="Kauf"
        aktionen={
          rechte.schreiben && (
            <FormularDialog
              knopf="Bearbeiten"
              icon="stift"
              titel="Kaufdaten bearbeiten"
              aktion={aendereWohnungAktion}
              felder={KAUF_FELDER}
              werte={kaufWerte(w)}
              versteckt={{ id: w.id, baseVersion: String(w.version) }}
            />
          )
        }
      />
      <KarteInhalt>
        <Datenliste
          eintraege={[
            { titel: "Kaufdatum", wert: formatiereDatum(w.kaufdatum) },
            { titel: "Kaufpreis", wert: formatiereEuro(w.kaufpreisCent) },
            { titel: "Notar", wert: w.notar, breit: true },
            { titel: "Grundbuch", wert: w.grundbuch, breit: true },
          ]}
        />
      </KarteInhalt>
    </Karte>
  );
}

/** Link auf die Kaufrechnung (Kaufrechner) am Wohnobjekt, im Reiter „Kauf“. */
export function KaufrechnungLink({ wohnobjektId }: { wohnobjektId: string }) {
  return (
    <p className="text-sm">
      <Link href={`/wohnobjekte/${wohnobjektId}/rechner`} className="font-medium text-akzent underline-offset-4 hover:underline">
        Kaufrechnung am Wohnobjekt öffnen
      </Link>
    </p>
  );
}
