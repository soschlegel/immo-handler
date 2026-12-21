import { FolderArchive, KeyRound, Receipt } from "lucide-react";
import { AbrechnungDialog } from "@/components/abrechnungen/abrechnung-dialog";
import { AbrechnungsTabelle } from "@/components/abrechnungen/abrechnungs-tabelle";
import { AufgabenAmOrt } from "@/components/aufgaben/aufgaben-am-ort";
import { VertraegeAmOrt } from "@/components/vertraege/vertraege-am-ort";
import { ZaehlerAmOrt } from "@/components/zaehler/zaehler-am-ort";
import { abrechnungFelder, co2Vorlagen, mvText } from "@/components/abrechnungen/felder";
import { DokumentenListe } from "@/components/dokumente/dokumenten-liste";
import { EmailListe } from "@/components/emails/email-liste";
import { EigentumKarte } from "@/components/eigentuemer/eigentum-karte";
import { ExposeReiter } from "@/components/expose/expose-reiter";
import { FinanzenAmOrt } from "@/components/finanzen/finanzen-am-ort";
import type { Metadata } from "next";
import Link from "next/link";
import { buttonKlassen } from "@/components/ui/button";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { MietverhaeltnisDialog } from "@/components/formular/mietverhaeltnis-dialog";
import { einheitFelder, KAUF_FELDER, MIETVERHAELTNIS_FELDER, SELBSTNUTZUNG_FELDER } from "@/components/stammdaten/felder";
import { dezimal, kaufWerte, selbstnutzungWerte, wohnungWerte } from "@/components/stammdaten/werte";
import { Zeitstrahl, zeitraumText } from "@/components/stammdaten/zeitstrahl";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Reiter } from "@/components/ui/reiter";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { formatiereDatum, heute as heuteBerechnen } from "@/lib/datum";
import { formatiereEuro } from "@/lib/geld";
import { EINHEIT_ART_TEXT, einheitText, istEinheitArt, nutzungAm } from "@/lib/nutzung";
import { aktuelles } from "@/lib/zeitraum";
import { rechteAmOrt } from "@/server/access/sicht";
import { holeMieteImVergleich } from "@/server/dienste/vergleichsmiete";
import { MieteImVergleichKarte } from "@/components/kaufrechner/vergleichsmiete-karten";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfUnterangabeLoeschen } from "@/server/access/regeln";
import { oder404 } from "@/server/aktion";
import { abrechnungsAuswahl, listeAbrechnungen } from "@/server/dienste/abrechnungen";
import { listeDokumente, listeDokumenteGefiltert } from "@/server/dienste/dokumente";
import { listeEmails } from "@/server/dienste/emails";
import { holeWohnung } from "@/server/dienste/wohnungen";
import { legeAbrechnungAnAktion } from "../../abrechnungen/aktionen";
import { legeMietverhaeltnisAnAktion } from "../../mietverhaeltnisse/aktionen";
import {
  aendereSelbstnutzungAktion,
  aendereWohnungAktion,
  legeSelbstnutzungAnAktion,
  loescheSelbstnutzungAktion,
  loescheWohnungAktion,
} from "../aktionen";

export const metadata: Metadata = { title: "Einheit" };

const REITER = [
  // Ein Reiter je Zeile, damit Pakete sich nicht in die Quere kommen (AGENTS.md, Projektregeln).
  "ueberblick",
  "kauf",
  "mietverhaeltnisse",
  "abrechnungen",
  "finanzen",
  "aufgaben",
  "zaehler",
  "dokumente",
  "emails",
  "expose",
];

