// Reiter „Überblick“ und „Kauf“ der Einheit (Paket „navigation“: ohne Reiter „Kauf“ steht die Kaufkarte im Überblick).

import { BankverbindungKarte } from "@/components/eigentuemer/bankverbindung-karte";
import { EigentumKarte } from "@/components/eigentuemer/eigentum-karte";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { FormularLink } from "@/components/formular/formular-link";
import { MieteImVergleichKarte } from "@/components/kaufrechner/vergleichsmiete-karten";
import { KAUF_FELDER } from "@/components/stammdaten/felder";
import { dezimal, kaufWerte } from "@/components/stammdaten/werte";
import { zeitraumText } from "@/components/stammdaten/zeitstrahl";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Verweis } from "@/components/ui/verweis";
import { sichtbarFuer } from "@/lib/ansicht/bereiche";
import { formatiereDatum } from "@/lib/datum";
import { feldAnker, SCHLUESSEL_ANKER } from "@/lib/formular/adresse";
import { formatiereEuro } from "@/lib/geld";
import { istEinheitArt, nutzungAm } from "@/lib/nutzung";
import { leseSchluesselliste, schluesselText } from "@/lib/schluessel";
import { aktuelles } from "@/lib/zeitraum";
import { mietsacheAnschrift } from "@/lib/schreiben/empfaenger";
import { listeDokumenteGefiltert } from "@/server/dienste/dokumente";
import { holeMieteImVergleich } from "@/server/dienste/vergleichsmiete";
import { aendereWohnungAktion } from "../aktionen";
import { einheitSatzanfang, wasText, type ReiterAngaben } from "./einheit";
import { MietverhaeltnisAnlegen, SelbstnutzungEintragen } from "./reiter-nutzung";

