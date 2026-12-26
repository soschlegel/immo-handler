import { Calculator, DoorOpen, FolderArchive } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { SchaedenAmOrt } from "@/components/schaeden/schaeden-am-ort";
import { AufgabenAmOrt } from "@/components/aufgaben/aufgaben-am-ort";
import { DokumentenListe } from "@/components/dokumente/dokumenten-liste";
import { VertraegeAmOrt } from "@/components/vertraege/vertraege-am-ort";
import { ZaehlerAmOrt } from "@/components/zaehler/zaehler-am-ort";
import { EnergieausweisAmObjekt } from "@/components/expose/energieausweis-am-objekt";
import { EmailListe } from "@/components/emails/email-liste";
import { FinanzenAmOrt, ladeFinanzenAmOrt } from "@/components/finanzen/finanzen-am-ort";
import { LoeschenDialog } from "@/components/formular/formular-dialog";
import { FormularLink } from "@/components/formular/formular-link";
import { BankverbindungKarte } from "@/components/eigentuemer/bankverbindung-karte";
import { ObjektVersandwegKarte } from "@/components/eigentuemer/objekt-versandweg-karte";
import { EigentumKarte } from "@/components/eigentuemer/eigentum-karte";
import { UmlageKarte } from "@/components/mietvertrag/umlage-karte";
import { WerSiehtKarte } from "@/components/einstellungen/zugriff-karten";
import { KontaktListe } from "@/components/kontakte/kontakt-liste";
import { formularSeite } from "@/lib/formular/adresse";
import { dezimal } from "@/components/stammdaten/werte";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { buttonKlassen } from "@/components/ui/button";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { KARTE_UNTEN, KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import { cn } from "@/lib/cn";
import { formatiereDatum } from "@/lib/datum";
import { formatiereEuro } from "@/lib/geld";
import { kartenNachLinks } from "@/lib/objekt-aufteilung";
import { einheitText } from "@/lib/nutzung";
import { darfAmOrt, istEingeschraenkt, rechteAmOrt } from "@/server/access/sicht";
import { listeAuslesevorschlaege } from "@/server/dienste/auslesevorschlaege";
import { VergleichsmieteObjektKarte } from "@/components/kaufrechner/vergleichsmiete-karten";
import { sichtbarFuer } from "@/lib/ansicht/bereiche";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten } from "@/server/access/regeln";
import { oder404 } from "@/server/aktion";
import { listeDokumente, listeDokumenteGefiltert } from "@/server/dienste/dokumente";
import { listeEmails } from "@/server/dienste/emails";
import { holeWohnobjekt, mitgeloeschtMitWohnobjekt } from "@/server/dienste/wohnobjekte";
import { listeSzenarien } from "@/server/dienste/szenarien";
import { abschreibungsVorschlaege } from "@/server/dienste/kaufkandidaten-uebernahme";
import { KandidatLeiste } from "@/components/kaufrechner/kandidat-leiste";
import { ObjektReiter } from "@/components/kaufrechner/objekt-reiter";
import { StatusAbzeichen } from "@/components/ui/status-filter";
import { Verweis, ZeilenLink } from "@/components/ui/verweis";
import { kilometerText } from "@/lib/fahrten/anfahrt";
import { BUNDESLAENDER } from "@/lib/kaufrechner/grunderwerbsteuer";
import { istKandidat } from "@/lib/objekt-status";
import { loescheWohnobjektAktion } from "../aktionen";

export const metadata: Metadata = { title: "Wohnobjekt" };