export default async function WohnungSeite({ params, searchParams }: PageProps<"/wohnungen/[id]">) {
  const { id } = await params;
  const { reiter } = await searchParams;
  const akteur = await akteurFuerSeite();
  const w = await oder404(holeWohnung(akteur, id));
  const rechte = await rechteAmOrt(akteur, { wohnungId: w.id });
  const schreiben = rechte.schreiben;
  const heute = heuteBerechnen();
  const aktuell = aktuelles(w.mietverhaeltnisse, heute);
  const nutzung = nutzungAm(w.mietverhaeltnisse, w.selbstnutzungen, heute);
  const selbstAktuell = nutzung === "selbst" ? aktuelles(w.selbstnutzungen, heute) : null;
  // Bezeichnung passend zur Art (Paket „Häuser“): „Wohnung“, „Haus“, „Stellplatz“.
  const was = einheitText(w.art);
  const stellplatz = w.art === "STELLPLATZ";
  const versteckt = { id: w.id, baseVersion: String(w.version) };
  // Paket „kauf2“: Miete im Vergleich zur ortsüblichen Vergleichsmiete (nur einfache Werte an die Karte).
  const [mieteVergleich, mietspiegelListe] = await Promise.all([
    holeMieteImVergleich(akteur, w.id),
    listeDokumenteGefiltert(akteur, { ort: { art: "wohnung", id: w.id }, kategorie: "MIETSPIEGEL" }),
  ]);
  const mietspiegelDoks = mietspiegelListe.eintraege.map((d) => ({ id: d.id, titel: d.titel }));
  const [abrechnungen, dokumente, auswahl, emails] = await Promise.all([
    listeAbrechnungen(akteur, { wohnungId: w.id }),
    listeDokumente(akteur, { art: "wohnung", id: w.id }),
    schreiben ? abrechnungsAuswahl(akteur, w.id) : null,
    listeEmails(akteur, { ort: { art: "wohnung", id: w.id }, proSeite: 50 }),
  ]);

  const abrechnungAnlegen = auswahl ? (
    <AbrechnungDialog
      knopf="Abrechnung anlegen"
      icon="plus"
      titel="Abrechnung anlegen"
      beschreibung={`für ${was} ${w.bezeichnung}`}
      aktion={legeAbrechnungAnAktion}
      felder={abrechnungFelder({
        mietverhaeltnisse: auswahl.mvs.map((m) => ({ wert: m.id, text: mvText(m) })),
        hausgeld: auswahl.hausgeld.map((h) => ({ wert: h.id, text: `Hausgeld ${h.jahr}` })),
        ohneHausgeld: !w.wohnobjekt.weg,
      })}
      werte={{ jahr: String(heute.getUTCFullYear() - 1), ...(w.wohnobjekt.weg ? {} : { art: "NEBENKOSTEN" }) }}
      versteckt={{ wohnungId: w.id }}
      posten={[]}
      co2Vorlagen={co2Vorlagen(auswahl.hausgeld)}
      absenden="Anlegen"
    />
  ) : null;

  const abrechnungenInhalt = (
    <div className="max-w-4xl">
      {abrechnungen.length === 0 ? (
        <LeererZustand icon={Receipt} titel="Noch keine Abrechnung" aktion={abrechnungAnlegen} className="py-10" />
      ) : (
        <>
          {abrechnungAnlegen && <div className="mb-4 flex justify-end">{abrechnungAnlegen}</div>}
          <AbrechnungsTabelle abrechnungen={abrechnungen} />
        </>
      )}
    </div>
  );

  const mvAnlegen = schreiben ? (
    <MietverhaeltnisDialog
      knopf="Mietverhältnis anlegen"
      icon="plus"
      titel="Mietverhältnis anlegen"
      beschreibung={`für ${was} ${w.bezeichnung}`}
      aktion={legeMietverhaeltnisAnAktion}
      felder={MIETVERHAELTNIS_FELDER}
      versteckt={{ wohnungId: w.id }}
      mieter={[]}
      absenden="Anlegen"
    />
  ) : null;

  const selbstAnlegen = schreiben ? (
    <FormularDialog
      knopf="Selbstnutzung eintragen"
      icon="plus"
      titel="Selbstnutzung eintragen"
      beschreibung={`Zeitraum, in dem Sie ${w.art === "HAUS" ? "das Haus" : stellplatz ? "den Stellplatz" : "die Wohnung"} selbst nutzen. Er darf sich nicht mit einem Mietverhältnis überschneiden.`}
      aktion={legeSelbstnutzungAnAktion}
      felder={SELBSTNUTZUNG_FELDER}
      versteckt={{ wohnungId: w.id }}
      absenden="Eintragen"
    />
  ) : null;
  const loeschen = darfUnterangabeLoeschen(akteur);
  const selbstAktionen = (s: { id: string; beginn: Date; ende: Date | null; notiz: string | null }) => {
    const voll = w.selbstnutzungen.find((x) => x.id === s.id);
    if (!voll || !schreiben) return null;
    return (
      <>
        <FormularDialog
          knopf="Selbstnutzung bearbeiten"
          nurIcon
          knopfVariante="geist"
          icon="stift"
          titel="Selbstnutzung bearbeiten"
          aktion={aendereSelbstnutzungAktion}
          felder={SELBSTNUTZUNG_FELDER}
          werte={selbstnutzungWerte(voll)}
          versteckt={{ id: voll.id, baseVersion: String(voll.version) }}
        />
        {loeschen && (
          <FormularDialog
            knopf="Selbstnutzung löschen"
            nurIcon
            knopfVariante="geist"
            icon="loeschen"
            titel="Selbstnutzung löschen?"
            aktion={loescheSelbstnutzungAktion}
            felder={[]}
            versteckt={{ id: voll.id }}
            absenden="Löschen"
            absendenVariante="gefahr"
          />
        )}
      </>
    );
  };

  const ueberblick = (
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
                versteckt={versteckt}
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
            <p className="text-sm text-gedaempft">
              {w.art === "HAUS" ? "Das Haus ist" : stellplatz ? "Der Stellplatz ist" : "Die Wohnung ist"} zurzeit weder
              vermietet noch selbst genutzt.
            </p>
          )}
        </KarteInhalt>
      </Karte>
      <EigentumKarte akteur={akteur} ort={{ wohnungId: w.id }} />
      {!stellplatz && <MieteImVergleichKarte m={mieteVergleich} schreiben={schreiben} mietspiegel={mietspiegelDoks} />}
      <div className="min-w-0 lg:col-span-2">
        <VertraegeAmOrt akteur={akteur} ort={{ art: "wohnung", id: w.id }} />
      </div>
    </div>
  );

  const kauf = (
    <Karte className="max-w-2xl">
      <KarteKopf
        titel="Kauf"
        aktionen={
          schreiben && (
            <FormularDialog
              knopf="Bearbeiten"
              icon="stift"
              titel="Kaufdaten bearbeiten"
              aktion={aendereWohnungAktion}
              felder={KAUF_FELDER}
              werte={kaufWerte(w)}
              versteckt={versteckt}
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

  const knoepfe = (mvAnlegen || selbstAnlegen) && (
    <div className="flex flex-wrap justify-end gap-2">
      {selbstAnlegen}
      {mvAnlegen}
    </div>
  );
  const mietverhaeltnisse = (
    <div className="max-w-3xl">
      {w.mietverhaeltnisse.length === 0 && w.selbstnutzungen.length === 0 ? (
        <LeererZustand
          icon={KeyRound}
          titel="Noch kein Mietverhältnis"
          text="Vermieten Sie die Einheit, legen Sie ein Mietverhältnis an; nutzen Sie sie selbst, tragen Sie die Selbstnutzung ein."
          aktion={knoepfe}
          className="py-10"
        />
      ) : (
        <>
          {knoepfe && <div className="mb-4">{knoepfe}</div>}
          <Zeitstrahl
            mietverhaeltnisse={w.mietverhaeltnisse}
            selbstnutzungen={w.selbstnutzungen}
            selbstAktionen={selbstAktionen}
            heute={heute}
          />
        </>
      )}
    </div>
  );

  return (
    <>
      <Seitenkopf
        vorzeile={
          <Brotkrumen
            pfad={[
              { text: "Wohnobjekte", href: "/wohnobjekte" },
              { text: w.wohnobjekt.name, href: `/wohnobjekte/${w.wohnobjekt.id}` },
              { text: w.bezeichnung },
            ]}
          />
        }
        titel={w.bezeichnung}
        beschreibung={`${EINHEIT_ART_TEXT[istEinheitArt(w.art) ? w.art : "WOHNUNG"]} · ${w.wohnobjekt.strasse}, ${w.wohnobjekt.plz} ${w.wohnobjekt.ort}`}
        aktionen={
          <>
            <Link href={`/belege?wohnung=${w.id}`} className={buttonKlassen("sekundaer", "normal")}>
              <FolderArchive aria-hidden />
              Belege nach Jahr
            </Link>
            {rechte.verwalten && <LoeschenDialog aktion={loescheWohnungAktion} id={w.id} was={was} />}
          </>
        }
      />
      <Reiter
        start={typeof reiter === "string" && REITER.includes(reiter) ? reiter : undefined}
        reiter={[
          { id: "ueberblick", titel: "Überblick", inhalt: ueberblick },
          { id: "kauf", titel: "Kauf", inhalt: kauf },
          { id: "mietverhaeltnisse", titel: "Mietverhältnisse und Nutzung", inhalt: mietverhaeltnisse },
          { id: "abrechnungen", titel: "Abrechnungen", inhalt: abrechnungenInhalt },
          { id: "finanzen", titel: "Finanzen", inhalt: <FinanzenAmOrt akteur={akteur} ort={{ art: "wohnung", id: w.id }} /> },
          {
            id: "aufgaben",
            titel: "Aufgaben",
            inhalt: (
              <div className="max-w-5xl">
                <AufgabenAmOrt akteur={akteur} ort={{ art: "wohnung", id: w.id }} />
              </div>
            ),
          },
          {
            id: "zaehler",
            titel: "Zähler",
            inhalt: (
              <div className="max-w-5xl">
                <ZaehlerAmOrt akteur={akteur} ort={{ art: "wohnung", id: w.id }} />
              </div>
            ),
          },
          {
            id: "dokumente",
            titel: "Dokumente",
            inhalt: (
              <div className="max-w-4xl">
                {/* Fotos (Paket „Exposé“) stehen im Reiter „Exposé“, nicht in der Dokumentenliste. */}
                <DokumentenListe dokumente={dokumente.filter((d) => d.kategorie !== "FOTO")} ort={{ art: "wohnung", id: w.id }} schreiben={schreiben} />
                {dokumente.some((d) => d.kategorie === "FOTO") && (
                  <p className="mt-3 text-sm text-gedaempft">
                    Fotos der Einheit stehen im Reiter{" "}
                    <Link href={`/wohnungen/${w.id}?reiter=expose`} className="text-akzent underline-offset-4 hover:underline">
                      Exposé
                    </Link>
                    .
                  </p>
                )}
              </div>
            ),
          },
          {
            id: "emails",
            titel: "E-Mails",
            inhalt: (
              <div className="max-w-5xl">
                <EmailListe
                  emails={emails.eintraege}
                  leerText={`E-Mails, die dieser Einheit oder einem ihrer Mietverhältnisse zugeordnet sind, erscheinen hier. Mails des Wohnobjekts stehen auf dessen Seite.`}
                  aktionen={
                    emails.gesamt > emails.eintraege.length && (
                      <Link href={`/postfach?ort=wohnung:${w.id}`} className="text-sm font-medium text-akzent underline-offset-4 hover:underline">
                        Alle {emails.gesamt} im Postfach
                      </Link>
                    )
                  }
                />
              </div>
            ),
          },
          {
            id: "expose",
            titel: "Exposé",
            inhalt: <ExposeReiter akteur={akteur} wohnungId={w.id} />,
          },
        ]}
      />
    </>
  );
}
