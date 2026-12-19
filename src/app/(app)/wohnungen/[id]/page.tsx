import { KeyRound, Receipt } from "lucide-react";
import { AbrechnungDialog } from "@/components/abrechnungen/abrechnung-dialog";
import { AbrechnungsTabelle } from "@/components/abrechnungen/abrechnungs-tabelle";
import { AufgabenAmOrt } from "@/components/aufgaben/aufgaben-am-ort";
import { VertraegeAmOrt } from "@/components/vertraege/vertraege-am-ort";
import { ZaehlerAmOrt } from "@/components/zaehler/zaehler-am-ort";
import { abrechnungFelder, co2Vorlagen, mvText } from "@/components/abrechnungen/felder";
import { DokumentenListe } from "@/components/dokumente/dokumenten-liste";
import { EmailListe } from "@/components/emails/email-liste";
import { FinanzenAmOrt } from "@/components/finanzen/finanzen-am-ort";
import type { Metadata } from "next";
import Link from "next/link";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { MietverhaeltnisDialog } from "@/components/formular/mietverhaeltnis-dialog";
import { KAUF_FELDER, MIETVERHAELTNIS_FELDER, WOHNUNG_FELDER } from "@/components/stammdaten/felder";
import { dezimal, kaufWerte, wohnungWerte } from "@/components/stammdaten/werte";
import { Zeitstrahl, zeitraumText } from "@/components/stammdaten/zeitstrahl";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Reiter } from "@/components/ui/reiter";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { formatiereDatum, heute as heuteBerechnen } from "@/lib/datum";
import { formatiereEuro } from "@/lib/geld";
import { aktuelles } from "@/lib/zeitraum";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben, darfVerwalten } from "@/server/access/regeln";
import { oder404 } from "@/server/aktion";
import { abrechnungsAuswahl, listeAbrechnungen } from "@/server/dienste/abrechnungen";
import { listeDokumente } from "@/server/dienste/dokumente";
import { listeEmails } from "@/server/dienste/emails";
import { holeWohnung } from "@/server/dienste/wohnungen";
import { legeAbrechnungAnAktion } from "../../abrechnungen/aktionen";
import { legeMietverhaeltnisAnAktion } from "../../mietverhaeltnisse/aktionen";
import { aendereWohnungAktion, loescheWohnungAktion } from "../aktionen";

export const metadata: Metadata = { title: "Wohnung" };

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
];

export default async function WohnungSeite({ params, searchParams }: PageProps<"/wohnungen/[id]">) {
  const { id } = await params;
  const { reiter } = await searchParams;
  const akteur = await akteurFuerSeite();
  const w = await oder404(holeWohnung(akteur, id));
  const schreiben = darfSchreiben(akteur);
  const heute = heuteBerechnen();
  const aktuell = aktuelles(w.mietverhaeltnisse, heute);
  const versteckt = { id: w.id, baseVersion: String(w.version) };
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
      beschreibung={`für ${w.bezeichnung}`}
      aktion={legeAbrechnungAnAktion}
      felder={abrechnungFelder({
        mietverhaeltnisse: auswahl.mvs.map((m) => ({ wert: m.id, text: mvText(m) })),
        hausgeld: auswahl.hausgeld.map((h) => ({ wert: h.id, text: `Hausgeld ${h.jahr}` })),
      })}
      werte={{ jahr: String(heute.getUTCFullYear() - 1) }}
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
      beschreibung={`für ${w.bezeichnung}`}
      aktion={legeMietverhaeltnisAnAktion}
      felder={MIETVERHAELTNIS_FELDER}
      versteckt={{ wohnungId: w.id }}
      mieter={[]}
      absenden="Anlegen"
    />
  ) : null;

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
                titel="Wohnung bearbeiten"
                aktion={aendereWohnungAktion}
                felder={WOHNUNG_FELDER}
                werte={wohnungWerte(w)}
                versteckt={versteckt}
              />
            )
          }
        />
        <KarteInhalt>
          <Datenliste
            eintraege={[
              { titel: "Lage", wert: w.lage },
              { titel: "Wohnfläche", wert: w.wohnflaecheQm && `${dezimal(w.wohnflaecheQm)} m²` },
              { titel: "Zimmer", wert: w.zimmer && dezimal(w.zimmer) },
              { titel: "Nummer laut Teilungserklärung", wert: w.wegNummer },
              { titel: "Miteigentumsanteil", wert: w.miteigentumsanteil },
              { titel: "Notiz", wert: w.notiz, breit: true },
            ]}
          />
        </KarteInhalt>
      </Karte>
      <Karte className="self-start">
        <KarteKopf titel="Aktuelles Mietverhältnis" />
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
          ) : (
            <p className="text-sm text-gedaempft">Die Wohnung ist zurzeit nicht vermietet.</p>
          )}
        </KarteInhalt>
      </Karte>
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

  const mietverhaeltnisse = (
    <div className="max-w-3xl">
      {w.mietverhaeltnisse.length === 0 ? (
        <LeererZustand icon={KeyRound} titel="Noch kein Mietverhältnis" aktion={mvAnlegen} className="py-10" />
      ) : (
        <>
          {mvAnlegen && <div className="mb-4 flex justify-end">{mvAnlegen}</div>}
          <Zeitstrahl mietverhaeltnisse={w.mietverhaeltnisse} heute={heute} />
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
        beschreibung={`${w.wohnobjekt.strasse}, ${w.wohnobjekt.plz} ${w.wohnobjekt.ort}`}
        aktionen={darfVerwalten(akteur) && <LoeschenDialog aktion={loescheWohnungAktion} id={w.id} was="Wohnung" />}
      />
      <Reiter
        start={typeof reiter === "string" && REITER.includes(reiter) ? reiter : undefined}
        reiter={[
          { id: "ueberblick", titel: "Überblick", inhalt: ueberblick },
          { id: "kauf", titel: "Kauf", inhalt: kauf },
          { id: "mietverhaeltnisse", titel: "Mietverhältnisse", inhalt: mietverhaeltnisse },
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
                <DokumentenListe dokumente={dokumente} ort={{ art: "wohnung", id: w.id }} schreiben={schreiben} />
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
                  leerText="E-Mails, die dieser Wohnung oder einem ihrer Mietverhältnisse zugeordnet sind, erscheinen hier. Mails des Wohnobjekts stehen auf dessen Seite."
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
        ]}
      />
    </>
  );
}
