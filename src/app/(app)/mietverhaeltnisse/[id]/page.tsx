import { SICHTBAR } from "@/lib/kurzliste";
import { Receipt, UserRound } from "lucide-react";
import { AbrechnungsTabelle } from "@/components/abrechnungen/abrechnungs-tabelle";
import { DokumentenListe } from "@/components/dokumente/dokumenten-liste";
import { EmailListe } from "@/components/emails/email-liste";
import type { Metadata } from "next";
import Link from "next/link";
import {
  FormularDialog,
  LoeschenDialog,
} from "@/components/formular/formular-dialog";
import { BeendenDialog } from "@/components/formular/beenden-dialog";
import { FormularLink } from "@/components/formular/formular-link";
import { mietzeitFrageDaten } from "@/components/stammdaten/werte";
import { abrechnungenZurMietzeit } from "@/server/dienste/versand-mietzeit";
import { MietvertraegeAmMv, VertragAnbieten } from "@/components/mietvertrag/mietvertraege-am-mv";
import { KontaktListe } from "@/components/kontakte/kontakt-liste";
import { ZugangSteuerung } from "@/components/mieter-zugang/zugang-steuerung";
import { BEENDEN_FELDER } from "@/components/stammdaten/felder";
import { zeitraumText } from "@/components/stammdaten/zeitstrahl";
import { UebergabenAmMietverhaeltnis } from "@/components/uebergabe/uebergaben-am-mietverhaeltnis";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { buttonKlassen } from "@/components/ui/button";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Verweis } from "@/components/ui/verweis";
import { abrechnungsjahrVorschlag } from "@/lib/abrechnung";
import { heute as heuteBerechnen } from "@/lib/datum";
import { centZuEingabe, formatiereEuro } from "@/lib/geld";
import { MietzahlungDialog } from "@/components/mietkonto/mietzahlung-dialog";
import { MietkontoBereich } from "@/components/mietkonto/mietkonto-bereich";
import { MietstufenKarte } from "@/components/mietkonto/mietstufen-karte";
import { datumZuEingabe } from "@/lib/datum";
import { offen } from "@/lib/mieterhoehung/arten";
import { offeneErhoehungHinweise, stichtagBisEnde } from "@/lib/mieterhoehung/mietende";
import { stufeAm } from "@/lib/mietkonto/stufen";
import { holeMietkonto } from "@/server/dienste/mietkonto";
import { KautionBereich } from "@/components/kaution/kaution-bereich";
import { MahnBereich } from "@/components/kaution/mahn-bereich";
import { MietanpassungBereich } from "@/components/mieterhoehung/mietanpassung-bereich";
import { holeMietanpassung } from "@/server/dienste/mietanpassung";
import { listeMieterhoehungen } from "@/server/dienste/mieterhoehungen";
import { holeKaution } from "@/server/dienste/kaution";
import { holeMahnStand } from "@/server/dienste/mahnwesen";
import { istAktuell } from "@/lib/zeitraum";
import { anredeZeile } from "@/lib/schreiben/anrede";
import { empfaengerAnschrift, mietsacheAnschrift, neueAnschriftVorhanden } from "@/lib/schreiben/empfaenger";
import { rechteAmOrt } from "@/server/access/sicht";
import { akteurFuerSeite } from "@/server/access/akteur";

import { oder404 } from "@/server/aktion";
import {
  listeAbrechnungen,
} from "@/server/dienste/abrechnungen";
import { listeDokumente } from "@/server/dienste/dokumente";
import { listeEmails } from "@/server/dienste/emails";
import { MailListe } from "@/components/mail/mail-liste";
import { holeMailStand, listeMails } from "@/server/dienste/mail-listen";
import { listeZugaenge } from "@/server/dienste/mieter-zugang";
import { listeMietvertraege } from "@/server/dienste/mietvertraege";
import { SchaedenAmOrt } from "@/components/schaeden/schaeden-am-ort";
import { MieterBankKarte } from "@/components/wohnungsgeber/mieter-bank-karte";
import { WohnungsgeberKarte } from "@/components/wohnungsgeber/wohnungsgeber-karte";
import { holeMieterBank } from "@/server/dienste/mieter-bank";
import { holeWohnungsgeber } from "@/server/dienste/wohnungsgeber";
import { VertragsakteAmMv } from "@/components/mietvertrag/vertragsakte-am-mv";
import { Vertragsdokumente } from "@/components/mietvertrag/vertragsdokumente";
import { ladeVertragsakte } from "@/server/dienste/vertragsakte";
import { AufhebungAmMv } from "@/components/aufhebung/aufhebung-am-mv";
import { sichtbarFuer } from "@/lib/ansicht/bereiche";
import { NeuvermietungHinweis } from "@/components/neuvermietung/hinweis-am-mv";
import { KuendigungBereich } from "@/components/kuendigung/kuendigung-bereich";
import { listeAufhebungsvertraege } from "@/server/dienste/aufhebungsvertraege";
import { holeAuszugAufgaben } from "@/server/dienste/auszug-aufgaben";
import { listeKuendigungen, waehlbareKuendigungsDokumente } from "@/server/dienste/kuendigungen";
import { waehlbareVertragsdokumente } from "@/server/dienste/vertragsdokumente";
import { holeMietverhaeltnis } from "@/server/dienste/mietverhaeltnisse";
import { erstelleNebenkostenAktion } from "../../abrechnungen/nebenkosten-aktionen";
import { nebenkostenKnopf } from "@/lib/fristen-buendel";
import {
  beendeMietverhaeltnisAktion,
  loescheMietverhaeltnisAktion,
} from "../aktionen";