/** Karten des Überblicks; die Seite legt sie in ausgeglichene Spalten. */
export async function ReiterUeberblick({ akteur, w, rechte, heute }: ReiterAngaben) {
  const schreiben = rechte.schreiben;
  const was = wasText(w);
  const stellplatz = w.art === "STELLPLATZ";
  const sichtbar = sichtbarFuer(akteur);
  const aktuell = aktuelles(w.mietverhaeltnisse, heute);
  const selbstAktuell = nutzungAm(w.mietverhaeltnisse, w.selbstnutzungen, heute) === "selbst" ? aktuelles(w.selbstnutzungen, heute) : null;
  // Paket „kauf2“: Miete im Vergleich zur ortsüblichen Vergleichsmiete (nur einfache Werte an die Karte).
  const [mieteVergleich, mietspiegelListe] = stellplatz || !sichtbar("mietanpassung")
    ? [null, null]
    : await Promise.all([
        holeMieteImVergleich(akteur, w.id),
        listeDokumenteGefiltert(akteur, { ort: { art: "wohnung", id: w.id }, kategorie: "MIETSPIEGEL" }),
      ]);
  const schluessel = schluesselText(leseSchluesselliste(w.schluessel));
  const formular = `/wohnungen/${w.id}/bearbeiten`;
  /** Leeres Feld: führt im Formular direkt zu ihm; ohne Recht zum Ändern bleibt es beim Strich. */
  const eintragen = (feld: string, name: string) =>
    schreiben ? (
      <Verweis imText href={`${formular}#${feldAnker(feld)}`} aria-label={`${name} eintragen`}>
        eintragen
      </Verweis>
    ) : null;
  const mietspiegelDoks = mietspiegelListe?.eintraege.map((d) => d.eintrag) ?? [];

  return (
    <>
      <Karte>
        <KarteKopf
          titel="Stammdaten"
          aktionen={
            schreiben && (
              <FormularLink href={formular} icon="stift">
                Bearbeiten
              </FormularLink>
            )
          }
        />
        <KarteInhalt>
          <Datenliste
            eintraege={[
              { titel: "Art", wert: istEinheitArt(w.art) && w.art === "STELLPLATZ" ? "Stellplatz / Garage" : was },
              { titel: "Lage", wert: w.lage || eintragen("lage", "Lage") },
              ...((w.anschriftStrasse || w.anschriftZusatz) && sichtbar("mietverhaeltnisse") ? [{ titel: "Anschrift in Schreiben", wert: mietsacheAnschrift(w, w.wohnobjekt).strasse }] : []),
              // Bestehende Angaben bleiben sichtbar, auch wenn sie zur Art oder zum Wohnobjekt nicht mehr passen.
              ...(stellplatz && !w.wohnflaecheQm ? [] : [{ titel: "Wohnfläche", wert: w.wohnflaecheQm ? `${dezimal(w.wohnflaecheQm)} m²` : eintragen("wohnflaecheQm", "Wohnfläche") }]),
              ...(stellplatz && !w.zimmer ? [] : [{ titel: "Zimmer", wert: w.zimmer ? dezimal(w.zimmer) : eintragen("zimmer", "Zimmer") }]),
              ...(w.art === "HAUS" || w.grundstuecksflaecheQm
                ? [{ titel: "Grundstücksfläche", wert: w.grundstuecksflaecheQm && `${dezimal(w.grundstuecksflaecheQm)} m²` }]
                : []),
              ...(w.wohnobjekt.weg || w.wegNummer ? [{ titel: "Nummer laut Teilungserklärung", wert: w.wegNummer || eintragen("wegNummer", "Nummer laut Teilungserklärung") }] : []),
              ...(w.wohnobjekt.weg || w.miteigentumsanteil ? [{ titel: "Miteigentumsanteil", wert: w.miteigentumsanteil || eintragen("miteigentumsanteil", "Miteigentumsanteil") }] : []),
              {
                titel: "Schlüssel",
                wert: schreiben ? (
                  <>
                    {schluessel && `${schluessel} · `}
                    <Verweis imText href={`${formular}#${SCHLUESSEL_ANKER}`} aria-label={schluessel ? "Schlüssel ändern" : undefined}>
                      {schluessel ? "ändern" : "Schlüssel eintragen"}
                    </Verweis>
                  </>
                ) : (
                  schluessel
                ),
                breit: true,
              },
              { titel: "Notiz", wert: w.notiz, aufklappbar: true },
            ]}
          />
        </KarteInhalt>
      </Karte>
      <Karte>
        <KarteKopf titel="Nutzung heute" />
        <KarteInhalt>
          {aktuell && !sichtbar("mietverhaeltnisse") ? (
            <p className="text-sm">
              <span className="font-medium">Vermietet</span> {zeitraumText(aktuell.beginn, aktuell.ende)}.
            </p>
          ) : aktuell ? (
            <Datenliste
              eintraege={[
                {
                  titel: "Mieter",
                  wert: (
                    <Verweis href={`/mietverhaeltnisse/${aktuell.id}`}>
                      {aktuell.mieter.map((m) => m.name).join(", ")}
                    </Verweis>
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
                  {sichtbar("mietverhaeltnisse") && <MietverhaeltnisAnlegen w={w} knopf="Jetzt vermieten" primaer />}
                  {sichtbar("selbstnutzung") && <SelbstnutzungEintragen w={w} knopf="Selbst genutzt eintragen" />}
                </div>
              )}
            </div>
          )}
        </KarteInhalt>
      </Karte>
      <EigentumKarte akteur={akteur} ort={{ wohnungId: w.id }} />
      {w.wohnobjekt.status === "BESTAND" && sichtbar("mietbank") && <BankverbindungKarte akteur={akteur} ort={{ wohnungId: w.id }} />}
      {mieteVergleich && <MieteImVergleichKarte m={mieteVergleich} schreiben={schreiben} mietspiegel={mietspiegelDoks} />}
    </>
  );
}

export function ReiterKauf({ w, rechte }: Pick<ReiterAngaben, "w" | "rechte">) {
  return (
    <Karte>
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
      <Verweis href={`/wohnobjekte/${wohnobjektId}/rechner`}>Kaufrechnung am Wohnobjekt öffnen</Verweis>
    </p>
  );
}