export default async function WohnobjektSeite({ params }: PageProps<"/wohnobjekte/[id]">) {
  const { id } = await params;
  const akteur = await akteurFuerSeite();
  const objekt = await oder404(holeWohnobjekt(akteur, id));
  // Eingeschränkte Sicht (Paket „zugang“): Knöpfe nach dem Recht an diesem Objekt (Hülle und Freigabe „lesen“: keine).
  // Paket „kauf2“: Kaufrechner, Vorschläge und Vergleichsmiete gehören zu den Einträgen am Objekt (nicht zur Hülle).
  const [rechte, eintraegeLesbar] = await Promise.all([
    rechteAmOrt(akteur, { wohnobjektId: objekt.id }),
    darfAmOrt(akteur, { wohnobjektId: objekt.id }, "lesen"),
  ]);
  const schreiben = rechte.schreiben;
  const sichtbar = sichtbarFuer(akteur);
  const mitMieter = sichtbar("mietverhaeltnisse");
  // Paket „kaufrechner“: Kaufkandidat oder verworfen – Leiste mit Status und Übernahme in den Bestand.
  const kandidat = objekt.status !== "BESTAND";
  const [mietspiegel, offeneVorschlaege, szenarien, dokumente, emails, mitgeloescht, afaVorschlaege, finanzen] = await Promise.all([
    eintraegeLesbar
      ? listeDokumenteGefiltert(akteur, { ort: { art: "wohnobjekt", id: objekt.id }, mitUntergeordneten: true, kategorie: "MIETSPIEGEL" })
      : null,
    eintraegeLesbar ? listeAuslesevorschlaege(akteur, { wohnobjektId: objekt.id, nurOffen: true }) : null,
    kandidat ? listeSzenarien(akteur, { wohnobjektId: objekt.id }).then((x) => x.eintraege, () => []) : [],
    listeDokumente(akteur, { art: "wohnobjekt", id: objekt.id }),
    listeEmails(akteur, { ort: { art: "wohnobjekt", id: objekt.id }, proSeite: 20 }),
    // Rückfrage beim Löschen nennt, was mitgeht (nur für Administratoren, die löschen dürfen).
    darfVerwalten(akteur) ? mitgeloeschtMitWohnobjekt(akteur, objekt.id) : null,
    // Paket „steuer“: Abschreibung als Vorschlag der Übernahme
    kandidat ? abschreibungsVorschlaege(akteur, objekt.id).catch(() => ({})) : ({} as Awaited<ReturnType<typeof abschreibungsVorschlaege>>),
    ladeFinanzenAmOrt(akteur, { art: "wohnobjekt", id: objekt.id }),
  ]);

  // Neutraler Begriff „Einheit“: Wohnung, Haus oder Stellplatz (Paket „Häuser“).
  const wohnungAnlegen = schreiben ? (
    <FormularLink href={formularSeite("/wohnungen/neu", { wohnobjekt: objekt.id })} icon="plus">
      Einheit anlegen
    </FormularLink>
  ) : null;

  // Wunsch des Eigentümers (23.12.2026): Links stehen Stammdaten, Eigentümer und „Wer sieht“; Vergleichsmiete, Energieausweis
  // und Kontakte als Reihe über die volle Breite darunter – oder unter dem Steckbrief, wenn rechts viel steht (Paket „breitbild2“).
  const kartenLinks = kartenNachLinks({
    einheiten: objekt.wohnungen.length,
    buchungen: finanzen.buchungen.eintraege.length,
    darlehen: finanzen.darlehen.length,
    abschreibungen: finanzen.abschreibungen.length,
    kontakte: objekt.kontakte.length,
  });
  const karten = (
    <>
      {eintraegeLesbar && sichtbar("mietanpassung") && (
        <VergleichsmieteObjektKarte
          objekt={{
            id: objekt.id,
            version: objekt.version,
            vergleichsmieteVonCent: objekt.vergleichsmieteVonCent,
            vergleichsmieteBisCent: objekt.vergleichsmieteBisCent,
            vergleichsmieteMittelCent: objekt.vergleichsmieteMittelCent,
            vergleichsmieteQuelle: objekt.vergleichsmieteQuelle,
            vergleichsmieteStand: objekt.vergleichsmieteStand,
            vergleichsmieteDokumentId: objekt.vergleichsmieteDokumentId,
            mietpreisbremse: objekt.mietpreisbremse,
            kappungsgrenze15: objekt.kappungsgrenze15,
            kappungsgrenzeQuelle: objekt.kappungsgrenzeQuelle,
            kappungsgrenzeBis: objekt.kappungsgrenzeBis,
            vergleichsmieteBegruendung: objekt.vergleichsmieteBegruendung,
          }}
          mietspiegel={(mietspiegel?.eintraege ?? []).map((d) => d.eintrag)}
          schreiben={schreiben}
          offeneVorschlaege={offeneVorschlaege?.gesamt ?? 0}
        />
      )}

      <EnergieausweisAmObjekt akteur={akteur} wohnobjektId={objekt.id} baujahr={objekt.baujahr} />

      <KontaktListe
        kontakte={objekt.kontakte}
        ort="wohnobjekt"
        ortId={objekt.id}
        ueberschrift="Kontakte"
        schreiben={schreiben}
      />
    </>
  );

  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: "Wohnobjekte", href: "/wohnobjekte" }, { text: objekt.name }]} />}
        titel={
          <span className="inline-flex flex-wrap items-center gap-2">
            {objekt.name} <StatusAbzeichen status={objekt.status} />
          </span>
        }
        beschreibung={`${objekt.strasse}, ${objekt.plz} ${objekt.ort}`}
        aktionen={
          <>
            <Link href={`/belege?wohnobjekt=${objekt.id}`} className={buttonKlassen("sekundaer", "normal")}>
              <FolderArchive aria-hidden />
              Jahresmappe
            </Link>
            {/* Paket „nebenkosten“: Kosten des ganzen Hauses (ohne WEG, mehrere Einheiten) */}
            {!kandidat && !objekt.weg && objekt.wohnungen.length > 1 && eintraegeLesbar && sichtbar("nebenkosten") && (
              <Link href={`/wohnobjekte/${objekt.id}/hauskosten`} className={buttonKlassen("sekundaer", "normal")}>
                <Calculator aria-hidden />
                Hauskosten
              </Link>
            )}
            {schreiben && (
              <FormularLink href={`/wohnobjekte/${objekt.id}/bearbeiten`} icon="stift">
                Bearbeiten
              </FormularLink>
            )}
            {mitgeloescht && (
              <LoeschenDialog aktion={loescheWohnobjektAktion} id={objekt.id} was="Wohnobjekt" mitgeloescht={mitgeloescht} sperre />
            )}
          </>
        }
      />

      <ObjektReiter akteur={akteur} wohnobjektId={objekt.id} aktiv="uebersicht" eintraege={eintraegeLesbar} kandidat={istKandidat(objekt.status)} />
      {kandidat && (
        <KandidatLeiste
          objekt={{ id: objekt.id, version: objekt.version, status: objekt.status, anzeigeUrl: objekt.anzeigeUrl, angebotspreisCent: objekt.angebotspreisCent }}
          schreiben={schreiben}
          uebernehmen={akteur.art === "sitzung" && istKandidat(objekt.status) && (istEingeschraenkt(akteur) ? schreiben : darfVerwalten(akteur))}
          szenarien={szenarien.map((s) => ({ id: s.id, name: s.name, hauptszenario: s.hauptszenario, darlehen: s.eingaben.finanzierung.darlehen.map((d) => ({ name: d.name, betragCent: d.betragCent })), abschreibung: (afaVorschlaege as Awaited<ReturnType<typeof abschreibungsVorschlaege>>)[s.id] ?? null }))}
        />
      )}
      {/* Paket „breitbild“: links Steckbrief, rechts Einheiten und Finanzen; Karten und Listen darunter über die volle Breite. */}
      <div className={cn("detail detail-schmal", kartenLinks && "detail-karten-links")}>
        <div className="spalten-karte">
          <Karte>
            <KarteKopf titel="Stammdaten" />
            <KarteInhalt>
              <Datenliste
                eintraege={[
                  {
                    titel: "Hausverwaltung",
                    wert: objekt.hausverwaltung && (
                      <Verweis href={`/hausverwaltungen/${objekt.hausverwaltung.id}`}>{objekt.hausverwaltung.name}</Verweis>
                    ),
                    breit: true,
                  },
                  { titel: "Anschrift", wert: `${objekt.strasse}\n${objekt.plz} ${objekt.ort}` },
                  { titel: "Baujahr", wert: objekt.baujahr },
                  // Paket „schnell“: auch im Bestand sichtbar (bearbeitbar unter „Bearbeiten“)
                  { titel: "Bundesland", wert: BUNDESLAENDER.find((b) => b.kuerzel === objekt.bundesland)?.name ?? null },
                  { titel: "WEG", wert: objekt.weg ? "ja" : "nein (ohne Wohnungseigentümergemeinschaft)" },
                  // Paket „steuer2“: Vorgabe für „Anfahrt erfassen“
                  { titel: "Entfernung (einfach)", wert: objekt.entfernungZehntelKm ? `${kilometerText(objekt.entfernungZehntelKm)} km` : null },
                  { titel: "Notiz", wert: objekt.notiz, aufklappbar: true },
                ]}
              />
            </KarteInhalt>
          </Karte>

          <EigentumKarte akteur={akteur} ort={{ wohnobjektId: objekt.id }} />

          {!kandidat && eintraegeLesbar && sichtbar("mietbank") && <BankverbindungKarte akteur={akteur} ort={{ wohnobjektId: objekt.id }} />}

          {!kandidat && eintraegeLesbar && sichtbar("mietvertraege") && <UmlageKarte akteur={akteur} wohnobjektId={objekt.id} schreiben={schreiben} />}

          {!kandidat && <ObjektVersandwegKarte akteur={akteur} wohnobjektId={objekt.id} />}

          <WerSiehtKarte akteur={akteur} wohnobjektId={objekt.id} />
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="wohnungen-titel" className="min-w-0">
            <div className="mb-3 flex items-center justify-between gap-4">
              <h2 id="wohnungen-titel" className="text-base font-semibold tracking-tight">
                Einheiten
              </h2>
              {objekt.wohnungen.length > 0 && wohnungAnlegen}
            </div>
            {objekt.wohnungen.length === 0 ? (
              <LeererZustand icon={DoorOpen} titel="Noch keine Einheit" aktion={wohnungAnlegen} className="py-10" />
            ) : (
              <Tabelle karten>
                <TabellenKopf>
                  <tr>
                    <KopfZelle>Einheit</KopfZelle>
                    <KopfZelle className={spalte("einheitenAmObjekt", "flaeche")}>Fläche</KopfZelle>
                    <KopfZelle>{mitMieter ? "Mieter" : "Nutzung"}</KopfZelle>
                    {sichtbar("mietkonto") && (
                      <KopfZelle rechts className={spalte("einheitenAmObjekt", "kaltmiete")}>
                        Kaltmiete
                      </KopfZelle>
                    )}
                  </tr>
                </TabellenKopf>
                <TabellenRumpf>
                  {objekt.wohnungen.map((w) => {
                    const mv = w.aktuellesMietverhaeltnis;
                    return (
                      <Zeile key={w.id}>
                        <Zelle>
                          <ZeilenLink href={`/wohnungen/${w.id}`}>{w.bezeichnung}</ZeilenLink>
                          <span className="block text-xs text-gedaempft">
                            {einheitText(w.art)}
                            {w.lage && ` · ${w.lage}`}
                          </span>
                        </Zelle>
                        <Zelle className={`${spalte("einheitenAmObjekt", "flaeche")} text-gedaempft`}>
                          {w.wohnflaecheQm ? `${dezimal(w.wohnflaecheQm)} m²` : "–"}
                        </Zelle>
                        <Zelle className={KARTE_UNTEN}>
                          {mv ? (
                            (mitMieter ? mv.mieter.map((m) => m.name).join(", ") : "vermietet")
                          ) : w.nutzung === "selbst" ? (
                            <Abzeichen>selbst genutzt{w.selbstSeit && ` seit ${formatiereDatum(w.selbstSeit)}`}</Abzeichen>
                          ) : (
                            <Abzeichen ton="warnung">leer</Abzeichen>
                          )}
                          {mv && sichtbar("mietkonto") && (
                            <span className={`${stattSpalte("einheitenAmObjekt", "kaltmiete")} block text-xs text-gedaempft tabular-nums`}>
                              {formatiereEuro(mv.kaltmieteCent)}
                            </span>
                          )}
                        </Zelle>
                        {sichtbar("mietkonto") && (
                          <Zelle rechts className={spalte("einheitenAmObjekt", "kaltmiete")}>
                            {mv ? formatiereEuro(mv.kaltmieteCent) : "–"}
                          </Zelle>
                        )}
                      </Zeile>
                    );
                  })}
                </TabellenRumpf>
              </Tabelle>
            )}
          </section>

          <FinanzenAmOrt
            akteur={akteur}
            ort={{ art: "wohnobjekt", id: objekt.id }}
            rechte={rechte}
            nurWennVorhanden
            daten={finanzen}
            rechnerHref={!kandidat && eintraegeLesbar ? `/wohnobjekte/${objekt.id}/rechner` : undefined}
          />
        </div>

        {kartenLinks && <div className="spalten-karte">{karten}</div>}
      </div>

      {!kartenLinks && <div className="raster-karte mt-6">{karten}</div>}

      {/* Listen: eine Spalte am Laptop, auf breiten Monitoren mehrere ausgeglichene. */}
      <div className="spalten-liste mt-6">
        <SchaedenAmOrt akteur={akteur} ort={{ art: "wohnobjekt", id: objekt.id }} ueberschrift="Schäden im Haus" rechte={rechte} />

        <AufgabenAmOrt akteur={akteur} ort={{ art: "wohnobjekt", id: objekt.id }} ueberschrift="Aufgaben am Objekt" rechte={rechte} />

        <VertraegeAmOrt akteur={akteur} ort={{ art: "wohnobjekt", id: objekt.id }} ueberschrift="Verträge am Objekt" rechte={rechte} />

        <ZaehlerAmOrt akteur={akteur} ort={{ art: "wohnobjekt", id: objekt.id }} ueberschrift="Allgemeinzähler" rechte={rechte} />

        <div className="min-w-0">
          <DokumentenListe
            dokumente={dokumente}
            ort={{ art: "wohnobjekt", id: objekt.id }}
            titelOrt={{ name: objekt.name }}
            schreiben={schreiben}
            ueberschrift="Dokumente"
          />
        </div>

        <EmailListe
          emails={emails.eintraege}
          ohneOrt
          ueberschrift="E-Mails"
          leerText="E-Mails, die diesem Wohnobjekt zugeordnet sind (z. B. von der Hausverwaltung oder den Kontakten), erscheinen hier."
          aktionen={
            emails.gesamt > emails.eintraege.length && (
              <Verweis href={`/postfach?ort=wohnobjekt:${objekt.id}`} className="text-sm">Alle {emails.gesamt} im Postfach</Verweis>
            )
          }
        />
      </div>
    </>
  );
}