export const metadata: Metadata = { title: "Mietverhältnis" };

export default async function MietverhaeltnisSeite({
  params,
  searchParams,
}: PageProps<"/mietverhaeltnisse/[id]">) {
  const { id } = await params;
  const suche = await searchParams;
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
    { mietsache: mietsacheAnschrift(mv.wohnung, mv.wohnung.wohnobjekt), ende: mv.ende, neu: neueAnschrift },
    heute,
  ).hinweis;
  // Paket „kaution“: Kaution und Mahnwesen
  const [kaution, mahnStand] = await Promise.all([
    holeKaution(akteur, mv.id),
    holeMahnStand(akteur, mv.id),
  ]);
  const [abrechnungen, dokumente, emails, zugaenge, mietvertraege, mietkonto] =
    await Promise.all([
      listeAbrechnungen(akteur, { mietverhaeltnisId: mv.id }),
      listeDokumente(akteur, { art: "mietverhaeltnis", id: mv.id }, { mitSchreiben: true }),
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
  const heutigeStufe = stufeAm(mv.mietstufen, stichtagBisEnde(heute, mv.ende));
  const vorbelegung =
    mietkonto.konto?.posten.find((p) => !p.erledigt && p.art !== "ABRECHNUNG" && p.offenCent > 0)?.offenCent ??
    (heutigeStufe ? heutigeStufe.kaltmieteCent + (heutigeStufe.nebenkostenVorauszahlungCent ?? 0) : warmmiete);
  // Paket „vertrag“: unterschriebene Exemplare, geltender Vertrag (Anhängen nur in der Web-Oberfläche ab EDITOR)
  const vertragSchreiben = schreiben && mensch;
  const [vertragsakte, waehlbar] = await Promise.all([
    ladeVertragsakte(akteur, mv.id),
    vertragSchreiben ? waehlbareVertragsdokumente(akteur, mv.id) : [],
  ]);
  // Paket „kuendigung“: Kündigung, Aufgaben zum Auszug, Aufhebungsverträge; Rückfrage zu versendeten Abrechnungen wie beim Beenden
  const [kuendigungen, auszug, aufhebungen, waehlbareSchreiben, abrechnungenZeit] = await Promise.all([
    listeKuendigungen(akteur, mv.id),
    holeAuszugAufgaben(akteur, mv.id),
    listeAufhebungsvertraege(akteur, mv.id),
    schreiben ? waehlbareKuendigungsDokumente(akteur, mv.id) : [],
    abrechnungenZurMietzeit(akteur, mv.id),
  ]);
  // Paket „interessenten“: Wohnungsgeberbestätigung, Bankverbindung des Mieters (nur ab Bearbeiter)
  const [wohnungsgeber, mieterBank] = await Promise.all([holeWohnungsgeber(akteur, mv.id), schreiben && mensch ? holeMieterBank(akteur, mv.id) : undefined]);
  const mietzeit = mietzeitFrageDaten(mv, abrechnungenZeit);
  const heuteText = datumZuEingabe(heute);
  const vertragsEintraege = mietvertraege.map((m) => {
    const v = vertragsakte.vertraege.find((x) => x.id === m.id);
    if (!v) return m;
    const vorschlag = vertragsakte.erinnerung?.art === "verknuepfen" && vertragsakte.erinnerung.vertragId === m.id ? vertragsakte.erinnerung.dokumentId : null;
    return {
      ...m,
      zustand: v.zustand,
      exemplar: <Vertragsdokumente vertrag={v} mietverhaeltnisId={mv.id} schreiben={vertragSchreiben} waehlbar={waehlbar} heute={heuteText} vorschlagId={vorschlag} kompakt />,
    };
  });
  // Paket „mieterhoehung“: Art der Mietanpassung, Verlangen und Indexerklärungen
  const [mietanpassung, mieterhoehungen] = await Promise.all([holeMietanpassung(akteur, mv.id), listeMieterhoehungen(akteur, mv.id)]);
  // Paket „mailversand“: Versandvermerke und Sende-Knöpfe an den Schreiben, gesendete E-Mails
  const [mailStand, gesendete] = await Promise.all([holeMailStand(akteur, dokumente.map((d) => d.id)), listeMails(akteur, { mietverhaeltnisId: mv.id, proSeite: 20 })]);
  const wgbDokument = dokumente.find((d) => d.eintrag.vorgang?.startsWith("Wohnungsgeberbestaetigung:"))?.id ?? null;
  const zugangVon = new Map(zugaenge?.map((z) => [z.mieterId, z]) ?? []);
  // Paket „nebenkosten“: geführter Weg (Kosten aus Grundlage, Buchungen oder Hauskosten, Verteilung, Schreiben).
  // Paket „navigation“: ein Knopf – „erstellen“ bzw. „weiter“, wenn für das vorgeschlagene Jahr ein Entwurf besteht
  // (Regel `nebenkostenKnopf`); von Hand anlegen geht an der Einheit im Reiter „Geld“ und unter Abrechnungen.
  const nkJahr = abrechnungsjahrVorschlag(mv, heute);
  const nkKnopf = nebenkostenKnopf(abrechnungen.find((a) => a.art === "NEBENKOSTEN" && a.jahr === nkJahr && a.status === "ENTWURF")?.id ?? null);
  const abrechnungKnoepfe = !schreiben ? null : nkKnopf.art === "weiter" ? (
    <div className="flex flex-wrap gap-2">
      <Link href={nkKnopf.href} className={buttonKlassen("primaer", "normal")}>
        Nebenkostenabrechnung {nkJahr} weiter
      </Link>
    </div>
  ) : (
    <div className="flex flex-wrap gap-2">
      <FormularDialog
        knopf="Nebenkostenabrechnung erstellen"
        knopfVariante="primaer"
        icon="plus"
        titel="Nebenkostenabrechnung erstellen"
        beschreibung="Geführt in fünf Schritten: Zeitraum, Kosten, Verteilung, Vorauszahlungen, Ergebnis und Schreiben. Gibt es für das Jahr schon eine, öffnet sie sich."
        aktion={erstelleNebenkostenAktion}
        felder={[{ name: "jahr", beschriftung: "Abrechnungsjahr", typ: "zahl", pflicht: true }]}
        werte={{ jahr: String(nkJahr) }}
        versteckt={{ mietverhaeltnisId: mv.id }}
        absenden="Erstellen"
      />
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
              <FormularLink href={`/mietverhaeltnisse/${mv.id}/bearbeiten`} icon="stift">
                Bearbeiten
              </FormularLink>
            )}
            {schreiben && !mv.ende && (
              <BeendenDialog
                mietzeit={mietzeit}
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
      {suche.uebernommen === "1" && vertragSchreiben && mv.wohnung.art !== "STELLPLATZ" && mietvertraege.length === 0 && <VertragAnbieten mietverhaeltnisId={mv.id} />}
      {sichtbarFuer(akteur)("interessenten") && <NeuvermietungHinweis akteur={akteur} mietverhaeltnisId={mv.id} />}
      {/* Paket „breitbild“: links Steckbrief, rechts Mietkonto und Listen (globals.css, „.detail“). Am Handy in dieser Reihenfolge untereinander. */}
      <div className="detail">
        <div className="spalten-karte">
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
          <KuendigungBereich
            mail={mailStand}
            mv={{ ...mv, einheitArt: mv.wohnung.art, anzahlMieter: mv.mieter.length }}
            kuendigungen={kuendigungen}
            auszug={auszug}
            waehlbar={waehlbareSchreiben}
            mietzeit={mietzeit}
            heute={heute}
            schreiben={schreiben}
            mensch={mensch}
            anschriftHinweis={anschriftHinweis}
            erhoehungHinweise={offeneErhoehungHinweise(mv.ende, mieterhoehungen.filter(offen))}
            aufhebung={<AufhebungAmMv mietverhaeltnisId={mv.id} eintraege={aufhebungen} schreiben={vertragSchreiben} />}
          />
          <MietstufenKarte
            mietverhaeltnisId={mv.id}
            beginn={mv.beginn}
            ende={mv.ende}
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
                    <div className="flex flex-col items-start">
                    {m.email && (
                      <Verweis href={`mailto:${m.email}`} className="mt-0.5 break-all">{m.email}</Verweis>
                    )}
                    {m.telefon && (
                      <Verweis href={`tel:${m.telefon.replace(/\s/g, "")}`} className="mt-0.5">{m.telefon}</Verweis>
                    )}
                    </div>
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
            <p className="border-t border-rand px-5 py-3 text-xs text-gedaempft">Anrede in Schreiben: „{anredeZeile(mv.mieter)}“</p>
          </Karte>

          <WohnungsgeberKarte mietverhaeltnisId={mv.id} w={wohnungsgeber} schreiben={schreiben && mensch} heute={heuteText} mail={mailStand} dokumentId={wgbDokument} />
          {mieterBank !== undefined && <MieterBankKarte mietverhaeltnisId={mv.id} bank={mieterBank} />}

          <KontaktListe
            kontakte={mv.kontakte}
            ort="mietverhaeltnis"
            ortId={mv.id}
            ueberschrift="Weitere Kontakte"
            schreiben={schreiben}
          />

          <UebergabenAmMietverhaeltnis akteur={akteur} mietverhaeltnisId={mv.id} />

          <KautionBereich
            mail={mailStand}
            k={kaution}
            abrechenbar={mv.ende !== null}
            heute={heute}
            schreiben={schreiben}
            loeschen={rechte.unterangabeLoeschen}
            mensch={mensch}
          />
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <MietkontoBereich
            daten={mietkonto}
            wohnungId={mv.wohnung.id}
            schreiben={schreiben}
            loeschen={rechte.unterangabeLoeschen}
            mensch={akteur.art === "sitzung"}
          />
          <MahnBereich stand={mahnStand} mietverhaeltnisId={mv.id} heute={heute} schreiben={schreiben} mensch={mensch} anschriftHinweis={anschriftHinweis} mail={mailStand} />
          {mietkonto.konto && <MietanpassungBereich stand={mietanpassung} schreiben={mieterhoehungen} heute={heute} bearbeiten={schreiben && mensch} mail={mailStand} />}
          <div className="spalten-liste">
          <SchaedenAmOrt akteur={akteur} ort={{ art: "wohnung", id: mv.wohnung.id }} mietverhaeltnisId={mv.id} rechte={rechte} ueberschrift="Schäden" />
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
                aktion={abrechnungKnoepfe}
                className="py-10"
              />
            ) : (
              <AbrechnungsTabelle grenze={SICHTBAR} abrechnungen={abrechnungen} />
            )}
          </section>

          <MietvertraegeAmMv
            mietverhaeltnisId={mv.id}
            eintraege={vertragsEintraege}
            schreiben={schreiben && akteur.art === "sitzung"}
            stellplatz={mv.wohnung.art === "STELLPLATZ"}
            extern={vertragsakte.extern !== null}
            geltend={vertragsakte.geltend !== null}
            zusatz={<VertragsakteAmMv akte={vertragsakte} mietverhaeltnisId={mv.id} schreiben={vertragSchreiben} waehlbar={waehlbar} heute={heuteText} />}
          />

          <DokumentenListe
            dokumente={dokumente}
            ort={{ art: "mietverhaeltnis", id: mv.id }}
            titelOrt={{ name: mv.wohnung.bezeichnung, mietbeginn: datumZuEingabe(mv.beginn) }}
            schreiben={schreiben}
            standardKategorie="MIETVERTRAG"
            ueberschrift="Vertrag und Korrespondenz"
            vermerke={mailStand.vermerke}
          />

        <EmailListe
        grenze={SICHTBAR}
          emails={emails.eintraege}
          ohneOrt
          ueberschrift="E-Mails"
          leerText="E-Mails der Mieter und weiteren Kontakte dieses Mietverhältnisses erscheinen hier."
          aktionen={
            emails.gesamt > emails.eintraege.length && (
              <Verweis href={`/postfach?ort=mietverhaeltnis:${mv.id}`} className="text-sm">Alle {emails.gesamt} im Postfach</Verweis>
            )
          }
        />
        <MailListe grenze={SICHTBAR} mails={gesendete.eintraege} ohneBezug ueberschrift={`Gesendete E-Mails (${gesendete.gesamt})`} />
          </div>
        </div>
      </div>
    </>
  );
}
