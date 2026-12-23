import { Mail, Phone, Receipt, UserRound } from "lucide-react";
import { AbrechnungDialog } from "@/components/abrechnungen/abrechnung-dialog";
import { AbrechnungsTabelle } from "@/components/abrechnungen/abrechnungs-tabelle";
import { abrechnungFelder, co2Vorlagen, mvText } from "@/components/abrechnungen/felder";
import { DokumentenListe } from "@/components/dokumente/dokumenten-liste";
import { EmailListe } from "@/components/emails/email-liste";
import type { Metadata } from "next";
import Link from "next/link";
import {
  FormularDialog,
  LoeschenDialog,
} from "@/components/formular/formular-dialog";
import { MietverhaeltnisDialog } from "@/components/formular/mietverhaeltnis-dialog";
import { MietvertraegeAmMv } from "@/components/mietvertrag/mietvertraege-am-mv";
import { KontaktListe } from "@/components/kontakte/kontakt-liste";
import { ZugangSteuerung } from "@/components/mieter-zugang/zugang-steuerung";
import {
  BEENDEN_FELDER,
  MIETVERHAELTNIS_FELDER,
} from "@/components/stammdaten/felder";
import {
  mieterWerte,
  mietverhaeltnisWerte,
} from "@/components/stammdaten/werte";
import { zeitraumText } from "@/components/stammdaten/zeitstrahl";
import { UebergabenAmMietverhaeltnis } from "@/components/uebergabe/uebergaben-am-mietverhaeltnis";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { abrechnungsjahrVorschlag } from "@/lib/abrechnung";
import { heute as heuteBerechnen } from "@/lib/datum";
import { centZuEingabe, formatiereEuro } from "@/lib/geld";
import { MietzahlungDialog } from "@/components/mietkonto/mietzahlung-dialog";
import { MietkontoBereich } from "@/components/mietkonto/mietkonto-bereich";
import { MietstufenKarte } from "@/components/mietkonto/mietstufen-karte";
import { datumZuEingabe } from "@/lib/datum";
import { stufeAm } from "@/lib/mietkonto/stufen";
import { holeMietkonto } from "@/server/dienste/mietkonto";
import { KautionBereich } from "@/components/kaution/kaution-bereich";
import { MahnBereich } from "@/components/kaution/mahn-bereich";
import { holeKaution } from "@/server/dienste/kaution";
import { vorschlaegeKautionsabrechnung } from "@/server/dienste/kaution-abrechnung";
import { holeMahnStand } from "@/server/dienste/mahnwesen";
import { istAktuell } from "@/lib/zeitraum";
import { empfaengerAnschrift, neueAnschriftVorhanden } from "@/lib/schreiben/empfaenger";
import { rechteAmOrt } from "@/server/access/sicht";
import { akteurFuerSeite } from "@/server/access/akteur";

import { oder404 } from "@/server/aktion";
import {
  abrechnungsAuswahl,
  listeAbrechnungen,
} from "@/server/dienste/abrechnungen";
import { listeDokumente } from "@/server/dienste/dokumente";
import { listeEmails } from "@/server/dienste/emails";
import { listeZugaenge } from "@/server/dienste/mieter-zugang";
import { listeMietvertraege } from "@/server/dienste/mietvertraege";
import { holeMietverhaeltnis } from "@/server/dienste/mietverhaeltnisse";
import { legeAbrechnungAnAktion } from "../../abrechnungen/aktionen";
import { erstelleNebenkostenAktion } from "../../abrechnungen/nebenkosten-aktionen";
import {
  aendereMietverhaeltnisAktion,
  beendeMietverhaeltnisAktion,
  loescheMietverhaeltnisAktion,
} from "../aktionen";

export const metadata: Metadata = { title: "Mietverhältnis" };

