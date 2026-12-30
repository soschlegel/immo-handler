import { ListChecks, ListOrdered } from "lucide-react";
import { buttonKlassen } from "@/components/ui/button";
import type { Metadata } from "next";
import Link from "next/link";
import { BetraegeKarte, hatCo2 } from "@/components/abrechnungen/betraege-karte";
import {
  abrechnungTitel,
  ART_BEZEICHNUNG,
  mvText,
  STATUS,
  STATUS_OPTIONEN,
} from "@/components/abrechnungen/felder";
import { GrundsteuerHinweis } from "@/components/abrechnungen/grundsteuer-hinweis";
import { KiVorschlagKarte } from "@/components/abrechnungen/ki-vorschlag-karte";
import { PostenTabelle } from "@/components/abrechnungen/posten-tabelle";
import { FormularLink } from "@/components/formular/formular-link";
import { GesperrtKnopf } from "@/components/formular/gesperrt-knopf";
import { DokumentenListe } from "@/components/dokumente/dokumenten-liste";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Klapptext } from "@/components/ui/klapptext";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Verweis } from "@/components/ui/verweis";
import { vorauszahlungenVorschlag } from "@/lib/abrechnung";
import { festMeldung, grundlageMeldung, istFesteAbrechnung } from "@/lib/abrechnung-sperre";
import { abweichungsMeldung } from "@/lib/buchung-sperre";
import { formatiereDatum } from "@/lib/datum";
import { rechteAmOrt } from "@/server/access/sicht";
import { akteurFuerSeite } from "@/server/access/akteur";

import { oder404 } from "@/server/aktion";
import { grundsteuerVorschlag } from "@/server/dienste/abrechnung-grundsteuer";
import { kiVorschlaegeFuerAbrechnung } from "@/server/dienste/abrechnung-ki";
import { holeAbrechnung } from "@/server/dienste/abrechnungen";
import { listeDokumente } from "@/server/dienste/dokumente";
import { kiVerfuegbar as kiVerfuegbarPruefen } from "@/server/ki/aufruf";
import { StichtagHinweis } from "@/components/nebenkosten/stichtag-hinweis";
import { VERSENDET_ZUSATZ } from "@/lib/nebenkosten/pflichtangaben";
import { hinweisVersendet } from "@/lib/nebenkosten/stichtage";
import { entscheideStichtagAktion } from "../nebenkosten-aktionen";
import { loescheAbrechnungAktion, setzeAbrechnungsNotizAktion, setzeStatusAktion, setzeVersandAktion } from "../aktionen";
import { datumZuEingabe, plusTage } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { einheitAbschnittHref } from "@/lib/einheit-reiter";
import { SchreibenSendenKnopf } from "@/components/mail/mail-am-dokument";
import { ohneKostenTeile } from "@/components/nebenkosten/ohne-kosten";
import { VersendetDialog } from "@/components/nebenkosten/versendet-dialog";
import { AbrechnungsPost } from "@/components/vorgang/vorgangs-post";
import { ladeVorgangsPost } from "@/server/dienste/vorgaenge";
import { holeMailStand } from "@/server/dienste/mail-listen";

export const metadata: Metadata = { title: "Abrechnung" };