export default async function MietverhaeltnisSeite({
  params,
  searchParams,
}: PageProps<"/mietverhaeltnisse/[id]">) {
  const { id } = await params;
  const kontoSeite = Number((await searchParams).konto) || 1;
  const akteur = await akteurFuerSeite();
  const mv = await oder404(holeMietverhaeltnis(akteur, id));
  const rechte = await rechteAmOrt(akteur, { mietverhaeltnisId: mv.id });
  const schreiben = rechte.schreiben;
  const heute = heuteBerechnen();
  const aktuell = istAktuell(mv, heute);
  const versteckt = { id: mv.id, baseVersion: String(mv.version) };
  const warmmiete = mv.kaltmieteCent + (mv.nebenkostenVorauszahlungCent ?? 0);
  const zeitraum = zeitraumText(mv.beginn, mv.ende);
  const mensch = akteur.art === "sitzung";
  // Paket „schreiben“: Schreiben nach Mietende gehen an die Anschrift nach Auszug (Hinweis, wenn sie fehlt).
  const neueAnschrift = { strasse: mv.anschriftNachAuszugStrasse, plz: mv.anschriftNachAuszugPlz, ort: mv.anschriftNachAuszugOrt };
  const anschriftHinweis = empfaengerAnschrift(
    { mietsache: { strasse: mv.wohnung.wohnobjekt.strasse, plz: mv.wohnung.wohnobjekt.plz, ort: mv.wohnung.wohnobjekt.ort }, ende: mv.ende, neu: neueAnschrift },
    heute,
  ).hinweis;
  // Paket „kaution“: Kaution (mit Vorschlägen zur Abrechnung, wenn ein Ende eingetragen ist) und Mahnwesen
  const [kaution, mahnStand, kautionVorschlaege] = await Promise.all([
    holeKaution(akteur, mv.id),
    holeMahnStand(akteur, mv.id),
    schreiben && mensch && mv.ende ? vorschlaegeKautionsabrechnung(akteur, mv.id) : null,
  ]);
  const [abrechnungen, dokumente, auswahl, emails, zugaenge, mietvertraege, mietkonto] =
    await Promise.all([
      listeAbrechnungen(akteur, { mietverhaeltnisId: mv.id }),
      listeDokumente(akteur, { art: "mietverhaeltnis", id: mv.id }, { mitSchreiben: true }),
      schreiben ? abrechnungsAuswahl(akteur, mv.wohnung.id) : null,
      listeEmails(akteur, {
        ort: { art: "mietverhaeltnis", id: mv.id },
        proSeite: 20,
      }),
      rechte.verwalten ? listeZugaenge(akteur, mv.id) : null,
      listeMietvertraege(akteur, mv.id),
      // Paket „mietkonto“: Mietkonto mit Stufen (ersetzt „Zahlung erfassen“ über den Buchungsdialog)
      holeMietkonto(akteur, mv.id),
    ]);
  // Vorbelegung der Mietzahlung: offener Betrag der ältesten offenen Forderung, sonst die heutige Monatssumme.
  const heutigeStufe = stufeAm(mv.mietstufen, heute);
  const vorbelegung =
    mietkonto.konto?.posten.find((p) => !p.erledigt && p.art !== "ABRECHNUNG" && p.offenCent > 0)?.offenCent ??
    (heutigeStufe ? heutigeStufe.kaltmieteCent + (heutigeStufe.nebenkostenVorauszahlungCent ?? 0) : warmmiete);
  const zugangVon = new Map(zugaenge?.map((z) => [z.mieterId, z]) ?? []);
  const abrechnungAnlegen = auswahl ? (
    <AbrechnungDialog
      knopf="Nebenkostenabrechnung anlegen"
      icon="plus"
      titel="Nebenkostenabrechnung anlegen"
      beschreibung={`an ${mv.mieter.map((m) => m.name).join(", ")} · Mietverhältnis ${zeitraum}`}
      aktion={legeAbrechnungAnAktion}
      felder={abrechnungFelder({
        artFest: true,
        mietverhaeltnisse: [{ wert: mv.id, text: mvText(mv) }],
        hausgeld: auswahl.hausgeld.map((h) => ({
          wert: h.id,
          text: `Hausgeld ${h.jahr}`,
        })),
      })}
      werte={{
        jahr: String(abrechnungsjahrVorschlag(mv, heute)),
        mietverhaeltnisId: mv.id,
      }}
      versteckt={{ wohnungId: mv.wohnung.id, art: "NEBENKOSTEN" }}
      posten={[]}
      co2Vorlagen={co2Vorlagen(auswahl.hausgeld)}
      absenden="Anlegen"
    />
  ) : null;
  // Paket „nebenkosten“: geführter Weg (Kosten aus Grundlage, Buchungen oder Hauskosten, Verteilung, Schreiben)
  const abrechnungErstellen = auswahl ? (
    <FormularDialog
      knopf="Nebenkostenabrechnung erstellen"
      knopfVariante="primaer"
      icon="plus"
      titel="Nebenkostenabrechnung erstellen"
      beschreibung="Geführt in fünf Schritten: Zeitraum, Kosten, Verteilung, Vorauszahlungen, Ergebnis und Schreiben. Gibt es für das Jahr schon eine, öffnet sie sich."
      aktion={erstelleNebenkostenAktion}
      felder={[{ name: "jahr", beschriftung: "Abrechnungsjahr", typ: "zahl", pflicht: true }]}
      werte={{ jahr: String(abrechnungsjahrVorschlag(mv, heute)) }}
      versteckt={{ mietverhaeltnisId: mv.id }}
      absenden="Erstellen"
    />
  ) : null;
  const abrechnungKnoepfe = (
    <div className="flex flex-wrap gap-2">
      {abrechnungErstellen}
      {abrechnungAnlegen}
    </div>
  );

  return (
    <>
      <Seitenkopf
        vorzeile={
          <Brotkrumen
            pfad={[
              {
                text: mv.wohnung.wohnobjekt.name,
                href: `/wohnobjekte/${mv.wohnung.wohnobjekt.id}`,
              },
              {
                text: mv.wohnung.bezeichnung,
                href: `/wohnungen/${mv.wohnung.id}?reiter=mietverhaeltnisse`,
              },
              { text: "Mietverhältnis" },
            ]}
          />
        }
        titel={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {mv.mieter.map((m) => m.name).join(", ")}
            {aktuell && <Abzeichen ton="akzent">aktuell</Abzeichen>}
          </span>
        }
        beschreibung={zeitraum}
        aktionen={
          <>
            {schreiben && mietkonto.konto && (
              <MietzahlungDialog
                mietverhaeltnisId={mv.id}
                mieter={mv.mieter.map((m) => m.name).join(", ")}
                datum={datumZuEingabe(heute)}
                betrag={centZuEingabe(vorbelegung)}
              />
            )}
            {schreiben && (
              <MietverhaeltnisDialog
                knopf="Bearbeiten"
                icon="stift"
                titel="Mietverhältnis bearbeiten"
                aktion={aendereMietverhaeltnisAktion}
                felder={MIETVERHAELTNIS_FELDER}
                werte={mietverhaeltnisWerte(mv)}
                versteckt={versteckt}
                mieter={mieterWerte(mv.mieter)}
              />
            )}
            {schreiben && !mv.ende && (
              <FormularDialog
                knopf="Beenden"
                icon="ende"
                titel="Mietverhältnis beenden"
                beschreibung="Das Enddatum ist der letzte Tag, für den Miete anfällt."
                aktion={beendeMietverhaeltnisAktion}
                felder={BEENDEN_FELDER}
                versteckt={versteckt}
                absenden="Beenden"
              />
            )}
            {rechte.verwalten && (
              <LoeschenDialog
                aktion={loescheMietverhaeltnisAktion}
                id={mv.id}
                was="Mietverhältnis"
                sperre
              />
            )}
          </>
        }
      />
      {/* Zwei unabhängige Spalten, damit eine kurze Karte keine Lücke unter sich lässt. */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-6 self-start">
          <Karte>
            <KarteKopf titel="Vertrag" />
            <KarteInhalt>
              <Datenliste
                eintraege={[
                  { titel: "Zeitraum", wert: zeitraum, breit: true },
                  {
                    titel: "Kaltmiete (heute)",
                    wert: formatiereEuro(mv.kaltmieteCent),
                  },
                  {
                    titel: "Nebenkosten-Vorauszahlung (heute)",
                    wert: formatiereEuro(mv.nebenkostenVorauszahlungCent),
                  },
                  { titel: "Warmmiete (heute)", wert: formatiereEuro(warmmiete) },
                  { titel: "Kaution", wert: formatiereEuro(mv.kautionCent) },
                  ...(mv.ende || neueAnschriftVorhanden(neueAnschrift)
                    ? [
                        {
                          titel: "Anschrift nach Auszug",
                          wert: neueAnschriftVorhanden(neueAnschrift)
                            ? `${neueAnschrift.strasse}, ${[neueAnschrift.plz, neueAnschrift.ort].filter(Boolean).join(" ")}`
                            : "nicht eingetragen",
                          breit: true,
                        },
                      ]
                    : []),
                  { titel: "Notiz", wert: mv.notiz, aufklappbar: true },
                ]}
              />
            </KarteInhalt>
          </Karte>
          <MietstufenKarte
            mietverhaeltnisId={mv.id}
            beginn={mv.beginn}
            stufen={mv.mietstufen}
            schreiben={schreiben}
            loeschen={rechte.unterangabeLoeschen}
          />
          <Karte>
            <KarteKopf
              titel={
                mv.mieter.length === 1
                  ? "Mieter"
                  : `Mieter (${mv.mieter.length})`
              }
            />
            <ul className="divide-y divide-rand">
              {mv.mieter.map((m) => (
                <li
                  key={m.id}
                  className="flex items-start gap-3 px-5 py-3.5 text-sm"
                >
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-flaeche-2 text-gedaempft">
                    <UserRound className="size-4" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{m.name}</p>
                    {m.email && (
                      <a
                        href={`mailto:${m.email}`}
                        className="mt-0.5 flex items-center gap-1.5 break-all text-gedaempft hover:text-akzent"
                      >
                        <Mail className="size-3.5 shrink-0" aria-hidden />
                        {m.email}
                      </a>
                    )}
                    {m.telefon && (
                      <a
                        href={`tel:${m.telefon.replace(/\s/g, "")}`}
                        className="mt-0.5 flex items-center gap-1.5 text-gedaempft hover:text-akzent"
                      >
                        <Phone className="size-3.5 shrink-0" aria-hidden />
                        {m.telefon}
                      </a>
                    )}
                    {!m.email && !m.telefon && (
                      <p className="text-gedaempft">Keine Kontaktdaten</p>
                    )}
                    {zugangVon.has(m.id) && (
                      <ZugangSteuerung
                        mieterId={m.id}
                        name={m.name}
                        hatEmail={Boolean(m.email)}
                        zugang={{
                          art: zugangVon.get(m.id)!.art,
                          linkBis:
                            zugangVon.get(m.id)!.linkBis?.getTime() ?? null,
                          zweiterFaktor: zugangVon.get(m.id)!.zweiterFaktor,
                        }}
                      />
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </Karte>

          <KontaktListe
            kontakte={mv.kontakte}
            ort="mietverhaeltnis"
            ortId={mv.id}
            ueberschrift="Weitere Kontakte"
            schreiben={schreiben}
            loeschen={rechte.unterangabeLoeschen}
          />

          <UebergabenAmMietverhaeltnis akteur={akteur} mietverhaeltnisId={mv.id} />

          <KautionBereich
            k={kaution}
            vorschlaege={kautionVorschlaege}
            mieter={mv.mieter.map((m) => m.name).join(", ")}
            heute={heute}
            schreiben={schreiben}
            loeschen={rechte.unterangabeLoeschen}
            mensch={mensch}
            anschriftHinweis={anschriftHinweis}
          />
        </div>

        <div className="flex min-w-0 flex-col gap-6 self-start">
          <MietkontoBereich
            daten={mietkonto}
            wohnungId={mv.wohnung.id}
            seite={kontoSeite}
            href={(s) => `/mietverhaeltnisse/${mv.id}?konto=${s}#mietkonto-titel`}
            schreiben={schreiben}
            loeschen={rechte.unterangabeLoeschen}
            mensch={akteur.art === "sitzung"}
          />
          <MahnBereich stand={mahnStand} mietverhaeltnisId={mv.id} heute={heute} schreiben={schreiben} mensch={mensch} anschriftHinweis={anschriftHinweis} />
          <section aria-labelledby="abrechnungen-titel" className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <h2
                id="abrechnungen-titel"
                className="text-base font-semibold tracking-tight"
              >
                Abrechnungen an den Mieter
              </h2>
              {abrechnungen.length > 0 && abrechnungKnoepfe}
            </div>
            {abrechnungen.length === 0 ? (
              <LeererZustand
                icon={Receipt}
                titel="Noch keine Nebenkostenabrechnung"
                aktion={auswahl ? abrechnungKnoepfe : null}
                className="py-10"
              />
            ) : (
              <AbrechnungsTabelle abrechnungen={abrechnungen} />
            )}
          </section>

          <MietvertraegeAmMv
            mietverhaeltnisId={mv.id}
            eintraege={mietvertraege}
            schreiben={schreiben && akteur.art === "sitzung"}
            stellplatz={mv.wohnung.art === "STELLPLATZ"}
          />

          <DokumentenListe
            dokumente={dokumente}
            ort={{ art: "mietverhaeltnis", id: mv.id }}
            schreiben={schreiben}
            standardKategorie="MIETVERTRAG"
            ueberschrift="Vertrag und Korrespondenz"
          />
        </div>
      </div>

      <div className="mt-6">
        <EmailListe
          emails={emails.eintraege}
          ohneOrt
          ueberschrift="E-Mails"
          leerText="E-Mails der Mieter und weiteren Kontakte dieses Mietverhältnisses erscheinen hier."
          aktionen={
            emails.gesamt > emails.eintraege.length && (
              <Link
                href={`/postfach?ort=mietverhaeltnis:${mv.id}`}
                className="text-sm font-medium text-akzent underline-offset-4 hover:underline"
              >
                Alle {emails.gesamt} im Postfach
              </Link>
            )
          }
        />
      </div>
    </>
  );
}