export default async function AbrechnungSeite({ params }: PageProps<"/abrechnungen/[id]">) {
  const { id } = await params;
  const akteur = await akteurFuerSeite();
  const a = await oder404(holeAbrechnung(akteur, id));
  const rechte = await rechteAmOrt(akteur, { abrechnungId: a.id });
  const schreiben = rechte.schreiben;
  const [post, dokumente, vorschlaege, kiVerfuegbar, grundsteuer] = await Promise.all([
    ladeVorgangsPost(akteur, { art: "abrechnung", id: a.id }),
    listeDokumente(akteur, { art: "abrechnung", id: a.id }),
    kiVorschlaegeFuerAbrechnung(akteur, a.id),
    kiVerfuegbarPruefen(),
    schreiben ? grundsteuerVorschlag(akteur, a.id) : null,
  ]);
  const mail = await holeMailStand(akteur, dokumente.map((d) => d.id));
  const { vermerke } = mail;
  // Paket „pdfversand“: das zuletzt erzeugte Schreiben an die Mieter
  const anMieter = a.art === "NEBENKOSTEN" && a.mietverhaeltnis !== null;
  const anschreiben = dokumente.filter((d) => d.abrechnungsRolle === "ANSCHREIBEN" && (mail.mailbar.has(d.id) || vermerke.has(d.id))).sort((x, y) => y.eintrag.erstelltAm.localeCompare(x.eintrag.erstelltAm));
  const perMail = (vermerke.get(anschreiben[0]?.id) ?? []).find((v) => v.zustand === "GESENDET");
  const versteckt = { id: a.id, baseVersion: String(a.version) };
  const status = STATUS[a.status];
  // Paket „sperre2“: versendet bzw. erledigt = fest (Regeln in `src/lib/abrechnung-sperre.ts`)
  const fest = istFesteAbrechnung(a);
  const gesperrt = fest ? festMeldung(a.status) : undefined;
  // Rückfrage bei 0,00 € Kosten; an einer festen Abrechnung ist sie schon beantwortet
  const ohneKosten = ohneKostenTeile(fest ? [] : [a], { feld: "status", werte: ["VERSENDET", "ERLEDIGT"] });
  const darauf = a.abgeleitete.filter(istFesteAbrechnung).map((x) => ({ jahr: x.jahr, status: x.status, fuer: null }));
  const loeschSperre = fest ? festMeldung(a.status, "Löschen") : darauf.length > 0 ? grundlageMeldung(darauf) : null;
  const mieter = a.mietverhaeltnis?.mieter.map((m) => m.name).join(", ");

  let bearbeiten = null;
  if (schreiben && gesperrt) {
    bearbeiten = (
      <GesperrtKnopf
        knopf="Bearbeiten"
        titel="Abrechnung lässt sich nicht bearbeiten"
        meldung={gesperrt}
        zusatz="Notiz, Versanddatum, Fälligkeit, Dokumente und deren Freigabe für den Mieter bleiben bearbeitbar."
      />
    );
  } else if (schreiben) {
    bearbeiten = (
      <FormularLink href={`/abrechnungen/${a.id}/bearbeiten`} icon="stift">
        Bearbeiten
      </FormularLink>
    );
  }

  const offeneDokumente = a.dokumente.filter((d) => d.kiStatus !== "FERTIG");

  return (
    <>
      <Seitenkopf
        vorzeile={
          <Brotkrumen
            pfad={[
              { text: "Abrechnungen", href: "/abrechnungen" },
              { text: `${a.wohnung.wohnobjekt.name} · ${a.wohnung.bezeichnung}`, href: einheitAbschnittHref(a.wohnung.id, "abrechnungen") },
              { text: abrechnungTitel(a) },
            ]}
          />
        }
        titel={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {abrechnungTitel(a)}
            <Abzeichen ton={status.ton}>{status.text}</Abzeichen>
          </span>
        }
        beschreibung={`${a.wohnung.wohnobjekt.name} · ${a.wohnung.bezeichnung}${mieter ? ` · an ${mieter}` : ""}`}
        aktionen={
          <>
            {a.art === "NEBENKOSTEN" && a.mietverhaeltnis && (
              <Link href={`/abrechnungen/${a.id}/nebenkosten`} className={buttonKlassen("primaer", "klein")}>
                <ListChecks aria-hidden />
                Verteilung und Schreiben
              </Link>
            )}
            {schreiben &&
              anMieter &&
              (anschreiben[0] ? (
                <SchreibenSendenKnopf dokumentId={anschreiben[0].id} stand={mail} />
              ) : (
                <GesperrtKnopf
                  knopf="Per E-Mail senden"
                  titel="Noch kein Schreiben als PDF"
                  meldung="Per E-Mail geht das Schreiben an die Mieter mit der Aufstellung als PDF. Zu dieser Abrechnung hat die App noch keines erzeugt."
                  href={`/abrechnungen/${a.id}/nebenkosten?schritt=ergebnis`}
                  hrefText="Schreiben erzeugen"
                />
              ))}
            {bearbeiten}
            {schreiben && (
              <FormularDialog
                knopf="Status ändern"
                titel="Status ändern"
                beschreibung={
                  fest
                    ? "Auf „Entwurf“ oder „Erhalten“ ist die Abrechnung wieder bearbeitbar. Versanddatum und Fälligkeit entfallen, ihr Ergebnis steht nicht mehr im Mietkonto und der Mieter sieht sie nicht mehr – bis sie wieder versendet ist."
                    : undefined
                }
                aktion={setzeStatusAktion}
                vorspann={ohneKosten.hinweis}
                felder={[{ name: "status", beschriftung: "Status", typ: "auswahl", optionen: STATUS_OPTIONEN, breit: true }, ...ohneKosten.felder]}
                werte={{ status: a.status }}
                versteckt={{ ...versteckt, ...ohneKosten.versteckt }}
              />
            )}
            {rechte.verwalten && loeschSperre && <GesperrtKnopf knopf="Löschen" variante="geist" titel="Abrechnung lässt sich nicht löschen" meldung={loeschSperre} />}
            {rechte.verwalten && !loeschSperre && <LoeschenDialog aktion={loescheAbrechnungAktion} id={a.id} was="Abrechnung" sperre />}
          </>
        }
      />

      {schreiben && gesperrt && (
        <Meldung ton="hinweis" className="mb-4">
          {gesperrt}
        </Meldung>
      )}
      {schreiben && anMieter && !fest && perMail && (
        <Meldung ton="hinweis" className="mb-4">
          <div className="flex flex-col items-start gap-3">
            <span>
              Das Schreiben ging am {perMail.am} per E-Mail hinaus. Die Abrechnung steht noch auf „{status.text}“: Im Mietkonto erscheint das Ergebnis erst, wenn Sie sie als versendet markieren.
            </span>
            <VersendetDialog versteckt={versteckt} ergebnisFaelligAm={a.ergebnisFaelligAm} gesendetAm={perMail.am} abrechnung={a} />
          </div>
        </Meldung>
      )}
      {/* Paket „kaution2“: gezahlte und abgerechnete Vorauszahlungen weichen ab */}
      {a.vorauszahlungAbweichung && (
        <Meldung ton="hinweis" className="mb-4">
          {abweichungsMeldung(a.vorauszahlungAbweichung)}
        </Meldung>
      )}
      <div className="detail">
        <div className="spalten-karte">
        <Karte>
          <KarteKopf titel="Angaben" />
          <KarteInhalt>
            <Datenliste
              eintraege={[
                { titel: "Art", wert: ART_BEZEICHNUNG[a.art] },
                { titel: "Zeitraum", wert: `${formatiereDatum(a.zeitraumVon)} – ${formatiereDatum(a.zeitraumBis)}` },
                ...(a.mietverhaeltnis
                  ? [
                      {
                        titel: "Mietverhältnis",
                        wert: (
                          <Verweis href={`/mietverhaeltnisse/${a.mietverhaeltnis.id}`}>{mvText(a.mietverhaeltnis)}</Verweis>
                        ),
                        breit: true,
                      },
                      {
                        titel: "Grundlage",
                        wert: a.grundlage && (
                          <Verweis href={`/abrechnungen/${a.grundlage.id}`}>Hausgeld {a.grundlage.jahr}</Verweis>
                        ),
                        breit: true,
                      },
                    ]
                  : []),
                ...(a.abgeleitete.length > 0
                  ? [
                      {
                        titel: "Grundlage für",
                        wert: a.abgeleitete.map((x, i) => (
                          <span key={x.id}>
                            {i > 0 && ", "}
                            <Verweis href={`/abrechnungen/${x.id}`}>{abrechnungTitel(x)}</Verweis>
                          </span>
                        )),
                        breit: true,
                      },
                    ]
                  : []),
                // Paket „steuer“: Erhaltungsrücklage (Anteil der Einheit) – Grundlage des Steuer-Reports
                ...(a.art === "HAUSGELD"
                  ? [
                      {
                        titel: "Zuführung zur Erhaltungsrücklage",
                        wert: a.ruecklageZufuehrungCent === null ? "nicht angegeben – der Steuer-Report weist darauf hin" : euroText(a.ruecklageZufuehrungCent),
                      },
                      { titel: "Aus der Rücklage bezahlte Erhaltung", wert: a.ruecklageEntnahmeCent === null ? "nicht angegeben" : euroText(a.ruecklageEntnahmeCent) },
                      ...(a.ruecklageStandCent === null ? [] : [{ titel: "Stand der Rücklage am Jahresende", wert: euroText(a.ruecklageStandCent) }]),
                    ]
                  : []),
                // Paket „mietkonto“: Soll der Vorauszahlungen aus den Mietstufen und tatsächlich Gezahltes (nur Information)
                ...(a.mietverhaeltnis
                  ? [
                      {
                        titel: "Vorauszahlungen laut Miete",
                        wert: euroText(vorauszahlungenVorschlag(a.mietverhaeltnis, { von: a.zeitraumVon, bis: a.zeitraumBis })),
                      },
                      {
                        titel: "Vorauszahlungen gezahlt",
                        wert: a.vorauszahlungenGezahltCent === null ? null : `${euroText(a.vorauszahlungenGezahltCent)} (Buchungen im Zeitraum)`,
                      },
                    ]
                  : []),
                // Paket „kaution2“: Mietzeit, die für die gezahlten Vorauszahlungen zählt
                ...(a.versandMietzeit && a.vorauszahlungGrundlage === "GEZAHLT"
                  ? [
                      {
                        titel: "Mietzeit beim Versand",
                        wert: a.versandMietzeit.bekannt
                          ? `${formatiereDatum(a.versandMietzeit.von)} – ${formatiereDatum(a.versandMietzeit.bis)}`
                          : "nicht gespeichert (ältere Abrechnung) – es zählt die heutige Mietzeit",
                      },
                    ]
                  : []),
                ...(fest
                  ? [
                      {
                        titel: "Versendet am",
                        wert: (
                          <span className="flex flex-wrap items-center gap-2">
                            {formatiereDatum(a.versendetAm)}
                            {schreiben && (
                              <FormularDialog
                                knopf="Versand und Fälligkeit ändern"
                                nurIcon
                                icon="stift"
                                knopfVariante="geist"
                                titel="Versand und Fälligkeit"
                                beschreibung="Ab dem Versand steht das Ergebnis im Mietkonto: eine Nachzahlung als Forderung, ein Guthaben als Gutschrift. Ohne eigenes Datum fällig 30 Tage nach dem Versand."
                                aktion={setzeVersandAktion}
                                felder={[
                                  { name: "versendetAm", beschriftung: "Versendet am", typ: "datum", pflicht: true },
                                  { name: "ergebnisFaelligAm", beschriftung: "Fällig am", typ: "datum", hinweis: "Leer = 30 Tage nach dem Versand." },
                                ]}
                                werte={{ versendetAm: datumZuEingabe(a.versendetAm), ergebnisFaelligAm: datumZuEingabe(a.ergebnisFaelligAm) }}
                                versteckt={versteckt}
                              />
                            )}
                          </span>
                        ),
                      },
                      {
                        titel: "Ergebnis fällig am",
                        wert: formatiereDatum(a.ergebnisFaelligAm ?? (a.versendetAm ? plusTage(a.versendetAm, 30) : null)),
                      },
                    ]
                  : []),
                fest && schreiben
                  ? {
                      titel: "Notiz",
                      breit: true,
                      wert: (
                        <div className="flex items-start gap-2">
                          {a.notiz ? <Klapptext text={a.notiz} zeilenumbrueche /> : "–"}
                          <FormularDialog
                            knopf="Notiz ändern"
                            nurIcon
                            icon="stift"
                            knopfVariante="geist"
                            titel="Notiz ändern"
                            aktion={setzeAbrechnungsNotizAktion}
                            felder={[{ name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true }]}
                            werte={{ notiz: a.notiz ?? "" }}
                            versteckt={versteckt}
                          />
                        </div>
                      ),
                    }
                  : { titel: "Notiz", wert: a.notiz, aufklappbar: true },
              ]}
            />
          </KarteInhalt>
        </Karte>
        <BetraegeKarte
          a={a}
          schreiben={schreiben && !fest}
          grundlageCo2={
            a.grundlage && hatCo2(a.grundlage) ? { titel: `Hausgeld ${a.grundlage.jahr}`, ...a.grundlage } : null
          }
        />

        </div>

        <div className="spalten-liste">
        <section aria-labelledby="posten-titel" className="min-w-0">
          <h2 id="posten-titel" className="mb-3 text-base font-semibold tracking-tight">
            Posten
          </h2>
          {grundsteuer?.aktion && (
            <div className="mb-3">
              <GrundsteuerHinweis
                gesperrt={gesperrt}
                versteckt={versteckt}
                daten={{
                  jahr: grundsteuer.jahr,
                  jahresbetragCent: grundsteuer.jahresbetragCent,
                  betragCent: grundsteuer.anteil.betragCent,
                  voll: grundsteuer.anteil.voll,
                  schluessel: grundsteuer.anteil.schluessel,
                  postenCent: grundsteuer.posten?.betragCent ?? null,
                  postenBezeichnung: grundsteuer.posten?.bezeichnung ?? null,
                  aktion: grundsteuer.aktion,
                }}
              />
            </div>
          )}
          {/* Paket „stichtage“: Hausgeld hier entscheiden, Nebenkosten im geführten Weg (dort mit Vorschlag); versendet nur ein Hinweis */}
          {a.stichtage.length > 0 && (
            <div className="mb-3 flex flex-col gap-2">
              {a.stichtage.map((f) => {
                const schluessel = `${f.postenId}-${f.regel}`;
                if (a.art === "HAUSGELD") {
                  const betragCent = a.posten.find((p) => p.id === f.postenId)?.betragCent ?? 0;
                  return <StichtagHinweis key={schluessel} fund={f} betragCent={betragCent} aktion={schreiben ? entscheideStichtagAktion : undefined} versteckt={versteckt} mitText />;
                }
                if (f.stand !== "offen") return null;
                return fest ? (
                  <p key={schluessel} data-testid="stichtag" className="lesebreite text-xs text-gedaempft">
                    {hinweisVersendet(f)}
                  </p>
                ) : (
                  <Meldung key={schluessel} className="border-warnung/30 bg-warnung-weich text-warnung">
                    {f.text}{" "}
                    <Verweis imText href={`/abrechnungen/${a.id}/nebenkosten?schritt=verteilung`}>In der Verteilung klären</Verweis>
                  </Meldung>
                );
              })}
            </div>
          )}
          {/* Paket „co2angaben“: Hinweis hier, entschieden wird an den Heizkosten im geführten Weg */}
          {a.co2?.stand === "offen" && !fest && (
            <Meldung data-testid="co2-angaben" className="mb-3 border-warnung/30 bg-warnung-weich text-warnung">
              {a.co2.text}{" "}
              <Verweis imText href={`/abrechnungen/${a.id}/nebenkosten?schritt=verteilung`}>In der Verteilung klären</Verweis>
            </Meldung>
          )}
          {a.co2 && (fest ? a.co2.stand === "offen" : a.co2.stand !== "offen") && (
            <p data-testid="co2-angaben" className="lesebreite mb-3 text-xs text-gedaempft">
              {a.co2.stand === "offen" ? `${a.co2.text} ${VERSENDET_ZUSATZ}` : `CO2-Angaben: trifft nicht zu. ${a.co2.begruendung}`}
            </p>
          )}
          {a.posten.length === 0 ? (
            <LeererZustand
              icon={ListOrdered}
              titel="Noch keine Posten"
              text={schreiben && !fest ? "Posten über „Bearbeiten“ erfassen oder aus einem KI-Vorschlag übernehmen." : undefined}
              className="py-8"
            />
          ) : (
            <PostenTabelle
              posten={a.posten}
              hinweise={
                fest
                  ? {}
                  : Object.fromEntries([
                      ...a.stichtage.filter((f) => f.stand === "offen").map((f) => [f.postenId, f.kurz]),
                      ...(a.co2?.stand === "offen" ? a.co2.postenIds.map((id) => [id, a.co2!.kurz]) : []),
                    ])
              }
            />
          )}
        </section>

        <div className="min-w-0">
          <DokumentenListe
            dokumente={dokumente}
            ort={{ art: "abrechnung", id: a.id }}
            titelOrt={{ name: a.wohnung.bezeichnung, abrechnung: { art: a.art, jahr: a.jahr } }}
            schreiben={schreiben}
            standardKategorie="ABRECHNUNG"
            ueberschrift="Dokumente"
            vermerke={vermerke}
          />
        </div>
        <AbrechnungsPost abrechnungId={a.id} daten={post} />

        <KiVorschlagKarte
          vorschlaege={vorschlaege}
          offeneDokumente={offeneDokumente}
          versteckt={versteckt}
          schreiben={schreiben}
          gesperrt={gesperrt}
          kiVerfuegbar={kiVerfuegbar}
        />
        </div>
      </div>
    </>
  );
}
